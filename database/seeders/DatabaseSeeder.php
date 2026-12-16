<?php

namespace Database\Seeders;

use App\Models\Device;
use App\Models\DeviceAssignment;
use App\Models\DeviceCapability;
use App\Models\DeviceConfiguration;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Project;
use App\Models\Role;
use App\Models\Site;
use App\Models\Tray;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Production-Clean Initial Seeder — ZERO Dummy Operational / Telemetry Data.
 * Seeds ONLY:
 *   1. Roles & Permissions (Super Admin & User)
 *   2. Super Admin (admin@agronex.id) + 1 User (user001@agronex.id)
 *   3. Product Master (MIVORA) + Site Master
 *   4. 1 Registered Hardware Unit (AGRONEX-MIVORA-A001, 8 Relay: 4 Pompa Biasa, 2 Dosing, 2 Lampu)
 *      strictly owned by user001@agronex.id with pre-matched ESP API Token (SHA-256 hashed)
 *   5. Validated 8-Crop Catalog (reference master for "Mulai Tanam Baru")
 */
class DatabaseSeeder extends Seeder
{
    public const UNIT_A001_DEVICE_ID = 'AGRONEX-MIVORA-A001';
    public const UNIT_A001_API_TOKEN = 'mvr_a001_9f4c7e2b8a1d6053c9e4f2a7b8d1036e';

