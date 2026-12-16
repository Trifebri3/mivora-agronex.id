<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiRequestLog;
use App\Models\Command;
use App\Models\CommandAcknowledgement;
use App\Models\Device;
use App\Models\DeviceEvent;
use App\Models\TelemetryReading;
use App\Modules\Ahead\Services\DeltaEncoderService;
use App\Services\AdvisoryEngineService;
use App\Services\AuditService;
use App\Services\SafetyInterlockService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DeviceIngestionController extends Controller
{
    public function __construct(
        private readonly AdvisoryEngineService $advisoryEngine,
        private readonly DeltaEncoderService $deltaEncoder
    ) {}

    /**
     * Ingest telemetry from ESP8266 (supports both Section 12.3 full schema,
     * compact ESP payload, AHEAD delta-encoded frames, and batched offline queue).
     */
    public function telemetry(Request $request, string $device_id): JsonResponse
    {
        $reqStart = microtime(true);

        /** @var Device $device */
        $device = $request->attributes->get('device');

        $payloads = $request->has('batch') && is_array($request->input('batch'))
            ? $request->input('batch')
            : [$request->all()];

        $accepted = 0;
        $duplicates = 0;
        $deltaDecoded = 0;
        $resyncRequired = false;
        $latestReadingModel = null;

        $activeCultivation = $device->cultivations()
            ->where('status', 'active')
            ->latest('sowing_at')
            ->first();

        foreach ($payloads as $item) {
            if (! is_array($item)) {
                continue;
            }

            $eventId = (string) ($item['event_id'] ?? $item['reading_uid'] ?? ('esp-' . $device->unit_code . '-' . now()->format('YmdHisv') . '-' . Str::random(4)));

            if (TelemetryReading::where('device_id', $device->id)->where('event_id', $eventId)->exists()) {
                $duplicates++;

                continue;
            }

            // AHEAD Section 5.2: Reconstruct delta telemetry from device baseline (backward-compatible)
            $deltaResult = $this->deltaEncoder->expandIfDelta($device, $item);
            $item = $deltaResult['item'];
            if ($deltaResult['was_delta']) {
                $deltaDecoded++;
            }
            if ($deltaResult['resync_required']) {
                $resyncRequired = true;
            }

            $parsed = $this->normalizePayload($item);

            $cultivationId = $activeCultivation?->id;
            if (! empty($item['cultivation_id'])) {
                $foundCult = $device->cultivations()->where('cultivation_code', $item['cultivation_id'])->first();
                if ($foundCult) {
                    $cultivationId = $foundCult->id;
                }
            }

            $deviceAt = null;
            if (! empty($item['device_timestamp'])) {
                try {
                    $deviceAt = Carbon::parse($item['device_timestamp'])->utc();
                } catch (\Throwable) {
                    $deviceAt = null;
                }
            }

            $reading = TelemetryReading::create([
                'event_id' => $eventId,
                'device_id' => $device->id,
                // Section 3.5: STRICTLY map owner_user_id from backend Device Registry (never trust device payload user_id!)
                'owner_user_id' => $device->owner_user_id,
                'cultivation_id' => $cultivationId,
                'tray_code' => $item['tray_id'] ?? null,
                'firmware_version' => $item['firmware_version'] ?? $device->firmware_version,
                'fsm_state' => $item['fsm_state'] ?? $device->fsm_state,
                'time_quality' => $item['time_quality'] ?? ($deviceAt ? 'synchronized' : 'estimated'),
                'ph' => $parsed['ph'],
                'tds_ppm' => $parsed['tds_ppm'],
                'ec_us_cm' => $parsed['ec_us_cm'],
                'water_temp_c' => $parsed['water_temp_c'],
                'air_temp_c' => $parsed['air_temp_c'],
                'humidity_pct' => $parsed['humidity_pct'],
                'light_lux' => $parsed['light_lux'],
                'actuators' => $parsed['actuators'],
                'sensor_quality' => $parsed['quality'],
                'raw_payload' => $item,
                'device_at' => $deviceAt ?? now(),
                'received_at' => now(),
            ]);

            // Keep in-memory baseline updated so sequential deltas inside one batch chain cleanly
            $device->latest_readings = [
                'solution_ph' => ['value' => $reading->ph, 'unit' => 'pH', 'quality' => $reading->sensor_quality['ph'] ?? 'valid'],
                'solution_tds' => ['value' => $reading->tds_ppm, 'unit' => 'ppm', 'quality' => $reading->sensor_quality['tds'] ?? 'valid'],
                'solution_ec' => ['value' => $reading->ec_us_cm, 'unit' => 'uS/cm', 'quality' => $reading->sensor_quality['tds'] ?? 'valid'],
                'water_temperature' => ['value' => $reading->water_temp_c, 'unit' => 'degC', 'quality' => $reading->sensor_quality['water_temp'] ?? 'valid'],
                'air_temperature' => ['value' => $reading->air_temp_c, 'unit' => 'degC', 'quality' => $reading->sensor_quality['air_temp'] ?? 'valid'],
                'air_humidity' => ['value' => $reading->humidity_pct, 'unit' => '%RH', 'quality' => $reading->sensor_quality['humidity'] ?? 'valid'],
                'light_intensity' => ['value' => $reading->light_lux, 'unit' => 'lux', 'quality' => $reading->sensor_quality['light'] ?? 'valid'],
            ];

            $accepted++;
            $latestReadingModel = $reading;
        }

        if ($latestReadingModel) {
            $hasSensorFault = collect($latestReadingModel->sensor_quality ?? [])
                ->contains(fn ($q) => in_array($q, ['disconnected', 'invalid', 'fault'], true));

            $device->forceFill([
                'firmware_version' => $latestReadingModel->firmware_version ?? $device->firmware_version,
                'fsm_state' => $latestReadingModel->fsm_state ?? $device->fsm_state,
                'connectivity_status' => $hasSensorFault ? 'degraded' : 'online',
                'wifi_rssi' => $request->input('wifi_rssi', $device->wifi_rssi),
                'ip_address' => $request->input('local_ip', $request->ip()),
                'last_seen_at' => now(),
                'last_api_request_at' => now(),
                'last_api_response_code' => 200,
                'last_error_message' => null,
                'latest_readings' => [
                    'solution_ph' => ['value' => $latestReadingModel->ph, 'unit' => 'pH', 'quality' => $latestReadingModel->sensor_quality['ph'] ?? 'valid'],
                    'solution_tds' => ['value' => $latestReadingModel->tds_ppm, 'unit' => 'ppm', 'quality' => $latestReadingModel->sensor_quality['tds'] ?? 'valid'],
                    'solution_ec' => ['value' => $latestReadingModel->ec_us_cm, 'unit' => 'uS/cm', 'quality' => $latestReadingModel->sensor_quality['tds'] ?? 'valid'],
                    'water_temperature' => ['value' => $latestReadingModel->water_temp_c, 'unit' => 'degC', 'quality' => $latestReadingModel->sensor_quality['water_temp'] ?? 'valid'],
                    'air_temperature' => ['value' => $latestReadingModel->air_temp_c, 'unit' => 'degC', 'quality' => $latestReadingModel->sensor_quality['air_temp'] ?? 'valid'],
                    'air_humidity' => ['value' => $latestReadingModel->humidity_pct, 'unit' => '%RH', 'quality' => $latestReadingModel->sensor_quality['humidity'] ?? 'valid'],
                    'light_intensity' => ['value' => $latestReadingModel->light_lux, 'unit' => 'lux', 'quality' => $latestReadingModel->sensor_quality['light'] ?? 'valid'],
                ],
                'latest_actuators' => $latestReadingModel->actuators ?? $device->latest_actuators,
                'sensor_health' => $latestReadingModel->sensor_quality ?? $device->sensor_health,
            ])->save();

            $this->advisoryEngine->evaluateTelemetry($device, $latestReadingModel);
        }

        // Also ingest optional device_events array
        if ($request->has('events') && is_array($request->input('events'))) {
            foreach ($request->input('events') as $ev) {
                $evId = $ev['event_id'] ?? ('ev-' . Str::random(10));
                DeviceEvent::firstOrCreate(
                    ['device_id' => $device->id, 'event_id' => $evId],
                    [
                        'event_type' => $ev['event_type'] ?? 'system.info',
                        'severity' => $ev['severity'] ?? 'info',
                        'message' => $ev['message'] ?? null,
                        'payload' => $ev['payload'] ?? $ev,
                        'device_at' => ! empty($ev['device_timestamp']) ? Carbon::parse($ev['device_timestamp']) : now(),
                        'received_at' => now(),
                    ]
                );
            }
        }

        $pendingCommands = $this->fetchAndMarkPendingCommands($device);
        $backendMs = round((microtime(true) - $reqStart) * 1000, 3);

        // Passive AHEAD config version lookup (never breaks operational path if table absent)
        $aheadConfigVer = 1;
        try {
            $aheadCfg = DB::table('ahead_configs')->where('scope', 'global')->first();
            if ($aheadCfg) {
                $aheadConfigVer = (int) $aheadCfg->config_version;
            }
        } catch (\Throwable) {
        }

        ApiRequestLog::create([
            'device_id' => $device->id,
            'device_code' => $device->device_id,
            'method' => 'POST',
            'endpoint' => "/api/v1/devices/{$device->device_id}/telemetry",
            'status_code' => 200,
            'latency_ms' => (int) max(1, round($backendMs)),
            'ip_address' => $request->ip(),
            'request_summary' => [
                'accepted' => $accepted,
                'duplicates' => $duplicates,
                'delta_decoded' => $deltaDecoded,
                'owner_user_id' => $device->owner_user_id,
            ],
            'response_summary' => ['ok' => true, 'pending_commands' => count($pendingCommands)],
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'device_id' => $device->device_id,
            'mapped_owner_user_id' => $device->owner_user_id,
            'accepted' => $accepted,
            'duplicates' => $duplicates,
            'delta_frames_decoded' => $deltaDecoded,
            'resync_required' => $resyncRequired,
            'backend_processing_ms' => $backendMs,
            'server_time' => now()->toIso8601String(),
            'config_version' => $device->latestConfiguration?->config_version ?? 1,
            'cloud_config_version' => $device->latestConfiguration?->config_version ?? 1,
            'ahead_config_version' => $aheadConfigVer,
            'automation_mode' => $device->automation_mode,
            'pending_commands' => $pendingCommands,
        ]);
    }

    public function heartbeat(Request $request, string $device_id): JsonResponse
    {
        /** @var Device $device */
        $device = $request->attributes->get('device');

        $device->forceFill([
            'firmware_version' => $request->input('firmware_version', $device->firmware_version),
            'mac_address' => $request->input('mac_address', $device->mac_address),
            'fsm_state' => $request->input('fsm_state', $device->fsm_state),
            'wifi_rssi' => $request->input('wifi_rssi', $device->wifi_rssi),
            'ip_address' => $request->input('local_ip', $request->ip()),
            'connectivity_status' => $request->input('connectivity_status', 'online'),
            'last_seen_at' => now(),
            'last_api_request_at' => now(),
            'last_api_response_code' => 200,
        ])->save();

        ApiRequestLog::create([
            'device_id' => $device->id,
            'device_code' => $device->device_id,
            'method' => 'POST',
            'endpoint' => "/api/v1/devices/{$device->device_id}/heartbeat",
            'status_code' => 200,
            'latency_ms' => 10,
            'ip_address' => $request->ip(),
            'request_summary' => ['fsm_state' => $device->fsm_state, 'rssi' => $device->wifi_rssi],
            'response_summary' => ['ok' => true],
            'created_at' => now(),
        ]);

        if ($request->boolean('booted')) {
            DeviceEvent::create([
                'event_id' => 'boot-' . now()->format('YmdHisv') . '-' . Str::random(4),
                'device_id' => $device->id,
                'event_type' => 'device.booted',
                'severity' => 'info',
                'message' => 'Perangkat terhubung kembali setelah boot/reset.',
                'payload' => ['firmware_version' => $device->firmware_version, 'ip' => $device->ip_address, 'rssi' => $device->wifi_rssi],
                'device_at' => now(),
                'received_at' => now(),
            ]);
        }

        return response()->json([
            'ok' => true,
            'device_id' => $device->device_id,
            'server_time' => now()->toIso8601String(),
            'config_version' => $device->latestConfiguration?->config_version ?? 1,
            'cloud_config_version' => $device->latestConfiguration?->config_version ?? 1,
            'automation_mode' => $device->automation_mode,
            'pending_commands' => $this->fetchAndMarkPendingCommands($device),
        ]);
    }

    public function pendingCommands(Request $request, string $device_id): JsonResponse
    {
        /** @var Device $device */
        $device = $request->attributes->get('device');
        $device->forceFill(['last_seen_at' => now()])->saveQuietly();

        return response()->json([
            'device_id' => $device->device_id,
            'server_time' => now()->toIso8601String(),
            'commands' => $this->fetchAndMarkPendingCommands($device),
        ]);
    }

    public function ackCommand(Request $request, string $command_id): JsonResponse
    {
        $command = Command::with('device')->where('command_id', $command_id)->first();

        if (! $command) {
            return response()->json(['message' => 'Command tidak ditemukan.'], 404);
        }

        // Authenticate device via X-Device-Token
        $token = $request->header('X-Device-Token') ?? $request->bearerToken();
        if (! $command->device || ! $command->device->verifyToken($token)) {
            return response()->json(['message' => 'Token perangkat tidak valid untuk ACK command ini.'], 401);
        }

        $validated = $request->validate([
            'status' => ['required', 'in:accepted,executing,completed,rejected,expired,failed'],
            'message' => ['nullable', 'string', 'max:255'],
            'fsm_state' => ['nullable', 'string', 'max:40'],
            'actuators' => ['nullable', 'array'],
        ]);

        $command->forceFill([
            'status' => $validated['status'],
            'ack_at' => now(),
            'ack_message' => $validated['message'] ?? null,
            'ack_payload' => $request->all(),
        ])->save();

        CommandAcknowledgement::create([
            'command_id' => $command->id,
            'device_id' => $command->device_id,
            'status' => $validated['status'],
            'message' => $validated['message'] ?? null,
            'fsm_state' => $validated['fsm_state'] ?? null,
            'payload' => $request->all(),
            'acknowledged_at' => now(),
        ]);

        if (! empty($validated['actuators']) || ! empty($validated['fsm_state'])) {
            $device = $command->device;
            if (! empty($validated['actuators'])) {
                $device->latest_actuators = array_merge($device->latest_actuators ?? [], $validated['actuators']);
            }
            if (! empty($validated['fsm_state'])) {
                $device->fsm_state = $validated['fsm_state'];
            }
            $device->last_seen_at = now();
            $device->save();
        }

        DeviceEvent::create([
            'event_id' => 'ack-' . $command->command_id . '-' . Str::random(4),
            'device_id' => $command->device_id,
            'event_type' => $validated['status'] === 'rejected' ? 'command.rejected' : 'command.acknowledged',
            'severity' => in_array($validated['status'], ['rejected', 'failed'], true) ? 'warning' : 'info',
            'message' => "Command {$command->command_id} ({$command->command_type}): {$validated['status']}" . ($validated['message'] ? " — {$validated['message']}" : ''),
            'payload' => ['command_id' => $command->command_id, 'status' => $validated['status'], 'payload' => $command->payload],
            'device_at' => now(),
            'received_at' => now(),
        ]);

        AuditService::log(
            null,
            'command.ack',
            'command',
            $command->command_id,
            null,
            ['status' => $validated['status'], 'message' => $validated['message'] ?? null],
            'device',
            $request,
            $command->device->device_id
        );

        return response()->json([
            'ok' => true,
            'command_id' => $command->command_id,
            'status' => $command->status,
        ]);
    }

    private function fetchAndMarkPendingCommands(Device $device): array
    {
        // Expire stale pending/dispatched commands first
        Command::where('device_id', $device->id)
            ->whereIn('status', ['pending', 'dispatched'])
            ->whereNotNull('expires_at')
            ->where('expires_at', '<', now())
            ->update(['status' => 'expired', 'ack_message' => 'Kedaluwarsa sebelum dieksekusi perangkat.']);

        $commands = Command::where('device_id', $device->id)
            ->where('status', 'pending')
            ->orderBy('id')
            ->limit(5)
            ->get();

        $out = [];
        foreach ($commands as $cmd) {
            $cmd->forceFill([
                'status' => 'dispatched',
                'dispatched_at' => now(),
            ])->save();

            $out[] = [
                'command_id' => $cmd->command_id,
                'command_type' => $cmd->command_type,
                'payload' => $cmd->payload,
                'expires_at' => $cmd->expires_at?->toIso8601String(),
                'mega_cmd' => $this->toMegaSerialString($cmd),
            ];
        }

        return $out;
    }

    private function toMegaSerialString(Command $cmd): string
    {
        $p = $cmd->payload ?? [];

        return match ($cmd->command_type) {
            'emergency_stop' => "CMD,{$cmd->command_id},ESTOP",
            'all_off' => "CMD,{$cmd->command_id},ALL_OFF",
            'relay_control' => sprintf(
                'CMD,%s,R%d%s,%d',
                $cmd->command_id,
                (int) ($p['relay'] ?? 0),
                ! empty($p['state']) ? 'ON' : 'OFF',
                (int) ($p['duration_sec'] ?? 0)
            ),
            'relay_pulse' => sprintf(
                'CMD,%s,R%dON,%d',
                $cmd->command_id,
                (int) ($p['relay'] ?? 0),
                (int) ($p['duration_sec'] ?? 10)
            ),
            'start_water_cycle' => sprintf('CMD,%s,CYCLE,%s', $cmd->command_id, strtoupper((string) ($p['step'] ?? 'PREPARE'))),
            default => "CMD,{$cmd->command_id},NOOP",
        };
    }

    private function normalizePayload(array $item): array
    {
        $readings = is_array($item['readings'] ?? null) ? $item['readings'] : [];

        $extract = function (string $nestedKey, array $flatKeys) use ($item, $readings): array {
            if (isset($readings[$nestedKey])) {
                $entry = $readings[$nestedKey];
                $val = is_array($entry) ? ($entry['value'] ?? null) : $entry;
                $q = is_array($entry) ? ($entry['quality'] ?? 'valid') : 'valid';
                if ($val === null || (is_numeric($val) && (float) $val <= -900)) {
                    return [null, 'disconnected'];
                }

                return [(float) $val, $q];
            }

            foreach ($flatKeys as $fk) {
                if (array_key_exists($fk, $item)) {
                    $val = $item[$fk];
                    if ($val === null || (is_numeric($val) && (float) $val <= -900)) {
                        return [null, 'disconnected'];
                    }

                    return [(float) $val, 'valid'];
                }
            }

            return [null, 'unavailable'];
        };

        [$ph, $qPh] = $extract('solution_ph', ['ph', 'solution_ph']);
        [$tds, $qTds] = $extract('solution_tds', ['tds', 'tds_ppm', 'solution_tds']);
        [$ec, $qEc] = $extract('solution_ec', ['ec', 'ec_us_cm', 'solution_ec']);
        [$waterTemp, $qWater] = $extract('water_temperature', ['waterTemp', 'water_temp', 'water_temp_c']);
        [$airTemp, $qAir] = $extract('air_temperature', ['airTemp', 'air_temp', 'air_temp_c']);
        [$humidity, $qHum] = $extract('air_humidity', ['humidity', 'humidity_pct', 'air_humidity']);
        [$light, $qLight] = $extract('light_intensity', ['light', 'light_lux', 'light_intensity']);

        // Normalize EC / TDS unit consistency (1 ppm @ 0.5 factor = 2 uS/cm)
        if ($ec === null && $tds !== null) {
            $ec = round($tds * 2.0, 2);
            $qEc = $qTds;
        } elseif ($ec !== null && isset($readings['solution_ec']['unit']) && strtolower((string) $readings['solution_ec']['unit']) === 'ms/cm') {
            $ec = round($ec * 1000.0, 2);
        }
        if ($tds === null && $ec !== null) {
            $tds = round($ec * 0.5, 2);
            $qTds = $qEc;
        }

        // Plausibility checks for pH (0..14)
        if ($ph !== null && ($ph < 0 || $ph > 14)) {
            $qPh = 'invalid';
        }

        // Normalize actuators (support both named object and 8-element boolean array from Mega/ESP)
        $actuators = [
            'pump_a' => false,
            'pump_b' => false,
            'pump_c' => false,
            'pump_d' => false,
            'dose_a' => false,
            'dose_b' => false,
            'tray_1_light' => false,
            'tray_2_light' => false,
        ];

        if (isset($item['actuators']) && is_array($item['actuators'])) {
            foreach ($actuators as $k => $v) {
                if (array_key_exists($k, $item['actuators'])) {
                    $actuators[$k] = (bool) $item['actuators'][$k];
                }
            }
        } elseif (isset($item['relays']) && is_array($item['relays'])) {
            foreach (SafetyInterlockService::RELAY_MAP as $idx => $name) {
                if (array_key_exists($idx - 1, $item['relays'])) {
                    $actuators[$name] = (bool) $item['relays'][$idx - 1];
                }
            }
        }

        return [
            'ph' => $ph !== null ? round($ph, 2) : null,
            'tds_ppm' => $tds !== null ? round($tds, 2) : null,
            'ec_us_cm' => $ec !== null ? round($ec, 2) : null,
            'water_temp_c' => $waterTemp !== null ? round($waterTemp, 2) : null,
            'air_temp_c' => $airTemp !== null ? round($airTemp, 2) : null,
            'humidity_pct' => $humidity !== null ? round($humidity, 2) : null,
            'light_lux' => $light !== null ? round($light, 2) : null,
            'actuators' => $actuators,
            'quality' => [
                'ph' => $qPh,
                'tds' => $qTds,
                'water_temp' => $qWater,
                'air_temp' => $qAir,
                'humidity' => $qHum,
                'light' => $qLight,
            ],
        ];
    }
}

