<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\TelemetryReading;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MivoraApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function loginAs(string $email, string $password): string
    {
        $res = $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => $password,
        ])->assertOk();

        return $res->json('token');
    }

    public function test_rbac_blocks_regular_user_from_admin_endpoints(): void
    {
        $userToken = $this->loginAs('operator@agronex.id', 'mivora2026');

        $this->withToken($userToken)
            ->getJson('/api/v1/dashboard')
            ->assertOk()
            ->assertJsonPath('selected_device.device_id', 'AGRONEX-MIVORA-A001');

        // User MUST be blocked from Admin-only endpoints (Section 9.3 & 14.3)
        $this->withToken($userToken)->getJson('/api/v1/admin/data-explorer')->assertForbidden();
        $this->withToken($userToken)->getJson('/api/v1/admin/models')->assertForbidden();
        $this->withToken($userToken)->postJson('/api/v1/devices/register', [
            'unit_code' => 'A999',
            'name' => 'Unauthorized Unit',
        ])->assertForbidden();
    }

    public function test_esp8266_telemetry_ingestion_deduplication_and_command_ack(): void
    {
        $adminToken = $this->loginAs('admin@agronex.id', 'agronex2026');
        $deviceToken = 'dev_mivora_a001_agronex_2026_secret_token';

        // 1. Admin issues safe command (Pump A ON for 15s)
        $cmdRes = $this->withToken($adminToken)
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/commands', [
                'command_type' => 'relay_control',
                'payload' => ['actuator' => 'pump_a', 'state' => true, 'duration_sec' => 15],
            ])
            ->assertCreated();

        $cmdId = $cmdRes->json('command.command_id');

        // 2. ESP8266 sends telemetry with disconnected sensor (-999) and receives pending_commands
        $payload = [
            'event_id' => 'esp-test-evt-001',
            'device_id' => 'AGRONEX-MIVORA-A001',
            'product_id' => 'mivora',
            'firmware_version' => '1.0.0',
            'fsm_state' => 'IDLE',
            'wifi_rssi' => -58,
            'readings' => [
                'solution_ph' => ['value' => 6.22, 'unit' => 'pH', 'quality' => 'valid'],
                'solution_tds' => ['value' => 610, 'unit' => 'ppm', 'quality' => 'valid'],
                'water_temperature' => ['value' => 24.5, 'unit' => 'degC', 'quality' => 'valid'],
                'air_temperature' => ['value' => 26.3, 'unit' => 'degC', 'quality' => 'valid'],
                'air_humidity' => ['value' => 74.1, 'unit' => '%RH', 'quality' => 'valid'],
                'light_intensity' => ['value' => -999, 'unit' => 'lux', 'quality' => 'disconnected'],
            ],
            'actuators' => [
                'pump_a' => false, 'pump_b' => false, 'pump_c' => false, 'pump_d' => false,
                'dose_a' => false, 'dose_b' => false, 'tray_1_light' => true, 'tray_2_light' => false,
            ],
        ];

        $ingest = $this->withHeaders(['X-Device-Token' => $deviceToken])
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/telemetry', $payload)
            ->assertOk()
            ->assertJsonPath('accepted', 1)
            ->assertJsonPath('duplicates', 0)
            ->assertJsonPath('pending_commands.0.command_id', $cmdId);

        $this->assertStringContainsString('R1ON,15', $ingest->json('pending_commands.0.mega_cmd'));

        // Verify -999 was normalized to null + disconnected quality
        $saved = TelemetryReading::where('event_id', 'esp-test-evt-001')->first();
        $this->assertNotNull($saved);
        $this->assertNull($saved->light_lux);
        $this->assertEquals('disconnected', $saved->sensor_quality['light']);
        $this->assertEquals(1220.0, $saved->ec_us_cm); // derived from 610 ppm * 2

        // 3. Re-sending the same event_id (offline queue retry) MUST deduplicate
        $this->withHeaders(['X-Device-Token' => $deviceToken])
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/telemetry', $payload)
            ->assertOk()
            ->assertJsonPath('accepted', 0)
            ->assertJsonPath('duplicates', 1);

        // 4. ESP8266 sends command ACK back to Laravel
        $this->withHeaders(['X-Device-Token' => $deviceToken])
            ->postJson("/api/v1/commands/{$cmdId}/ack", [
                'status' => 'completed',
                'message' => 'Relay 1 ON dengan batas aman 15s',
                'fsm_state' => 'WATER_PREPARATION',
                'actuators' => ['pump_a' => true],
            ])
            ->assertOk()
            ->assertJsonPath('status', 'completed');
    }

    public function test_safety_interlocks_block_conflicting_pumps_and_unconfirmed_drain(): void
    {
        $adminToken = $this->loginAs('admin@agronex.id', 'agronex2026');

        // Pump D without confirmation MUST be blocked
        $this->withToken($adminToken)
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/commands', [
                'command_type' => 'relay_control',
                'payload' => ['actuator' => 'pump_d', 'state' => true, 'duration_sec' => 20],
            ])
            ->assertStatus(422)
            ->assertJsonPath('interlock_blocked', true);

        // Simulate Pump C currently ON -> Pump D MUST be blocked even with confirmation
        $device = Device::where('device_id', 'AGRONEX-MIVORA-A001')->firstOrFail();
        $device->update(['latest_actuators' => array_merge($device->latest_actuators ?? [], ['pump_c' => true, 'dose_a' => true])]);

        $this->withToken($adminToken)
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/commands', [
                'command_type' => 'relay_control',
                'payload' => ['actuator' => 'pump_d', 'state' => true, 'duration_sec' => 20, 'confirmed' => true],
            ])
            ->assertStatus(422)
            ->assertJsonPath('interlock_blocked', true);

        // Dose B while Dose A is ON MUST be blocked
        $this->withToken($adminToken)
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A001/commands', [
                'command_type' => 'relay_control',
                'payload' => ['actuator' => 'dose_b', 'state' => true, 'duration_sec' => 5],
            ])
            ->assertStatus(422)
            ->assertJsonPath('interlock_blocked', true);
    }

    public function test_admin_can_register_second_device_and_ingest_compact_esp_payload(): void
    {
        $adminToken = $this->loginAs('admin@agronex.id', 'agronex2026');

        $reg = $this->withToken($adminToken)
            ->postJson('/api/v1/devices/register', [
                'product_id' => 'mivora',
                'unit_code' => 'A002',
                'name' => 'MIVORA Unit Kedua (A002)',
            ])
            ->assertCreated()
            ->assertJsonPath('device.device_id', 'AGRONEX-MIVORA-A002');

        $tokenA002 = $reg->json('device_token');
        $this->assertNotEmpty($tokenA002);

        // Compact payload format (compatible with simple ESP sketches)
        $this->withHeaders(['X-Device-Token' => $tokenA002])
            ->postJson('/api/v1/devices/AGRONEX-MIVORA-A002/telemetry', [
                'event_id' => 'a002-compact-1',
                'ph' => 6.05,
                'tds' => 450,
                'waterTemp' => 23.8,
                'airTemp' => 25.5,
                'humidity' => 70.2,
                'light' => 4100,
                'relays' => [false, false, false, false, false, false, true, true],
            ])
            ->assertOk()
            ->assertJsonPath('accepted', 1);
    }
}

