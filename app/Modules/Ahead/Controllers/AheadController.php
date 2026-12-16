<?php

namespace App\Modules\Ahead\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AheadController extends Controller
{
    public function getConfig(): JsonResponse
    {
        $cfg = $this->ensureGlobalConfig();

        return response()->json([
            'config' => $cfg,
            'safety_invariant' => 'Arduino Mega 2560 remains final physical safety authority; AHEAD cannot bypass hardware interlocks.',
        ]);
    }

    public function updateConfig(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ahead_enabled' => ['sometimes', 'boolean'],
            'shadow_mode' => ['sometimes', 'boolean'],
            'priority_queue_enabled' => ['sometimes', 'boolean'],
            'delta_encoding_enabled' => ['sometimes', 'boolean'],
            'adaptive_batching_enabled' => ['sometimes', 'boolean'],
            'event_coalescing_enabled' => ['sometimes', 'boolean'],
            'keep_alive_enabled' => ['sometimes', 'boolean'],
            'sse_enabled' => ['sometimes', 'boolean'],
            'active_algorithm_version' => ['sometimes', 'string', 'max:32'],
            'apades_weights' => ['sometimes', 'array'],
        ]);

        $current = $this->ensureGlobalConfig();
        $nextVer = ((int) $current->config_version) + 1;

        $update = array_merge($validated, [
            'config_version' => $nextVer,
            'updated_by' => $request->user()->id,
            'updated_at' => now(),
        ]);
        if (isset($update['apades_weights'])) {
            $update['apades_weights'] = json_encode($update['apades_weights']);
        }

        DB::table('ahead_configs')->where('id', $current->id)->update($update);
        $updated = $this->ensureGlobalConfig();

        AuditService::log($request->user(), 'ahead.config_updated', 'ahead_config', 'global', (array) $current, (array) $updated, 'api', $request);

        return response()->json([
            'message' => "Konfigurasi AHEAD v{$nextVer} berhasil disimpan.",
            'config' => $updated,
        ]);
    }

    public function enable(Request $request): JsonResponse
    {
        $current = $this->ensureGlobalConfig();
        DB::table('ahead_configs')->where('id', $current->id)->update([
            'ahead_enabled' => true,
            'shadow_mode' => false,
            'config_version' => ((int) $current->config_version) + 1,
            'updated_by' => $request->user()->id,
            'updated_at' => now(),
        ]);
        AuditService::log($request->user(), 'ahead.enabled', 'ahead_config', 'global', null, ['ahead_enabled' => true], 'api', $request);

        return response()->json(['message' => 'AHEAD Optimization Layer diaktifkan.', 'config' => $this->ensureGlobalConfig()]);
    }

    public function disable(Request $request): JsonResponse
    {
        $current = $this->ensureGlobalConfig();
        DB::table('ahead_configs')->where('id', $current->id)->update([
            'ahead_enabled' => false,
            'config_version' => ((int) $current->config_version) + 1,
            'updated_by' => $request->user()->id,
            'updated_at' => now(),
        ]);
        AuditService::log($request->user(), 'ahead.disabled_rollback', 'ahead_config', 'global', null, ['ahead_enabled' => false], 'api', $request);

        return response()->json(['message' => 'AHEAD dinonaktifkan — rollback aman ke jalur HTTP existing.', 'config' => $this->ensureGlobalConfig()]);
    }

    public function status(): JsonResponse
    {
        $cfg = $this->ensureGlobalConfig();

        return response()->json([
            'ahead_enabled' => (bool) $cfg->ahead_enabled,
            'shadow_mode' => (bool) $cfg->shadow_mode,
            'active_algorithm_version' => $cfg->active_algorithm_version,
            'config_version' => (int) $cfg->config_version,
            'experiments_count' => DB::table('ahead_experiments')->count(),
            'runs_count' => DB::table('ahead_experiment_runs')->count(),
            'logged_messages' => DB::table('ahead_communication_logs')->count(),
            'algorithms_registered' => DB::table('ahead_algorithm_registry')->count(),
        ]);
    }

    public function metrics(): JsonResponse
    {
        $summaries = DB::table('ahead_performance_summaries')
            ->join('ahead_experiment_runs', 'ahead_experiment_runs.id', '=', 'ahead_performance_summaries.run_id')
            ->select(
                'ahead_experiment_runs.run_code',
                'ahead_experiment_runs.group_code',
                'ahead_experiment_runs.algorithm_version',
                'ahead_experiment_runs.network_profile',
                'ahead_performance_summaries.*'
            )
            ->orderBy('ahead_experiment_runs.group_code')
            ->get();

        return response()->json([
            'summaries' => $summaries,
            'totals' => [
                'messages' => (int) $summaries->sum('total_messages'),
                'runs' => $summaries->count(),
            ],
        ]);
    }

    /**
     * Section 7.2: Server-Sent Events (SSE) real-time stream (server -> dashboard).
     * Emits up to 12 lightweight live snapshots (~1.5s interval) for instant dashboard reactivity.
     */
    public function streamDevice(Request $request, string $device_id): StreamedResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        if (! $request->user()->canAccessDevice($device)) {
            abort(403);
        }

        return response()->stream(function () use ($device) {
            for ($i = 0; $i < 12; $i++) {
                if (connection_aborted()) {
                    break;
                }
                $device->refresh();
                $payload = json_encode([
                    'device_id' => $device->device_id,
                    'computed_status' => $device->computed_status,
                    'fsm_state' => $device->fsm_state,
                    'automation_mode' => $device->automation_mode,
                    'last_seen_at' => $device->last_seen_at?->toIso8601String(),
                    'latest_readings' => $device->latest_readings,
                    'latest_actuators' => $device->latest_actuators,
                    'server_time' => now()->toIso8601String(),
                ]);
                echo "event: telemetry\n";
                echo "data: {$payload}\n\n";
                if (ob_get_level() > 0) {
                    ob_flush();
                }
                flush();
                if ($i < 11) {
                    usleep(1500000);
                }
            }
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    private function ensureGlobalConfig(): object
    {
        $row = DB::table('ahead_configs')->where('scope', 'global')->first();
        if (! $row) {
            DB::table('ahead_configs')->insert([
                'scope' => 'global',
                'ahead_enabled' => true,
                'shadow_mode' => false,
                'priority_queue_enabled' => true,
                'delta_encoding_enabled' => true,
                'adaptive_batching_enabled' => true,
                'event_coalescing_enabled' => true,
                'keep_alive_enabled' => true,
                'sse_enabled' => true,
                'active_algorithm_version' => 'APADES-1.0',
                'apades_weights' => json_encode([
                    'w1' => 0.45,
                    'w2' => 0.20,
                    'w3' => 0.20,
                    'w4' => 0.15,
                    'max_batch_size' => 5,
                    'max_batch_wait_ms' => 4000,
                    'full_snapshot_every' => 10,
                ]),
                'config_version' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $row = DB::table('ahead_configs')->where('scope', 'global')->first();
        }
        $row->apades_weights = is_string($row->apades_weights) ? json_decode($row->apades_weights, true) : $row->apades_weights;

        return $row;
    }
}
