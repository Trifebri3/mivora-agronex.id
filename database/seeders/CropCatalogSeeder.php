<?php

namespace Database\Seeders;

use App\Models\CropProfile;
use Illuminate\Database\Seeder;

class CropCatalogSeeder extends Seeder
{
    /**
     * Section 3.1 & 3.2: 8 Validated Microgreen Cultivars with friendly Indonesian care guides.
     */
    public function run(): void
    {
        $catalog = [
            [
                'profile_code' => 'PROF-BROCCOLI-V1',
                'crop' => 'Microgreen Brokoli',
                'cultivar' => 'Waltham 29 Broccoli',
                'scientific_name' => 'Brassica oleracea var. italica',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 10,
                'germination_days' => 3,
                'icon_key' => 'broccoli',
                'care_summary' => 'Mudah tumbuh hanya dengan air bersih. Jaga media tetap lembap di 3 hari pertama lalu beri cahaya 12 jam per hari.',
                'common_issues' => 'Hindari kelembapan terlalu tinggi agar batang muda tidak mudah layu.',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.6],
                    'tds_ppm' => ['min' => 150, 'max' => 450],
                    'water_temp_c' => ['min' => 19.0, 'max' => 25.0],
                    'air_temp_c' => ['min' => 19.0, 'max' => 26.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 4000, 'max' => 7500],
                ],
                'lighting_policy' => ['photoperiod_hours' => 12, 'start' => '06:00', 'end' => '18:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 18],
            ],
            [
                'profile_code' => 'PROF-RADISH-V1',
                'crop' => 'Microgreen Radish',
                'cultivar' => 'Daikon / Red Rambo Radish',
                'scientific_name' => 'Raphanus sativus',
                'nutrient_protocol' => 'nutrient_assisted',
                'cycle_days' => 9,
                'germination_days' => 2,
                'icon_key' => 'radish',
                'care_summary' => 'Tumbuh cepat dan renyah dengan sedikit rasa pedas segar. Siap panen dalam 8–9 hari dengan cahaya 14 jam per hari.',
                'common_issues' => 'Akar halus putih pada hari ke-2 adalah hal normal (bukan jamur).',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.5],
                    'tds_ppm' => ['min' => 400, 'max' => 700],
                    'water_temp_c' => ['min' => 20.0, 'max' => 26.0],
                    'air_temp_c' => ['min' => 20.0, 'max' => 27.0],
                    'humidity_pct' => ['min' => 60.0, 'max' => 80.0],
                    'light_lux' => ['min' => 3500, 'max' => 8000],
                ],
                'lighting_policy' => ['photoperiod_hours' => 14, 'start' => '06:00', 'end' => '20:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 20],
            ],
            [
                'profile_code' => 'PROF-SUNFLOWER-V1',
                'crop' => 'Bunga Matahari',
                'cultivar' => 'Black Oil Sunflower',
                'scientific_name' => 'Helianthus annuus',
                'nutrient_protocol' => 'nutrient_assisted',
                'cycle_days' => 11,
                'germination_days' => 3,
                'icon_key' => 'sunflower',
                'care_summary' => 'Batang tebal dan gurih. Rendam benih 6–8 jam sebelum disemai, panen saat daun pertama terbuka lebar.',
                'common_issues' => 'Bantu lepaskan kulit biji yang menempel lembut saat daun mulai terbuka.',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.4],
                    'tds_ppm' => ['min' => 450, 'max' => 750],
                    'water_temp_c' => ['min' => 20.0, 'max' => 26.0],
                    'air_temp_c' => ['min' => 21.0, 'max' => 27.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 4500, 'max' => 9000],
                ],
                'lighting_policy' => ['photoperiod_hours' => 14, 'start' => '06:00', 'end' => '20:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 22],
            ],
            [
                'profile_code' => 'PROF-PEASHOOT-V1',
                'crop' => 'Kacang Polong',
                'cultivar' => 'Speckled Pea Shoots',
                'scientific_name' => 'Pisum sativum',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 12,
                'germination_days' => 3,
                'icon_key' => 'pea',
                'care_summary' => 'Pucuk manis dan segar, cukup air bersih tanpa nutrisi tambahan. Rendam benih 8 jam sebelum semai.',
                'common_issues' => 'Pastikan air tidak menggenang terlalu lama agar biji tidak melunak.',
                'target_ranges' => [
                    'ph' => ['min' => 6.0, 'max' => 6.8],
                    'tds_ppm' => ['min' => 200, 'max' => 500],
                    'water_temp_c' => ['min' => 18.0, 'max' => 24.0],
                    'air_temp_c' => ['min' => 18.0, 'max' => 25.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 3500, 'max' => 7500],
                ],
                'lighting_policy' => ['photoperiod_hours' => 12, 'start' => '06:00', 'end' => '18:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 20],
            ],
            [
                'profile_code' => 'PROF-KANGKUNG-V1',
                'crop' => 'Microgreen Kangkung',
                'cultivar' => 'Kangkung Bangkok Darat',
                'scientific_name' => 'Ipomoea aquatica',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 10,
                'germination_days' => 3,
                'icon_key' => 'leaf',
                'care_summary' => 'Cocok dengan suhu hangat tropis Indonesia. Batang renyah, mudah dirawat pemula.',
                'common_issues' => 'Perendaman benih 6 jam mempercepat perkecambahan secara merata.',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.8],
                    'tds_ppm' => ['min' => 200, 'max' => 550],
                    'water_temp_c' => ['min' => 21.0, 'max' => 28.0],
                    'air_temp_c' => ['min' => 22.0, 'max' => 30.0],
                    'humidity_pct' => ['min' => 60.0, 'max' => 80.0],
                    'light_lux' => ['min' => 3500, 'max' => 8000],
                ],
                'lighting_policy' => ['photoperiod_hours' => 12, 'start' => '06:00', 'end' => '18:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 20],
            ],
            [
                'profile_code' => 'PROF-BAYAM-V1',
                'crop' => 'Microgreen Bayam',
                'cultivar' => 'Bayam Hijau / Merah',
                'scientific_name' => 'Amaranthus tricolor',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 11,
                'germination_days' => 3,
                'icon_key' => 'leaf',
                'care_summary' => 'Daun lembut dan kaya warna. Sebarkan benih tipis merata agar sirkulasi udara antar batang tetap lega.',
                'common_issues' => 'Jangan menyiram terlalu deras dari atas; manfaatkan irigasi bawah dari tray.',
                'target_ranges' => [
                    'ph' => ['min' => 6.0, 'max' => 6.8],
                    'tds_ppm' => ['min' => 200, 'max' => 500],
                    'water_temp_c' => ['min' => 20.0, 'max' => 27.0],
                    'air_temp_c' => ['min' => 21.0, 'max' => 29.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 3500, 'max' => 7500],
                ],
                'lighting_policy' => ['photoperiod_hours' => 12, 'start' => '06:00', 'end' => '18:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 16],
            ],
            [
                'profile_code' => 'PROF-PAKCOY-V1',
                'crop' => 'Microgreen Pakcoy',
                'cultivar' => 'Pakcoy Nauli F1',
                'scientific_name' => 'Brassica rapa subsp. chinensis',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 9,
                'germination_days' => 2,
                'icon_key' => 'sprout',
                'care_summary' => 'Tumbuh sangat seragam dan cepat berkecambah dalam 2 hari. Rasa segar lembut cocok untuk salad dan sup.',
                'common_issues' => 'Pastikan cahaya cukup setelah hari ke-4 agar batang tidak terlalu kurus.',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.6],
                    'tds_ppm' => ['min' => 200, 'max' => 500],
                    'water_temp_c' => ['min' => 19.0, 'max' => 26.0],
                    'air_temp_c' => ['min' => 20.0, 'max' => 27.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 4000, 'max' => 7500],
                ],
                'lighting_policy' => ['photoperiod_hours' => 13, 'start' => '06:00', 'end' => '19:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 18],
            ],
            [
                'profile_code' => 'PROF-SAWI-V1',
                'crop' => 'Microgreen Sawi',
                'cultivar' => 'Sawi Hijau / Caisim',
                'scientific_name' => 'Brassica juncea',
                'nutrient_protocol' => 'water_only',
                'cycle_days' => 9,
                'germination_days' => 2,
                'icon_key' => 'sprout',
                'care_summary' => 'Aroma khas sawi muda yang segar, sangat adaptif di dalam ruangan dengan perawatan sederhana.',
                'common_issues' => 'Jaga ventilasi udara ruangan agar daun tetap segar dan kering.',
                'target_ranges' => [
                    'ph' => ['min' => 5.8, 'max' => 6.6],
                    'tds_ppm' => ['min' => 200, 'max' => 500],
                    'water_temp_c' => ['min' => 19.0, 'max' => 26.0],
                    'air_temp_c' => ['min' => 20.0, 'max' => 27.0],
                    'humidity_pct' => ['min' => 55.0, 'max' => 75.0],
                    'light_lux' => ['min' => 4000, 'max' => 7500],
                ],
                'lighting_policy' => ['photoperiod_hours' => 13, 'start' => '06:00', 'end' => '19:00'],
                'watering_policy' => ['frequency_per_day' => 2, 'duration_sec' => 18],
            ],
        ];

        foreach ($catalog as $item) {
            CropProfile::updateOrCreate(
                ['profile_code' => $item['profile_code']],
                array_merge($item, [
                    'version' => '1.0',
                    'source_reference' => 'AGRONEX Agronomy Validated Catalog v1.0',
                    'is_approved' => true,
                    'approved_at' => now(),
                ])
            );
        }
    }
}

