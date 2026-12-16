<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiToken;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:80'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            return response()->json([
                'message' => 'Email atau kata sandi tidak sesuai.',
            ], 422);
        }

        if ($user->status !== 'active') {
            return response()->json([
                'message' => 'Akun Anda sedang dinonaktifkan. Hubungi Admin AGRONEX.',
            ], 403);
        }

        $user->forceFill(['last_login_at' => now()])->saveQuietly();
        $issued = ApiToken::issueFor($user, $validated['device_name'] ?? 'mivora-spa');

        AuditService::log($user, 'auth.login', 'user', (string) $user->id, null, ['role' => $user->role], 'api', $request);

        return response()->json([
            'token' => $issued['token'],
            'token_type' => 'Bearer',
            'expires_at' => $issued['record']->expires_at?->toIso8601String(),
            'user' => $this->formatUser($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $this->formatUser($request->user()),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->attributes->get('api_token');
        if ($token instanceof ApiToken) {
            $token->delete();
        }

        AuditService::log($request->user(), 'auth.logout', 'user', (string) $request->user()?->id, null, null, 'api', $request);

        return response()->json(['message' => 'Berhasil keluar dari sesi.']);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'timezone' => ['sometimes', 'string', 'max:64'],
        ]);

        $user->fill($validated)->save();

        return response()->json([
            'message' => 'Profil berhasil diperbarui.',
            'user' => $this->formatUser($user),
        ]);
    }

    private function formatUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'status' => $user->status,
            'phone' => $user->phone,
            'timezone' => $user->timezone,
            'ui_preferences' => array_merge(['text_size' => 'normal', 'show_advanced_metrics' => false], $user->ui_preferences ?? []),
            'last_login_at' => $user->last_login_at?->toIso8601String(),
        ];
    }
}

