<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiPrediction;
use App\Models\AiRecommendation;
use App\Models\ApiRequestLog;
use App\Models\AuditLog;
use App\Models\Command;
use App\Models\Cultivation;
use App\Models\Device;
use App\Models\DeviceAssignment;
use App\Models\DeviceEvent;
use App\Models\HarvestRecord;
use App\Models\ModelRegistry;
use App\Models\OperatorFeedback;
use App\Models\Product;
use App\Models\ProjectFile;
use App\Models\Site;
use App\Models\TelemetryReading;
use App\Models\User;
use App\Services\AuditService;
use App\Services\DeviceAssignmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SuperAdminController extends Controller
{
    public function __construct(
        private readonly DeviceAssignmentService $assignmentService
    ) {}

    /**
     * Section 6: Super Admin Dashboard Overview (8 Summary Cards + Device/User/Data Overviews)
     */
    public function overview(): JsonResponse
    {
        $allDevices = Device::with(['ownerUser:id,name,email,status', 'site:id,name', 'product:id,product_id,name'])
            ->orderBy('id')
            ->get();

        $activeDevices = $allDevices->filter(fn (Device $d) => $d->computed_status === 'online')->count();
        $offlineDevices = $allDevices->filter(fn (Device $d) => $d->computed_status === 'offline')->count();
        $degradedDevices = $allDevices->filter(fn (Device $d) => $d->computed_status === 'degraded')->count();
        $unassignedDevices = $allDevices->filter(fn (Device $d) => $d->owner_user_id === null)->count();
        $errorDevices = $allDevices->filter(fn (Device $d) => $d->fsm_state === 'ERROR' || $d->last_error_message !== null)->values();

        $users = User::where('role', 'user')->withCount('devices')->orderByDesc('created_at')->get();
        $activeUsers = $users->where('status', 'active')->count();
        $inactiveUsers = $users->where('status', '!=', 'active')->count();

        $totalTelemetry = TelemetryReading::count();
        $invalidTelemetry = TelemetryReading::where(function ($q) {
            $q->whereNull('ph')
                ->orWhereNull('water_temp_c')
                ->orWhereNull('air_temp_c')
                ->orWhereNull('humidity_pct')
                ->orWhereNull('light_lux');
        })->count();

        $estimatedTimeTelemetry = TelemetryReading::where('time_quality', '!=', 'synchronized')->count();

        return response()->json([
            'summary_cards' => [
                'total_users' => $users->count(),
                'total_registered_devices' => $allDevices->count(),
                'active_devices' => $activeDevices,
                'offline_devices' => $offlineDevices,
                'degraded_devices' => $degradedDevices,
                'devices_without_owner' => $unassignedDevices,
                'total_cultivation_cycles' => Cultivation::count(),
                'total_harvest_records' => HarvestRecord::count(),
                'total_telemetry_records' => $totalTelemetry,
            ],
            'device_overview' => [
                'devices' => $allDevices,
                'error_devices' => $errorDevices,
                'unassigned_devices' => $allDevices->whereNull('owner_user_id')->values(),
            ],
            'user_overview' => [
                'total' => $users->count(),
                'active' => $activeUsers,
                'inactive' => $inactiveUsers,
                'recent_users' => $users->take(6)->values(),
                'device_distribution' => $users->map(fn ($u) => [
                    'user_id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'status' => $u->status,
                    'devices_count' => $u->devices_count,
                ])->values(),
            ],
            'data_overview' => [
                'total_telemetry' => $totalTelemetry,
                'invalid_telemetry' => $invalidTelemetry,
                'unsynced_or_estimated_time' => $estimatedTimeTelemetry,
                'total_cultivations' => Cultivation::count(),
                'active_cultivations' => Cultivation::where('status', 'active')->count(),
                'total_harvests' => HarvestRecord::count(),
                'total_project_files' => ProjectFile::count(),
                'latest_readings' => TelemetryReading::with('device:id,device_id,unit_code')
                    ->orderByDesc('received_at')
                    ->limit(8)
                    ->get(['id', 'device_id', 'owner_user_id', 'ph', 'tds_ppm', 'air_temp_c', 'humidity_pct', 'received_at']),
            ],
        ]);
    }

    /**
     * Section 3.2: Full Device Registry with filters
     */
    public function devices(Request $request): JsonResponse
    {
        $query = Device::with([
            'ownerUser:id,name,email,status',
            'site:id,name',
            'product:id,product_id,name',
            'trays:id,device_id,tray_code,tray_number,name,status',
        ])->withCount(['telemetryReadings', 'cultivations'])->orderBy('id');

        if ($request->filled('search')) {
            $s = $request->query('search');
            $query->where(function ($q) use ($s) {
                $q->where('device_id', 'like', "%{$s}%")
                    ->orWhere('name', 'like', "%{$s}%")
                    ->orWhere('unit_code', 'like', "%{$s}%")
                    ->orWhere('mac_address', 'like', "%{$s}%");
            });
        }

        if ($request->filled('device_status')) {
            $query->where('device_status', $request->query('device_status'));
        }

        if ($request->query('ownership') === 'unassigned') {
            $query->whereNull('owner_user_id');
        } elseif ($request->query('ownership') === 'assigned') {
            $query->whereNotNull('owner_user_id');
        }

        return response()->json([
            'devices' => $query->get(),
            'assignable_users' => User::where('role', 'user')
                ->where('status', 'active')
                ->withCount('devices')
                ->orderBy('name')
                ->get(['id', 'name', 'email', 'status']),
            'products' => Product::orderBy('id')->get(),
            'sites' => Site::orderBy('id')->get(),
        ]);
    }

    public function deviceDetail(string $device_id): JsonResponse
    {
        $device = Device::with([
            'ownerUser:id,name,email,phone,status',
            'site',
            'product',
            'capabilities',
            'latestConfiguration',
            'trays.activeCultivation.cropProfile',
            'assignments.user:id,name,email',
            'assignments.assigner:id,name,email',
        ])->where('device_id', $device_id)->firstOrFail();

        $connectionHistory = DeviceEvent::where('device_id', $device->id)
            ->orderByDesc('received_at')
            ->limit(30)
            ->get();

        $recentApiLogs = ApiRequestLog::where('device_id', $device->id)
            ->orderByDesc('created_at')
            ->limit(20)
            ->get();

        return response()->json([
            'device' => $device,
            'connection_history' => $connectionHistory,
            'ownership_history' => $device->assignments,
            'api_logs' => $recentApiLogs,
        ]);
    }

    public function updateDevice(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $before = $device->only(['name', 'hardware_revision', 'firmware_version', 'mac_address', 'device_status', 'automation_mode']);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'hardware_revision' => ['sometimes', 'string', 'max:64'],
            'firmware_version' => ['sometimes', 'string', 'max:32'],
            'mac_address' => ['nullable', 'string', 'max:32'],
            'device_status' => ['sometimes', 'in:active,inactive,maintenance'],
            'automation_mode' => ['sometimes', 'in:manual,semi_automatic,automatic'],
        ]);

        if (isset($validated['device_status'])) {
            $validated['is_active'] = $validated['device_status'] !== 'inactive';
        }

        $device->fill($validated)->save();

        AuditService::log($request->user(), 'device.updated', 'device', $device->device_id, $before, $device->only(array_keys($before)), 'api', $request);

        return response()->json([
            'message' => "Informasi perangkat {$device->device_id} berhasil diperbarui.",
            'device' => $device->fresh(['ownerUser:id,name,email', 'site', 'product']),
        ]);
    }

    public function assignDevice(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $validated = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $targetUser = User::findOrFail($validated['user_id']);
        $assignment = $this->assignmentService->assign($device, $targetUser, $request->user(), $validated['reason'] ?? null, $request);

        return response()->json([
            'message' => "Perangkat {$device->device_id} berhasil dihubungkan ke {$targetUser->name}.",
            'assignment' => $assignment,
            'device' => $device->fresh(['ownerUser:id,name,email']),
        ]);
    }

    public function unassignDevice(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $updated = $this->assignmentService->unassign($device, $request->user(), $validated['reason'] ?? null, $request);

        return response()->json([
            'message' => "Kepemilikan perangkat {$device->device_id} berhasil dilepas. Data historis tetap terjaga.",
            'device' => $updated,
        ]);
    }

    public function reassignDevice(Request $request, string $device_id): JsonResponse
    {
        $device = Device::where('device_id', $device_id)->firstOrFail();
        $validated = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $newUser = User::findOrFail($validated['user_id']);
        $assignment = $this->assignmentService->reassign($device, $newUser, $request->user(), $validated['reason'] ?? null, $request);

        return response()->json([
            'message' => "Kepemilikan perangkat {$device->device_id} berhasil dipindahkan ke {$newUser->name}. Data historis pemilik sebelumnya tetap terisolasi.",
            'assignment' => $assignment,
            'device' => $device->fresh(['ownerUser:id,name,email']),
        ]);
    }

    /**
     * Section 3.4: API Integration Management
     */
    public function apiIntegration(): JsonResponse
    {
        $domain = env('MIVORA_DOMAIN', 'mivora.agronex.id');
        $baseUrl = "https://{$domain}";

        $devices = Device::with('ownerUser:id,name,email')
            ->orderBy('id')
            ->get([
                'id', 'device_id', 'unit_code', 'name', 'owner_user_id', 'api_token_hint',
                'connectivity_status', 'device_status', 'firmware_version',
                'last_seen_at', 'last_api_request_at', 'last_api_response_code', 'last_error_message', 'is_active',
            ]);

        $recentLogs = ApiRequestLog::orderByDesc('created_at')->limit(50)->get();
        $errorLogs = ApiRequestLog::where('status_code', '>=', 400)->orderByDesc('created_at')->limit(30)->get();

        return response()->json([
            'config' => [
                'api_base_url' => $baseUrl,
                'api_version' => 'v1',
                'auth_scheme' => 'Per-Device Hashed Token (Header: X-Device-Token + X-Device-Id)',
                'tls_required' => true,
                'endpoints' => [
                    ['group' => 'Device Management', 'method' => 'POST', 'path' => '/api/v1/devices/register', 'desc' => 'Registrasi perangkat baru (Super Admin)'],
                    ['group' => 'Device Management', 'method' => 'GET', 'path' => '/api/v1/devices', 'desc' => 'Daftar perangkat terotorisasi'],
                    ['group' => 'Device Management', 'method' => 'GET', 'path' => '/api/v1/devices/{device_id}', 'desc' => 'Profil & kapabilitas perangkat'],
                    ['group' => 'Device Management', 'method' => 'POST', 'path' => '/api/v1/devices/{device_id}/heartbeat', 'desc' => 'Heartbeat & polling perintah dari ESP8266'],
                    ['group' => 'Device Management', 'method' => 'GET', 'path' => '/api/v1/devices/{device_id}/status', 'desc' => 'Status koneksi, FSM & aktuator terakhir'],
                    ['group' => 'Telemetry', 'method' => 'POST', 'path' => '/api/v1/devices/{device_id}/telemetry', 'desc' => 'Ingesti telemetry & batch offline queue ESP8266'],
                    ['group' => 'Telemetry', 'method' => 'GET', 'path' => '/api/v1/devices/{device_id}/telemetry/latest', 'desc' => 'Pembacaan sensor terbaru'],
                    ['group' => 'Telemetry', 'method' => 'GET', 'path' => '/api/v1/devices/{device_id}/telemetry', 'desc' => 'Histori telemetry dengan filter waktu'],
                    ['group' => 'Configuration', 'method' => 'GET/PUT', 'path' => '/api/v1/devices/{device_id}/configuration', 'desc' => 'Baca/perbarui konfigurasi berversi'],
                    ['group' => 'Command', 'method' => 'POST', 'path' => '/api/v1/devices/{device_id}/commands', 'desc' => 'Kirim perintah aktuator tervalidasi interlock'],
                    ['group' => 'Command', 'method' => 'POST', 'path' => '/api/v1/commands/{command_id}/ack', 'desc' => 'Konfirmasi eksekusi (ACK) dari kontroler'],
                ],
            ],
            'devices' => $devices,
            'recent_logs' => $recentLogs,
            'error_logs' => $errorLogs,
            'stats' => [
                'total_requests_logged' => ApiRequestLog::count(),
                'error_requests_logged' => ApiRequestLog::where('status_code', '>=', 400)->count(),
                'last_api_request' => $recentLogs->first(),
            ],
        ]);
    }

    /**
     * Section 4: Full User Management CRUD + Search/Filter/Pagination + Detail Page
     */
    public function users(Request $request): JsonResponse
    {
        $query = User::with(['devices:id,device_id,unit_code,name,owner_user_id,device_status,last_seen_at'])
            ->withCount(['devices', 'projects', 'projectFiles'])
            ->orderByDesc('created_at');

        if ($request->filled('search')) {
            $s = $request->query('search');
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhere('email', 'like', "%{$s}%")
                    ->orWhere('phone', 'like', "%{$s}%");
            });
        }

        if ($request->filled('role')) {
            $query->where('role', $request->query('role'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }

        if ($request->query('device_filter') === 'with_devices') {
            $query->has('devices');
        } elseif ($request->query('device_filter') === 'without_devices') {
            $query->doesntHave('devices');
        }

        if ($request->filled('registered_from')) {
            $query->where('created_at', '>=', $request->query('registered_from'));
        }
        if ($request->filled('registered_to')) {
            $query->where('created_at', '<=', $request->query('registered_to') . ' 23:59:59');
        }

        $perPage = min(50, max(5, (int) $request->query('per_page', 15)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'users' => $paginated->items(),
            'pagination' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'total' => $paginated->total(),
                'per_page' => $paginated->perPage(),
            ],
        ]);
    }

    public function userDetail(int $id): JsonResponse
    {
        $user = User::with([
            'devices.trays.activeCultivation.cropProfile',
            'projects.files',
        ])->findOrFail($id);

        $deviceIds = $user->devices->pluck('id');

        $cultivations = Cultivation::with(['device:id,device_id,unit_code', 'tray:id,name', 'cropProfile:id,crop,cultivar', 'harvestRecords'])
            ->whereIn('device_id', $deviceIds)
            ->orderByDesc('sowing_at')
            ->limit(20)
            ->get();

        $assignmentHistory = DeviceAssignment::with(['device:id,device_id,name', 'assigner:id,name'])
            ->where('user_id', $user->id)
            ->orderByDesc('assigned_at')
            ->limit(25)
            ->get();

        $activityLogs = AuditLog::where('actor_id', $user->id)
            ->orWhere(fn ($q) => $q->where('target_type', 'user')->where('target_id', (string) $user->id))
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        return response()->json([
            'user' => $user,
            'cultivation_overview' => [
                'total_cycles' => Cultivation::whereIn('device_id', $deviceIds)->count(),
                'active_cycles' => Cultivation::whereIn('device_id', $deviceIds)->where('status', 'active')->count(),
                'total_harvests' => HarvestRecord::whereIn('cultivation_id', Cultivation::whereIn('device_id', $deviceIds)->pluck('id'))->count(),
                'recent_cultivations' => $cultivations,
            ],
            'assignment_history' => $assignmentHistory,
            'system_activity' => $activityLogs,
        ]);
    }

    public function createUser(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:32'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['sometimes', 'in:user,super_admin'],
            'status' => ['sometimes', 'in:active,inactive'],
            'admin_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'] ?? 'user',
            'status' => $validated['status'] ?? 'active',
            'timezone' => 'Asia/Jakarta',
            'admin_notes' => $validated['admin_notes'] ?? null,
            'email_verified_at' => now(),
        ]);

        // Auto-create isolated default project workspace for new User
        if ($user->role === 'user') {
            \App\Models\Project::create([
                'project_code' => sprintf('PRJ-U%03d-01', $user->id),
                'owner_id' => $user->id,
                'name' => "Workspace Proyek {$user->name}",
                'description' => 'Ruang penyimpanan file proyek terisolasi otomatis.',
                'storage_prefix' => sprintf('projects/user-%03d', $user->id),
                'status' => 'active',
            ]);
        }

        AuditService::log($request->user(), 'user.created', 'user', (string) $user->id, null, [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'status' => $user->status,
        ], 'api', $request);

        return response()->json(['message' => 'Akun pengguna berhasil dibuat.', 'user' => $user], 201);
    }

    public function updateUser(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $before = $user->only(['name', 'email', 'phone', 'status', 'admin_notes']);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'email' => ['sometimes', 'email', "unique:users,email,{$user->id}"],
            'phone' => ['nullable', 'string', 'max:32'],
            'status' => ['sometimes', 'in:active,inactive'],
            'admin_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $user->fill($validated)->save();

        // Revoke active API tokens immediately if user is deactivated (Section 10)
        if ($user->status !== 'active') {
            $user->apiTokens()->delete();
        }

        AuditService::log($request->user(), 'user.updated', 'user', (string) $user->id, $before, $user->only(array_keys($before)), 'api', $request);

        return response()->json(['message' => 'Data pengguna berhasil diperbarui.', 'user' => $user]);
    }

    public function resetUserPassword(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $validated = $request->validate([
            'new_password' => ['required', 'string', 'min:8'],
        ]);

        $user->forceFill(['password' => Hash::make($validated['new_password'])])->save();
        $user->apiTokens()->delete(); // force re-login for security

        AuditService::log($request->user(), 'user.password_reset', 'user', (string) $user->id, null, ['email' => $user->email], 'api', $request);

        return response()->json(['message' => "Password {$user->name} berhasil direset dan sesi lama telah dicabut."]);
    }

    /**
     * Section 4.2 Delete/Deactivate User: check owned devices, preserve historical telemetry, soft-deactivate.
     */
    public function deactivateUser(Request $request, int $id): JsonResponse
    {
        $user = User::withCount('devices')->findOrFail($id);

        if ((int) $user->id === (int) $request->user()->id) {
            return response()->json(['message' => 'Tidak dapat menonaktifkan akun Super Admin Anda sendiri.'], 422);
        }

        $unassignFirst = $request->boolean('unassign_devices', false);
        if ($user->devices_count > 0 && ! $unassignFirst) {
            return response()->json([
                'message' => "User ini masih memiliki {$user->devices_count} perangkat aktif. Lepaskan (unassign) perangkat terlebih dahulu atau konfirmasi unassign otomatis.",
                'owned_devices_count' => $user->devices_count,
                'requires_unassign' => true,
            ], 422);
        }

        if ($user->devices_count > 0 && $unassignFirst) {
            foreach ($user->devices as $dev) {
                $this->assignmentService->unassign($dev, $request->user(), 'Auto-unassigned saat penonaktifan akun User', $request);
            }
        }

        $user->forceFill(['status' => 'inactive'])->save();
        $user->apiTokens()->delete();

        if ($request->boolean('soft_delete', false)) {
            $user->delete();
        }

        AuditService::log($request->user(), 'user.deactivated', 'user', (string) $user->id, null, [
            'email' => $user->email,
            'soft_deleted' => $request->boolean('soft_delete', false),
            'historical_data_preserved' => true,
        ], 'api', $request);

        return response()->json([
            'message' => "Akun {$user->name} dinonaktifkan. Seluruh data telemetry dan budidaya historis tetap terjaga.",
        ]);
    }

    /**
     * Section 5.2 & 5.3: Advanced Data Explorer + Dataset Quality Check (Data Kebutuhan TA)
     */
    public function dataExplorer(Request $request): JsonResponse
    {
        $telemetryQuery = TelemetryReading::with([
            'device:id,device_id,unit_code,product_id',
            'ownerUser:id,name,email',
            'cultivation:id,cultivation_code,batch_id,crop_profile_id',
            'cultivation.cropProfile:id,crop,cultivar',
        ])->orderByDesc('received_at');

        if ($request->filled('user_id')) {
            $telemetryQuery->where('owner_user_id', (int) $request->query('user_id'));
        }
        if ($request->filled('device_id')) {
            $dev = Device::where('device_id', $request->query('device_id'))->first();
            if ($dev) {
                $telemetryQuery->where('device_id', $dev->id);
            }
        }
        if ($request->filled('product_id')) {
            $telemetryQuery->whereHas('device', fn ($q) => $q->where('product_id', $request->query('product_id')));
        }
        if ($request->filled('cultivation_id')) {
            $cult = Cultivation::where('cultivation_code', $request->query('cultivation_id'))->first();
            if ($cult) {
                $telemetryQuery->where('cultivation_id', $cult->id);
            }
        }
        if ($request->filled('tray_code')) {
            $telemetryQuery->where('tray_code', $request->query('tray_code'));
        }
        if ($request->filled('crop')) {
            $crop = $request->query('crop');
            $telemetryQuery->whereHas('cultivation.cropProfile', fn ($q) => $q->where('crop', 'like', "%{$crop}%"));
        }
        if ($request->filled('from')) {
            $telemetryQuery->where('received_at', '>=', $request->query('from'));
        }
        if ($request->filled('to')) {
            $telemetryQuery->where('received_at', '<=', $request->query('to') . ' 23:59:59');
        }
        if ($request->query('data_status') === 'invalid') {
            $telemetryQuery->where(fn ($q) => $q->whereNull('ph')->orWhereNull('water_temp_c')->orWhereNull('air_temp_c')->orWhereNull('humidity_pct')->orWhereNull('light_lux'));
        } elseif ($request->query('data_status') === 'valid') {
            $telemetryQuery->whereNotNull('ph')->whereNotNull('water_temp_c')->whereNotNull('air_temp_c')->whereNotNull('humidity_pct')->whereNotNull('light_lux');
        }

        $totalFiltered = (clone $telemetryQuery)->count();
        $sensorRecords = $telemetryQuery->limit(min(250, (int) $request->query('limit', 100)))->get();

        // Dataset Quality Metrics (Section 5.3)
        $allTotal = TelemetryReading::count();
        $missing = [
            'ph' => TelemetryReading::whereNull('ph')->count(),
            'tds_ppm' => TelemetryReading::whereNull('tds_ppm')->count(),
            'water_temp_c' => TelemetryReading::whereNull('water_temp_c')->count(),
            'air_temp_c' => TelemetryReading::whereNull('air_temp_c')->count(),
            'humidity_pct' => TelemetryReading::whereNull('humidity_pct')->count(),
            'light_lux' => TelemetryReading::whereNull('light_lux')->count(),
        ];
        $invalidPh = TelemetryReading::whereNotNull('ph')->where(fn ($q) => $q->where('ph', '<', 0)->orWhere('ph', '>', 14))->count();

        $operations = Command::with(['device:id,device_id,unit_code', 'actor:id,name'])
            ->orderByDesc('created_at')
            ->limit(60)
            ->get();

        $cultivations = Cultivation::with(['device:id,device_id,unit_code,owner_user_id', 'device.ownerUser:id,name', 'tray:id,tray_code,name', 'cropProfile:id,crop,cultivar', 'harvestRecords'])
            ->orderByDesc('sowing_at')
            ->limit(60)
            ->get();

        $predictions = AiPrediction::with(['device:id,device_id,unit_code', 'cultivation:id,cultivation_code,batch_id', 'model:id,model_code,name'])
            ->orderByDesc('predicted_at')
            ->limit(50)
            ->get();

        $feedbacks = OperatorFeedback::with(['recommendation:id,recommendation_code,title,category,confidence', 'actor:id,name'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return response()->json([
            'filters_meta' => [
                'users' => User::where('role', 'user')->orderBy('name')->get(['id', 'name', 'email']),
                'devices' => Device::orderBy('id')->get(['id', 'device_id', 'unit_code', 'name']),
                'crops' => \App\Models\CropProfile::orderBy('crop')->pluck('crop')->unique()->values(),
            ],
            'quality_report' => [
                'total_records' => $allTotal,
                'filtered_records' => $totalFiltered,
                'missing_values' => $missing,
                'invalid_range_readings' => $invalidPh,
                'duplicate_event_ids' => 0, // enforced by unique index (device_id, event_id)
                'completeness_pct' => $allTotal > 0 ? round((1 - (array_sum($missing) / ($allTotal * 6))) * 100, 2) : 100,
                'by_device' => TelemetryReading::select('device_id', DB::raw('COUNT(*) as total'))
                    ->groupBy('device_id')
                    ->with('device:id,device_id,unit_code')
                    ->get(),
            ],
            'sensor_data' => $sensorRecords,
            'device_operations' => $operations,
            'cultivation_data' => $cultivations,
            'ai_predictions' => $predictions,
            'operational_feedback' => $feedbacks,
        ]);
    }

    /**
     * Section 5.4: Research Analytics Dashboard (KPIs + Chart series)
     */
    public function researchAnalytics(): JsonResponse
    {
        $totalCycles = Cultivation::count();
        $harvests = HarvestRecord::with(['cultivation.cropProfile:id,crop,cultivar', 'cultivation.device:id,device_id,unit_code'])->get();
        $avgHarvestG = $harvests->count() > 0 ? round($harvests->avg('fresh_mass_g'), 2) : 0;

        $completedCycles = Cultivation::whereNotNull('closed_at')->get();
        $avgDurationDays = $completedCycles->count() > 0
            ? round($completedCycles->avg(fn ($c) => $c->sowing_at->diffInDays($c->closed_at)), 1)
            : 0;

        $totalDevices = max(1, Device::count());
        $onlineDevices = Device::get()->filter(fn ($d) => $d->computed_status === 'online')->count();
        $uptimePct = round(($onlineDevices / $totalDevices) * 100, 1);

        $anomaliesCount = DeviceEvent::whereIn('severity', ['warning', 'error', 'critical'])->count();
        $totalRecs = AiRecommendation::whereIn('status', ['approved', 'rejected'])->count();
        $approvedRecs = AiRecommendation::where('status', 'approved')->count();
        $acceptanceRate = $totalRecs > 0 ? round(($approvedRecs / $totalRecs) * 100, 1) : 100;
        $overrides = OperatorFeedback::where('manual_override', true)->count();
        $overrideRate = $totalRecs > 0 ? round(($overrides / $totalRecs) * 100, 1) : 0;

        // Harvest by batch chart
        $harvestByBatch = $harvests->map(fn ($h) => [
            'batch' => $h->cultivation?->batch_id ?? $h->harvest_code,
            'crop' => $h->cultivation?->cropProfile?->crop ?? 'Unknown',
            'device' => $h->cultivation?->device?->unit_code ?? '—',
            'fresh_mass_g' => $h->fresh_mass_g,
            'germination_pct' => $h->germination_pct,
        ])->values();

        // Harvest average by variety
        $byVariety = $harvests->groupBy(fn ($h) => $h->cultivation?->cropProfile?->crop ?? 'Lainnya')
            ->map(fn ($group, $crop) => [
                'crop' => $crop,
                'batches' => $group->count(),
                'avg_fresh_mass_g' => round($group->avg('fresh_mass_g'), 2),
                'avg_germination_pct' => round($group->avg('germination_pct') ?? 0, 1),
            ])->values();

        // Predicted vs Actual AI evaluation
        $predVsActual = AiPrediction::with('cultivation:id,batch_id')
            ->orderBy('predicted_at')
            ->get()
            ->map(fn ($p) => [
                'code' => $p->prediction_code,
                'batch' => $p->cultivation?->batch_id ?? $p->prediction_code,
                'predicted' => $p->predicted_value,
                'actual' => $p->actual_value,
                'error_g' => $p->actual_value !== null ? round(abs($p->actual_value - $p->predicted_value), 2) : null,
            ]);

        $evaluatedPreds = $predVsActual->filter(fn ($p) => $p['actual'] !== null);
        $liveMae = $evaluatedPreds->count() > 0 ? round($evaluatedPreds->avg('error_g'), 2) : null;

        // Sensor stability (std-like range on pH & temp)
        $phStats = TelemetryReading::selectRaw('AVG(ph) as avg_ph, MIN(ph) as min_ph, MAX(ph) as max_ph')->first();

        return response()->json([
            'kpis' => [
                'total_cultivation_cycles' => $totalCycles,
                'total_harvest_records' => $harvests->count(),
                'avg_harvest_mass_g' => $avgHarvestG,
                'avg_growth_duration_days' => $avgDurationDays,
                'device_uptime_pct' => $uptimePct,
                'anomaly_count' => $anomaliesCount,
                'recommendation_acceptance_rate' => $acceptanceRate,
                'operator_override_rate' => $overrideRate,
                'ai_live_mae_g' => $liveMae,
                'ph_stability_span' => ($phStats && $phStats->max_ph !== null) ? round($phStats->max_ph - $phStats->min_ph, 2) : 0,
            ],
            'charts' => [
                'harvest_by_batch' => $harvestByBatch,
                'harvest_by_variety' => $byVariety,
                'prediction_vs_actual' => $predVsActual,
            ],
        ]);
    }

    /**
     * Section 5.6: Audited Export (CSV or Excel-ready .xls) for multiple dataset types
     */
    public function exportDataset(Request $request): StreamedResponse
    {
        $type = $request->query('type', 'raw_sensor');
        $format = $request->query('format', 'csv'); // csv | xls
        $deviceCode = $request->query('device_id');
        $userId = $request->query('user_id');
        $reason = $request->query('reason', 'Super Admin TA/Research Dataset Export');

        AuditService::log(
            $request->user(),
            'dataset.exported',
            $type,
            $deviceCode ?? ($userId ? "user-{$userId}" : 'ALL'),
            null,
            [
                'type' => $type,
                'format' => $format,
                'device_id' => $deviceCode,
                'user_id' => $userId,
                'from' => $request->query('from'),
                'to' => $request->query('to'),
                'reason' => $reason,
            ],
            'api',
            $request
        );

        [$headers, $rows] = $this->buildExportDataset($type, $request);
        $ext = $format === 'xls' ? 'xls' : 'csv';
        $filename = "agronex-mivora-{$type}-" . now()->format('Ymd-His') . ".{$ext}";

        if ($format === 'xls') {
            return response()->streamDownload(function () use ($headers, $rows, $type) {
                echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
                echo "<Workbook xmlns=\"urn:schemas-microsoft-com:office:spreadsheet\" xmlns:ss=\"urn:schemas-microsoft-com:office:spreadsheet\">\n";
                echo '<Worksheet ss:Name="' . htmlspecialchars(substr($type, 0, 28)) . "\"><Table>\n";
                echo '<Row>';
                foreach ($headers as $h) {
                    echo '<Cell><Data ss:Type="String">' . htmlspecialchars((string) $h) . '</Data></Cell>';
                }
                echo "</Row>\n";
                foreach ($rows as $row) {
                    echo '<Row>';
                    foreach ($row as $cell) {
                        $isNum = is_int($cell) || is_float($cell);
                        $t = $isNum ? 'Number' : 'String';
                        echo "<Cell><Data ss:Type=\"{$t}\">" . htmlspecialchars((string) ($cell ?? '')) . '</Data></Cell>';
                    }
                    echo "</Row>\n";
                }
                echo "</Table></Worksheet></Workbook>";
            }, $filename, ['Content-Type' => 'application/vnd.ms-excel']);
        }

        return response()->streamDownload(function () use ($headers, $rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, $headers);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    private function buildExportDataset(string $type, Request $request): array
    {
        if ($type === 'harvests') {
            $headers = ['harvest_code', 'cultivation_code', 'batch_id', 'device_id', 'crop', 'cultivar', 'fresh_mass_g', 'dry_mass_g', 'germination_pct', 'quality_grade', 'harvested_at'];
            $rows = HarvestRecord::with(['cultivation.device', 'cultivation.cropProfile'])->orderByDesc('harvested_at')->get()->map(fn ($h) => [
                $h->harvest_code, $h->cultivation?->cultivation_code, $h->cultivation?->batch_id,
                $h->cultivation?->device?->device_id, $h->cultivation?->cropProfile?->crop, $h->cultivation?->cropProfile?->cultivar,
                $h->fresh_mass_g, $h->dry_mass_g, $h->germination_pct, $h->quality_grade, $h->harvested_at?->toIso8601String(),
            ])->all();

            return [$headers, $rows];
        }

        if ($type === 'cultivations') {
            $headers = ['cultivation_code', 'device_id', 'tray_code', 'batch_id', 'crop', 'status', 'current_stage', 'sowing_density_g', 'sowing_at', 'closed_at'];
            $rows = Cultivation::with(['device', 'tray', 'cropProfile'])->orderByDesc('sowing_at')->get()->map(fn ($c) => [
                $c->cultivation_code, $c->device?->device_id, $c->tray?->tray_code, $c->batch_id,
                $c->cropProfile?->crop, $c->status, $c->current_stage, $c->sowing_density_g,
                $c->sowing_at?->toIso8601String(), $c->closed_at?->toIso8601String(),
            ])->all();

            return [$headers, $rows];
        }

        if ($type === 'ai_predictions') {
            $headers = ['prediction_code', 'device_id', 'cultivation_code', 'model_version', 'target_metric', 'predicted_value', 'actual_value', 'confidence', 'uncertainty', 'predicted_at'];
            $rows = AiPrediction::with(['device', 'cultivation'])->orderByDesc('predicted_at')->get()->map(fn ($p) => [
                $p->prediction_code, $p->device?->device_id, $p->cultivation?->cultivation_code, $p->model_version,
                $p->target_metric, $p->predicted_value, $p->actual_value, $p->confidence, $p->uncertainty, $p->predicted_at?->toIso8601String(),
            ])->all();

            return [$headers, $rows];
        }

        if ($type === 'model_evaluation') {
            $headers = ['model_code', 'name', 'version', 'model_type', 'algorithm', 'dataset_version', 'validation_method', 'deployment_status', 'metrics_json', 'evaluated_at'];
            $rows = ModelRegistry::orderByDesc('created_at')->get()->map(fn ($m) => [
                $m->model_code, $m->name, $m->version, $m->model_type, $m->algorithm, $m->dataset_version,
                $m->validation_method, $m->deployment_status, json_encode($m->metrics), $m->evaluated_at?->toIso8601String(),
            ])->all();

            return [$headers, $rows];
        }

        // Default: raw_sensor
        $headers = [
            'event_id', 'device_id', 'owner_user_id', 'cultivation_code', 'tray_code',
            'firmware_version', 'fsm_state', 'time_quality', 'device_at', 'received_at',
            'ph', 'tds_ppm', 'ec_us_cm', 'water_temp_c', 'air_temp_c', 'humidity_pct', 'light_lux',
        ];
        $query = TelemetryReading::with(['device:id,device_id', 'cultivation:id,cultivation_code'])->orderBy('id');
        if ($request->filled('device_id')) {
            $dev = Device::where('device_id', $request->query('device_id'))->first();
            if ($dev) {
                $query->where('device_id', $dev->id);
            }
        }
        if ($request->filled('user_id')) {
            $query->where('owner_user_id', (int) $request->query('user_id'));
        }
        if ($request->filled('from')) {
            $query->where('received_at', '>=', $request->query('from'));
        }
        if ($request->filled('to')) {
            $query->where('received_at', '<=', $request->query('to') . ' 23:59:59');
        }

        $rows = $query->limit(5000)->get()->map(fn ($r) => [
            $r->event_id, $r->device?->device_id, $r->owner_user_id, $r->cultivation?->cultivation_code,
            $r->tray_code, $r->firmware_version, $r->fsm_state, $r->time_quality,
            $r->device_at?->toIso8601String(), $r->received_at?->toIso8601String(),
            $r->ph, $r->tds_ppm, $r->ec_us_cm, $r->water_temp_c, $r->air_temp_c, $r->humidity_pct, $r->light_lux,
        ])->all();

        return [$headers, $rows];
    }
}

