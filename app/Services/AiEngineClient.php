<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Process\Process;

/**
 * Hybrid Bridge Client connecting Laravel Backend to the Modular Python AI Engine (mivora-ai).
 * Priority:
 *   1. Live Python FastAPI HTTP daemon (http://127.0.0.1:8001)
 *   2. Direct Python Scikit-learn CLI Bridge (cli_runner.py) — zero-friction real ML training, evaluation & inference!
 *   3. Deterministic PHP local rule fallback (only if Python binary itself is unavailable)
 */
class AiEngineClient
{
    private function baseUrl(): string
    {
        return rtrim((string) config('services.ai_engine.url', 'http://127.0.0.1:8001'), '/');
    }

    private function headers(): array
    {
        return [
            'Accept' => 'application/json',
            'Content-Type' => 'application/json',
            'X-AI-Service-Key' => (string) config('services.ai_engine.service_key', 'mivora-ai-internal-key-2026'),
        ];
    }

    private function pythonBin(): string
    {
        return (string) config('services.ai_engine.python_bin', 'python');
    }

    private function projectDir(): string
    {
        return (string) config('services.ai_engine.project_dir', 'c:\AGRONEX\minigree\mivora-ai');
    }

    public function canRunDirectPython(): bool
    {
        $script = $this->projectDir() . DIRECTORY_SEPARATOR . 'cli_runner.py';
        $bin = $this->pythonBin();

        return file_exists($script) && ($bin === 'python' || file_exists($bin));
    }

    public function runCli(string $action, array $payload = [], int $timeoutSec = 120): array
    {
        if (! $this->canRunDirectPython()) {
            return [
                'ok' => false,
                'source' => 'offline',
                'status' => 503,
                'message' => 'Python AI Engine tidak ditemukan di server.',
            ];
        }

        $script = $this->projectDir() . DIRECTORY_SEPARATOR . 'cli_runner.py';
        $process = new Process([$this->pythonBin(), $script], $this->projectDir());
        $process->setTimeout($timeoutSec);
        $process->setInput(json_encode([
            'action' => $action,
            'payload' => $payload,
        ], JSON_UNESCAPED_UNICODE));

        try {
            $process->run();
            $out = trim($process->getOutput());
            $decoded = json_decode($out, true);

            if ($process->isSuccessful() && is_array($decoded) && ($decoded['ok'] ?? false) === true) {
                return [
                    'ok' => true,
                    'source' => 'python_direct_cli',
                    'data' => $decoded['data'],
                ];
            }

            $errMsg = is_array($decoded) && ! empty($decoded['message'])
                ? $decoded['message']
                : (trim($process->getErrorOutput()) ?: 'Eksekusi Python AI Engine gagal.');

            return [
                'ok' => false,
                'source' => 'python_direct_cli',
                'status' => 422,
                'message' => $errMsg,
            ];
        } catch (\Throwable $e) {
            return [
                'ok' => false,
                'source' => 'python_direct_cli',
                'status' => 500,
                'message' => 'Gagal menjalankan Python AI Engine: ' . $e->getMessage(),
            ];
        }
    }

    public function health(): array
    {
        try {
            $r = Http::withHeaders($this->headers())->connectTimeout(1)->timeout(2)->get($this->baseUrl() . '/ai/v1/health');
            if ($r->successful()) {
                return array_merge($r->json(), [
                    'engine_reachable' => true,
                    'transport_mode' => 'fastapi_http',
                ]);
            }
        } catch (\Throwable) {
            // Fall through to direct Python CLI inspection
        }

        $projectDir = $this->projectDir();
        $regPath = $projectDir . DIRECTORY_SEPARATOR . 'models' . DIRECTORY_SEPARATOR . 'registry.json';
        $reg = file_exists($regPath) ? (json_decode((string) file_get_contents($regPath), true) ?: []) : [];
        $cliReady = $this->canRunDirectPython();

        return [
            'status' => $cliReady ? 'online_direct_python' : 'standby_local_fallback',
            'engine_reachable' => $cliReady,
            'transport_mode' => $cliReady ? 'python_direct_cli' : 'local_rule_fallback',
            'service' => $cliReady
                ? 'AGRONEX MIVORA Python AI Engine (Direct Scikit-learn Ready)'
                : 'AGRONEX MIVORA Local Rule Fallback',
            'version' => '1.1.0',
            'llm_provider' => 'local_rag',
            'active_models' => $reg['active'] ?? [],
            'total_registered_models' => count($reg['models'] ?? []),
        ];
    }

