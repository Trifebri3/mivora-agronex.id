<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiRecommendation;
use App\Models\Device;
use App\Models\ModelRegistry;
use App\Services\AiEngineClient;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AiLabController extends Controller
{
    public function __construct(
        private readonly AiEngineClient $aiClient
    ) {}

    /**
     * Section 10.1: Super Admin AI Overview & Full Registry State
     */
    public function overview(): JsonResponse
    {
        $health = $this->aiClient->health();

        $projectDir = (string) config('services.ai_engine.project_dir');
        $regPath = $projectDir . DIRECTORY_SEPARATOR . 'models' . DIRECTORY_SEPARATOR . 'registry.json';
        $jobsPath = $projectDir . DIRECTORY_SEPARATOR . 'experiments' . DIRECTORY_SEPARATOR . 'training_jobs.json';
        $pyRegistry = file_exists($regPath)
            ? (json_decode((string) file_get_contents($regPath), true) ?: ['active' => [], 'models' => []])
            : ['active' => [], 'models' => []];
        $pyJobs = file_exists($jobsPath)
            ? (json_decode((string) file_get_contents($jobsPath), true) ?: [])
            : [];

        $datasets = [];
        $patterns = [
            $projectDir . DIRECTORY_SEPARATOR . 'datasets' . DIRECTORY_SEPARATOR . 'synthetic' . DIRECTORY_SEPARATOR . '*' . DIRECTORY_SEPARATOR . 'metadata.json',
            $projectDir . DIRECTORY_SEPARATOR . 'datasets' . DIRECTORY_SEPARATOR . 'real' . DIRECTORY_SEPARATOR . '*' . DIRECTORY_SEPARATOR . 'metadata.json',
        ];
        foreach ($patterns as $pattern) {
            foreach (glob($pattern) ?: [] as $metaFile) {
                $parsed = json_decode((string) file_get_contents($metaFile), true);
                if (is_array($parsed)) {
                    $datasets[] = $parsed;
                }
            }
        }

        $modelsById = [];
        foreach ($pyRegistry['models'] ?? [] as $m) {
            $modelsById[$m['model_id']] = $m;
        }
        $activeMeta = [];
        foreach ($pyRegistry['active'] ?? [] as $task => $mid) {
            if (isset($modelsById[$mid])) {
                $activeMeta[$task] = $modelsById[$mid];
            }
        }

        $decisionLogs = DB::table('ai_decision_logs')
            ->leftJoin('devices', 'devices.id', '=', 'ai_decision_logs.device_id')
            ->select('ai_decision_logs.*', 'devices.device_id as device_code', 'devices.name as device_name')
            ->orderByDesc('ai_decision_logs.id')
            ->limit(30)
            ->get()
            ->map(function ($row) {
                $row->input_sensor = json_decode((string) $row->input_sensor, true);
                $row->analysis_output = json_decode((string) $row->analysis_output, true);

                return $row;
            });

        $devices = Device::orderBy('id')->get(['id', 'device_id', 'unit_code', 'name', 'automation_mode', 'connectivity_status', 'last_seen_at']);

        return response()->json([
            'ai_engine' => $health,
            'local_ai_status' => 'active_atmega2560_interlocks',
            'llm_provider_status' => $health['llm_provider'] ?? 'local_rag',
            'python_models' => $pyRegistry['models'] ?? [],
            'active_python_models' => $pyRegistry['active'] ?? [],
            'active_python_models_meta' => $activeMeta,
            'training_jobs' => $pyJobs,
            'datasets' => $datasets,
            'devices' => $devices,
            'decision_logs' => $decisionLogs,
            'counts' => [
                'datasets' => count($datasets),
                'dataset_records' => array_sum(array_column($datasets, 'num_records')),
                'training_jobs' => count($pyJobs),
                'python_models' => count($pyRegistry['models'] ?? []),
                'laravel_models' => ModelRegistry::count(),
                'recommendations' => AiRecommendation::count(),
                'decision_logs' => DB::table('ai_decision_logs')->count(),
            ],
            'decision_priority' => [
                '1. Emergency & Safety Rules',
                '2. Controller Interlocks (ATmega2560 Final Authority)',
                '3. Validated Local Rules',
                '4. Approved AI Decision',
                '5. Operator Command',
                '6. LLM Suggestion (Advisory Only)',
            ],
        ]);
    }

    /**
     * Super Admin: Preview dataset rows & schema before training
     */
    public function previewDataset(Request $request, string $version): JsonResponse
    {
        $limit = max(5, min(50, (int) $request->query('limit', 20)));
        $res = $this->aiClient->get(
            "/ai/v1/datasets/{$version}/preview?limit={$limit}",
            'preview_dataset',
            ['version' => $version, 'limit' => $limit]
        );

        if (! $res['ok']) {
            return response()->json(['message' => $res['message'] ?? 'Dataset tidak ditemukan.'], $res['status'] ?? 404);
        }

        return response()->json($res['data']);
    }

    /**
     * Trigger Live 7-Algorithm Analysis on an actual registered Device (uses real Python ML models!)
     */
    public function analyzeDevice(Request $request, string $device_id): JsonResponse
    {
        $device = Device::with(['trays.activeCultivation.cropProfile'])->where('device_id', $device_id)->firstOrFail();
        if (! $request->user()->canAccessDevice($device)) {
            abort(403);
        }

        $activeCult = $device->trays->first()?->activeCultivation;
        $readings = $device->latest_readings ?? [];

        $payload = [
            'device_id' => $device->device_id,
            'cultivation_id' => $activeCult?->cultivation_code,
            'tray_id' => $device->trays->first()?->tray_code,
            'crop_type' => $activeCult?->cropProfile?->crop ?? 'radish',
            'growth_day' => $activeCult?->growth_day ?? 5,
            'ph' => $readings['solution_ph']['value'] ?? null,
            'tds_ppm' => $readings['solution_tds']['value'] ?? null,
            'ec' => isset($readings['solution_ec']['value']) ? round(((float) $readings['solution_ec']['value']) / 1000.0, 3) : null,
            'water_temperature' => $readings['water_temperature']['value'] ?? null,
            'air_temperature' => $readings['air_temperature']['value'] ?? null,
            'humidity' => $readings['air_humidity']['value'] ?? null,
            'light_intensity' => $readings['light_intensity']['value'] ?? null,
            'automation_mode' => $device->automation_mode,
        ];

        // Allow Super Admin to optionally test specific candidate models on live device telemetry
        if ($request->user()->isSuperAdmin()) {
            foreach (['classifier_model_id', 'regressor_model_id', 'anomaly_model_id'] as $opt) {
                if ($request->filled($opt)) {
                    $payload[$opt] = (string) $request->input($opt);
                }
            }
        }

        $res = $this->aiClient->post('/ai/v1/analyze', $payload, 'analyze', $payload);
        $analysis = $res['ok'] ? $res['data'] : $this->aiClient->localFallbackAnalyze($payload);
        $source = $res['ok'] ? $res['source'] : 'local_rule_fallback';

        $code = 'DEC-' . now()->format('YmdHis') . '-' . strtoupper(Str::random(4));
        DB::table('ai_decision_logs')->insert([
            'decision_code' => $code,
            'device_id' => $device->id,
            'cultivation_id' => $activeCult?->id,
            'automation_mode' => $device->automation_mode,
            'anomaly_status' => $analysis['anomaly']['status'] ?? 'NORMAL',
            'condition_class' => $analysis['condition']['condition_class'] ?? 'OPTIMAL',
            'harvest_status' => $analysis['harvest_readiness']['harvest_status'] ?? null,
            'model_version' => $analysis['condition']['model_version'] ?? 'local-rule-v1',
            'confidence' => $analysis['condition']['confidence'] ?? 0.85,
            'execution_policy' => $analysis['decision']['execution_policy'] ?? 'operator_approval_required',
            'safety_hold' => (bool) ($analysis['decision']['safety_hold'] ?? false),
            'input_sensor' => json_encode($payload),
            'analysis_output' => json_encode($analysis),
            'approval_status' => 'advisory',
            'actor_id' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json([
            'decision_code' => $code,
            'engine_source' => $source,
            'analysis' => $analysis,
        ]);
    }

    /**
     * Super Admin: Interactive Model Runner / What-If Simulator (test Production OR Candidate models directly!)
     */
    public function runInferenceSandbox(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'crop_type' => ['required', 'string', 'max:60'],
            'growth_day' => ['required', 'integer', 'min:1', 'max:30'],
            'ph' => ['nullable', 'numeric', 'min:0', 'max:14'],
            'ec' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'water_temperature' => ['nullable', 'numeric', 'min:0', 'max:50'],
            'air_temperature' => ['nullable', 'numeric', 'min:0', 'max:60'],
            'humidity' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'light_intensity' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'photoperiod_hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'automation_mode' => ['nullable', 'in:manual,semi_automatic,automatic'],
            'classifier_model_id' => ['nullable', 'string', 'max:64'],
            'regressor_model_id' => ['nullable', 'string', 'max:64'],
            'anomaly_model_id' => ['nullable', 'string', 'max:64'],
        ]);

        $payload = array_merge([
            'device_id' => 'SANDBOX-SIMULATOR',
            'automation_mode' => 'semi_automatic',
            'photoperiod_hours' => 14.0,
            'circulation_runtime' => 20.0,
        ], $validated);

        $res = $this->aiClient->post('/ai/v1/analyze', $payload, 'analyze', $payload);
        $analysis = $res['ok'] ? $res['data'] : $this->aiClient->localFallbackAnalyze($payload);
        $source = $res['ok'] ? $res['source'] : 'local_rule_fallback';

        return response()->json([
            'mode' => 'sandbox_inference',
            'engine_source' => $source,
            'input' => $payload,
            'analysis' => $analysis,
        ]);
    }

    /**
     * Super Admin: Generate Controlled Synthetic Dataset via Python AI Engine
     */
    public function generateSyntheticDataset(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'version' => ['required', 'string', 'max:24', 'regex:/^[a-zA-Z0-9._-]+$/'],
            'num_cycles' => ['required', 'integer', 'min:8', 'max:200'],
            'samples_per_day' => ['required', 'integer', 'min:1', 'max:12'],
            'seed' => ['sometimes', 'integer', 'min:1', 'max:99999'],
        ]);

        $res = $this->aiClient->post('/ai/v1/datasets/generate', $validated, 'generate_dataset', $validated, 90);
        if (! $res['ok']) {
            return response()->json(['message' => $res['message']], $res['status'] ?? 503);
        }

        $ds = $res['data']['dataset'] ?? [];
        DB::table('ai_datasets')->updateOrInsert(
            ['dataset_code' => $ds['dataset_id'] ?? ('DS-SYN-' . strtoupper($validated['version']))],
            [
                'name' => $ds['filename'] ?? "mivora_cultivation_dataset_{$validated['version']}.csv",
                'version' => $validated['version'],
                'data_origin' => 'SYNTHETIC_SIMULATION',
                'is_synthetic' => true,
                'training_permitted' => true,
                'num_records' => $ds['num_records'] ?? 0,
                'labeling_method' => $ds['labeling_method'] ?? 'Deterministic agronomic rules',
                'validation_status' => 'validated',
                'metadata' => json_encode($ds),
                'created_by' => $request->user()->id,
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );

        AuditService::log($request->user(), 'ai.synthetic_dataset_generated', 'ai_dataset', $ds['dataset_id'] ?? $validated['version'], null, $ds, 'api', $request);

        return response()->json(array_merge($res['data'], ['engine_source' => $res['source']]), 201);
    }

    /**
     * Super Admin: Trigger ML Training Job (Candidate Only — NEVER auto-deploys!)
     */
    public function startTrainingJob(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'algorithm' => ['required', 'in:random_forest,gradient_boosting,extra_trees'],
            'dataset_version' => ['required', 'string', 'max:32'],
            'n_estimators' => ['sometimes', 'integer', 'min:10', 'max:300'],
            'max_depth' => ['sometimes', 'integer', 'min:3', 'max:25'],
            'test_ratio' => ['sometimes', 'numeric', 'min:0.15', 'max:0.40'],
            'experiment_name' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $res = $this->aiClient->post('/ai/v1/training/jobs', $validated, 'train', $validated, 120);
        if (! $res['ok']) {
            return response()->json(['message' => $res['message']], $res['status'] ?? 503);
        }

        $job = $res['data']['job'] ?? [];
        DB::table('ai_training_jobs')->insert([
            'job_code' => $job['job_id'] ?? ('JOB-' . now()->format('YmdHis')),
            'algorithm' => $validated['algorithm'],
            'dataset_version' => $validated['dataset_version'],
            'is_synthetic_dataset' => (bool) ($job['is_synthetic_dataset'] ?? true),
            'status' => $job['status'] ?? 'completed',
            'hyperparameters' => json_encode($validated),
            'candidate_models' => json_encode($job['candidate_models'] ?? []),
            'triggered_by' => $request->user()->id,
            'completed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Also mirror candidate summaries into Laravel model_registries table for unified TA Data Reporting
        foreach ($job['candidate_models'] ?? [] as $cm) {
            ModelRegistry::updateOrCreate(
                ['model_code' => $cm['model_id']],
                [
                    'name' => $cm['name'] ?? $cm['model_id'],
                    'version' => $cm['version'] ?? '1.0',
                    'task' => $cm['task'] ?? 'condition_classification',
                    'model_type' => $cm['algorithm'] ?? $validated['algorithm'],
                    'algorithm' => $cm['algorithm'] ?? $validated['algorithm'],
                    'dataset_version' => $cm['dataset_version'] ?? $validated['dataset_version'],
                    'feature_schema' => $cm['features'] ?? [],
                    'training_date' => now(),
                    'evaluated_at' => now(),
                    'validation_method' => $cm['validation_method'] ?? 'Cycle-Held-Out Split',
                    'metrics' => $cm['metrics'] ?? [],
                    'deployment_status' => 'candidate',
                    'rollback_reference' => $cm['rollback_reference'] ?? null,
                ]
            );
        }

        AuditService::log($request->user(), 'ai.training_job_completed', 'ai_training_job', $job['job_id'] ?? 'job', null, [
            'algorithm' => $validated['algorithm'],
            'dataset_version' => $validated['dataset_version'],
            'summary_metrics' => $job['summary_metrics'] ?? [],
        ], 'api', $request);

        return response()->json(array_merge($res['data'], ['engine_source' => $res['source']]), 201);
    }

    /**
     * Super Admin: Approve / Deploy / Rollback Python AI Model
     */
    public function modelAction(Request $request, string $model_id, string $action): JsonResponse
    {
        if (! in_array($action, ['approve', 'deploy', 'rollback'], true)) {
            abort(400, 'Aksi model tidak valid.');
        }

        $actor = $request->user()->email;
        $res = $this->aiClient->post(
            "/ai/v1/models/{$model_id}/{$action}",
            ['actor' => $actor],
            $action,
            ['model_id' => $model_id, 'actor' => $actor]
        );

        if (! $res['ok']) {
            return response()->json(['message' => $res['message']], $res['status'] ?? 422);
        }

        DB::table('ai_model_deployments')->insert([
            'model_code' => $model_id,
            'action' => $action,
            'previous_model_code' => $res['data']['model']['rollback_reference'] ?? ($res['data']['active_now']['model_id'] ?? null),
            'actor_id' => $request->user()->id,
            'created_at' => now(),
        ]);

        // Mirror status update in Laravel model_registries if present
        $newStatus = match ($action) {
            'deploy' => 'production',
            'rollback' => 'archived',
            default => 'approved',
        };
        $updateData = ['deployment_status' => $newStatus];
        if ($action === 'approve') {
            $updateData['approved_by'] = $request->user()->id;
        }
        if ($action === 'deploy' && ! empty($res['data']['model']['rollback_reference'])) {
            $updateData['rollback_reference'] = $res['data']['model']['rollback_reference'];
        }
        ModelRegistry::where('model_code', $model_id)->update($updateData);

        AuditService::log($request->user(), "ai.model_{$action}", 'ai_model', $model_id, null, $res['data'], 'api', $request);

        return response()->json(array_merge($res['data'], ['engine_source' => $res['source']]));
    }

    /**
     * Super Admin: Export Model Evaluations as CSV (Section 5.5 & 5.6, audit-logged)
     */
    public function exportEvaluations(Request $request): StreamedResponse
    {
        $projectDir = (string) config('services.ai_engine.project_dir');
        $regPath = $projectDir . DIRECTORY_SEPARATOR . 'models' . DIRECTORY_SEPARATOR . 'registry.json';
        $pyRegistry = file_exists($regPath)
            ? (json_decode((string) file_get_contents($regPath), true) ?: ['models' => []])
            : ['models' => []];
        $models = $pyRegistry['models'] ?? [];

        AuditService::log($request->user(), 'ai.evaluations_exported', 'ai_model', 'all', null, [
            'format' => 'csv',
            'model_count' => count($models),
        ], 'api', $request);

        $filename = 'mivora-ai-model-evaluations-' . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($models) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'model_id', 'name', 'version', 'task', 'algorithm', 'dataset_version',
                'is_synthetic', 'validation_method', 'approval_status', 'deployment_status',
                'accuracy', 'precision_macro', 'recall_macro', 'f1_macro', 'critical_recall',
                'mae', 'rmse', 'r2', 'anomaly_rate_pct', 'training_date',
            ]);
            foreach ($models as $m) {
                $met = $m['metrics'] ?? [];
                fputcsv($out, [
                    $m['model_id'] ?? '',
                    $m['name'] ?? '',
                    $m['version'] ?? '',
                    $m['task'] ?? '',
                    $m['algorithm'] ?? '',
                    $m['dataset_version'] ?? '',
                    ($m['is_synthetic_dataset'] ?? true) ? 'SYNTHETIC' : 'REAL',
                    $m['validation_method'] ?? '',
                    $m['approval_status'] ?? '',
                    $m['deployment_status'] ?? '',
                    $met['accuracy'] ?? '',
                    $met['precision_macro'] ?? '',
                    $met['recall_macro'] ?? '',
                    $met['f1_macro'] ?? '',
                    $met['critical_recall'] ?? '',
                    $met['mae'] ?? '',
                    $met['rmse'] ?? '',
                    $met['r2'] ?? '',
                    $met['anomaly_rate_pct'] ?? '',
                    $m['training_date'] ?? '',
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Layer 4: AGRONEX Knowledge & LLM Assistant (Advisory Only)
     */
    public function askAssistant(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'max:600'],
            'device_id' => ['nullable', 'string', 'max:64'],
        ]);

        $context = null;
        if (! empty($validated['device_id'])) {
            $device = Device::with(['trays.activeCultivation.cropProfile'])->where('device_id', $validated['device_id'])->first();
            if ($device && $request->user()->canAccessDevice($device)) {
                $r = $device->latest_readings ?? [];
                $cult = $device->trays->first()?->activeCultivation;
                $context = [
                    'device_id' => $device->device_id,
                    'crop_type' => $cult?->cropProfile?->crop ?? 'radish',
                    'growth_day' => $cult?->growth_day ?? 5,
                    'ph' => $r['solution_ph']['value'] ?? null,
                    'ec' => isset($r['solution_ec']['value']) ? round(((float) $r['solution_ec']['value']) / 1000.0, 2) : null,
                    'water_temperature' => $r['water_temperature']['value'] ?? null,
                    'air_temperature' => $r['air_temperature']['value'] ?? null,
                    'humidity' => $r['air_humidity']['value'] ?? null,
                    'light_intensity' => $r['light_intensity']['value'] ?? null,
                ];
            }
        }

        $payload = [
            'question' => $validated['question'],
            'context' => $context,
        ];

        $res = $this->aiClient->post('/ai/v1/assistant/ask', $payload, 'ask_assistant', $payload);

        if ($res['ok']) {
            return response()->json($res['data']);
        }

        return response()->json([
            'provider' => 'laravel_offline_knowledge_fallback',
            'advisory_only' => true,
            'answer' => "AGRONEX Knowledge Assistant (mode offline): Pastikan pH berada di 5.8–6.6, kelembapan <82%RH untuk mencegah jamur, dan ingat bahwa EC tidak mengukur N/P/K secara individual. Semua aksi aktuator tetap melalui interlock ATmega2560.",
            'sources' => [['id' => 'KB-OFFLINE', 'topic' => 'Panduan Dasar Agronomi MIVORA']],
        ]);
    }
}
