<?php

namespace App\Modules\Ahead\Controllers;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ResearchController extends Controller
{
    public function listExperiments(): JsonResponse
    {
        $experiments = DB::table('ahead_experiments')->orderByDesc('id')->get();
        $algorithms = DB::table('ahead_algorithm_registry')->orderBy('algorithm_code')->get()->map(function ($a) {
            $a->configuration_json = json_decode((string) $a->configuration_json, true);

            return $a;
        });

        return response()->json([
            'experiments' => $experiments,
            'algorithms' => $algorithms,
        ]);
    }

    public function storeExperiment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'experiment_name' => ['required', 'string', 'max:180'],
            'research_objective' => ['nullable', 'string'],
            'baseline_type' => ['nullable', 'string', 'max:64'],
            'hypothesis' => ['nullable', 'string'],
        ]);

        $code = 'EXP-AHEAD-' . now()->format('Ymd') . '-' . strtoupper(Str::random(4));
        $id = DB::table('ahead_experiments')->insertGetId([
            'experiment_code' => $code,
            'experiment_name' => $validated['experiment_name'],
            'research_objective' => $validated['research_objective'] ?? null,
            'baseline_type' => $validated['baseline_type'] ?? 'G0_EXISTING_HTTP',
            'hypothesis' => $validated['hypothesis'] ?? null,
            'start_at' => now(),
            'status' => 'active',
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['experiment' => DB::table('ahead_experiments')->find($id)], 201);
    }

    public function showExperiment(int $id): JsonResponse
    {
        $exp = DB::table('ahead_experiments')->find($id);
        if (! $exp) {
            abort(404);
        }
        $runs = DB::table('ahead_experiment_runs')
            ->leftJoin('ahead_performance_summaries', 'ahead_performance_summaries.run_id', '=', 'ahead_experiment_runs.id')
            ->where('ahead_experiment_runs.experiment_id', $id)
            ->select('ahead_experiment_runs.*', 'ahead_performance_summaries.average_latency_ms', 'ahead_performance_summaries.p50_latency_ms', 'ahead_performance_summaries.p95_latency_ms', 'ahead_performance_summaries.p99_latency_ms', 'ahead_performance_summaries.throughput_msg_per_sec', 'ahead_performance_summaries.delivery_ratio', 'ahead_performance_summaries.average_payload_bytes', 'ahead_performance_summaries.payload_reduction_percent', 'ahead_performance_summaries.recovery_time_ms', 'ahead_performance_summaries.p0_p1_latency_ms')
            ->orderBy('ahead_experiment_runs.group_code')
            ->get();

        return response()->json(['experiment' => $exp, 'runs' => $runs]);
    }

    public function storeRun(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'experiment_id' => ['required', 'integer', 'exists:ahead_experiments,id'],
            'device_id' => ['required', 'string', 'max:64'],
            'group_code' => ['required', 'string', 'max:16'],
            'firmware_version' => ['nullable', 'string', 'max:48'],
            'algorithm_version' => ['required', 'string', 'max:48'],
            'network_profile' => ['required', 'string', 'max:64'],
            'test_scenario' => ['required', 'string', 'max:96'],
            'sampling_interval' => ['nullable', 'integer', 'min:100', 'max:60000'],
        ]);

        $code = 'RUN-' . $validated['group_code'] . '-' . now()->format('His') . '-' . strtoupper(Str::random(3));
        $id = DB::table('ahead_experiment_runs')->insertGetId([
            'experiment_id' => $validated['experiment_id'],
            'run_code' => $code,
            'device_id' => $validated['device_id'],
            'group_code' => $validated['group_code'],
            'firmware_version' => $validated['firmware_version'] ?? '2.3.0-ahead',
            'algorithm_version' => $validated['algorithm_version'],
            'network_profile' => $validated['network_profile'],
            'test_scenario' => $validated['test_scenario'],
            'sampling_interval' => $validated['sampling_interval'] ?? 2000,
            'started_at' => now(),
            'status' => 'running',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['run' => DB::table('ahead_experiment_runs')->find($id)], 201);
    }

    public function showRun(int $id): JsonResponse
    {
        $run = DB::table('ahead_experiment_runs')->find($id);
        if (! $run) {
            abort(404);
        }

        return response()->json([
            'run' => $run,
            'summary' => DB::table('ahead_performance_summaries')->where('run_id', $id)->first(),
            'recent_logs' => DB::table('ahead_communication_logs')->where('run_id', $id)->orderByDesc('id')->limit(30)->get(),
        ]);
    }

    public function ingestCommunicationLogs(Request $request): JsonResponse
    {
        $items = $request->input('logs', [$request->all()]);
        $inserted = 0;
        foreach ($items as $item) {
            if (empty($item['run_id'])) {
                continue;
            }
            DB::table('ahead_communication_logs')->insert([
                'run_id' => (int) $item['run_id'],
                'message_id' => (string) ($item['message_id'] ?? ('MSG-' . Str::random(8))),
                'device_id' => (string) ($item['device_id'] ?? 'AGRONEX-MIVORA-A001'),
                'endpoint' => (string) ($item['endpoint'] ?? '/api/v1/devices/AGRONEX-MIVORA-A001/telemetry'),
                'method' => (string) ($item['method'] ?? 'POST'),
                'priority_class' => (string) ($item['priority_class'] ?? 'P3'),
                'request_size_bytes' => (int) ($item['request_size_bytes'] ?? 0),
                'response_size_bytes' => (int) ($item['response_size_bytes'] ?? 0),
                'latency_ms' => (float) ($item['latency_ms'] ?? 0),
                'backend_processing_ms' => isset($item['backend_processing_ms']) ? (float) $item['backend_processing_ms'] : null,
                'request_timestamp' => now(),
                'backend_received_timestamp' => now(),
                'response_timestamp' => now(),
                'http_status' => (int) ($item['http_status'] ?? 200),
                'connection_reused' => (bool) ($item['connection_reused'] ?? false),
                'is_delta' => (bool) ($item['is_delta'] ?? false),
                'batch_count' => (int) ($item['batch_count'] ?? 1),
                'result_status' => (string) ($item['result_status'] ?? 'success'),
            ]);
            $inserted++;
        }

        return response()->json(['ok' => true, 'inserted' => $inserted], 201);
    }

    public function ingestNetworkMetrics(Request $request): JsonResponse
    {
        $v = $request->validate([
            'run_id' => ['required', 'integer', 'exists:ahead_experiment_runs,id'],
            'wifi_rssi' => ['nullable', 'integer'],
            'rtt_ms' => ['nullable', 'numeric'],
            'timeout_count' => ['nullable', 'integer'],
            'reconnect_count' => ['nullable', 'integer'],
            'connection_status' => ['nullable', 'string', 'max:32'],
            'estimated_bandwidth' => ['nullable', 'numeric'],
        ]);

        DB::table('ahead_network_metrics')->insert(array_merge($v, ['timestamp' => now()]));

        return response()->json(['ok' => true], 201);
    }

    public function ingestAlgorithmLogs(Request $request): JsonResponse
    {
        $v = $request->validate([
            'run_id' => ['required', 'integer', 'exists:ahead_experiment_runs,id'],
            'algorithm_id' => ['nullable', 'integer'],
            'message_id' => ['required', 'string', 'max:96'],
            'priority_class' => ['required', 'string', 'max:8'],
            'scheduling_score' => ['required', 'numeric'],
            'selected_action' => ['required', 'string', 'max:48'],
            'execution_duration_ms' => ['required', 'numeric'],
            'result' => ['nullable', 'string', 'max:32'],
        ]);

        DB::table('ahead_algorithm_execution_logs')->insert(array_merge($v, ['timestamp' => now()]));

        return response()->json(['ok' => true], 201);
    }

    public function performance(): JsonResponse
    {
        $runs = DB::table('ahead_experiment_runs')
            ->join('ahead_performance_summaries', 'ahead_performance_summaries.run_id', '=', 'ahead_experiment_runs.id')
            ->select(
                'ahead_experiment_runs.id as run_id',
                'ahead_experiment_runs.run_code',
                'ahead_experiment_runs.group_code',
                'ahead_experiment_runs.algorithm_version',
                'ahead_experiment_runs.network_profile',
                'ahead_experiment_runs.test_scenario',
                'ahead_experiment_runs.device_id',
                'ahead_performance_summaries.*'
            )
            ->orderBy('ahead_experiment_runs.network_profile')
            ->orderBy('ahead_experiment_runs.group_code')
            ->get()
            ->map(function ($r) {
                $r->extra_stats = json_decode((string) $r->extra_stats, true);

                return $r;
            });

        $algorithms = DB::table('ahead_algorithm_registry')->orderBy('algorithm_code')->get()->map(function ($a) {
            $a->configuration_json = json_decode((string) $a->configuration_json, true);

            return $a;
        });

        $experiments = DB::table('ahead_experiments')->orderByDesc('id')->get();

        $totalMsgs = (int) $runs->sum('total_messages');
        $g0 = $runs->where('group_code', 'G0')->where('network_profile', 'Scenario_A_Normal')->first();
        $g6 = $runs->where('group_code', 'G6')->where('network_profile', 'Scenario_A_Normal')->first();

        return response()->json([
            'overview' => [
                'total_experiments' => $experiments->count(),
                'total_runs' => $runs->count(),
                'total_messages_measured' => $totalMsgs,
                'baseline_avg_latency_ms' => $g0->average_latency_ms ?? null,
                'apades_avg_latency_ms' => $g6->average_latency_ms ?? null,
                'apades_p95_latency_ms' => $g6->p95_latency_ms ?? null,
                'apades_p99_latency_ms' => $g6->p99_latency_ms ?? null,
                'apades_throughput' => $g6->throughput_msg_per_sec ?? null,
                'apades_delivery_ratio' => $g6->delivery_ratio ?? null,
                'apades_payload_reduction_pct' => $g6->payload_reduction_percent ?? null,
                'apades_p0_p1_latency_ms' => $g6->p0_p1_latency_ms ?? null,
            ],
            'experiments' => $experiments,
            'algorithms' => $algorithms,
            'runs' => $runs,
        ]);
    }

    public function comparison(Request $request): JsonResponse
    {
        $scenario = $request->query('scenario', 'Scenario_A_Normal');

        $rows = DB::table('ahead_experiment_runs')
            ->join('ahead_performance_summaries', 'ahead_performance_summaries.run_id', '=', 'ahead_experiment_runs.id')
            ->when($scenario !== 'ALL', fn ($q) => $q->where('ahead_experiment_runs.network_profile', $scenario))
            ->select(
                'ahead_experiment_runs.group_code',
                'ahead_experiment_runs.algorithm_version',
                'ahead_experiment_runs.network_profile',
                'ahead_experiment_runs.test_scenario',
                'ahead_performance_summaries.total_messages',
                'ahead_performance_summaries.average_latency_ms',
                'ahead_performance_summaries.p50_latency_ms',
                'ahead_performance_summaries.p90_latency_ms',
                'ahead_performance_summaries.p95_latency_ms',
                'ahead_performance_summaries.p99_latency_ms',
                'ahead_performance_summaries.p0_p1_latency_ms',
                'ahead_performance_summaries.throughput_msg_per_sec',
                'ahead_performance_summaries.delivery_ratio',
                'ahead_performance_summaries.average_payload_bytes',
                'ahead_performance_summaries.payload_reduction_percent',
                'ahead_performance_summaries.average_queue_wait_ms',
                'ahead_performance_summaries.recovery_time_ms',
                'ahead_performance_summaries.extra_stats'
            )
            ->orderBy('ahead_experiment_runs.group_code')
            ->get();

        return response()->json([
            'scenario' => $scenario,
            'comparison' => $rows,
        ]);
    }

    public function exportDataset(Request $request): StreamedResponse
    {
        $format = $request->query('format', 'csv');
        $rows = DB::table('ahead_experiment_runs')
            ->join('ahead_performance_summaries', 'ahead_performance_summaries.run_id', '=', 'ahead_experiment_runs.id')
            ->select('ahead_experiment_runs.run_code', 'ahead_experiment_runs.group_code', 'ahead_experiment_runs.algorithm_version', 'ahead_experiment_runs.network_profile', 'ahead_experiment_runs.test_scenario', 'ahead_performance_summaries.*')
            ->orderBy('ahead_experiment_runs.network_profile')
            ->orderBy('ahead_experiment_runs.group_code')
            ->get();

        AuditService::log($request->user(), 'ahead.dataset_exported', 'ahead_research', 'performance_summaries', null, [
            'format' => $format,
            'row_count' => $rows->count(),
        ], 'api', $request);

        if ($format === 'json') {
            return response()->streamDownload(function () use ($rows) {
                echo json_encode(['exported_at' => now()->toIso8601String(), 'runs' => $rows], JSON_PRETTY_PRINT);
            }, 'agronex-ahead-research-dataset.json', ['Content-Type' => 'application/json']);
        }

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'run_code', 'group_code', 'algorithm_version', 'network_profile', 'test_scenario',
                'total_messages', 'successful_messages', 'failed_messages',
                'average_latency_ms', 'p50_latency_ms', 'p90_latency_ms', 'p95_latency_ms', 'p99_latency_ms',
                'p0_p1_latency_ms', 'throughput_msg_per_sec', 'delivery_ratio',
                'average_payload_bytes', 'payload_reduction_percent', 'average_queue_wait_ms', 'recovery_time_ms',
            ]);
            foreach ($rows as $r) {
                fputcsv($out, [
                    $r->run_code, $r->group_code, $r->algorithm_version, $r->network_profile, $r->test_scenario,
                    $r->total_messages, $r->successful_messages, $r->failed_messages,
                    $r->average_latency_ms, $r->p50_latency_ms, $r->p90_latency_ms, $r->p95_latency_ms, $r->p99_latency_ms,
                    $r->p0_p1_latency_ms, $r->throughput_msg_per_sec, $r->delivery_ratio,
                    $r->average_payload_bytes, $r->payload_reduction_percent, $r->average_queue_wait_ms, $r->recovery_time_ms,
                ]);
            }
            fclose($out);
        }, 'agronex-ahead-research-dataset.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