    public function run(): void
    {
        // 1. Formal Roles & Permissions
        $superAdminRole = Role::updateOrCreate(
            ['slug' => 'super_admin'],
            ['name' => 'Super Admin', 'description' => 'Pengelola tertinggi platform AGRONEX MIVORA (Devices, Users, API, Advanced Data & AI).']
        );
        $userRole = Role::updateOrCreate(
            ['slug' => 'user'],
            ['name' => 'User / Pemilik Perangkat', 'description' => 'Pemilik perangkat MIVORA dengan dashboard & ruang file proyek terisolasi.']
        );

        $permDefs = [
            ['users.manage', 'Kelola seluruh akun pengguna', 'super_admin'],
            ['devices.manage', 'Registrasi & kelola seluruh perangkat IoT', 'super_admin'],
            ['devices.assign', 'Assign/Unassign/Reassign kepemilikan perangkat', 'super_admin'],
            ['api.configure', 'Kelola konfigurasi & log API global', 'super_admin'],
            ['data.explorer', 'Akses Data Explorer & Dataset TA', 'super_admin'],
            ['data.export_audited', 'Ekspor dataset teraudit', 'super_admin'],
            ['models.evaluate', 'Evaluasi & deployment model AI', 'super_admin'],
            ['audit.view', 'Lihat seluruh audit trail sistem', 'super_admin'],
            ['workspace.own_devices', 'Kelola perangkat & budidaya milik sendiri', 'user'],
            ['workspace.own_projects', 'Kelola file proyek terisolasi milik sendiri', 'user'],
        ];
        $saPerms = [];
        $uPerms = [];
        foreach ($permDefs as [$key, $name, $scope]) {
            $p = Permission::updateOrCreate(['key' => $key], ['name' => $name, 'scope' => $scope]);
            $saPerms[] = $p->id;
            if ($scope === 'user') {
                $uPerms[] = $p->id;
            }
        }
        $superAdminRole->permissions()->sync($saPerms);
        $userRole->permissions()->sync($uPerms);

        // 2. Super Admin + 1 Production User (user001@agronex.id)
        $superAdmin = User::updateOrCreate(
            ['email' => 'admin@agronex.id'],
            [
                'name' => 'Super Admin AGRONEX',
                'role' => 'super_admin',
                'status' => 'active',
                'timezone' => 'Asia/Jakarta',
                'admin_notes' => 'Akun Super Admin utama platform AGRONEX MIVORA.',
                'password' => Hash::make('agronex2026'),
                'email_verified_at' => now(),
            ]
        );

        $user001 = User::updateOrCreate(
            ['email' => 'user001@agronex.id'],
            [
                'name' => 'User 001',
                'role' => 'user',
                'status' => 'active',
                'timezone' => 'Asia/Jakarta',
                'admin_notes' => 'Pemilik perangkat pertama AGRONEX-MIVORA-A001.',
                'password' => Hash::make('mivora2026'),
                'email_verified_at' => now(),
            ]
        );

        // 3. Site & Product Master
        $site = Site::updateOrCreate(
            ['site_code' => 'AGX-SITE-01'],
            [
                'name' => 'Lokasi Budidaya Utama',
                'organization' => 'AGRONEX Nusantara',
                'timezone' => 'Asia/Jakarta',
                'address' => 'Indonesia',
            ]
        );

        Product::updateOrCreate(
            ['product_id' => 'mivora'],
            [
                'name' => 'AGRONEX MIVORA',
                'family' => 'microgreen',
                'schema_version' => '2.0.0',
                'description' => 'Intelligent Microgreen Cultivation System (2 tray independen, 5 sensor utama, 8 relay: 4 pompa biasa, 2 pompa dosing A/B, 2 lampu pertumbuhan).',
                'default_capabilities' => [
                    'trays' => 2,
                    'sensors' => ['solution_ph', 'solution_tds', 'solution_ec', 'water_temperature', 'air_temperature', 'air_humidity', 'light_intensity'],
                    'actuators' => ['pump_a', 'pump_b', 'pump_c', 'pump_d', 'dose_a', 'dose_b', 'tray_1_light', 'tray_2_light'],
                    'controller' => 'Arduino Mega 2560 + ESP32/ESP8266',
                ],
            ]
        );

        // 4. Alat 1: AGRONEX-MIVORA-A001 (Owned strictly by user001@agronex.id, ZERO dummy readings)
        $plainToken = self::UNIT_A001_API_TOKEN;
        $tokenHash = hash('sha256', $plainToken);
        $tokenHint = substr($plainToken, 0, 8) . '...' . substr($plainToken, -4);

        $device = Device::updateOrCreate(
            ['device_id' => self::UNIT_A001_DEVICE_ID],
            [
                'product_id' => 'mivora',
                'unit_code' => 'A001',
                'name' => 'MIVORA Alat 1 (A001)',
                'hardware_revision' => 'MIVORA-HW-REV-A',
                'firmware_version' => '2.0.0-edge',
                'mac_address' => null,
                'site_id' => $site->id,
                'owner_id' => $user001->id,
                'owner_user_id' => $user001->id,
                'api_token_hash' => $tokenHash,
                'api_token_hint' => $tokenHint,
                'connectivity_status' => 'offline',
                'device_status' => 'active',
                'registered_at' => now(),
                'automation_mode' => 'semi_automatic',
                'fsm_state' => 'IDLE',
                'last_seen_at' => null,
                'latest_readings' => null,
                'latest_actuators' => [
                    'pump_a' => false,
                    'pump_b' => false,
                    'pump_c' => false,
                    'pump_d' => false,
                    'dose_a' => false,
                    'dose_b' => false,
                    'tray_1_light' => false,
                    'tray_2_light' => false,
                ],
                'sensor_health' => null,
                'is_active' => true,
            ]
        );

        DeviceAssignment::updateOrCreate(
            ['device_id' => $device->id, 'assignment_status' => 'active'],
            [
                'user_id' => $user001->id,
                'assigned_by' => $superAdmin->id,
                'assigned_at' => now(),
                'unassigned_at' => null,
                'reason' => 'Registrasi awal Alat 1 untuk user001@agronex.id',
            ]
        );

        // 2 Trays (Idle — menunggu user memilih tanaman untuk ditanam)
        foreach ([1 => ['Tray 1 — Level Atas', 7], 2 => ['Tray 2 — Level Bawah', 8]] as $num => [$label, $relay]) {
            Tray::updateOrCreate(
                ['tray_code' => self::UNIT_A001_DEVICE_ID . "-T{$num}"],
                [
                    'device_id' => $device->id,
                    'tray_number' => $num,
                    'name' => $label,
                    'light_relay_channel' => $relay,
                    'light_schedule' => [
                        'enabled' => false,
                        'start_time' => '06:00',
                        'end_time' => '20:00',
                        'photoperiod_hours' => 14,
                        'manual_override' => false,
                    ],
                    'status' => 'idle',
                ]
            );
        }

        // Hardware Capabilities (5 Sensors + 8 Relays: 4 Pompa Biasa, 2 Pompa Dosing, 2 Lampu)
        $capabilities = [
            ['solution_ph', 'sensor', 'Sensor pH Larutan', 'A1', 'pH'],
            ['solution_tds', 'sensor', 'Sensor TDS/EC Larutan', 'A0', 'ppm'],
            ['water_temperature', 'sensor', 'Sensor Suhu Air (DS18B20)', 'D7', '°C'],
            ['air_temperature', 'sensor', 'Suhu Udara (DHT22)', 'D8', '°C'],
            ['air_humidity', 'sensor', 'Kelembapan Udara (DHT22)', 'D8', '%RH'],
            ['light_intensity', 'sensor', 'Intensitas Cahaya (BH1750)', 'I2C D20/D21', 'lux'],
            ['pump_a', 'actuator', 'Relay 1 — Pompa A (Isi Air)', 'D22', 'bool'],
            ['pump_b', 'actuator', 'Relay 2 — Pompa B (Penyiraman)', 'D24', 'bool'],
            ['pump_c', 'actuator', 'Relay 3 — Pompa C (Sirkulasi Balik)', 'D26', 'bool'],
            ['pump_d', 'actuator', 'Relay 4 — Pompa D (Kuras Air)', 'D28', 'bool'],
            ['dose_a', 'actuator', 'Relay 5 — Pompa Dosing A', 'D30', 'bool'],
            ['dose_b', 'actuator', 'Relay 6 — Pompa Dosing B', 'D32', 'bool'],
            ['tray_1_light', 'actuator', 'Relay 7 — Lampu Tray 1', 'D34', 'bool'],
            ['tray_2_light', 'actuator', 'Relay 8 — Lampu Tray 2', 'D36', 'bool'],
        ];
        foreach ($capabilities as [$key, $cat, $label, $pin, $unit]) {
            DeviceCapability::updateOrCreate(
                ['device_id' => $device->id, 'capability_key' => $key],
                [
                    'category' => $cat,
                    'label' => $label,
                    'pin_mapping' => $pin,
                    'unit' => $unit,
                    'enabled' => true,
                ]
            );
        }

        // Default Device Configuration v1 (Safety limits & intervals)
        DeviceConfiguration::updateOrCreate(
            ['device_id' => $device->id, 'config_version' => 1],
            [
                'payload' => [
                    'telemetry_interval_sec' => 10,
                    'heartbeat_interval_sec' => 30,
                    'pump_max_runtime_sec' => [
                        'pump_a' => 45,
                        'pump_b' => 35,
                        'pump_c' => 45,
                        'pump_d' => 60,
                        'dose_a' => 10,
                        'dose_b' => 10,
                    ],
                    'dosing_cooldown_sec' => 10,
                ],
                'approved_by' => $superAdmin->id,
                'applied_at' => now(),
            ]
        );

        // Clean empty isolated Project Workspace for user001
        Project::updateOrCreate(
            ['project_code' => 'PRJ-U001-MAIN'],
            [
                'owner_id' => $user001->id,
                'name' => 'Dokumen Kebun User 001',
                'description' => 'Ruang penyimpanan privat untuk catatan dan dokumen budidaya MIVORA.',
                'storage_prefix' => sprintf('projects/user-%03d', $user001->id),
                'status' => 'active',
            ]
        );

        // 5. Validated Reference Crop Catalog (8 Microgreen Varieties — Master Reference Only)
        $this->call(CropCatalogSeeder::class);
    }
}
