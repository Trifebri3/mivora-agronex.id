<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\ProjectFile;
use App\Models\TelemetryReading;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SuperAdminAndIsolationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function loginAs(string $email, string $password): string
    {
        return $this->postJson('/api/v1/auth/login', compact('email', 'password'))
            ->assertOk()
            ->json('token');
    }

    public function test_strict_user_isolation_for_devices_super_admin_and_project_files(): void
    {
        $tokenA = $this->loginAs('operator@agronex.id', 'mivora2026');
        $userB = User::where('email', 'userb@agronex.id')->firstOrFail();
        $fileB = ProjectFile::where('owner_id', $userB->id)->firstOrFail();

        // User A only sees A001 & A002 (never B001 or C001)
        $dash = $this->withToken($tokenA)->getJson('/api/v1/dashboard')->assertOk();
        $ids = collect($dash->json('devices'))->pluck('device_id')->all();
        $this->assertEqualsCanonicalizing(['AGRONEX-MIVORA-A001', 'AGRONEX-MIVORA-A002'], $ids);

        // User A blocked from User B device
        $this->withToken($tokenA)->getJson('/api/v1/devices/AGRONEX-MIVORA-B001/status')->assertForbidden();

        // User A blocked from Super Admin endpoints
        $this->withToken($tokenA)->getJson('/api/v1/super-admin/overview')->assertForbidden();
        $this->withToken($tokenA)->getJson('/api/v1/super-admin/users')->assertForbidden();
        $this->withToken($tokenA)->getJson('/api/v1/super-admin/data-explorer')->assertForbidden();

        // User A blocked from downloading or deleting User B's private project file
        $this->withToken($tokenA)->get("/api/v1/project-files/{$fileB->file_code}/download")->assertForbidden();
        $this->withToken($tokenA)->deleteJson("/api/v1/project-files/{$fileB->file_code}")->assertForbidden();
    }

    public function test_strict_1_to_n_device_assignment_and_telemetry_backend_mapping(): void
    {
        $saToken = $this->loginAs('admin@agronex.id', 'agronex2026');
        $userA = User::where('email', 'operator@agronex.id')->firstOrFail();
        $userB = User::where('email', 'userb@agronex.id')->firstOrFail();

        // Assign unassigned C001 to User B -> OK
        $this->withToken($saToken)
            ->postJson('/api/v1/super-admin/devices/AGRONEX-MIVORA-C001/assign', ['user_id' => $userB->id])
            ->assertOk();

        // Directly assigning C001 to User A while owned by User B MUST fail (422)
        $this->withToken($saToken)
            ->postJson('/api/v1/super-admin/devices/AGRONEX-MIVORA-C001/assign', ['user_id' => $userA->id])
            ->assertStatus(422);

        // Reassign C001 to User A -> OK
        $this->withToken($saToken)
            ->postJson('/api/v1/super-admin/devices/AGRONEX-MIVORA-C001/reassign', [
                'user_id' => $userA->id,
                'reason' => 'Transfer uji coba',
            ])
            ->assertOk();

        // Telemetry with spoofed user_id MUST map strictly to backend Device Registry owner (User B for B001)
        $this->withHeaders(['X-Device-Token' => 'dev_mivora_b001_agronex_2026_secret_token'])
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-B001/telemetry', [
                'event_id' => 'spoof-test-b001',
                'user_id' => $userA->id, // spoofed! must be ignored
                'ph' => 6.21,
                'tds' => 480,
                'waterTemp' => 24.0,
                'airTemp' => 25.5,
                'humidity' => 70.0,
                'light' => 4000,
            ])
            ->assertOk()
            ->assertJsonPath('mapped_owner_user_id', $userB->id);

        $rec = TelemetryReading::where('event_id', 'spoof-test-b001')->firstOrFail();
        $this->assertEquals($userB->id, $rec->owner_user_id);
    }

    public function test_deactivated_user_cannot_login_and_inactive_device_rejects_commands(): void
    {
        $saToken = $this->loginAs('admin@agronex.id', 'agronex2026');
        $userB = User::where('email', 'userb@agronex.id')->firstOrFail();

        // Deactivate User B with auto-unassign
        $this->withToken($saToken)
            ->deleteJson("/api/v1/super-admin/users/{$userB->id}", ['unassign_devices' => true])
            ->assertOk();

        // Deactivated User B cannot login (403)
        $this->postJson('/api/v1/auth/login', [
            'email' => 'userb@agronex.id',
            'password' => 'mivora2026',
        ])->assertForbidden();

        // Historical telemetry for B001 is still preserved
        $devB = Device::where('device_id', 'AGRONEX-MIVORA-B001')->firstOrFail();
        $this->assertGreaterThan(0, TelemetryReading::where('device_id', $devB->id)->count());

        // Set B001 to inactive -> operational command MUST be rejected (422)
        $this->withToken($saToken)
            ->patchJson('/api/v1/super-admin/devices/AGRONEX-MIVORA-B001', ['device_status' => 'inactive'])
            ->assertOk();

        $this->withToken($saToken)
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-B001/commands', [
                'command_type' => 'relay_control',
                'payload' => ['actuator' => 'pump_a', 'state' => true, 'duration_sec' => 10],
            ])
            ->assertStatus(422);
    }
}

