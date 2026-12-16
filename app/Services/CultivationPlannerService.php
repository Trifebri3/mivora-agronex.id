<?php

namespace App\Services;

use App\Models\Cultivation;
use App\Models\CultivationActivity;
use App\Models\Device;
use Illuminate\Support\Str;

class CultivationPlannerService
{
    public const MODE_LABELS = [
        'automatic' => [
            'id' => 'automatic',
            'label' => 'Biarkan Sistem Mengatur',
            'description' => 'AGRONEX akan membantu mengatur pencahayaan, sirkulasi air, dan kegiatan budidaya sesuai jadwal serta kondisi tanaman.',
        ],
        'semi_automatic' => [
            'id' => 'semi_automatic',
            'label' => 'Periksa Sebelum Menjalankan',
            'description' => 'AGRONEX akan memberikan saran dan meminta persetujuan Anda sebelum menjalankan kegiatan yang memerlukan tindakan.',
        ],
        'manual' => [
            'id' => 'manual',
            'label' => 'Saya Atur Sendiri',
            'description' => 'Anda dapat mengatur perangkat secara langsung. AGRONEX tetap membantu memantau kondisi dan memberikan peringatan.',
        ],
    ];

    /**
     * Section 13: Automatically build daily cultivation activities from validated crop profile.
     */
    public function generatePlanForCultivation(Cultivation $cultivation): int
    {
        $cultivation->loadMissing(['cropProfile', 'device', 'tray']);
        $profile = $cultivation->cropProfile;
        if (! $profile) {
            return 0;
        }

        // Prevent duplicate generation if plan already exists
        if (CultivationActivity::where('cultivation_id', $cultivation->id)->exists()) {
            return 0;
        }

        $cycleDays = max(5, (int) $profile->cycle_days);
        $germDays = max(2, (int) ($profile->germination_days ?? 3));
        $sowingDate = ($cultivation->sowing_at ?? now())->copy()->startOfDay();
        $today = now()->startOfDay();
        $mode = $cultivation->device?->automation_mode ?? 'semi_automatic';
        $lightStart = $profile->lighting_policy['start'] ?? '06:00';
        $lightHours = $profile->lighting_policy['photoperiod_hours'] ?? 12;
        $cropName = $profile->crop;
        $trayName = $cultivation->tray?->name ?? 'Tray';

        $created = 0;

        for ($day = 1; $day <= $cycleDays; $day++) {
            $date = $sowingDate->copy()->addDays($day - 1);
            $isPast = $date->lt($today);

            $dayActivities = [];

            // 1. Morning water check
            $dayActivities[] = [
                'time' => '08:00',
                'type' => 'water_check',
                'title' => 'Pemeriksaan kondisi air',
                'instructions' => 'Sistem memeriksa kondisi air dan kelembapan media secara berkala. Pastikan wadah air utama tetap terisi cukup.',
                'reason' => "Menjaga kesegaran air untuk {$cropName} di {$trayName}.",
                'eligibility' => 'automatic',
                'status' => $isPast ? 'completed' : ($mode === 'automatic' ? 'automatic' : 'scheduled'),
            ];

            // 2. Stage-specific lighting & care
            if ($day === 1) {
                $dayActivities[] = [
                    'time' => '09:00',
                    'type' => 'growth_check',
                    'title' => 'Persiapan & penyebaran benih',
                    'instructions' => "Pastikan media kain bersih sudah dibasahi merata, sebarkan benih {$cropName} tipis merata, lalu tutup untuk masa awal perkecambahan.",
                    'reason' => 'Benih butuh kelembapan merata sejak hari pertama agar tumbuh serempak.',
                    'eligibility' => 'manual',
                    'status' => $isPast ? 'completed' : 'waiting',
                ];
            } elseif ($day <= $germDays) {
                $dayActivities[] = [
                    'time' => '09:30',
                    'type' => 'growth_check',
                    'title' => $day === 2 ? 'Periksa kondisi benih' : 'Amati munculnya kecambah',
                    'instructions' => 'Buka penutup sejenak untuk mengamati benih. Pastikan media tetap lembap namun tidak tergenang air.',
                    'reason' => "Hari ke-{$day} adalah masa perkecambahan {$cropName} (belum membutuhkan lampu terang).",
                    'eligibility' => 'manual',
                    'status' => $isPast ? 'completed' : 'waiting',
                ];
            } else {
                $dayActivities[] = [
                    'time' => $lightStart,
                    'type' => 'lighting',
                    'title' => "Pencahayaan tanaman ({$lightHours} jam)",
                    'instructions' => "Lampu pertumbuhan pada {$trayName} membantu daun menghijau segar selama {$lightHours} jam hari ini.",
                    'reason' => "Profil {$cropName} memasuki masa pertumbuhan daun yang membutuhkan cahaya cukup.",
                    'eligibility' => 'automatic',
                    'status' => $isPast ? 'completed' : ($mode === 'manual' ? 'waiting' : 'automatic'),
                ];
            }

            // 3. Afternoon watering / circulation
            $dayActivities[] = [
                'time' => '14:00',
                'type' => 'watering',
                'title' => 'Penyiraman & sirkulasi media',
                'instructions' => 'Air dialirkan sebentar untuk membasahi media kain lalu dikembalikan agar akar tetap mendapat udara segar.',
                'reason' => "Menjaga kelembapan media {$cropName} sepanjang siang hari.",
                'eligibility' => 'semi_automatic',
                'status' => $isPast ? 'completed' : ($mode === 'automatic' ? 'automatic' : 'scheduled'),
            ];

            // 4. Late afternoon growth / harvest inspection
            if ($day >= $cycleDays - 1) {
                $dayActivities[] = [
                    'time' => '16:30',
                    'type' => 'harvest_prep',
                    'title' => $day === $cycleDays ? 'Pemeriksaan akhir & panen' : 'Persiapan menjelang panen',
                    'instructions' => $day === $cycleDays
                        ? "Periksa kesegaran dan tinggi batang {$cropName}. Jika sudah sesuai, Anda dapat memanen dan mencatat hasilnya."
                        : "Tanaman {$cropName} hampir siap dipanen besok. Amati warna daun dan kesegaran batang.",
                    'reason' => "Memasuki perkiraan waktu panen ({$cycleDays} hari).",
                    'eligibility' => 'manual',
                    'status' => $isPast ? 'completed' : 'waiting',
                ];
            } else {
                $dayActivities[] = [
                    'time' => '17:00',
                    'type' => 'growth_check',
                    'title' => 'Periksa pertumbuhan tanaman',
                    'instructions' => 'Amati apakah kecambah tumbuh merata, batang tegak segar, dan tidak ada genangan air pada tray.',
                    'reason' => 'Pengamatan singkat setiap sore membantu mengenali kebutuhan tanaman lebih dini.',
                    'eligibility' => 'manual',
                    'status' => $isPast ? 'completed' : 'waiting',
                ];
            }

            foreach ($dayActivities as $act) {
                CultivationActivity::create([
                    'activity_code' => 'ACT-' . $cultivation->id . '-D' . $day . '-' . strtoupper(Str::random(4)),
                    'cultivation_id' => $cultivation->id,
                    'device_id' => $cultivation->device_id,
                    'tray_id' => $cultivation->tray_id,
                    'day_number' => $day,
                    'scheduled_date' => $date->toDateString(),
                    'scheduled_time' => $act['time'],
                    'activity_type' => $act['type'],
                    'title' => $act['title'],
                    'instructions' => $act['instructions'],
                    'reason' => $act['reason'],
                    'automation_eligibility' => $act['eligibility'],
                    'status' => $act['status'],
                    'completed_at' => $isPast ? $date->copy()->setTimeFromTimeString($act['time']) : null,
                ]);
                $created++;
            }
        }

        return $created;
    }