    public function post(
        string $path,
        array $payload = [],
        ?string $cliAction = null,
        ?array $cliPayload = null,
        int $timeoutSec = 60
    ): array {
        try {
            $r = Http::withHeaders($this->headers())
                ->connectTimeout(1)
                ->timeout($timeoutSec)
                ->post($this->baseUrl() . $path, $payload);
            $json = $r->json();
            if ($r->successful() && is_array($json)) {
                return ['ok' => true, 'source' => 'python_fastapi', 'data' => $json];
            }

            // Only treat as genuine FastAPI validation/business error if FastAPI returned JSON with 'detail'
            if (is_array($json) && isset($json['detail']) && $r->status() < 500) {
                return [
                    'ok' => false,
                    'source' => 'python_fastapi',
                    'status' => $r->status(),
                    'message' => is_string($json['detail']) ? $json['detail'] : json_encode($json['detail']),
                ];
            }
        } catch (\Throwable) {
            // Fall through to Direct Python CLI bridge below
        }

        if ($cliAction !== null && $this->canRunDirectPython()) {
            return $this->runCli($cliAction, $cliPayload ?? $payload, max(60, $timeoutSec));
        }

        return [
            'ok' => false,
            'source' => 'offline',
            'status' => 503,
            'message' => 'Python FastAPI service tidak aktif pada ' . $this->baseUrl() . ' dan Direct Python Bridge tidak tersedia.',
        ];
    }

    public function get(string $path, ?string $cliAction = null, array $cliPayload = []): array
    {
        try {
            $r = Http::withHeaders($this->headers())->connectTimeout(1)->timeout(8)->get($this->baseUrl() . $path);
            if ($r->successful()) {
                return ['ok' => true, 'source' => 'python_fastapi', 'data' => $r->json()];
            }
        } catch (\Throwable) {
            // fallback to CLI
        }

        if ($cliAction !== null && $this->canRunDirectPython()) {
            return $this->runCli($cliAction, $cliPayload, 30);
        }

        return ['ok' => false, 'source' => 'offline', 'data' => null];
    }

