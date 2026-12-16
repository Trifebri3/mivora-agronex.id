<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiRecommendation;
use App\Models\Command;
use App\Models\CultivationActivity;
use App\Models\Device;
use App\Models\DeviceEvent;
use App\Models\HarvestRecord;
use App\Services\AuditService;
use App\Services\CultivationPlannerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class GardenController extends Controller
{
    public function __construct(
        private readonly CultivationPlannerService $planner
    ) {}

    /**
     * Section 2.1: Simple, Warm User Home ("Beranda") payload.
     */
    public function home(Request $request): JsonResponse
    {
        $user = $request->user();
        $devices = Device::with(['trays.activeCultivation.cropProfile'])
            ->where('owner_user_id', $user->id)
            ->where('is_active', true)
            ->orderBy('id')
            ->get();

        $selectedCode = $request->query('device_id');
        $selected = $selectedCode
            ? $devices->firstWhere('device_id', $selectedCode)
            : $devices->first();

        $tz = $user->timezone ?: 'Asia/Jakarta';
        $hour = (int) now($tz)->format('G');
        $greeting = match (true) {
            $hour < 11 => 'Selamat pagi',
            $hour < 15 => 'Selamat siang',
            $hour < 18 => 'Selamat sore',
            default => 'Selamat malam',
        };

        if (! $selected) {
            return response()->json([
                'greeting' => $greeting,
                'user_name' => $user->name,
                'devices' => [],
                'selected_device' => null,
                'active_gardens' => [],
                'garden_condition' => null,
                'today_tasks' => [],
                'upcoming_activities' => [],
                'recommendations' => [],
                'mode_info' => $this->planner->friendlyModeInfo('semi_automatic'),
                'all_modes' => array_values(CultivationPlannerService::MODE_LABELS),
                'ui_preferences' => array_merge(['text_size' => 'normal', 'show_advanced_metrics' => false], $user->ui_preferences ?? []),
            ]);
        }

        // Ensure automatic cultivation plan exists for active cultivations
        $this->planner->ensurePlansForDevice($selected);

        $activeGardens = [];
        foreach ($selected->trays as $tray) {
            $cult = $tray->activeCultivation;
            if ($cult) {
                $activeGardens[] = [
                    'cultivation_code' => $cult->cultivation_code,
                    'tray_id' => $tray->id,
                    'tray_name' => $tray->name,
                    'crop_name' => $cult->cropProfile?->crop ?? 'Microgreen',
                    'cultivar' => $cult->cropProfile?->cultivar,
                    'icon_key' => $cult->cropProfile?->icon_key ?? 'sprout',
                    'growth_day' => $cult->growth_day,
                    'cycle_days' => $cult->cropProfile?->cycle_days ?? 10,
                    'sowing_date_label' => $cult->sowing_at?->setTimezone($tz)->translatedFormat('d F Y'),
                    'expected_harvest_label' => $cult->expected_harvest_at?->setTimezone($tz)->translatedFormat('d F Y'),
                    'stage' => $cult->current_stage,
                    'care_summary' => $cult->cropProfile?->care_summary,
                ];
            }
        }

        $primaryCult = $selected->trays->first()?->activeCultivation ?? $selected->trays->last()?->activeCultivation;
        $condition = $this->planner->translateGardenCondition($selected, $primaryCult);

        $todayStr = now($tz)->toDateString();
        $todayTasks = CultivationActivity::with(['cultivation.cropProfile:id,crop', 'tray:id,name'])
            ->where('device_id', $selected->id)
            ->whereDate('scheduled_date', $todayStr)
            ->orderBy('scheduled_time')
            ->get();

        // If no activities for exact today (e.g. cycle ended), show latest day's activities
        if ($todayTasks->isEmpty() && $primaryCult) {
            $todayTasks = CultivationActivity::with(['cultivation.cropProfile:id,crop', 'tray:id,name'])
                ->where('cultivation_id', $primaryCult->id)
                ->orderByDesc('scheduled_date')
                ->orderBy('scheduled_time')
                ->limit(4)
                ->get()
                ->sortBy('scheduled_time')
                ->values();
        }

        $upcoming = CultivationActivity::with(['cultivation.cropProfile:id,crop', 'tray:id,name'])
            ->where('device_id', $selected->id)
            ->whereDate('scheduled_date', '>', $todayStr)
            ->orderBy('scheduled_date')
            ->orderBy('scheduled_time')
            ->limit(6)
            ->get();

        $recommendations = AiRecommendation::where('device_id', $selected->id)
            ->whereIn('status', ['pending', 'informational'])
            ->orderByDesc('created_at')
            ->limit(4)
            ->get()
            ->map(fn ($rec) => [
                'recommendation_code' => $rec->recommendation_code,
                'title' => $rec->title,
                'summary' => $rec->proposed_action,
                'reason' => $rec->rationale,
                'status' => $rec->status,
                'has_action' => $rec->status === 'pending',
                'has_command' => ! empty($rec->suggested_command),
                'created_at' => $rec->created_at?->toIso8601String(),
            ]);

        return response()->json([
            'greeting' => $greeting,
            'user_name' => $user->name,
            'today_label' => now($tz)->translatedFormat('l, d F Y'),
            'devices' => $devices->map(fn ($d) => [
                'device_id' => $d->device_id,
                'unit_code' => $d->unit_code,
                'name' => $d->name,
                'computed_status' => $d->computed_status,
                'automation_mode' => $d->automation_mode,
            ]),
            'selected_device' => [
                'device_id' => $selected->device_id,
                'unit_code' => $selected->unit_code,
                'name' => $selected->name,
                'computed_status' => $selected->computed_status,
                'automation_mode' => $selected->automation_mode,
                'latest_actuators' => $selected->latest_actuators ?? [
                    'pump_a' => false,
                    'pump_b' => false,
                    'pump_c' => false,
                    'pump_d' => false,
                    'dose_a' => false,
                    'dose_b' => false,
                    'tray_1_light' => false,
                    'tray_2_light' => false,
                ],
                'trays' => $selected->trays,
            ],
            'active_gardens' => $activeGardens,
            'garden_condition' => $condition,
            'today_tasks' => $todayTasks,
            'upcoming_activities' => $upcoming,
            'recommendations' => $recommendations,
            'mode_info' => $this->planner->friendlyModeInfo($selected->automation_mode),
            'all_modes' => array_values(CultivationPlannerService::MODE_LABELS),
            'ui_preferences' => array_merge(['text_size' => 'normal', 'show_advanced_metrics' => false], $user->ui_preferences ?? []),
        ]);
    }

    /**
     * Section 2.3: Schedule view (today / week / all)
     */
    public function schedule(Request $request): JsonResponse
    {
        $user = $request->user();
        $device = $this->resolveOwnedDevice($request, $request->query('device_id'));
        $this->planner->ensurePlansForDevice($device);

        $scope = $request->query('scope', 'today'); // today | week | all
        $tz = $user->timezone ?: 'Asia/Jakarta';
        $todayStr = now($tz)->toDateString();

        $query = CultivationActivity::with(['cultivation.cropProfile:id,crop', 'tray:id,name'])
            ->where('device_id', $device->id)
            ->orderBy('scheduled_date')
            ->orderBy('scheduled_time');

        if ($scope === 'today') {
            $query->whereDate('scheduled_date', $todayStr);
        } elseif ($scope === 'week') {
            $query->whereBetween('scheduled_date', [$todayStr, now($tz)->addDays(6)->toDateString()]);
        }

        return response()->json([
            'device_id' => $device->device_id,
            'scope' => $scope,
            'activities' => $query->limit(60)->get(),
        ]);
    }

    /**
     * Mark a scheduled activity completed (and optionally run safe watering if requested).
     */
    public function completeActivity(Request $request, string $activity_code): JsonResponse
    {
        $activity = CultivationActivity::with('device')->where('activity_code', $activity_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($activity->device)) {
            abort(403, 'Anda tidak memiliki izin mengubah kegiatan ini.');
        }

        $activity->forceFill([
            'status' => 'completed',
            'completed_by' => $request->user()->id,
            'completed_at' => now(),
        ])->save();

        DeviceEvent::create([
            'event_id' => 'act-' . $activity->activity_code . '-' . Str::random(4),
            'device_id' => $activity->device_id,
            'event_type' => 'cultivation.activity_completed',
            'severity' => 'info',
            'message' => "{$activity->title} telah diselesaikan oleh {$request->user()->name}.",
            'payload' => ['activity_code' => $activity->activity_code, 'activity_type' => $activity->activity_type],
            'device_at' => now(),
            'received_at' => now(),
        ]);

        return response()->json([
            'message' => "Bagus! Kegiatan \"{$activity->title}\" telah dicatat selesai.",
            'activity' => $activity,
        ]);
    }

    /**
     * Reschedule activity time without deleting history (Section 13).
     */
    public function rescheduleActivity(Request $request, string $activity_code): JsonResponse
    {
        $activity = CultivationActivity::with('device')->where('activity_code', $activity_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($activity->device)) {
            abort(403);
        }

        $validated = $request->validate([
            'scheduled_time' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'adjustment_reason' => ['nullable', 'string', 'max:240'],
        ]);

        $oldTime = $activity->scheduled_time;
        $activity->forceFill([
            'scheduled_time' => $validated['scheduled_time'],
            'status' => 'adjusted',
            'adjustment_reason' => $validated['adjustment_reason'] ?: "Diubah pengguna dari pukul {$oldTime} ke {$validated['scheduled_time']}.",
        ])->save();

        return response()->json([
            'message' => "Jadwal \"{$activity->title}\" berhasil diubah ke pukul {$validated['scheduled_time']}.",
            'activity' => $activity,
        ]);
    }

    /**
     * Section 2.4: Friendly Human History (NO technical logs!)
     */
    public function history(Request $request): JsonResponse
    {
        $device = $this->resolveOwnedDevice($request, $request->query('device_id'));

        $completedActs = CultivationActivity::with(['cultivation.cropProfile:id,crop', 'tray:id,name'])
            ->where('device_id', $device->id)
            ->where('status', 'completed')
            ->orderByDesc('completed_at')
            ->limit(25)
            ->get()
            ->map(fn ($a) => [
                'id' => 'act-' . $a->id,
                'category' => $a->activity_type,
                'title' => $a->title . ' selesai',
                'description' => ($a->cultivation?->cropProfile?->crop ? $a->cultivation->cropProfile->crop . ' — ' : '') . ($a->tray?->name ?? ''),
                'tone' => 'success',
                'occurred_at' => ($a->completed_at ?? $a->updated_at)?->toIso8601String(),
            ]);

        $commands = Command::where('device_id', $device->id)
            ->whereIn('status', ['completed', 'rejected', 'failed'])
            ->orderByDesc('created_at')
            ->limit(15)
            ->get()
            ->map(function ($c) {
                $ok = $c->status === 'completed';
                $act = $c->payload['actuator'] ?? $c->command_type;
                $friendlyTitle = match (true) {
                    $act === 'pump_b' => $ok ? 'Penyiraman berhasil' : 'Penyiraman dihentikan demi keamanan',
                    $act === 'pump_a' => $ok ? 'Pengisian air berhasil' : 'Pengisian air belum selesai',
                    $act === 'pump_c' => $ok ? 'Air berhasil disirkulasikan' : 'Sirkulasi air dihentikan',
                    $act === 'pump_d' => $ok ? 'Penggantian air dilakukan' : 'Penggantian air dibatalkan',
                    in_array($act, ['tray_1_light', 'tray_2_light'], true) => $ok ? 'Pencahayaan berhasil diatur' : 'Pengaturan lampu tertunda',
                    $c->command_type === 'emergency_stop' => 'Penghentian darurat dijalankan',
                    default => $ok ? 'Kegiatan perangkat berhasil' : 'Kegiatan perangkat dihentikan demi keamanan',
                };

                return [
                    'id' => 'cmd-' . $c->id,
                    'category' => 'device',
                    'title' => $friendlyTitle,
                    'description' => $ok ? 'Berjalan lancar sesuai batas aman kebun.' : 'Sistem menghentikan kegiatan sementara untuk menjaga keamanan perangkat.',
                    'tone' => $ok ? 'success' : 'warning',
                    'occurred_at' => ($c->ack_at ?? $c->created_at)?->toIso8601String(),
                ];
            });

        $harvests = HarvestRecord::with(['cultivation.cropProfile:id,crop', 'cultivation.tray:id,name'])
            ->whereHas('cultivation', fn ($q) => $q->where('device_id', $device->id))
            ->orderByDesc('harvested_at')
            ->limit(10)
            ->get()
            ->map(fn ($h) => [
                'id' => 'hrv-' . $h->id,
                'category' => 'harvest',
                'title' => "Panen {$h->cultivation?->cropProfile?->crop} ({$h->fresh_mass_g} gram)",
                'description' => "Kualitas Grade {$h->quality_grade} dari {$h->cultivation?->tray?->name}.",
                'tone' => 'success',
                'occurred_at' => $h->harvested_at?->toIso8601String(),
            ]);

        $merged = $completedActs
            ->concat($commands)
            ->concat($harvests)
            ->sortByDesc('occurred_at')
            ->values()
            ->take(35);

        return response()->json([
            'device_id' => $device->device_id,
            'history' => $merged,
        ]);
    }

    /**
     * Section 9.1: User Accessibility & Display Preferences (Text size, Timezone, Optional technical view)
     */
    public function updatePreferences(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'text_size' => ['sometimes', 'in:normal,large'],
            'show_advanced_metrics' => ['sometimes', 'boolean'],
            'timezone' => ['sometimes', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura,UTC'],
        ]);

        $prefs = array_merge(['text_size' => 'normal', 'show_advanced_metrics' => false], $user->ui_preferences ?? []);
        if (isset($validated['text_size'])) {
            $prefs['text_size'] = $validated['text_size'];
        }
        if (isset($validated['show_advanced_metrics'])) {
            $prefs['show_advanced_metrics'] = $validated['show_advanced_metrics'];
        }

        $user->forceFill([
            'ui_preferences' => $prefs,
            'timezone' => $validated['timezone'] ?? $user->timezone,
        ])->save();

        AuditService::log($user, 'user.preferences_updated', 'user', (string) $user->id, null, $prefs, 'api', $request);

        return response()->json([
            'message' => 'Preferensi tampilan Anda telah disimpan.',
            'ui_preferences' => $prefs,
            'timezone' => $user->timezone,
        ]);
    }

    private function resolveOwnedDevice(Request $request, ?string $deviceCode): Device
    {
        $user = $request->user();
        $query = Device::where('is_active', true)->orderBy('id');
        if (! $user->isSuperAdmin()) {
            $query->where('owner_user_id', $user->id);
        }
        $device = $deviceCode
            ? (clone $query)->where('device_id', $deviceCode)->firstOrFail()
            : $query->firstOrFail();

        return $device;
    }
}

