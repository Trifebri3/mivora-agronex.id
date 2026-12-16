<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DailyReportLog;
use App\Models\DailyReportSetting;
use App\Models\Device;
use App\Services\AuditService;
use App\Services\DailyReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DailyReportController extends Controller
{
    public function __construct(
        private readonly DailyReportService $reportService
    ) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->reportService->getOrCreateSetting($user);

        // Strictly only devices owned by this user
        $ownedDevices = Device::where('owner_user_id', $user->id)
            ->orderBy('id')
            ->get(['id', 'device_id', 'unit_code', 'name', 'device_status']);

        $logs = DailyReportLog::where('user_id', $user->id)
            ->orderByDesc('sent_at')
            ->limit(15)
            ->get();

        return response()->json([
            'setting' => $setting,
            'owned_devices' => $ownedDevices,
            'logs' => $logs,
            'mailer_driver' => config('mail.default'),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->reportService->getOrCreateSetting($user);
        $before = $setting->only(['enabled', 'recipient_email', 'send_time', 'timezone', 'device_ids']);

        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'recipient_email' => ['required', 'email', 'max:160'],
            'cc_emails' => ['nullable', 'array', 'max:5'],
            'cc_emails.*' => ['email', 'max:160'],
            'send_time' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'timezone' => ['required', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura,UTC'],
            'device_ids' => ['nullable', 'array'],
            'device_ids.*' => ['string', 'max:64'],
            'include_sections' => ['required', 'array'],
            'include_sections.sensor_summary' => ['boolean'],
            'include_sections.cultivation_status' => ['boolean'],
            'include_sections.water_and_pumps' => ['boolean'],
            'include_sections.ai_recommendations' => ['boolean'],
            'include_sections.alerts_anomalies' => ['boolean'],
            'include_sections.attach_csv' => ['boolean'],
        ]);

        // Ownership enforcement: user may ONLY select their own devices
        $deviceIds = null;
        if (! empty($validated['device_ids'])) {
            $ownedCodes = Device::where('owner_user_id', $user->id)
                ->whereIn('device_id', $validated['device_ids'])
                ->pluck('device_id')
                ->all();

            if (count($ownedCodes) !== count($validated['device_ids'])) {
                return response()->json([
                    'message' => 'Akses ditolak. Anda hanya dapat memilih perangkat milik akun Anda sendiri.',
                ], 403);
            }
            $deviceIds = $ownedCodes;
        }

        $setting->forceFill([
            'enabled' => $validated['enabled'],
            'recipient_email' => $validated['recipient_email'],
            'cc_emails' => array_values(array_unique($validated['cc_emails'] ?? [])),
            'send_time' => $validated['send_time'],
            'timezone' => $validated['timezone'],
            'device_ids' => $deviceIds,
            'include_sections' => array_merge(DailyReportSetting::defaultSections(), $validated['include_sections']),
        ])->save();

        AuditService::log($user, 'daily_report.settings_updated', 'daily_report_setting', (string) $setting->id, $before, $setting->only(['enabled', 'recipient_email', 'send_time', 'timezone', 'device_ids']), 'api', $request);

        return response()->json([
            'message' => $setting->enabled
                ? "Laporan harian aktif! Akan dikirim setiap pukul {$setting->send_time} ({$setting->timezone}) ke {$setting->recipient_email}."
                : 'Pengaturan email laporan harian berhasil disimpan (nonaktif).',
            'setting' => $setting,
        ]);
    }

    public function preview(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->reportService->getOrCreateSetting($user);
        $report = $this->reportService->buildReportPayload($user, $setting, false);
        $html = view('emails.daily-report', ['report' => $report])->render();

        return response()->json([
            'report' => $report,
            'html' => $html,
        ]);
    }

    public function sendTest(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->reportService->getOrCreateSetting($user);

        if ($request->filled('recipient_email')) {
            $request->validate(['recipient_email' => ['email', 'max:160']]);
            $setting->recipient_email = $request->input('recipient_email');
            $setting->save();
        }

        $log = $this->reportService->sendForUser($user, $setting, true, $request);

        if ($log->status === 'failed') {
            return response()->json([
                'message' => 'Pengiriman email tes gagal: ' . $log->error_message,
                'log' => $log,
            ], 500);
        }

        return response()->json([
            'message' => "Email laporan harian uji coba berhasil dikirim ke {$log->recipient_email} (mailer: " . config('mail.default') . ').',
            'log' => $log,
            'setting' => $setting->fresh(),
        ]);
    }
}
