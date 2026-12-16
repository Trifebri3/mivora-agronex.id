<?php

namespace App\Console\Commands;

use App\Models\DailyReportSetting;
use App\Services\DailyReportService;
use Illuminate\Console\Command;

class SendDailyReportsCommand extends Command
{
    protected $signature = 'mivora:send-daily-reports {--force : Kirim langsung tanpa cek jam jadwal} {--user= : Kirim hanya untuk user_id tertentu}';

    protected $description = 'Kirim email laporan harian budidaya AGRONEX MIVORA ke User yang mengaktifkan jadwal harian';

    public function handle(DailyReportService $reportService): int
    {
        $query = DailyReportSetting::with('user')
            ->where('enabled', true)
            ->whereHas('user', fn ($q) => $q->where('status', 'active'));

        if ($this->option('user')) {
            $query->where('user_id', (int) $this->option('user'));
        }

        $settings = $query->get();
        $sentCount = 0;

        foreach ($settings as $setting) {
            $tz = $setting->timezone ?: 'Asia/Jakarta';
            $nowLocal = now($tz);

            if (! $this->option('force')) {
                // Cocokkan HH:mm saat ini
                if ($nowLocal->format('H:i') !== $setting->send_time) {
                    continue;
                }
                // Cegah duplikasi di tanggal lokal yang sama
                if ($setting->last_sent_at && $setting->last_sent_at->copy()->setTimezone($tz)->isSameDay($nowLocal) && $setting->last_status === 'sent') {
                    continue;
                }
            }

            $log = $reportService->sendForUser($setting->user, $setting, false);
            $this->info("User #{$setting->user_id} ({$setting->recipient_email}) -> {$log->status}");
            if ($log->status === 'sent') {
                $sentCount++;
            }
        }

        $this->info("Selesai. Total laporan harian terkirim: {$sentCount}.");

        return self::SUCCESS;
    }
}
