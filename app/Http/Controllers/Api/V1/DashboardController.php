<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiRecommendation;
use App\Models\Command;
use App\Models\Device;
use App\Models\DeviceEvent;
use App\Models\TelemetryReading;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $devicesQuery = Device::with(['site', 'product', 'trays.activeCultivation.cropProfile'])
            ->where('is_active', true)
            ->orderBy('id');

        if (! $user->isSuperAdmin()) {
            $devicesQuery->where('owner_user_id', $user->id);
        }

        $devices = $devicesQuery->get();

        $selectedCode = $request->query('device_id');
        $selected = $selectedCode
            ? $devices->firstWhere('device_id', $selectedCode)
            : $devices->first();

        if (! $selected) {
            return response()->json([
                'devices' => [],
                'selected_device' => null,
                'telemetry_24h' => [],
                'recent_events' => [],
                'recent_commands' => [],
                'recommendations' => [],
                'calibrations' => [],
            ]);
        }

        $telemetry24h = TelemetryReading::where('device_id', $selected->id)
            ->where('received_at', '>=', now()->subHours(24))
            ->orderBy('received_at')
            ->limit(240)
            ->get([
                'id', 'ph', 'tds_ppm', 'ec_us_cm', 'water_temp_c',
                'air_temp_c', 'humidity_pct', 'light_lux', 'fsm_state',
                'sensor_quality', 'received_at',
            ]);

        $recentEvents = DeviceEvent::where('device_id', $selected->id)
            ->orderByDesc('received_at')
            ->limit(15)
            ->get();

        $recentCommands = Command::with('actor:id,name,role')
            ->where('device_id', $selected->id)
            ->orderByDesc('created_at')
            ->limit(12)
            ->get();

        $recommendations = AiRecommendation::with('cultivation:id,cultivation_code,batch_id')
            ->where('device_id', $selected->id)
            ->orderByRaw("CASE status WHEN 'pending' THEN 1 WHEN 'informational' THEN 2 WHEN 'approved' THEN 3 WHEN 'rejected' THEN 4 ELSE 5 END")
            ->orderByDesc('created_at')
            ->limit(8)
            ->get();

        $selected->load(['capabilities', 'latestConfiguration', 'calibrations' => fn ($q) => $q->orderByDesc('performed_at')->limit(10)]);

        return response()->json([
            'devices' => $devices->map(fn (Device $d) => [
                'id' => $d->id,
                'device_id' => $d->device_id,
                'product_id' => $d->product_id,
                'unit_code' => $d->unit_code,
                'name' => $d->name,
                'hardware_revision' => $d->hardware_revision,
                'firmware_version' => $d->firmware_version,
                'computed_status' => $d->computed_status,
                'automation_mode' => $d->automation_mode,
                'fsm_state' => $d->fsm_state,
                'site_name' => $d->site?->name,
                'last_seen_at' => $d->last_seen_at?->toIso8601String(),
                'wifi_rssi' => $d->wifi_rssi,
            ]),
            'selected_device' => $selected,
            'telemetry_24h' => $telemetry24h,
            'recent_events' => $recentEvents,
            'recent_commands' => $recentCommands,
            'recommendations' => $recommendations,
            'summary' => [
                'total_devices' => $devices->count(),
                'online_devices' => $devices->filter(fn (Device $d) => $d->computed_status === 'online')->count(),
                'active_trays' => $selected->trays->filter(fn ($t) => $t->activeCultivation !== null)->count(),
                'pending_recommendations' => $recommendations->where('status', 'pending')->count(),
            ],
        ]);
    }
}