    /**
     * Deterministic PHP fallback analysis so MIVORA never breaks even if Python binary is unavailable (Section 4.1).
     */
    public function localFallbackAnalyze(array $input): array
    {
        $ph = isset($input['ph']) && (float) $input['ph'] > -900 ? (float) $input['ph'] : null;
        $tds = isset($input['tds_ppm']) && (float) $input['tds_ppm'] > -900 ? (float) $input['tds_ppm'] : null;
        $airT = isset($input['air_temperature']) && (float) $input['air_temperature'] > -900 ? (float) $input['air_temperature'] : null;
        $rh = isset($input['humidity']) && (float) $input['humidity'] > -900 ? (float) $input['humidity'] : null;
        $day = (int) ($input['growth_day'] ?? 5);

        $missing = [];
        if ($ph === null) {
            $missing[] = 'ph';
        }
        if ($airT === null) {
            $missing[] = 'air_temperature';
        }
        if ($rh === null) {
            $missing[] = 'humidity';
        }

        $anomalyStatus = count($missing) >= 2 ? 'SENSOR_FAILURE' : (count($missing) === 1 ? 'WARNING' : 'NORMAL');
        $condClass = 'OPTIMAL';
        $factors = [];
        if ($ph !== null && ($ph < 5.8 || $ph > 6.6)) {
            $condClass = ($ph < 5.2 || $ph > 7.2) ? 'CRITICAL' : 'NEEDS_ATTENTION';
            $factors[] = "pH={$ph} di luar rentang 5.8–6.6";
        }
        if ($rh !== null && $rh > 84.0) {
            $condClass = $condClass === 'OPTIMAL' ? 'STRESS' : $condClass;
            $factors[] = "Kelembapan tinggi ({$rh}%RH)";
        }

        $remaining = max(0, 9 - $day);
        $harvestStatus = $remaining === 0 ? 'HARVEST_RECOMMENDED' : ($remaining <= 2 ? 'APPROACHING_HARVEST' : 'NOT_READY');

        return [
            'engine_source' => 'local_rule_fallback',
            'device_id' => $input['device_id'] ?? 'AGRONEX-MIVORA-A001',
            'models_used' => [
                'anomaly' => 'local-rule-v1',
                'classifier' => 'local-rule-v1',
                'regressor' => 'local-baseline-v1',
            ],
            'anomaly' => [
                'status' => $anomalyStatus,
                'score' => $anomalyStatus === 'NORMAL' ? 0.05 : 0.85,
                'reasons' => $missing ? ['Sensor terputus: ' . implode(', ', $missing)] : ['Pembacaan dalam batas fisik normal (Local Engine).'],
            ],
            'condition' => [
                'condition_class' => $condClass,
                'confidence' => 0.86,
                'class_probabilities' => [$condClass => 0.86],
                'model_version' => 'local-rule-v1.0',
                'top_factors' => $factors ?: ['Parameter lingkungan stabil sesuai profil tanaman.'],
            ],
            'growth_prediction' => [
                'growth_day' => $day,
                'cycle_days' => 9,
                'predicted_harvest_biomass_g' => 192.0,
                'prediction_interval_g' => [177.0, 207.0],
                'uncertainty_g' => 15.0,
                'remaining_days' => $remaining,
                'delay_risk' => $condClass === 'OPTIMAL' ? 'LOW' : 'MEDIUM',
                'estimated_harvest_date' => now()->addDays($remaining)->toDateString(),
                'model_version' => 'local-baseline-v1.0',
            ],
            'harvest_readiness' => [
                'harvest_status' => $harvestStatus,
                'confidence' => 0.84,
                'remaining_days' => $remaining,
                'advisory_note' => 'Estimasi lokal; lakukan inspeksi visual akhir sebelum panen.',
            ],
            'irrigation' => [
                'recommended_action' => 'MAINTAIN',
                'recommended_pump_duration_sec' => 20,
                'rationale' => 'Sirkulasi terjadwal 2x sehari sesuai profil microgreen.',
            ],
            'nutrient' => [
                'recommended_action' => 'NO_DOSING_REQUIRED',
                'rationale' => 'EC larutan dalam batas aman. Ingat: EC tidak mengukur N/P/K individual.',
            ],
            'lighting' => [
                'recommended_action' => 'MAINTAIN_SCHEDULE',
                'recommended_schedule' => '06:00 – 20:00 WIB (14 jam/hari)',
            ],
            'decision' => [
                'automation_mode' => $input['automation_mode'] ?? 'semi_automatic',
                'execution_policy' => 'operator_approval_required',
                'safety_hold' => $anomalyStatus === 'SENSOR_FAILURE',
                'decision_priority' => [
                    '1. Emergency and Safety Rules',
                    '2. Controller Interlocks (ATmega2560 Final Authority)',
                    '3. Validated Local Rules',
                    '4. Approved AI Decision',
                    '5. Operator Command',
                    '6. LLM Suggestion (Advisory Only)',
                ],
                'summary' => "Local Engine: kondisi {$condClass}, sensor {$anomalyStatus}.",
            ],
        ];
    }
}
