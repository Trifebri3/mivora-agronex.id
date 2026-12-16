<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\WhatsAppBotLog;
use App\Models\WhatsAppBotSetting;
use App\Services\AuditService;
use App\Services\WhatsAppBotService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WhatsAppBotController extends Controller
{
    public function __construct(
        private readonly WhatsAppBotService $botService
    ) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);

        $ownedDevices = Device::where('owner_user_id', $user->id)
            ->orderBy('id')
            ->get(['id', 'device_id', 'unit_code', 'name', 'device_status']);

        $logs = WhatsAppBotLog::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->limit(25)
            ->get();

        return response()->json([
            'setting' => $setting,
            'owned_devices' => $ownedDevices,
            'logs' => $logs,
            'bot_info' => [
                'provider' => config('services.whatsapp.provider', 'log'),
                'bot_number' => config('services.whatsapp.bot_number', '+62 812-8800-2026'),
                'webhook_url' => 'https://' . env('MIVORA_DOMAIN', 'mivora.agronex.id') . '/api/v1/webhooks/whatsapp',
                'commands' => [
                    ['cmd' => 'STATUS', 'desc' => 'Status online/offline & mode perangkat Anda'],
                    ['cmd' => 'SENSOR', 'desc' => 'Pembacaan terbaru pH, TDS/EC, suhu, RH, cahaya'],
                    ['cmd' => 'TRAY', 'desc' => 'Status siklus budidaya aktif Tray 1 & Tray 2'],
                    ['cmd' => 'AI', 'desc' => 'Rekomendasi AI terbaru & saran tindakan'],
                    ['cmd' => 'ESTOP', 'desc' => 'Hentikan darurat semua aktuator (opsional, perlu opt-in)'],
                    ['cmd' => 'BANTUAN', 'desc' => 'Daftar lengkap perintah Bot AGRONEX'],
                ],
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);
        $before = $setting->only(['enabled', 'phone_number', 'device_ids', 'allow_bot_commands', 'allow_remote_estop']);

        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'phone_number' => ['required', 'string', 'min:9', 'max:24'],
            'device_ids' => ['nullable', 'array'],
            'device_ids.*' => ['string', 'max:64'],
            'notify_events' => ['required', 'array'],
            'daily_summary_time' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'timezone' => ['required', 'in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura,UTC'],
            'allow_bot_commands' => ['required', 'boolean'],
            'allow_remote_estop' => ['required', 'boolean'],
        ]);

        // Strict ownership validation on device_ids
        $deviceIds = null;
        if (! empty($validated['device_ids'])) {
            $ownedCodes = Device::where('owner_user_id', $user->id)
                ->whereIn('device_id', $validated['device_ids'])
                ->pluck('device_id')
                ->all();

            if (count($ownedCodes) !== count($validated['device_ids'])) {
                return response()->json([
                    'message' => 'Akses ditolak. Anda hanya dapat menautkan perangkat milik akun Anda sendiri.',
                ], 403);
            }
            $deviceIds = $ownedCodes;
        }

        $normalizedPhone = $this->botService->normalizePhone($validated['phone_number']);
        if (! $normalizedPhone || strlen($normalizedPhone) < 10) {
            return response()->json(['message' => 'Format nomor WhatsApp tidak valid. Gunakan format 08... atau 628...'], 422);
        }

        // If phone number changed, require re-verification
        $phoneChanged = $setting->phone_number !== $normalizedPhone;

        $setting->forceFill([
            'enabled' => $validated['enabled'],
            'phone_number' => $normalizedPhone,
            'verified_at' => $phoneChanged ? null : $setting->verified_at,
            'device_ids' => $deviceIds,
            'notify_events' => array_merge(WhatsAppBotSetting::defaultNotifyEvents(), $validated['notify_events']),
            'daily_summary_time' => $validated['daily_summary_time'],
            'timezone' => $validated['timezone'],
            'allow_bot_commands' => $validated['allow_bot_commands'],
            'allow_remote_estop' => $validated['allow_remote_estop'],
        ])->save();

        AuditService::log($user, 'whatsapp_bot.settings_updated', 'whatsapp_bot', (string) $setting->id, $before, $setting->only(['enabled', 'phone_number', 'device_ids', 'allow_bot_commands', 'allow_remote_estop']), 'api', $request);

        return response()->json([
            'message' => $phoneChanged
                ? "Nomor WhatsApp ({$normalizedPhone}) disimpan. Silakan kirim & verifikasi kode OTP untuk mengaktifkan Bot AGRONEX."
                : 'Pengaturan Bot WhatsApp AGRONEX berhasil disimpan.',
            'setting' => $setting->fresh(),
        ]);
    }

    public function sendOtp(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);

        if ($request->filled('phone_number')) {
            $norm = $this->botService->normalizePhone($request->input('phone_number'));
            if (! $norm || strlen($norm) < 10) {
                return response()->json(['message' => 'Format nomor WhatsApp tidak valid.'], 422);
            }
            if ($setting->phone_number !== $norm) {
                $setting->phone_number = $norm;
                $setting->verified_at = null;
                $setting->save();
            }
        }

        if (! $setting->phone_number) {
            return response()->json(['message' => 'Masukkan nomor WhatsApp terlebih dahulu sebelum meminta OTP.'], 422);
        }

        $res = $this->botService->sendVerificationOtp($user, $setting, $request);
        $isLocalLog = config('services.whatsapp.provider', 'log') === 'log';

        return response()->json([
            'message' => "Kode OTP aktivasi telah dikirim ke WhatsApp {$setting->phone_number}.",
            'phone_number' => $setting->phone_number,
            'log' => $res['log'],
            // Exposed ONLY in local log-simulation mode so user can immediately test OTP verification
            'dev_otp_hint' => $isLocalLog ? $res['otp'] : null,
        ]);
    }

    public function verifyOtp(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);

        $validated = $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ]);

        if (! $setting->verification_code || ! $setting->verification_expires_at || $setting->verification_expires_at->isPast()) {
            return response()->json(['message' => 'Kode OTP sudah kedaluwarsa. Silakan minta kode OTP baru.'], 422);
        }

        if (! hash_equals($setting->verification_code, trim($validated['code']))) {
            return response()->json(['message' => 'Kode OTP tidak sesuai. Periksa pesan WhatsApp Anda.'], 422);
        }

        $setting->forceFill([
            'verified_at' => now(),
            'enabled' => true,
            'verification_code' => null,
            'verification_expires_at' => null,
        ])->save();

        // Send welcome confirmation from Bot AGRONEX
        $welcome = "*BOT AGRONEX MIVORA AKTIF!*\n\n"
            . "Halo {$user->name}, nomor WhatsApp ini berhasil diverifikasi.\n"
            . "Anda kini akan menerima notifikasi & dapat membalas *STATUS*, *SENSOR*, *TRAY*, *AI*, atau *BANTUAN*.";
        $this->botService->sendMessage($user, $setting->phone_number, $welcome, 'verification');

        AuditService::log($user, 'whatsapp_bot.verified', 'whatsapp_bot', (string) $setting->id, null, ['phone_number' => $setting->phone_number], 'api', $request);

        return response()->json([
            'message' => "Nomor WhatsApp {$setting->phone_number} terverifikasi! Bot AGRONEX kini AKTIF.",
            'setting' => $setting->fresh(),
        ]);
    }

    public function sendTest(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);

        if (! $setting->phone_number) {
            return response()->json(['message' => 'Nomor WhatsApp belum diatur.'], 422);
        }

        $summary = $this->botService->buildDailySummaryMessage($user, $setting);
        $log = $this->botService->sendMessage($user, $setting->phone_number, $summary, 'test_message');

        return response()->json([
            'message' => "Pesan ringkasan uji coba berhasil dikirim ke {$setting->phone_number}.",
            'log' => $log,
            'preview_text' => $summary,
        ]);
    }

    public function simulateChat(Request $request): JsonResponse
    {
        $user = $request->user();
        $setting = $this->botService->getOrCreateSetting($user);

        $validated = $request->validate([
            'message' => ['required', 'string', 'max:200'],
        ]);

        $phone = $setting->phone_number ?: '628000000000';
        $result = $this->botService->handleIncomingMessage($phone, $validated['message'], $user);

        return response()->json([
            'incoming' => $validated['message'],
            'reply' => $result['reply'],
        ]);
    }

    /**
     * Public Webhook for WhatsApp Gateway providers (Fonnte / Wablas / Meta Cloud API).
     */
    public function webhook(Request $request): JsonResponse
    {
        $secret = config('services.whatsapp.webhook_secret');
        if ($secret && $request->header('X-Webhook-Secret') && ! hash_equals($secret, (string) $request->header('X-Webhook-Secret'))) {
            return response()->json(['message' => 'Invalid webhook secret'], 401);
        }

        // Supports Fonnte (sender/message), Wablas (phone/message), and generic JSON (from/text)
        $sender = $request->input('sender') ?? $request->input('phone') ?? $request->input('from');
        $message = $request->input('message') ?? $request->input('text') ?? '';

        if (! $sender || ! $message) {
            return response()->json(['ok' => true, 'ignored' => true]);
        }

        $result = $this->botService->handleIncomingMessage((string) $sender, (string) $message);

        return response()->json([
            'ok' => true,
            'matched' => $result['matched'],
            'reply' => $result['reply'],
        ]);
    }
}
