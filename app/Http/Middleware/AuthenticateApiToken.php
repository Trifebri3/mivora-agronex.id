<?php

namespace App\Http\Middleware;

use App\Models\ApiToken;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateApiToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $bearer = $request->bearerToken();

        if ($bearer) {
            $tokenRecord = ApiToken::findByPlainToken($bearer);
            if ($tokenRecord && $tokenRecord->user && $tokenRecord->user->status === 'active') {
                $tokenRecord->forceFill(['last_used_at' => now()])->saveQuietly();
                Auth::setUser($tokenRecord->user);
                $request->setUserResolver(fn () => $tokenRecord->user);
                $request->attributes->set('api_token', $tokenRecord);

                return $next($request);
            }

            return response()->json([
                'message' => 'Token autentikasi tidak valid atau sudah kedaluwarsa.',
            ], 401);
        }

        if (Auth::check() && Auth::user()->status === 'active') {
            return $next($request);
        }

        return response()->json([
            'message' => 'Autentikasi diperlukan untuk mengakses endpoint ini.',
        ], 401);
    }
}

