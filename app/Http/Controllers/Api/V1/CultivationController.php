<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CropProfile;
use App\Models\Cultivation;
use App\Models\Device;
use App\Models\HarvestRecord;
use App\Models\Product;
use App\Models\Tray;
use App\Services\AuditService;
use App\Services\CultivationPlannerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CultivationController extends Controller
{
    public function products(): JsonResponse
    {
        return response()->json([
            'products' => Product::withCount('devices')->orderBy('id')->get(),
        ]);
    }

    public function showProduct(string $product_id): JsonResponse
    {
        $product = Product::where('product_id', $product_id)->withCount('devices')->firstOrFail();

        return response()->json(['product' => $product]);
    }

    public function trays(Request $request): JsonResponse
    {
        $deviceCode = $request->query('device_id');
        $query = Tray::with(['device:id,device_id,name', 'activeCultivation.cropProfile'])
            ->orderBy('device_id')
            ->orderBy('tray_number');

        if ($deviceCode) {
            $device = Device::where('device_id', $deviceCode)->firstOrFail();
            if (! $request->user()->canAccessDevice($device)) {
                abort(403, 'Tidak diizinkan mengakses perangkat ini.');
            }
            $query->where('device_id', $device->id);
        } elseif (! $request->user()->isSuperAdmin()) {
            $userId = $request->user()->id;
            $query->whereHas('device', fn ($dq) => $dq->where('owner_user_id', $userId));
        }

        return response()->json(['trays' => $query->get()]);
    }

    public function updateTrayLighting(Request $request, string $tray_code): JsonResponse
    {
        $tray = Tray::with('device')->where('tray_code', $tray_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($tray->device)) {
            abort(403, 'Tidak memiliki izin mengubah jadwal lampu tray ini.');
        }

        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i'],
            'photoperiod_hours' => ['required', 'numeric', 'min:0', 'max:24'],
            'manual_override' => ['sometimes', 'boolean'],
        ]);

        $before = $tray->light_schedule;
        $tray->forceFill(['light_schedule' => $validated])->save();

        AuditService::log($request->user(), 'lighting.schedule_updated', 'tray', $tray->tray_code, $before, $validated, 'api', $request);

        return response()->json([
            'message' => "Jadwal pencahayaan {$tray->name} berhasil diperbarui.",
            'tray' => $tray,
        ]);
    }

    public function cropProfiles(): JsonResponse
    {
        return response()->json([
            'crop_profiles' => CropProfile::orderBy('crop')->get(),
        ]);
    }

    public function storeCropProfile(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'crop' => ['required', 'string', 'max:100'],
            'cultivar' => ['required', 'string', 'max:120'],
            'nutrient_protocol' => ['required', 'in:water_only,nutrient_assisted'],
            'cycle_days' => ['required', 'integer', 'min:3', 'max:45'],
            'target_ranges' => ['required', 'array'],
            'watering_policy' => ['nullable', 'array'],
            'lighting_policy' => ['nullable', 'array'],
            'nutrient_policy' => ['nullable', 'array'],
            'harvest_criteria' => ['nullable', 'array'],
            'source_reference' => ['nullable', 'string', 'max:255'],
        ]);

        $code = 'PROF-' . strtoupper(Str::slug($validated['crop'], '')) . '-' . strtoupper(Str::random(3));

        $profile = CropProfile::create(array_merge($validated, [
            'profile_code' => $code,
            'version' => '1.0',
            'is_approved' => true,
            'approved_by' => $request->user()->id,
            'approved_at' => now(),
        ]));

        AuditService::log($request->user(), 'crop_profile.created', 'crop_profile', $profile->profile_code, null, $validated, 'api', $request);

        return response()->json(['message' => 'Profil tanaman berhasil ditambahkan.', 'crop_profile' => $profile], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $query = Cultivation::with(['device:id,device_id,name', 'tray:id,tray_code,tray_number,name', 'cropProfile', 'harvestRecords'])
            ->orderByDesc('sowing_at');

        if ($request->filled('device_id')) {
            $device = Device::where('device_id', $request->query('device_id'))->firstOrFail();
            if (! $request->user()->canAccessDevice($device)) {
                abort(403);
            }
            $query->where('device_id', $device->id);
        } elseif (! $request->user()->isSuperAdmin()) {
            $userId = $request->user()->id;
            $query->whereHas('device', fn ($dq) => $dq->where('owner_user_id', $userId));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }

        return response()->json(['cultivations' => $query->limit(100)->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'device_id' => ['required', 'string', 'exists:devices,device_id'],
            'tray_id' => ['required', 'exists:trays,id'],
            'crop_profile_id' => ['required', 'exists:crop_profiles,id'],
            'batch_id' => ['nullable', 'string', 'max:64'],
            'seed_lot' => ['nullable', 'string', 'max:100'],
            'medium' => ['nullable', 'string', 'max:100'],
            'sowing_density_g' => ['nullable', 'numeric', 'min:1', 'max:1000'],
            'sowing_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $device = Device::where('device_id', $validated['device_id'])->firstOrFail();
        if (! $request->user()->canAccessDevice($device)) {
            abort(403, 'Tidak memiliki izin membuat siklus di perangkat ini.');
        }

        $tray = Tray::where('id', $validated['tray_id'])->where('device_id', $device->id)->firstOrFail();
        $profile = CropProfile::findOrFail($validated['crop_profile_id']);

        // Close any existing active cycle on this tray
        Cultivation::where('tray_id', $tray->id)->where('status', 'active')->update([
            'status' => 'harvested',
            'closed_at' => now(),
        ]);

        $sowingAt = isset($validated['sowing_at']) ? \Carbon\Carbon::parse($validated['sowing_at']) : now();

        $cultivation = Cultivation::create([
            'cultivation_code' => 'CULT-' . now()->format('Y') . '-' . strtoupper(Str::random(5)),
            'device_id' => $device->id,
            'tray_id' => $tray->id,
            'crop_profile_id' => $profile->id,
            'batch_id' => ($validated['batch_id'] ?? null) ?: ('BATCH-' . $device->unit_code . '-' . now()->format('md')),
            'seed_lot' => $validated['seed_lot'] ?? null,
            'medium' => $validated['medium'] ?? 'Kain flanel budidaya',
            'sowing_density_g' => $validated['sowing_density_g'] ?? 30.0,
            'current_stage' => 'germination',
            'status' => 'active',
            'sowing_at' => $sowingAt,
            'expected_harvest_at' => $sowingAt->copy()->addDays($profile->cycle_days),
            'notes' => $validated['notes'] ?? null,
            'observations' => [],
            'created_by' => $request->user()->id,
        ]);

        $tray->forceFill(['status' => 'active'])->save();

        // Automatically generate daily cultivation schedule via Cultivation Planner (Section 3.3 & 13)
        app(CultivationPlannerService::class)->generatePlanForCultivation($cultivation);

        AuditService::log($request->user(), 'cultivation.created', 'cultivation', $cultivation->cultivation_code, null, ['tray' => $tray->tray_code, 'crop' => $profile->crop], 'api', $request);

        return response()->json([
            'message' => "Penanaman {$profile->crop} berhasil dimulai! Jadwal budidaya harian telah dibuat otomatis.",
            'cultivation' => $cultivation->load(['tray', 'cropProfile', 'device:id,device_id,name']),
        ], 201);
    }

    public function update(Request $request, string $cultivation_code): JsonResponse
    {
        $cultivation = Cultivation::with('device')->where('cultivation_code', $cultivation_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($cultivation->device)) {
            abort(403);
        }

        $validated = $request->validate([
            'current_stage' => ['sometimes', 'in:germination,blackout,light_exposure,harvest'],
            'status' => ['sometimes', 'in:active,harvested,aborted'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $before = $cultivation->only(['current_stage', 'status']);
        $cultivation->fill($validated);
        if (isset($validated['status']) && $validated['status'] !== 'active' && ! $cultivation->closed_at) {
            $cultivation->closed_at = now();
            $cultivation->tray?->forceFill(['status' => 'idle'])->save();
        }
        $cultivation->save();

        AuditService::log($request->user(), 'cultivation.updated', 'cultivation', $cultivation->cultivation_code, $before, $cultivation->only(['current_stage', 'status']), 'api', $request);

        return response()->json(['message' => 'Siklus budidaya diperbarui.', 'cultivation' => $cultivation->fresh(['tray', 'cropProfile', 'harvestRecords'])]);
    }

    public function addObservation(Request $request, string $cultivation_code): JsonResponse
    {
        $cultivation = Cultivation::with('device')->where('cultivation_code', $cultivation_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($cultivation->device)) {
            abort(403);
        }

        $validated = $request->validate([
            'note' => ['required', 'string', 'max:500'],
        ]);

        $obs = $cultivation->observations ?? [];
        $obs[] = [
            'date' => now()->toDateTimeString(),
            'note' => $validated['note'],
            'author' => $request->user()->name,
        ];
        $cultivation->forceFill(['observations' => $obs])->save();

        return response()->json(['message' => 'Observasi dicatat.', 'cultivation' => $cultivation]);
    }

    public function recordHarvest(Request $request, string $cultivation_code): JsonResponse
    {
        $cultivation = Cultivation::with(['device', 'tray'])->where('cultivation_code', $cultivation_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($cultivation->device)) {
            abort(403);
        }

        $validated = $request->validate([
            'fresh_mass_g' => ['required', 'numeric', 'min:0.1', 'max:10000'],
            'dry_mass_g' => ['nullable', 'numeric', 'min:0', 'max:5000'],
            'germination_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'quality_grade' => ['required', 'in:A,B,C'],
            'notes' => ['nullable', 'string', 'max:500'],
            'close_cycle' => ['sometimes', 'boolean'],
        ]);

        $harvest = HarvestRecord::create([
            'harvest_code' => 'HRV-' . now()->format('Ymd') . '-' . strtoupper(Str::random(4)),
            'cultivation_id' => $cultivation->id,
            'harvested_at' => now(),
            'fresh_mass_g' => $validated['fresh_mass_g'],
            'dry_mass_g' => $validated['dry_mass_g'] ?? null,
            'germination_pct' => $validated['germination_pct'] ?? null,
            'quality_grade' => $validated['quality_grade'],
            'notes' => $validated['notes'] ?? null,
            'recorded_by' => $request->user()->id,
        ]);

        if ($validated['close_cycle'] ?? true) {
            $cultivation->forceFill([
                'status' => 'harvested',
                'current_stage' => 'harvest',
                'closed_at' => now(),
            ])->save();
            $cultivation->tray?->forceFill(['status' => 'idle'])->save();
        }

        AuditService::log($request->user(), 'cultivation.harvest_recorded', 'harvest', $harvest->harvest_code, null, ['cultivation' => $cultivation->cultivation_code, 'fresh_mass_g' => $harvest->fresh_mass_g], 'api', $request);

        return response()->json([
            'message' => 'Data panen berhasil dicatat.',
            'harvest' => $harvest,
            'cultivation' => $cultivation->fresh(['tray', 'cropProfile', 'harvestRecords']),
        ], 201);
    }
}