    public function ensurePlansForDevice(Device $device): void
    {
        $actives = $device->cultivations()->with(['cropProfile', 'tray', 'device'])->where('status', 'active')->get();
        foreach ($actives as $cult) {
            if (! CultivationActivity::where('cultivation_id', $cult->id)->exists()) {
                $this->generatePlanForCultivation($cult);
            }
        }
    }

    /**
     * Section 4 & 8: Translate raw telemetry & errors into warm, human-friendly Indonesian labels.
     * NEVER displays "Baik" when sensor data is missing or disconnected!
     */
    public function translateGardenCondition(Device $device, ?Cultivation $activeCult = null): array
    {
        $r = $device->latest_readings ?? [];
        $act = $device->latest_actuators ?? [];
        $targets = $activeCult?->cropProfile?->target_ranges ?? [
            'ph' => ['min' => 5.8, 'max' => 6.6],
            'tds_ppm' => ['min' => 150, 'max' => 700],
            'air_temp_c' => ['min' => 19.0, 'max' => 27.5],
            'humidity_pct' => ['min' => 55.0, 'max' => 80.0],
            'water_temp_c' => ['min' => 19.0, 'max' => 26.0],
        ];

        $recoveryAlerts = [];
        $isOffline = $device->computed_status === 'offline';

        if ($isOffline) {
            $recoveryAlerts[] = [
                'category' => 'connection',
                'severity' => 'warning',
                'title' => 'Koneksi perangkat sedang terputus',
                'message' => 'Koneksi perangkat sedang terputus. Sistem akan mencoba menghubungkan kembali secara otomatis, sementara jadwal dasar tetap berjalan aman.',
                'action_hint' => 'Periksa Wi-Fi di rumah Anda atau pastikan perangkat tetap tersambung listrik.',
            ];
        }

        // Helper for safe reading extraction
        $valOf = function (string $key) use ($r) {
            $entry = $r[$key] ?? null;
            if (! is_array($entry)) {
                return [null, 'unavailable'];
            }
            $q = $entry['quality'] ?? 'valid';
            $v = $entry['value'] ?? null;
            if ($v === null || $q === 'disconnected' || $q === 'invalid') {
                return [null, 'disconnected'];
            }

            return [(float) $v, 'valid'];
        };

        [$ph, $qPh] = $valOf('solution_ph');
        [$tds, $qTds] = $valOf('solution_tds');
        [$airT, $qAirT] = $valOf('air_temperature');
        [$rh, $qRh] = $valOf('air_humidity');
        [$lux, $qLux] = $valOf('light_intensity');

        // 1. Kondisi Air (from pH)
        if ($ph === null) {
            $waterStatus = ['label' => 'Belum dapat dibaca', 'tone' => 'warning', 'note' => 'Silakan periksa kabel atau sensor air.'];
            $recoveryAlerts[] = [
                'category' => 'sensor',
                'severity' => 'warning',
                'title' => 'Data kondisi air belum dapat dibaca',
                'message' => 'Data kondisi air belum dapat dibaca. Beberapa pengaturan otomatis sementara dihentikan untuk menjaga keamanan.',
                'action_hint' => 'Silakan periksa kabel atau letak alat pengukur air di wadah utama.',
            ];
        } elseif ($ph >= $targets['ph']['min'] && $ph <= $targets['ph']['max']) {
            $waterStatus = ['label' => 'Baik', 'tone' => 'good', 'note' => 'Air bersih dan nyaman bagi akar tanaman.'];
        } else {
            $waterStatus = ['label' => 'Perlu diperiksa', 'tone' => 'attention', 'note' => 'Kondisi air sedikit berubah dari anjuran tanaman.'];
        }

        // 2. Kekuatan Larutan Nutrisi (from EC/TDS)
        if ($activeCult?->cropProfile?->nutrient_protocol === 'water_only') {
            $nutrientStatus = ['label' => 'Cukup air bersih', 'tone' => 'good', 'note' => 'Tanaman ini tumbuh baik hanya dengan air bersih.'];
        } elseif ($tds === null) {
            $nutrientStatus = ['label' => 'Belum dapat dibaca', 'tone' => 'warning', 'note' => 'Pemeriksaan manual disarankan.'];
        } elseif ($tds >= $targets['tds_ppm']['min'] && $tds <= $targets['tds_ppm']['max']) {
            $nutrientStatus = ['label' => 'Sesuai', 'tone' => 'good', 'note' => 'Kandungan nutrisi larutan pas untuk tanaman.'];
        } else {
            $nutrientStatus = ['label' => 'Perlu penyesuaian', 'tone' => 'attention', 'note' => 'Asisten akan memberi saran saat diperlukan.'];
        }

        // 3. Suhu Sekitar & Kelembapan
        if ($airT === null || $rh === null) {
            $climateStatus = ['label' => 'Belum dapat dibaca', 'tone' => 'warning', 'note' => 'Periksa alat pemantau udara di dekat rak tanam.'];
        } elseif ($airT > $targets['air_temp_c']['max'] + 1.5) {
            $climateStatus = ['label' => 'Agak hangat', 'tone' => 'attention', 'note' => 'Pastikan ruangan memiliki sirkulasi udara yang baik.'];
        } elseif ($rh > $targets['humidity_pct']['max'] + 4) {
            $climateStatus = ['label' => 'Terlalu lembap', 'tone' => 'attention', 'note' => 'Buka ventilasi ruangan agar tanaman tetap segar.'];
        } else {
            $climateStatus = ['label' => 'Sesuai', 'tone' => 'good', 'note' => 'Suhu dan kelembapan ruangan nyaman untuk berkebun.'];
        }

        // 4. Pencahayaan
        $anyLightOn = ! empty($act['tray_1_light']) || ! empty($act['tray_2_light']);
        if ($anyLightOn) {
            $lightStatus = ['label' => 'Berjalan', 'tone' => 'good', 'note' => 'Lampu pertumbuhan sedang menyala sesuai jadwal.'];
        } elseif ($activeCult && $activeCult->current_stage === 'blackout') {
            $lightStatus = ['label' => 'Masa istirahat gelap', 'tone' => 'good', 'note' => 'Lampu dimatikan agar batang kecambah tumbuh jenjang.'];
        } else {
            $lightStatus = ['label' => 'Terjadwal', 'tone' => 'neutral', 'note' => 'Lampu akan menyala otomatis saat waktunya tiba.'];
        }

        // 5. Sistem Penyiraman
        $anyPumpOn = ! empty($act['pump_a']) || ! empty($act['pump_b']) || ! empty($act['pump_c']);
        $wateringStatus = $anyPumpOn
            ? ['label' => 'Sedang menyiram', 'tone' => 'good', 'note' => 'Air sedang dialirkan lembut ke media tanam.']
            : ['label' => 'Terjadwal', 'tone' => 'good', 'note' => 'Sistem siap menyiram sesuai jadwal harian.'];

        // Overall garden headline
        $tones = [$waterStatus['tone'], $climateStatus['tone']];
        if ($isOffline || in_array('warning', $tones, true)) {
            $overall = ['label' => 'Perlu perhatian', 'tone' => 'warning', 'summary' => 'Ada hal kecil yang perlu Anda periksa pada perangkat kebun.'];
        } elseif (in_array('attention', $tones, true)) {
            $overall = ['label' => 'Cukup baik, pantau ringan', 'tone' => 'attention', 'summary' => 'Tanaman tumbuh, namun ada kondisi ringan yang perlu diperhatikan.'];
        } else {
            $overall = ['label' => 'Tumbuh dengan baik', 'tone' => 'good', 'summary' => 'Kondisi kebun nyaman. Sistem membantu merawat tanaman Anda.'];
        }

        return [
            'overall' => $overall,
            'items' => [
                ['key' => 'water', 'title' => 'Kondisi air', ...$waterStatus],
                ['key' => 'climate', 'title' => 'Suhu & udara sekitar', ...$climateStatus],
                ['key' => 'lighting', 'title' => 'Pencahayaan', ...$lightStatus],
                ['key' => 'watering', 'title' => 'Penyiraman', ...$wateringStatus],
                ['key' => 'nutrient', 'title' => 'Nutrisi tanaman', ...$nutrientStatus],
            ],
            'recovery_alerts' => $recoveryAlerts,
        ];
    }

    public function friendlyModeInfo(string $mode): array
    {
        return self::MODE_LABELS[$mode] ?? self::MODE_LABELS['semi_automatic'];
    }
}

