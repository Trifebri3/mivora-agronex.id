<?php

namespace App\Services;

use App\Mail\DailyCultivationReportMail;
use App\Models\AiRecommendation;
use App\Models\Command;
use App\Models\DailyReportLog;
use App\Models\DailyReportSetting;
use App\Models\Device;
use App\Models\DeviceEvent;
use App\Models\TelemetryReading;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

class DailyReportService
{
    public function getOrCreateSetting(User $user): DailyReportSetting
    {
        return DailyReportSetting::firstOrCreate(
            ['user_id' => $user->id],
            [
                'enabled' => false,
                'recipient_email' => $user->email,
                'cc_emails' => [],
                'send_time' => '07:00',
                'timezone' => $user->timezone ?: 'Asia/Jakarta',
                'device_ids' => null,
                'include_sections' => DailyReportSetting::defaultSections(),
            ]
        );
    }

    /**
     * Build a strictly user-isolated 24h daily report payload for the given User.
     */
    public function buildReportPayload(User $user, DailyReportSetting $setting, bool $isTest = false): array
    {
        $devicesQuery = Device::with(['trays.activeCultivation.cropProfile'])
            ->where('owner_user_id', $user->id)
            ->orderBy('id');

        if (is_array($setting->device_ids) && count($setting->device_ids) > 0) {
            $devicesQuery->whereIn('device_id', $setting->device_ids);
        }

        $devices = $devicesQuery->get();
        $since = now()->subHours(24);
        $tz = $setting->timezone ?: 'Asia/Jakarta';
        $sections = array_merge(DailyReportSetting::defaultSections(), $setting->include_sections ?? []);

        $deviceSummaries = [];
        foreach ($devices as $dev) {
            $stats = TelemetryReading::where('device_id', $dev->id)
                ->where('received_at', '>=', $since)
                ->selectRaw('COUNT(*) as samples, AVG(ph) as avg_ph, MIN(ph) as min_ph, MAX(ph) as max_ph, AVG(tds_ppm) as avg_tds, AVG(ec_us_cm) as avg_ec, AVG(water_temp_c) as avg_wt, AVG(air_temp_c) as avg_at, AVG(humidity_pct) as avg_rh, AVG(light_lux) as avg_lux')
                ->first();

            $trays = $dev->trays->map(fn ($t) => [
                'name' => $t->name,
                'active_crop' => $t->activeCultivation?->cropProfile?->crop,
                'growth_day' => $t->activeCultivation?->growth_day,
                'stage' => $t->activeCultivation?->current_stage,
            ])->all();

            $deviceSummaries[] = [
                'device_id' => $dev->device_id,
                'unit_code' => $dev->unit_code,
                'name' => $dev->name,
                'status' => $dev->computed_status,
                'telemetry' => [
                    'samples' => (int) ($stats->samples ?? 0),
                    'avg_ph' => $stats->avg_ph !== null ? round((float) $stats->avg_ph, 2) : null,
                    'min_ph' => $stats->min_ph !== null ? round((float) $stats->min_ph, 2) : null,
                    'max_ph' => $stats->max_ph !== null ? round((float) $stats->max_ph, 2) : null,
                    'avg_tds_ppm' => $stats->avg_tds !== null ? round((float) $stats->avg_tds, 1) : null,
                    'avg_ec_us_cm' => $stats->avg_ec !== null ? round((float) $stats->avg_ec, 1) : null,
                    'avg_water_temp_c' => $stats->avg_wt !== null ? round((float) $stats->avg_wt, 2) : null,
                    'avg_air_temp_c' => $stats->avg_at !== null ? round((float) $stats->avg_at, 2) : null,
                    'avg_humidity_pct' => $stats->avg_rh !== null ? round((float) $stats->avg_rh, 1) : null,
                    'avg_light_lux' => $stats->avg_lux !== null ? round((float) $stats->avg_lux, 0) : null,
                ],
                'trays' => $trays,
                'commands_count' => Command::where('device_id', $dev->id)->where('created_at', '>=', $since)->count(),
                'alerts_count' => DeviceEvent::where('device_id', $dev->id)->where('received_at', '>=', $since)->whereIn('severity', ['warning', 'error', 'critical'])->count(),
            ];
        }

        $recommendations = AiRecommendation::whereIn('device_id', $devices->pluck('id'))
            ->orderByDesc('created_at')
            ->limit(4)
            ->get()
            ->map(fn ($r) => [
                'title' => $r->title,
                'proposed_action' => $r->proposed_action,
                'confidence_pct' => (int) round(($r->confidence ?? 0.8) * 100),
                'status' => $r->status,
            ])->all();

        $domain = env('MIVORA_DOMAIN', 'mivora.agronex.id');

        return [
            'is_test' => $isTest,
            'report_date' => now($tz)->toDateString(),
            'report_date_label' => now($tz)->translatedFormat('d M Y, H:i') . " ({$tz})",
            'domain' => $domain,
            'dashboard_url' => "https://{$domain}",
            'user' => ['id' => $user->id, 'name' => $user->name, 'email' => $user->email],
            'recipient_email' => $setting->recipient_email,
            'cc_emails' => $setting->cc_emails ?? [],
            'sections' => $sections,
            'devices' => $deviceSummaries,
            'recommendations' => $recommendations,
        ];
    }

