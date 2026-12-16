<?php

namespace App\Services;

use App\Models\AiRecommendation;
use App\Models\Device;
use App\Models\TelemetryReading;
use Illuminate\Support\Str;

class AdvisoryEngineService
{
    public function evaluateTelemetry(Device $device, TelemetryReading $reading): void
    {
        $activeCultivation = $device->cultivations()
            ->with('cropProfile')
            ->where('status', 'active')
            ->latest('sowing_at')
            ->first();

        $ranges = $activeCultivation?->cropProfile?->target_ranges ?? [
            'ph' => ['min' => 5.8, 'max' => 6.5],
            'tds_ppm' => ['min' => 300, 'max' => 750],
            'water_temp_c' => ['min' => 19.0, 'max' => 26.5],
            'air_temp_c' => ['min' => 19.0, 'max' => 28.0],
            'humidity_pct' => ['min' => 55.0, 'max' => 82.0],
        ];

        $quality = $reading->sensor_quality ?? [];

        // Check sensor disconnection first
        foreach (['water_temp', 'air_temp', 'humidity', 'light'] as $key) {
            if (($quality[$key] ?? 'valid') === 'disconnected') {
                $this->createIfNotRecent(
                    $device,
                    $activeCultivation?->id,
                    'anomaly',
                    'warning',
                    "Sensor {$key} Terputus / Tidak Terdeteksi",
                    "Perangkat melaporkan pembacaan invalid (-999) untuk sensor {$key} pada {$reading->received_at->toIso8601String()}.",
                    'Otomasi terkait sensor ini otomatis ditahan demi keamanan hingga koneksi kabel/probe diperiksa.',
                    'Periksa konektor sensor pada pin Arduino Mega, lalu verifikasi nilai pembacaan pada panel Monitoring Sensor.',
                    0.98,
                    ['sensor' => $key, 'event_id' => $reading->event_id]
                );
            }
        }

        // pH out of range check
        if ($reading->ph !== null && ($quality['ph'] ?? 'valid') === 'valid') {
            $min = $ranges['ph']['min'] ?? 5.8;
            $max = $ranges['ph']['max'] ?? 6.5;
            if ($reading->ph < $min || $reading->ph > $max) {
                $direction = $reading->ph < $min ? 'terlalu asam' : 'terlalu basa';
                $this->createIfNotRecent(
                    $device,
                    $activeCultivation?->id,
                    'water_quality',
                    'warning',
                    "pH Larutan di Luar Rentang Target ({$reading->ph} pH)",
                    "Sensor pH Chamber B mencatat {$reading->ph} pH ({$direction}) dibanding rentang profil {$min}–{$max} pH.",
                    'Penyimpangan pH memengaruhi serapan nutrisi dan kesehatan akar microgreen pada media kain flanel.',
                    'Evaluasi kondisi larutan Chamber B; pertimbangkan koreksi tervalidasi atau siklus penggantian air (Pump D -> Pump A).',
                    0.89,
                    ['ph' => $reading->ph, 'target_min' => $min, 'target_max' => $max]
                );
            }
        }

        // High humidity mold-risk check
        if ($reading->humidity_pct !== null && $reading->humidity_pct > 85.0) {
            $this->createIfNotRecent(
                $device,
                $activeCultivation?->id,
                'climate',
                'advisory',
                "Kelembapan Udara Tinggi ({$reading->humidity_pct}%RH)",
                "Kelembapan relatif ruang tanam mencapai {$reading->humidity_pct}%RH (melebihi ambang aman 85%RH).",
                'Kelembapan terlalu tinggi berkepanjangan meningkatkan risiko jamur/damping-off pada kanopi microgreen.',
                'Tingkatkan sirkulasi udara ruang tanam dan pastikan tidak ada genangan sisa air di Tray 1 maupun Tray 2.',
                0.86,
                ['humidity_pct' => $reading->humidity_pct, 'air_temp_c' => $reading->air_temp_c]
            );
        }
    }

    private function createIfNotRecent(
        Device $device,
        ?int $cultivationId,
        string $category,
        string $severity,
        string $title,
        string $observation,
        string $rationale,
        string $proposedAction,
        float $confidence,
        array $inputRef
    ): void {
        $exists = AiRecommendation::where('device_id', $device->id)
            ->where('category', $category)
            ->where('status', 'pending')
            ->where('created_at', '>=', now()->subMinutes(30))
            ->exists();

        if ($exists) {
            return;
        }

        AiRecommendation::create([
            'recommendation_code' => 'REC-' . now()->format('Ymd') . '-' . strtoupper(Str::random(5)),
            'device_id' => $device->id,
            'cultivation_id' => $cultivationId,
            'model_version' => 'agronex-rule-advisory-v1.0',
            'category' => $category,
            'severity' => $severity,
            'title' => $title,
            'observation' => $observation,
            'rationale' => $rationale,
            'proposed_action' => $proposedAction,
            'confidence' => $confidence,
            'input_ref' => $inputRef,
            'status' => 'pending',
        ]);
    }
}

