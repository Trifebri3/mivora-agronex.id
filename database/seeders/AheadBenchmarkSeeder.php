<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AheadBenchmarkSeeder extends Seeder
{
    public function run(): void
    {
        $candidates = [
            base_path('database/seeders/data/ahead_benchmark_payload.json'),
            'C:/AGRONEX/minigree/mivora-ai/research/outputs/db_seed_payload.json',
        ];
        $jsonPath = null;
        foreach ($candidates as $c) {
            if (file_exists($c)) {
                $jsonPath = $c;
                break;
            }
        }
        if (! $jsonPath) {
            $this->command?->warn('No AHEAD benchmark JSON payload found.');

            return;
        }

        $data = json_decode(file_get_contents($jsonPath), true);

        DB::transaction(function () use ($data) {
            foreach ($data['algorithms'] as $a) {
                DB::table('ahead_algorithm_registry')->updateOrInsert(
                    ['algorithm_code' => $a['code']],
                    [
                        'algorithm_name' => $a['name'],
                        'algorithm_version' => $a['algo'],
                        'algorithm_type' => $a['category'],
                        'description' => $a['desc'],
                        'configuration_json' => json_encode([
                            'keep_alive' => $a['keep_alive'],
                            'priority_queue' => $a['priority_queue'],
                            'delta' => $a['delta'],
                            'batching' => $a['batching'],
                            'coalescing' => $a['coalescing'],
                        ]),
                        'source_version' => 'v1.0',
                        'status' => $a['code'] === 'G6' ? 'active' : 'evaluated',
                        'updated_at' => now(),
                        'created_at' => now(),
                    ]
                );
            }

            $expMeta = $data['experiment'];
            $existingExp = DB::table('ahead_experiments')->where('experiment_code', $expMeta['experiment_code'])->first();
            if ($existingExp) {
                $oldRunIds = DB::table('ahead_experiment_runs')->where('experiment_id', $existingExp->id)->pluck('id');
                if ($oldRunIds->isNotEmpty()) {
                    DB::table('ahead_performance_summaries')->whereIn('run_id', $oldRunIds)->delete();
                    DB::table('ahead_communication_logs')->whereIn('run_id', $oldRunIds)->delete();
                    DB::table('ahead_experiment_runs')->whereIn('id', $oldRunIds)->delete();
                }
                $expId = $existingExp->id;
                DB::table('ahead_experiments')->where('id', $expId)->update([
                    'experiment_name' => $expMeta['experiment_name'],
                    'research_objective' => $expMeta['research_objective'],
                    'hypothesis' => $expMeta['hypothesis'],
                    'end_at' => now(),
                    'status' => 'completed',
                    'updated_at' => now(),
                ]);
            } else {
                $adminId = DB::table('users')->where('role', 'super_admin')->value('id');
                $expId = DB::table('ahead_experiments')->insertGetId([
                    'experiment_code' => $expMeta['experiment_code'],
                    'experiment_name' => $expMeta['experiment_name'],
                    'research_objective' => $expMeta['research_objective'],
                    'baseline_type' => $expMeta['baseline_type'],
                    'hypothesis' => $expMeta['hypothesis'],
                    'start_at' => now()->subMinutes(2),
                    'end_at' => now(),
                    'status' => 'completed',
                    'created_by' => $adminId,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $runMap = [];
            foreach ($data['summaries'] as $i => $s) {
                $runCode = sprintf('RUN-%s-%s-%02d', $s['group_code'], substr(str_replace('Scenario_', '', $s['network_profile']), 0, 8), $i + 1);
                $runId = DB::table('ahead_experiment_runs')->insertGetId([
                    'experiment_id' => $expId,
                    'run_code' => $runCode,
                    'device_id' => 'AGRONEX-MIVORA-A001',
                    'group_code' => $s['group_code'],
                    'firmware_version' => '2.3.0-esp8266-ahead',
                    'algorithm_version' => $s['algorithm_version'],
                    'network_profile' => $s['network_profile'],
                    'test_scenario' => $s['test_scenario'],
                    'sampling_interval' => 2000,
                    'started_at' => now()->subMinute(),
                    'completed_at' => now(),
                    'status' => 'completed',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $runMap[$s['network_profile'] . '|' . $s['group_code']] = $runId;

                DB::table('ahead_performance_summaries')->insert([
                    'run_id' => $runId,
                    'total_messages' => $s['total_messages'],
                    'successful_messages' => $s['successful_messages'],
                    'failed_messages' => $s['failed_messages'],
                    'average_latency_ms' => $s['average_latency_ms'],
                    'p50_latency_ms' => $s['p50_latency_ms'],
                    'p90_latency_ms' => $s['p90_latency_ms'],
                    'p95_latency_ms' => $s['p95_latency_ms'],
                    'p99_latency_ms' => $s['p99_latency_ms'],
                    'p0_p1_latency_ms' => $s['p0_p1_latency_ms'],
                    'throughput_msg_per_sec' => $s['throughput_msg_per_sec'],
                    'delivery_ratio' => $s['delivery_ratio'],
                    'average_payload_bytes' => $s['average_payload_bytes'],
                    'payload_reduction_percent' => $s['payload_reduction_percent'],
                    'average_queue_wait_ms' => $s['average_queue_wait_ms'],
                    'recovery_time_ms' => $s['recovery_time_ms'],
                    'extra_stats' => json_encode([
                        'mean_http_rtt_ms' => $s['mean_http_rtt_ms'],
                        'http_requests_sent' => $s['http_requests_sent'],
                        'coalesced_count' => $s['coalesced_count'],
                        'total_wire_bytes' => $s['total_wire_bytes'],
                    ]),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $logRows = [];
            foreach ($data['sample_logs'] as $l) {
                $rid = $runMap[$l['network_profile'] . '|' . $l['group_code']] ?? null;
                if (! $rid) {
                    continue;
                }
                $logRows[] = [
                    'run_id' => $rid,
                    'message_id' => $l['message_id'],
                    'device_id' => 'AGRONEX-MIVORA-A001',
                    'endpoint' => '/api/v1/devices/AGRONEX-MIVORA-A001/telemetry',
                    'method' => 'POST',
                    'priority_class' => $l['priority_class'],
                    'request_size_bytes' => (int) round($l['request_size_bytes']),
                    'response_size_bytes' => (int) $l['response_size_bytes'],
                    'latency_ms' => (float) $l['latency_ms'],
                    'backend_processing_ms' => (float) $l['backend_processing_ms'],
                    'request_timestamp' => now(),
                    'backend_received_timestamp' => now(),
                    'response_timestamp' => now(),
                    'http_status' => (int) $l['http_status'],
                    'connection_reused' => (bool) $l['connection_reused'],
                    'is_delta' => (bool) $l['is_delta'],
                    'batch_count' => (int) $l['batch_count'],
                    'result_status' => $l['result_status'],
                ];
            }
            foreach (array_chunk($logRows, 100) as $chunk) {
                DB::table('ahead_communication_logs')->insert($chunk);
            }

            if (! DB::table('ahead_configs')->where('scope', 'global')->exists()) {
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
                    'apades_weights' => json_encode(['w1' => 0.45, 'w2' => 0.20, 'w3' => 0.20, 'w4' => 0.15, 'max_batch_size' => 5, 'max_batch_wait_ms' => 4000, 'full_snapshot_every' => 10]),
                    'config_version' => 1,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            // Keep operational tables 100% clean from benchmark test traffic
            DB::table('telemetry_readings')->where('event_id', 'like', 'bench-%')->delete();
            DB::table('api_request_logs')->where('endpoint', 'like', '%AGRONEX-MIVORA-A001/telemetry')->delete();
            if (\Illuminate\Support\Facades\Schema::hasTable('ai_recommendations')) {
                DB::table('ai_recommendations')->where('created_at', '>=', now()->subMinutes(20))->delete();
            }
            DB::table('devices')->where('device_id', 'AGRONEX-MIVORA-A001')->update([
                'connectivity_status' => 'offline',
                'last_seen_at' => null,
                'latest_readings' => null,
                'latest_actuators' => null,
                'sensor_health' => null,
            ]);
        });
    }
}
