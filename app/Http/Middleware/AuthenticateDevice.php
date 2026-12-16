<?php

namespace App\Http\Middleware;

use App\Models\ApiRequestLog;
use App\Models\Device;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $deviceId = $request->route('device_id') ?? $request->header('X-Device-Id') ?? $request->input('device_id');
        $token = $request->header('X-Device-Token') ?? $request->bearerToken();

        if (! $deviceId || ! $token) {
            ApiRequestLog::create([
                'device_code' => $deviceId ? (string) $deviceId : null,
                'method' => $request->method(),
                'endpoint' => '/' . ltrim($request->path(), '/'),
                'status_code' => 401,
                'ip_address' => $request->ip(),
                'error_message' => 'Missing X-Device-Token or device_id',
                'created_at' => now(),
            ]);

            return response()->json([
                'message' => 'Header X-Device-Token dan device_id wajib disertakan.',
            ], 401);
        }

        $device = Device::where('device_id', $deviceId)->first();

        if (! $device || ! $device->verifyToken($token)) {
            ApiRequestLog::create([
                'device_id' => $device?->id,
                'device_code' => (string) $deviceId,
                'method' => $request->method(),
                'endpoint' => '/' . ltrim($request->path(), '/'),
                'status_code' => 401,
                'ip_address' => $request->ip(),
                'error_message' => 'Invalid device credentials',
                'created_at' => now(),
            ]);

            return response()->json([
                'message' => 'Kredensial perangkat tidak valid.',
            ], 401);
        }

        if (! $device->isOperational()) {
            $device->forceFill([
                'last_api_request_at' => now(),
                'last_api_response_code' => 403,
                'last_error_message' => "Perangkat dalam status {$device->device_status}",
            ])->saveQuietly();

            ApiRequestLog::create([
                'device_id' => $device->id,
                'device_code' => $device->device_id,
                'method' => $request->method(),
                'endpoint' => '/' . ltrim($request->path(), '/'),
                'status_code' => 403,
                'ip_address' => $request->ip(),
                'error_message' => "Device status is {$device->device_status}",
                'created_at' => now(),
            ]);

            return response()->json([
                'message' => "Perangkat {$device->device_id} berstatus {$device->device_status} dan tidak menerima komunikasi operasional.",
            ], 403);
        }

        $request->attributes->set('device', $device);

        return $next($request);
    }
}
