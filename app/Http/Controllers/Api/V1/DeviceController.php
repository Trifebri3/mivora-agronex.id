<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Command;
use App\Models\Device;
use App\Models\DeviceCapability;
use App\Models\DeviceConfiguration;
use App\Models\DeviceEvent;
use App\Models\Site;
use App\Models\TelemetryReading;
use App\Models\Tray;
use App\Services\AuditService;
use App\Services\SafetyInterlockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class DeviceController extends Controller
{
    public function __construct(
        private readonly SafetyInterlockService $interlock
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Device::with(['site', 'product', 'ownerUser:id,name,email', 'trays.activeCultivation.cropProfile'])
            ->orderBy('id');

        if (! $user->isSuperAdmin()) {
            $query->where('owner_user_id', $user->id);
        }

        return response()->json(['devices' => $query->get()]);
    }

    public function status(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        return response()->json([
            'device_id' => $device->device_id,
            'product_id' => $device->product_id,
            'unit_code' => $device->unit_code,
            'owner_user_id' => $device->owner_user_id,
            'device_status' => $device->device_status,
            'connectivity_status' => $device->connectivity_status,
            'computed_status' => $device->computed_status,
            'fsm_state' => $device->fsm_state,
            'automation_mode' => $device->automation_mode,
            'firmware_version' => $device->firmware_version,
            'wifi_rssi' => $device->wifi_rssi,
            'last_seen_at' => $device->last_seen_at?->toIso8601String(),
            'latest_actuators' => $device->latest_actuators,
            'sensor_health' => $device->sensor_health,
        ]);
    }

    public function show(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        $device->load([
            'site',
            'product',
            'ownerUser:id,name,email',
            'capabilities',
            'latestConfiguration',
            'trays.activeCultivation.cropProfile',
            'calibrations' => fn ($q) => $q->orderByDesc('performed_at')->limit(15),
        ]);

        return response()->json(['device' => $device]);
    }

    /**
     * Super Admin only: Register a new MIVORA or AGRONEX unit (supports unlimited devices).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'product_id' => ['nullable', 'string', 'max:64'],
            'unit_code' => ['required', 'string', 'max:32'],
            'device_id' => ['nullable', 'string', 'max:64', 'unique:devices,device_id'],
            'name' => ['required', 'string', 'max:120'],
            'hardware_revision' => ['nullable', 'string', 'max:64'],
            'firmware_version' => ['nullable', 'string', 'max:32'],
            'mac_address' => ['nullable', 'string', 'max:32'],
            'site_id' => ['nullable', 'exists:sites,id'],
            'owner_user_id' => ['nullable', 'exists:users,id'],
        ]);

        $productId = strtolower($validated['product_id'] ?? 'mivora');
        $unitCode = strtoupper($validated['unit_code']);
        $deviceCode = $validated['device_id'] ?? ('AGRONEX-' . strtoupper($productId) . '-' . $unitCode);

        if (Device::where('device_id', $deviceCode)->exists()) {
            return response()->json(['message' => "Device ID {$deviceCode} sudah terdaftar."], 422);
        }

        $tokenPair = Device::generateTokenPair();
        $siteId = $validated['site_id'] ?? Site::first()?->id;
        $ownerUserId = $validated['owner_user_id'] ?? null;

        $device = Device::create([
            'device_id' => $deviceCode,
            'product_id' => $productId,
            'unit_code' => $unitCode,
            'name' => $validated['name'],
            'hardware_revision' => $validated['hardware_revision'] ?? 'MIVORA-HW-REV-A',
            'firmware_version' => $validated['firmware_version'] ?? '1.0.0',
            'mac_address' => $validated['mac_address'] ?? null,
            'site_id' => $siteId,
            'owner_id' => $ownerUserId,
            'owner_user_id' => $ownerUserId,
            'api_token_hash' => $tokenPair['hash'],
            'api_token_hint' => $tokenPair['hint'],
            'connectivity_status' => 'offline',
            'device_status' => 'active',
            'registered_at' => now(),
            'automation_mode' => 'semi_automatic',
            'fsm_state' => 'IDLE',
            'latest_actuators' => [
                'pump_a' => false, 'pump_b' => false, 'pump_c' => false, 'pump_d' => false,
                'dose_a' => false, 'dose_b' => false, 'tray_1_light' => false, 'tray_2_light' => false,
            ],
            'is_active' => true,
        ]);

        if ($ownerUserId) {
            \App\Models\DeviceAssignment::create([
                'device_id' => $device->id,
                'user_id' => $ownerUserId,
                'assigned_by' => $request->user()->id,
                'assignment_status' => 'active',
                'assigned_at' => now(),
                'reason' => 'Assigned saat registrasi perangkat',
            ]);
        }

        foreach ([1 => 7, 2 => 8] as $num => $relay) {
            Tray::create([
                'tray_code' => "{$deviceCode}-T{$num}",
                'device_id' => $device->id,
                'tray_number' => $num,
                'name' => $num === 1 ? 'Tray 1 — Level Atas' : 'Tray 2 — Level Bawah',
                'light_relay_channel' => $relay,
                'light_schedule' => [
                    'enabled' => false,
                    'start_time' => '06:00',
                    'end_time' => '20:00',
                    'photoperiod_hours' => 14,
                    'manual_override' => false,
                ],
                'status' => 'idle',
            ]);
        }

        $caps = [
            ['solution_ph', 'sensor', 'Sensor pH Larutan', 'A1', 'pH'],
            ['solution_tds', 'sensor', 'Sensor TDS/EC Larutan', 'A0', 'ppm'],
            ['water_temperature', 'sensor', 'Sensor Suhu Air (DS18B20)', 'D7', '°C'],
            ['air_temperature', 'sensor', 'Suhu Udara (DHT22)', 'D8', '°C'],
            ['air_humidity', 'sensor', 'Kelembapan Udara (DHT22)', 'D8', '%RH'],
            ['light_intensity', 'sensor', 'Intensitas Cahaya (BH1750)', 'I2C (SDA/SCL)', 'lux'],
            ['pump_a', 'actuator', 'Pompa A — Transfer Chamber A ke B', 'Relay 1 (D22)', 'relay'],
            ['pump_b', 'actuator', 'Pompa B — Irigasi Chamber B ke Tray', 'Relay 2 (D24)', 'relay'],
            ['pump_c', 'actuator', 'Pompa C — Return Tray ke Chamber B', 'Relay 3 (D26)', 'relay'],
            ['pump_d', 'actuator', 'Pompa D — Drain / Pembuangan Chamber B', 'Relay 4 (D28)', 'relay'],
            ['dose_a', 'actuator', 'Dosing Pump A — Stok Nutrisi A', 'Relay 5 (D30)', 'relay'],
            ['dose_b', 'actuator', 'Dosing Pump B — Stok Nutrisi B', 'Relay 6 (D32)', 'relay'],
            ['tray_1_light', 'lighting', 'Grow Light Tray 1', 'Relay 7 (D34)', 'relay'],
            ['tray_2_light', 'lighting', 'Grow Light Tray 2', 'Relay 8 (D36)', 'relay'],
        ];
        foreach ($caps as [$key, $cat, $label, $pin, $unit]) {
            DeviceCapability::create([
                'device_id' => $device->id,
                'capability_key' => $key,
                'category' => $cat,
                'label' => $label,
                'pin_mapping' => $pin,
                'unit' => $unit,
                'enabled' => true,
            ]);
        }

        DeviceConfiguration::create([
            'device_id' => $device->id,
            'config_version' => 1,
            'payload' => [
                'telemetry_interval_sec' => 10,
                'heartbeat_interval_sec' => 30,
                'tds_to_ec_factor' => 2.0,
                'ph_calibration' => ['slope' => -5.70, 'offset' => 25.60],
                'safety_limits' => [
                    'pump_a_max_sec' => 45, 'pump_b_max_sec' => 35,
                    'pump_c_max_sec' => 45, 'pump_d_max_sec' => 60,
                    'dose_a_max_sec' => 10, 'dose_b_max_sec' => 10,
                    'mixing_delay_sec' => 15, 'no_level_sensor_mode' => true,
                ],
                'interlocks' => [
                    'block_pump_c_with_pump_d' => true,
                    'block_pump_b_with_pump_d' => true,
                    'block_simultaneous_dosing_ab' => true,
                    'require_drain_confirmation' => true,
                ],
            ],
            'approved_by' => $request->user()->id,
            'applied_at' => now(),
        ]);

        AuditService::log($request->user(), 'device.registered', 'device', $device->device_id, null, [
            'name' => $device->name,
            'unit_code' => $unitCode,
            'owner_user_id' => $ownerUserId,
        ], 'api', $request);

        return response()->json([
            'message' => "Perangkat {$device->device_id} berhasil didaftarkan. Simpan device_token di bawah untuk konfigurasi ESP8266.",
            'device' => $device->load(['site', 'trays', 'ownerUser:id,name,email']),
            'device_token' => $tokenPair['plain'],
            'api_endpoint' => 'https://' . env('MIVORA_DOMAIN', 'mivora.agronex.id') . "/api/v1/devices/{$device->device_id}/telemetry",
        ], 201);
    }

    public function update(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);
        $before = $device->only(['name', 'automation_mode', 'device_status', 'is_active']);

        $rules = [
            'automation_mode' => ['sometimes', 'in:manual,semi_automatic,automatic'],
        ];

        if ($request->user()->isSuperAdmin()) {
            $rules['name'] = ['sometimes', 'string', 'max:120'];
            $rules['device_status'] = ['sometimes', 'in:active,inactive,maintenance'];
            $rules['hardware_revision'] = ['sometimes', 'string', 'max:64'];
            $rules['firmware_version'] = ['sometimes', 'string', 'max:32'];
            $rules['mac_address'] = ['nullable', 'string', 'max:32'];
        }

        $validated = $request->validate($rules);
        if (isset($validated['device_status'])) {
            $validated['is_active'] = $validated['device_status'] !== 'inactive';
        }

        $device->fill($validated)->save();

        AuditService::log($request->user(), 'device.updated', 'device', $device->device_id, $before, $device->only(['name', 'automation_mode', 'device_status', 'is_active']), 'api', $request);

        return response()->json([
            'message' => 'Pengaturan perangkat diperbarui.',
            'device' => $device->fresh(['site', 'trays', 'ownerUser:id,name,email']),
        ]);
    }

    public function rotateToken(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $pair = Device::generateTokenPair();

        $device->forceFill([
            'api_token_hash' => $pair['hash'],
            'api_token_hint' => $pair['hint'],
        ])->save();

        AuditService::log($request->user(), 'device.token_rotated', 'device', $device->device_id, null, ['hint' => $pair['hint']], 'api', $request);

        return response()->json([
            'message' => 'Token perangkat baru telah dibuat. Perbarui konfigurasi pada ESP8266.',
            'device_id' => $device->device_id,
            'device_token' => $pair['plain'],
            'hint' => $pair['hint'],
        ]);
    }

    public function getConfiguration(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        return response()->json([
            'device_id' => $device->device_id,
            'current' => $device->latestConfiguration,
            'history' => $device->configurations()->limit(10)->get(),
        ]);
    }

    public function updateConfiguration(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $validated = $request->validate([
            'payload' => ['required', 'array'],
        ]);

        $current = $device->latestConfiguration;
        $nextVersion = ($current?->config_version ?? 0) + 1;

        $config = DeviceConfiguration::create([
            'device_id' => $device->id,
            'config_version' => $nextVersion,
            'payload' => $validated['payload'],
            'approved_by' => $request->user()->id,
            'applied_at' => now(),
        ]);

        AuditService::log($request->user(), 'configuration.updated', 'device', $device->device_id, $current?->payload, $config->payload, 'api', $request);

        return response()->json([
            'message' => "Konfigurasi versi v{$nextVersion} berhasil disimpan.",
            'configuration' => $config,
        ]);
    }

    public function telemetryLatest(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);
        $latest = TelemetryReading::where('device_id', $device->id)->latest('received_at')->first();

        return response()->json([
            'device_id' => $device->device_id,
            'computed_status' => $device->computed_status,
            'fsm_state' => $device->fsm_state,
            'last_seen_at' => $device->last_seen_at?->toIso8601String(),
            'latest_readings' => $device->latest_readings,
            'latest_actuators' => $device->latest_actuators,
            'latest_record' => $latest,
        ]);
    }

    public function telemetryHistory(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);
        $hours = min(720, max(1, (int) $request->query('hours', 24)));
        $limit = min(1000, max(10, (int) $request->query('limit', 300)));

        $readings = TelemetryReading::where('device_id', $device->id)
            ->where('received_at', '>=', now()->subHours($hours))
            ->orderBy('received_at')
            ->limit($limit)
            ->get([
                'id', 'event_id', 'ph', 'tds_ppm', 'ec_us_cm',
                'water_temp_c', 'air_temp_c', 'humidity_pct', 'light_lux',
                'actuators', 'sensor_quality', 'fsm_state', 'time_quality',
                'device_at', 'received_at',
            ]);

        return response()->json([
            'device_id' => $device->device_id,
            'hours' => $hours,
            'count' => $readings->count(),
            'readings' => $readings,
        ]);
    }

    public function events(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        $events = DeviceEvent::where('device_id', $device->id)
            ->orderByDesc('received_at')
            ->limit(min(200, (int) $request->query('limit', 60)))
            ->get();

        return response()->json(['events' => $events]);
    }

    public function commands(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        $commands = Command::with('actor:id,name,role')
            ->where('device_id', $device->id)
            ->orderByDesc('created_at')
            ->limit(min(100, (int) $request->query('limit', 40)))
            ->get();

        return response()->json(['commands' => $commands]);
    }

    public function issueCommand(Request $request, string $device_id): JsonResponse
    {
        $device = $this->resolveAuthorizedDevice($request, $device_id);

        // Section 3.3 #7: Deactivated/inactive devices cannot receive new operational commands
        if (! $device->isOperational()) {
            return response()->json([
                'message' => "Perangkat {$device->device_id} sedang dalam status '{$device->device_status}' dan tidak dapat menerima perintah operasional baru.",
            ], 422);
        }

        $validated = $request->validate([
            'command_type' => ['required', 'string', 'max:48'],
            'payload' => ['nullable', 'array'],
            'idempotency_key' => ['nullable', 'string', 'max:96'],
            'ttl_seconds' => ['nullable', 'integer', 'min:15', 'max:600'],
        ]);

        if (! empty($validated['idempotency_key'])) {
            $existing = Command::where('idempotency_key', $validated['idempotency_key'])->first();
            if ($existing) {
                return response()->json(['message' => 'Perintah idempoten sudah tercatat.', 'command' => $existing]);
            }
        }

        $check = $this->interlock->validate($device, $validated['command_type'], $validated['payload'] ?? []);

        if (! $check['allowed']) {
            DeviceEvent::create([
                'event_id' => 'blk-' . now()->format('YmdHisv') . '-' . Str::random(4),
                'device_id' => $device->id,
                'event_type' => 'pump.interlock_blocked',
                'severity' => 'warning',
                'message' => $check['reason'],
                'payload' => ['command_type' => $validated['command_type'], 'requested' => $validated['payload'] ?? [], 'actor' => $request->user()->email],
                'device_at' => now(),
                'received_at' => now(),
            ]);

            AuditService::log($request->user(), 'command.interlock_blocked', 'device', $device->device_id, null, ['reason' => $check['reason'], 'payload' => $validated['payload'] ?? []], 'api', $request);

            return response()->json([
                'message' => $check['reason'],
                'interlock_blocked' => true,
            ], 422);
        }

        $command = Command::create([
            'command_id' => 'CMD-' . now()->format('YmdHis') . '-' . strtoupper(Str::random(4)),
            'device_id' => $device->id,
            'actor_id' => $request->user()->id,
            'idempotency_key' => $validated['idempotency_key'] ?? null,
            'command_type' => $validated['command_type'],
            'payload' => $check['normalized_payload'] ?? [],
            'status' => 'pending',
            'expires_at' => now()->addSeconds($validated['ttl_seconds'] ?? 90),
        ]);

        if (in_array($validated['command_type'], ['emergency_stop', 'all_off'], true)) {
            DeviceEvent::create([
                'event_id' => 'estop-' . now()->format('YmdHisv') . '-' . Str::random(4),
                'device_id' => $device->id,
                'event_type' => 'command.requested',
                'severity' => $validated['command_type'] === 'emergency_stop' ? 'critical' : 'warning',
                'message' => $validated['command_type'] === 'emergency_stop'
                    ? 'EMERGENCY STOP dipicu oleh ' . $request->user()->name . '. Semua aktuator diperintahkan OFF.'
                    : 'ALL OFF dipicu oleh ' . $request->user()->name . '.',
                'payload' => ['command_id' => $command->command_id],
                'device_at' => now(),
                'received_at' => now(),
            ]);
        }

        AuditService::log(
            $request->user(),
            'command.requested',
            'command',
            $command->command_id,
            null,
            ['device_id' => $device->device_id, 'command_type' => $command->command_type, 'payload' => $command->payload],
            'api',
            $request
        );

        return response()->json([
            'message' => 'Perintah masuk antrean aman dan menunggu konfirmasi (ACK) dari kontroler.',
            'command' => $command->load('actor:id,name,role'),
        ], 201);
    }

    private function resolveAuthorizedDevice(Request $request, string $deviceId): Device
    {
        $device = Device::where('device_id', $deviceId)->firstOrFail();

        if (! $request->user()->canAccessDevice($device)) {
            abort(403, 'Akses ditolak. Anda tidak memiliki kepemilikan atas perangkat ini.');
        }

        return $device;
    }
}
