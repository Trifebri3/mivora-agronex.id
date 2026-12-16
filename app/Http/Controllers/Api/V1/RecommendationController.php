<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiRecommendation;
use App\Models\Calibration;
use App\Models\Command;
use App\Models\Device;
use App\Models\OperatorFeedback;
use App\Services\AuditService;
use App\Services\SafetyInterlockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RecommendationController extends Controller
{
    public function __construct(
        private readonly SafetyInterlockService $interlock
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = AiRecommendation::with(['device:id,device_id,name', 'cultivation:id,cultivation_code,batch_id', 'responder:id,name'])
            ->orderByDesc('created_at');

        if ($request->filled('device_id')) {
            $device = Device::where('device_id', $request->query('device_id'))->firstOrFail();
            if (! $request->user()->canAccessDevice($device)) {
                abort(403);
            }
            $query->where('device_id', $device->id);
        } elseif (! $request->user()->isSuperAdmin()) {
            $userId = $request->user()->id;
            $query->whereHas('device', fn ($dq) => $dq->where('owner_user_id', $userId));
        }

        return response()->json(['recommendations' => $query->limit(50)->get()]);
    }

    public function feedback(Request $request, string $recommendation_code): JsonResponse
    {
        $rec = AiRecommendation::with('device')->where('recommendation_code', $recommendation_code)->firstOrFail();
        if (! $request->user()->canAccessDevice($rec->device)) {
            abort(403);
        }

        $validated = $request->validate([
            'decision' => ['required', 'in:approved,rejected'],
            'reason' => ['nullable', 'string', 'max:500'],
            'execute_suggested_command' => ['sometimes', 'boolean'],
        ]);

        $rec->forceFill([
            'status' => $validated['decision'],
            'responded_by' => $request->user()->id,
            'feedback_reason' => $validated['reason'] ?? null,
            'responded_at' => now(),
        ])->save();

        OperatorFeedback::create([
            'recommendation_id' => $rec->id,
            'actor_id' => $request->user()->id,
            'decision' => $validated['decision'],
            'manual_override' => $validated['decision'] === 'rejected',
            'reason' => $validated['reason'] ?? null,
        ]);

        $createdCommand = null;
        if (
            $validated['decision'] === 'approved'
            && ($validated['execute_suggested_command'] ?? false)
            && is_array($rec->suggested_command)
            && ! empty($rec->suggested_command['command_type'])
        ) {
            $cmdType = $rec->suggested_command['command_type'];
            $check = $this->interlock->validate($rec->device, $cmdType, $rec->suggested_command);
            if ($check['allowed']) {
                $createdCommand = Command::create([
                    'command_id' => 'CMD-' . now()->format('YmdHis') . '-' . strtoupper(Str::random(4)),
                    'device_id' => $rec->device_id,
                    'actor_id' => $request->user()->id,
                    'command_type' => $cmdType,
                    'payload' => $check['normalized_payload'] ?? $rec->suggested_command,
                    'status' => 'pending',
                    'expires_at' => now()->addSeconds(120),
                ]);
            }
        }

        AuditService::log(
            $request->user(),
            'ai.recommendation_feedback',
            'recommendation',
            $rec->recommendation_code,
            null,
            ['decision' => $validated['decision'], 'reason' => $validated['reason'] ?? null, 'command_id' => $createdCommand?->command_id],
            'api',
            $request
        );

        return response()->json([
            'message' => $validated['decision'] === 'approved' ? 'Rekomendasi disetujui.' : 'Rekomendasi ditolak dan dicatat.',
            'recommendation' => $rec->fresh(['responder:id,name']),
            'command' => $createdCommand,
        ]);
    }

    public function calibrations(Request $request): JsonResponse
    {
        $query = Calibration::with(['device:id,device_id,name', 'performer:id,name'])
            ->orderByDesc('performed_at');

        if ($request->filled('device_id')) {
            $device = Device::where('device_id', $request->query('device_id'))->firstOrFail();
            if (! $request->user()->canAccessDevice($device)) {
                abort(403);
            }
            $query->where('device_id', $device->id);
        }

        return response()->json(['calibrations' => $query->limit(60)->get()]);
    }

    public function storeCalibration(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'device_id' => ['required', 'string', 'exists:devices,device_id'],
            'component' => ['required', 'in:ph_sensor,tds_sensor,pump_a,pump_b,pump_c,pump_d,dose_a,dose_b'],
            'method' => ['required', 'string', 'max:120'],
            'values' => ['required', 'array'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $device = Device::where('device_id', $validated['device_id'])->firstOrFail();

        $cal = Calibration::create([
            'calibration_code' => 'CAL-' . $device->unit_code . '-' . strtoupper(Str::random(5)),
            'device_id' => $device->id,
            'component' => $validated['component'],
            'method' => $validated['method'],
            'values' => $validated['values'],
            'notes' => $validated['notes'] ?? null,
            'is_valid' => true,
            'performed_by' => $request->user()->id,
            'performed_at' => now(),
        ]);

        AuditService::log($request->user(), 'calibration.recorded', 'calibration', $cal->calibration_code, null, $validated, 'api', $request);

        return response()->json([
            'message' => 'Catatan kalibrasi berhasil disimpan.',
            'calibration' => $cal->load('performer:id,name'),
        ], 201);
    }
}