    public function sendForUser(User $user, DailyReportSetting $setting, bool $isTest = false, ?Request $request = null): DailyReportLog
    {
        $report = $this->buildReportPayload($user, $setting, $isTest);
        $csvContent = null;
        $csvFilename = null;

        if (! empty($report['sections']['attach_csv'])) {
            $deviceIds = Device::where('owner_user_id', $user->id)
                ->when(is_array($setting->device_ids) && count($setting->device_ids) > 0, fn ($q) => $q->whereIn('device_id', $setting->device_ids))
                ->pluck('id');

            $rows = TelemetryReading::with('device:id,device_id')
                ->whereIn('device_id', $deviceIds)
                ->where('received_at', '>=', now()->subHours(24))
                ->orderBy('received_at')
                ->get();

            $fh = fopen('php://temp', 'r+');
            fputcsv($fh, ['Timestamp (UTC)', 'Device ID', 'pH', 'TDS (ppm)', 'EC (uS/cm)', 'Suhu Air (C)', 'Suhu Udara (C)', 'Kelembapan (%RH)', 'Cahaya (lux)']);
            foreach ($rows as $r) {
                fputcsv($fh, [
                    $r->received_at?->toIso8601String(),
                    $r->device?->device_id,
                    $r->ph, $r->tds_ppm, $r->ec_us_cm,
                    $r->water_temp_c, $r->air_temp_c, $r->humidity_pct, $r->light_lux,
                ]);
            }
            rewind($fh);
            $csvContent = stream_get_contents($fh);
            fclose($fh);
            $csvFilename = 'mivora-daily-' . $report['report_date'] . '.csv';
        }

        $mailable = new DailyCultivationReportMail($report, $csvContent, $csvFilename);

        try {
            $mail = Mail::to($setting->recipient_email);
            if (! empty($setting->cc_emails)) {
                $mail->cc($setting->cc_emails);
            }
            $mail->send($mailable);

            $status = $isTest ? 'test_sent' : 'sent';
            $setting->forceFill([
                'last_sent_at' => now(),
                'last_status' => $status,
                'last_error' => null,
            ])->save();

            $log = DailyReportLog::create([
                'user_id' => $user->id,
                'recipient_email' => $setting->recipient_email,
                'report_date' => $report['report_date'],
                'devices_count' => count($report['devices']),
                'status' => $status,
                'summary_snapshot' => [
                    'devices' => array_column($report['devices'], 'device_id'),
                    'attach_csv' => ! empty($report['sections']['attach_csv']),
                    'mailer' => config('mail.default'),
                ],
                'sent_at' => now(),
            ]);

            AuditService::log($user, $isTest ? 'daily_report.test_sent' : 'daily_report.sent', 'daily_report', (string) $log->id, null, [
                'recipient_email' => $setting->recipient_email,
                'devices_count' => count($report['devices']),
            ], $request ? 'api' : 'system', $request);

            return $log;
        } catch (\Throwable $e) {
            $setting->forceFill([
                'last_status' => 'failed',
                'last_error' => substr($e->getMessage(), 0, 240),
            ])->save();

            return DailyReportLog::create([
                'user_id' => $user->id,
                'recipient_email' => $setting->recipient_email,
                'report_date' => $report['report_date'],
                'devices_count' => count($report['devices']),
                'status' => 'failed',
                'error_message' => substr($e->getMessage(), 0, 240),
                'sent_at' => now(),
            ]);
        }
    }
}
