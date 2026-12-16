<?php

namespace App\Services;

use App\Models\AiRecommendation;
use App\Models\Command;
use App\Models\Device;
use App\Models\User;
use App\Models\WhatsAppBotLog;
use App\Models\WhatsAppBotSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class WhatsAppBotService
{
    public function normalizePhone(?string $raw): ?string
    {
        if (! $raw) {
            return null;
        }
        $digits = preg_replace('/\D+/', '', $raw);
        if (! $digits) {
            return null;
        }
        if (str_starts_with($digits, '0')) {
            $digits = '62' . substr($digits, 1);
        } elseif (! str_starts_with($digits, '62') && str_starts_with($digits, '8')) {
            $digits = '62' . $digits;
        }

        return $digits;
    }

    public function getOrCreateSetting(User $user): WhatsAppBotSetting
    {
        return WhatsAppBotSetting::firstOrCreate(
            ['user_id' => $user->id],
            [
                'enabled' => false,
                'phone_number' => $this->normalizePhone($user->phone),
                'device_ids' => null,
                'notify_events' => WhatsAppBotSetting::defaultNotifyEvents(),
                'daily_summary_time' => '07:00',
                'timezone' => $user->timezone ?: 'Asia/Jakarta',
                'allow_bot_commands' => true,
                'allow_remote_estop' => false,
            ]
        );
    }

    public function sendMessage(?User $user, string $phone, string $message, string $eventType = 'notification'): WhatsAppBotLog
    {
        $normalized = $this->normalizePhone($phone) ?? $phone;
        $provider = (string) config('services.whatsapp.provider', 'log');
        $apiUrl = (string) config('services.whatsapp.api_url', '');
        $apiToken = (string) config('services.whatsapp.api_token', '');

        $status = 'sent';
        $providerResp = ['provider' => $provider, 'mode' => 'simulated_local_log'];

        try {
            if ($provider === 'fonnte' && $apiToken !== '') {
                $res = Http::withHeaders(['Authorization' => $apiToken])
                    ->timeout(10)
                    ->post($apiUrl ?: 'https://api.fonnte.com/send', [
                        'target' => $normalized,
                        'message' => $message,
                    ]);
                $status = $res->successful() ? 'sent' : 'failed';
                $providerResp = ['http' => $res->status(), 'body' => $res->json() ?? $res->body()];
            } elseif ($provider === 'wablas' && $apiToken !== '') {
                $res = Http::withHeaders(['Authorization' => $apiToken])
                    ->timeout(10)
                    ->post($apiUrl, [
                        'phone' => $normalized,
                        'message' => $message,
                    ]);
                $status = $res->successful() ? 'sent' : 'failed';
                $providerResp = ['http' => $res->status(), 'body' => $res->json() ?? $res->body()];
            } elseif ($provider === 'meta_cloud' && $apiToken !== '') {
                $phoneId = config('services.whatsapp.phone_number_id');
                $res = Http::withToken($apiToken)
                    ->timeout(10)
                    ->post("https://graph.facebook.com/v20.0/{$phoneId}/messages", [
                        'messaging_product' => 'whatsapp',
                        'to' => $normalized,
                        'type' => 'text',
                        'text' => ['body' => $message],
                    ]);
                $status = $res->successful() ? 'sent' : 'failed';
                $providerResp = ['http' => $res->status(), 'body' => $res->json() ?? $res->body()];
            } elseif ($provider === 'webhook' && $apiUrl !== '') {
                $res = Http::withToken($apiToken)
                    ->timeout(10)
                    ->post($apiUrl, [
                        'to' => $normalized,
                        'message' => $message,
                        'event_type' => $eventType,
                    ]);
                $status = $res->successful() ? 'sent' : 'failed';
                $providerResp = ['http' => $res->status(), 'body' => $res->json() ?? $res->body()];
            } else {
                Log::info("[AGRONEX WA BOT -> {$normalized}] ({$eventType})\n{$message}");
            }
        } catch (\Throwable $e) {
            $status = 'failed';
            $providerResp = ['error' => substr($e->getMessage(), 0, 220)];
        }

        $log = WhatsAppBotLog::create([
            'user_id' => $user?->id,
            'direction' => 'outbound',
            'phone_number' => $normalized,
            'event_type' => $eventType,
            'message_body' => $message,
            'provider' => $provider,
            'status' => $status,
            'provider_response' => $providerResp,
            'created_at' => now(),
        ]);

        if ($user) {
            WhatsAppBotSetting::where('user_id', $user->id)->update(['last_message_at' => now()]);
        }

        return $log;
    }

    public function sendVerificationOtp(User $user, WhatsAppBotSetting $setting, ?Request $request = null): array
    {
        $otp = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);

        $setting->forceFill([
            'verification_code' => $otp,
            'verification_expires_at' => now()->addMinutes(15),
        ])->save();

        $msg = "*AGRONEX MIVORA — Aktivasi Bot WhatsApp*\n\n"
            . "Halo {$user->name},\n"
            . "Kode verifikasi aktivasi Bot AGRONEX Anda adalah:\n\n"
            . "*{$otp}*\n\n"
            . "Berlaku selama 15 menit. Jangan bagikan kode ini kepada siapa pun.\n"
            . 'mivora.agronex.id';

        $log = $this->sendMessage($user, $setting->phone_number, $msg, 'verification');

        AuditService::log($user, 'whatsapp_bot.otp_sent', 'whatsapp_bot', (string) $setting->id, null, [
            'phone_number' => $setting->phone_number,
            'status' => $log->status,
        ], 'api', $request);

        return ['otp' => $otp, 'log' => $log];
    }

    public function buildDailySummaryMessage(User $user, WhatsAppBotSetting $setting): string
    {
        $devices = $this->resolveUserDevices($user, $setting);
        $lines = [
            '*AGRONEX MIVORA — Ringkasan Bot WhatsApp*',
            "Halo {$user->name} (" . now($setting->timezone ?: 'Asia/Jakarta')->format('d M Y, H:i') . ')',
            '',
        ];

        if ($devices->isEmpty()) {
            $lines[] = 'Belum ada perangkat MIVORA aktif yang terhubung ke akun Anda.';
        } else {
            foreach ($devices as $dev) {
                $r = $dev->latest_readings ?? [];
                $ph = $r['solution_ph']['value'] ?? '—';
                $tds = $r['solution_tds']['value'] ?? '—';
                $wt = $r['water_temperature']['value'] ?? '—';
                $at = $r['air_temperature']['value'] ?? '—';
                $rh = $r['air_humidity']['value'] ?? '—';
                $lux = $r['light_intensity']['value'] ?? '—';

                $lines[] = "*{$dev->unit_code} — {$dev->name}* (" . strtoupper($dev->computed_status) . ')';
                $lines[] = "• pH: {$ph} | TDS: {$tds} ppm | Air: {$wt}°C";
                $lines[] = "• Udara: {$at}°C | RH: {$rh}% | Cahaya: {$lux} lux";
                $lines[] = "• FSM: {$dev->fsm_state} | Mode: {$dev->automation_mode}";
                $lines[] = '';
            }
        }

        $lines[] = 'Balas *STATUS*, *SENSOR*, *TRAY*, *AI*, atau *BANTUAN* untuk interaksi langsung dengan Bot AGRONEX.';

        return implode("\n", $lines);
    }

    /**
     * 2-Way AGRONEX Bot Command Engine (Strictly scoped to User's own devices!).
     */
    public function buildBotReply(User $user, WhatsAppBotSetting $setting, string $incomingText): string
    {
        $cmd = strtoupper(trim($incomingText));
        $devices = $this->resolveUserDevices($user, $setting);

        if (in_array($cmd, ['MENU', 'BANTUAN', 'HELP', 'HI', 'HALO', 'START'], true)) {
            return "*BOT AGRONEX MIVORA — Daftar Perintah*\n\n"
                . "• *STATUS* — Cek koneksi & mode perangkat Anda\n"
                . "• *SENSOR* — Cek pembacaan pH, TDS, suhu, RH, cahaya terbaru\n"
                . "• *TRAY* — Cek status siklus tanam Tray 1 & Tray 2\n"
                . "• *AI* — Lihat rekomendasi AI terbaru\n"
                . ($setting->allow_remote_estop ? "• *ESTOP* — Hentikan darurat semua aktuator\n" : '')
                . "\nAkun: {$user->name} (" . $devices->count() . ' perangkat)';
        }

        if ($cmd === 'STATUS') {
            if ($devices->isEmpty()) {
                return 'Tidak ada perangkat yang terhubung ke akun Anda.';
            }
            $lines = ['*STATUS PERANGKAT ANDA*'];
            foreach ($devices as $d) {
                $lines[] = "• *{$d->device_id}* — " . strtoupper($d->computed_status) . " | FSM: {$d->fsm_state} | Mode: {$d->automation_mode}";
            }

            return implode("\n", $lines);
        }

        if ($cmd === 'SENSOR') {
            return $this->buildDailySummaryMessage($user, $setting);
        }

        if ($cmd === 'TRAY') {
            $lines = ['*STATUS BUDIDAYA TRAY ANDA*'];
            foreach ($devices as $d) {
                $lines[] = "\n*{$d->unit_code} — {$d->name}*";
                foreach ($d->trays as $t) {
                    $act = $t->activeCultivation;
                    if ($act) {
                        $lines[] = "• {$t->name}: {$act->cropProfile?->crop} (Hari ke-{$act->growth_day}, fase {$act->current_stage})";
                    } else {
                        $lines[] = "• {$t->name}: Kosong / Siap Semai";
                    }
                }
            }

            return implode("\n", $lines);
        }

        if ($cmd === 'AI') {
            $recs = AiRecommendation::whereIn('device_id', $devices->pluck('id'))
                ->orderByDesc('created_at')
                ->limit(3)
                ->get();

            if ($recs->isEmpty()) {
                return 'Belum ada rekomendasi AI aktif untuk perangkat Anda.';
            }
            $lines = ['*REKOMENDASI AI TERBARU*'];
            foreach ($recs as $r) {
                $pct = round(($r->confidence ?? 0.8) * 100);
                $lines[] = "• *{$r->title}* ({$pct}% — {$r->status})\n  Saran: {$r->proposed_action}";
            }

            return implode("\n", $lines);
        }

        if ($cmd === 'ESTOP') {
            if (! $setting->allow_remote_estop) {
                return 'Perintah *ESTOP* via WhatsApp sedang dinonaktifkan demi keamanan. Aktifkan opsi Remote E-STOP di menu Bot WhatsApp pada dashboard jika diperlukan.';
            }
            $stopped = [];
            foreach ($devices as $d) {
                if (! $d->isOperational()) {
                    continue;
                }
                Command::create([
                    'command_id' => 'CMD-' . now()->format('YmdHis') . '-' . strtoupper(Str::random(4)),
                    'device_id' => $d->id,
                    'actor_id' => $user->id,
                    'command_type' => 'emergency_stop',
                    'payload' => ['source' => 'whatsapp_bot'],
                    'status' => 'pending',
                    'expires_at' => now()->addSeconds(90),
                ]);
                $stopped[] = $d->device_id;
            }
            AuditService::log($user, 'whatsapp_bot.remote_estop', 'device', implode(',', $stopped), null, ['triggered_via' => 'whatsapp'], 'api');

            return count($stopped) > 0
                ? "*EMERGENCY STOP DIKIRIM*\nSemua pompa & lampu diperintahkan OFF untuk: " . implode(', ', $stopped)
                : 'Tidak ada perangkat aktif yang dapat dikirimi perintah E-STOP.';
        }

        return "Perintah \"{$incomingText}\" tidak dikenali.\nKetik *BANTUAN* untuk melihat daftar perintah Bot AGRONEX.";
    }

    public function handleIncomingMessage(string $senderPhone, string $message, ?User $forcedUser = null): array
    {
        $normalized = $this->normalizePhone($senderPhone) ?? $senderPhone;

        $setting = $forcedUser
            ? $this->getOrCreateSetting($forcedUser)
            : WhatsAppBotSetting::with('user')
                ->where('phone_number', $normalized)
                ->where('enabled', true)
                ->whereNotNull('verified_at')
                ->first();

        WhatsAppBotLog::create([
            'user_id' => $setting?->user_id,
            'direction' => 'inbound',
            'phone_number' => $normalized,
            'event_type' => 'bot_command',
            'message_body' => $message,
            'provider' => (string) config('services.whatsapp.provider', 'log'),
            'status' => 'received',
            'created_at' => now(),
        ]);

        if (! $setting || ! $setting->user || $setting->user->status !== 'active') {
            return [
                'matched' => false,
                'reply' => 'Nomor WhatsApp ini belum terdaftar atau belum terverifikasi di platform AGRONEX MIVORA (mivora.agronex.id).',
            ];
        }

        if (! $setting->allow_bot_commands && ! $forcedUser) {
            return [
                'matched' => true,
                'reply' => 'Interaksi perintah 2-arah sedang dinonaktifkan pada pengaturan Bot WhatsApp Anda.',
            ];
        }

        $reply = $this->buildBotReply($setting->user, $setting, $message);
        $outLog = $this->sendMessage($setting->user, $normalized, $reply, 'bot_command');

        return [
            'matched' => true,
            'reply' => $reply,
            'outbound_log' => $outLog,
        ];
    }

    private function resolveUserDevices(User $user, WhatsAppBotSetting $setting)
    {
        $q = Device::with(['trays.activeCultivation.cropProfile'])
            ->where('owner_user_id', $user->id)
            ->orderBy('id');

        if (is_array($setting->device_ids) && count($setting->device_ids) > 0) {
            $q->whereIn('device_id', $setting->device_ids);
        }

        return $q->get();
    }
}
