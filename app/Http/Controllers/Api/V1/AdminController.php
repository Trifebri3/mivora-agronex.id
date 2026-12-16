<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Device;
use App\Models\ModelRegistry;
use App\Models\Site;
use App\Models\TelemetryReading;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminController extends Controller
{
    public function users(): JsonResponse
    {
        return response()->json([
            'users' => User::with('assignedDevices:id,device_id,name')
                ->orderBy('id')
                ->get(['id', 'name', 'email', 'role', 'status', 'phone', 'timezone', 'last_login_at', 'created_at']),
            'sites' => Site::orderBy('id')->get(),
        ]);
    }

    public function storeUser(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', 'in:admin,user'],
            'phone' => ['nullable', 'string', 'max:32'],
            'device_ids' => ['nullable', 'array'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'status' => 'active',
            'phone' => $validated['phone'] ?? null,
            'timezone' => 'Asia/Jakarta',
            'email_verified_at' => now(),
        ]);

        if (! empty($validated['device_ids'])) {
            $devices = Device::whereIn('device_id', $validated['device_ids'])->pluck('id');
            $user->assignedDevices()->sync($devices);
        }

        AuditService::log($request->user(), 'user.created', 'user', (string) $user->id, null, ['email' => $user->email, 'role' => $user->role], 'api', $request);

        return response()->json(['message' => 'Pengguna berhasil ditambahkan.', 'user' => $user], 201);
    }

    public function updateUser(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $before = $user->only(['name', 'role', 'status']);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'role' => ['sometimes', 'in:admin,user'],
            'status' => ['sometimes', 'in:active,inactive'],
            'phone' => ['nullable', 'string', 'max:32'],
            'device_ids' => ['nullable', 'array'],
        ]);

        $deviceCodes = $validated['device_ids'] ?? null;
        unset($validated['device_ids']);

        $user->fill($validated)->save();

        if ($deviceCodes !== null) {
            $ids = Device::whereIn('device_id', $deviceCodes)->pluck('id');
            $user->assignedDevices()->sync($ids);
        }

        AuditService::log($request->user(), 'user.updated', 'user', (string) $user->id, $before, $user->only(['name', 'role', 'status']), 'api', $request);

        return response()->json(['message' => 'Data pengguna diperbarui.', 'user' => $user->fresh('assignedDevices:id,device_id,name')]);
    }

    public function dataExplorer(Request $request): JsonResponse
    {
        $query = TelemetryReading::with(['device:id,device_id,unit_code', 'cultivation:id,cultivation_code,batch_id'])
            ->orderByDesc('received_at');

        if ($request->filled('device_id')) {
            $device = Device::where('device_id', $request->query('device_id'))->first();
            if ($device) {
                $query->where('device_id', $device->id);
            }
        }

        if ($request->filled('from')) {
            $query->where('received_at', '>=', $request->query('from'));
        }
        if ($request->filled('to')) {
            $query->where('received_at', '<=', $request->query('to'));
        }

        $rows = $query->limit(min(500, (int) $request->query('limit', 120)))->get();

        $totalRows = TelemetryReading::count();
        $invalidCount = $rows->filter(function ($r) {
            return collect($r->sensor_quality ?? [])->contains(fn ($q) => $q !== 'valid');
        })->count();

        return response()->json([
            'total_records' => $totalRows,
            'sample_count' => $rows->count(),
            'quality_warnings' => $invalidCount,
            'records' => $rows,
        ]);
    }

    public function exportDataset(Request $request): StreamedResponse
    {
        $deviceCode = $request->query('device_id');
        $reason = $request->query('reason', 'Admin analytical export');

        AuditService::log(
            $request->user(),
            'dataset.exported',
            'telemetry',
            $deviceCode ?? 'ALL',
            null,
            ['reason' => $reason, 'from' => $request->query('from'), 'to' => $request->query('to')],
            'api',
            $request
        );

        $filename = 'agronex-mivora-dataset-' . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($request, $deviceCode) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'event_id', 'device_id', 'cultivation_code', 'firmware_version', 'fsm_state',
                'time_quality', 'device_at', 'received_at', 'ph', 'tds_ppm', 'ec_us_cm',
                'water_temp_c', 'air_temp_c', 'humidity_pct', 'light_lux', 'sensor_quality_json', 'actuators_json',
            ]);

            $query = TelemetryReading::with(['device:id,device_id', 'cultivation:id,cultivation_code'])->orderBy('id');
            if ($deviceCode) {
                $device = Device::where('device_id', $deviceCode)->first();
                if ($device) {
                    $query->where('device_id', $device->id);
                }
            }
            if ($request->filled('from')) {
                $query->where('received_at', '>=', $request->query('from'));
            }
            if ($request->filled('to')) {
                $query->where('received_at', '<=', $request->query('to'));
            }

            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $r) {
                    fputcsv($out, [
                        $r->event_id,
                        $r->device?->device_id,
                        $r->cultivation?->cultivation_code,
                        $r->firmware_version,
                        $r->fsm_state,
                        $r->time_quality,
                        $r->device_at?->toIso8601String(),
                        $r->received_at?->toIso8601String(),
                        $r->ph,
                        $r->tds_ppm,
                        $r->ec_us_cm,
                        $r->water_temp_c,
                        $r->air_temp_c,
                        $r->humidity_pct,
                        $r->light_lux,
                        json_encode($r->sensor_quality),
                        json_encode($r->actuators),
                    ]);
                }
            });

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    public function models(): JsonResponse
    {
        return response()->json([
            'models' => ModelRegistry::with('approver:id,name')->orderByDesc('created_at')->get(),
        ]);
    }

    public function storeModel(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'version' => ['required', 'string', 'max:32'],
            'task' => ['required', 'string', 'max:64'],
            'algorithm' => ['required', 'string', 'max:80'],
            'dataset_version' => ['nullable', 'string', 'max:64'],
            'metrics' => ['nullable', 'array'],
            'deployment_status' => ['required', 'in:staging,active,archived,rolled_back'],
        ]);

        $model = ModelRegistry::create(array_merge($validated, [
            'model_code' => 'MDL-' . strtoupper(Str::random(6)),
            'approved_by' => $request->user()->id,
            'evaluated_at' => now(),
        ]));

        AuditService::log($request->user(), 'model.registered', 'model_registry', $model->model_code, null, $validated, 'api', $request);

        return response()->json(['message' => 'Model AI berhasil didaftarkan.', 'model' => $model], 201);
    }

    public function updateModel(Request $request, string $model_code): JsonResponse
    {
        $model = ModelRegistry::where('model_code', $model_code)->firstOrFail();
        $before = $model->only(['deployment_status']);

        $validated = $request->validate([
            'deployment_status' => ['required', 'in:staging,active,archived,rolled_back'],
        ]);

        $model->forceFill([
            'deployment_status' => $validated['deployment_status'],
            'approved_by' => $request->user()->id,
        ])->save();

        AuditService::log($request->user(), 'model.deployment_changed', 'model_registry', $model->model_code, $before, $validated, 'api', $request);

        return response()->json(['message' => 'Status deployment model diperbarui.', 'model' => $model]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $logs = AuditLog::orderByDesc('id')
            ->limit(min(200, (int) $request->query('limit', 80)))
            ->get();

        return response()->json(['audit_logs' => $logs]);
    }
}

