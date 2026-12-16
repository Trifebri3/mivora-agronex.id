<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Command;
use App\Models\Cultivation;
use App\Models\Device;
use App\Models\HarvestRecord;
use App\Models\TelemetryReading;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function summary(Request $request): JsonResponse
    {
        $deviceCode = $request->query('device_id');
        $days = min(90, max(1, (int) $request->query('days', 7)));
        $device = $this->resolveDevice($request, $deviceCode);

        $since = now()->subDays($days);

        $stats = TelemetryReading::where('device_id', $device->id)
            ->where('received_at', '>=', $since)
            ->selectRaw('COUNT(*) as samples, AVG(ph) as avg_ph, MIN(ph) as min_ph, MAX(ph) as max_ph, AVG(tds_ppm) as avg_tds, AVG(water_temp_c) as avg_water_temp, AVG(air_temp_c) as avg_air_temp, AVG(humidity_pct) as avg_humidity, AVG(light_lux) as avg_light')
            ->first();

        $commandsCount = Command::where('device_id', $device->id)
            ->where('created_at', '>=', $since)
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $cultivations = Cultivation::with(['cropProfile:id,crop,cultivar', 'tray:id,name', 'harvestRecords'])
            ->where('device_id', $device->id)
            ->orderByDesc('sowing_at')
            ->limit(20)
            ->get();

        $totalHarvestG = HarvestRecord::whereIn('cultivation_id', $cultivations->pluck('id'))->sum('fresh_mass_g');

        return response()->json([
            'device' => [
                'device_id' => $device->device_id,
                'name' => $device->name,
                'unit_code' => $device->unit_code,
            ],
            'period_days' => $days,
            'telemetry_summary' => [
                'samples' => (int) ($stats->samples ?? 0),
                'avg_ph' => $stats->avg_ph ? round((float) $stats->avg_ph, 2) : null,
                'min_ph' => $stats->min_ph ? round((float) $stats->min_ph, 2) : null,
                'max_ph' => $stats->max_ph ? round((float) $stats->max_ph, 2) : null,
                'avg_tds_ppm' => $stats->avg_tds ? round((float) $stats->avg_tds, 1) : null,
                'avg_water_temp_c' => $stats->avg_water_temp ? round((float) $stats->avg_water_temp, 2) : null,
                'avg_air_temp_c' => $stats->avg_air_temp ? round((float) $stats->avg_air_temp, 2) : null,
                'avg_humidity_pct' => $stats->avg_humidity ? round((float) $stats->avg_humidity, 1) : null,
                'avg_light_lux' => $stats->avg_light ? round((float) $stats->avg_light, 1) : null,
            ],
            'commands_breakdown' => $commandsCount,
            'total_harvest_fresh_mass_g' => round((float) $totalHarvestG, 2),
            'cultivations' => $cultivations,
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $device = $this->resolveDevice($request, $request->query('device_id'));
        $days = min(30, max(1, (int) $request->query('days', 7)));
        $filename = "mivora-report-{$device->unit_code}-" . now()->format('Ymd') . '.csv';

        return response()->streamDownload(function () use ($device, $days) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Timestamp (UTC)', 'Device ID', 'FSM State', 'pH', 'TDS (ppm)', 'EC (uS/cm)', 'Suhu Air (C)', 'Suhu Udara (C)', 'Kelembapan (%RH)', 'Cahaya (lux)']);

            TelemetryReading::where('device_id', $device->id)
                ->where('received_at', '>=', now()->subDays($days))
                ->orderBy('received_at')
                ->chunk(500, function ($rows) use ($out, $device) {
                    foreach ($rows as $r) {
                        fputcsv($out, [
                            $r->received_at?->toIso8601String(),
                            $device->device_id,
                            $r->fsm_state,
                            $r->ph,
                            $r->tds_ppm,
                            $r->ec_us_cm,
                            $r->water_temp_c,
                            $r->air_temp_c,
                            $r->humidity_pct,
                            $r->light_lux,
                        ]);
                    }
                });

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    private function resolveDevice(Request $request, ?string $deviceCode): Device
    {
        if ($deviceCode) {
            $device = Device::where('device_id', $deviceCode)->firstOrFail();
        } else {
            $q = Device::orderBy('id');
            if (! $request->user()->isSuperAdmin()) {
                $q->where('owner_user_id', $request->user()->id);
            }
            $device = $q->firstOrFail();
        }

        if (! $request->user()->canAccessDevice($device)) {
            abort(403, 'Tidak memiliki izin melihat laporan perangkat ini.');
        }

        return $device;
    }
}

