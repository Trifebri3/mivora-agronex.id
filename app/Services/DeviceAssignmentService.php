<?php

namespace App\Services;

use App\Models\Device;
use App\Models\DeviceAssignment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DeviceAssignmentService
{
    /**
     * Assign an unassigned valid device to a single User (Strict 1-to-N).
     */
    public function assign(Device $device, User $targetUser, User $actor, ?string $reason = null, ?Request $request = null): DeviceAssignment
    {
        return DB::transaction(function () use ($device, $targetUser, $actor, $reason, $request) {
            /** @var Device $locked */
            $locked = Device::where('id', $device->id)->lockForUpdate()->firstOrFail();

            if ($locked->device_status === 'inactive') {
                throw ValidationException::withMessages([
                    'device_id' => 'Perangkat dalam status nonaktif dan tidak dapat dihubungkan ke User.',
                ]);
            }

            if ($locked->owner_user_id !== null) {
                throw ValidationException::withMessages([
                    'device_id' => 'Perangkat sudah dimiliki User lain. Gunakan proses unassign dan reassignment oleh Super Admin.',
                ]);
            }

            if ($targetUser->status !== 'active') {
                throw ValidationException::withMessages([
                    'user_id' => 'Akun User tujuan tidak aktif.',
                ]);
            }

            $assignment = DeviceAssignment::create([
                'device_id' => $locked->id,
                'user_id' => $targetUser->id,
                'assigned_by' => $actor->id,
                'assignment_status' => 'active',
                'assigned_at' => now(),
                'reason' => $reason ?: 'Super Admin device assignment',
            ]);

            $locked->forceFill([
                'owner_user_id' => $targetUser->id,
                'owner_id' => $targetUser->id,
            ])->save();

            AuditService::log(
                $actor,
                'device.assigned',
                'device',
                $locked->device_id,
                ['owner_user_id' => null],
                ['owner_user_id' => $targetUser->id, 'owner_email' => $targetUser->email, 'reason' => $reason],
                'api',
                $request
            );

            return $assignment->load(['user:id,name,email', 'assigner:id,name,email']);
        });
    }

    /**
     * Unassign a device from its current owner without deleting historical telemetry.
     */
    public function unassign(Device $device, User $actor, ?string $reason = null, ?Request $request = null): Device
    {
        return DB::transaction(function () use ($device, $actor, $reason, $request) {
            /** @var Device $locked */
            $locked = Device::where('id', $device->id)->lockForUpdate()->firstOrFail();

            if ($locked->owner_user_id === null) {
                throw ValidationException::withMessages([
                    'device_id' => 'Perangkat ini memang belum memiliki pemilik.',
                ]);
            }

            $previousOwnerId = $locked->owner_user_id;

            DeviceAssignment::where('device_id', $locked->id)
                ->where('assignment_status', 'active')
                ->update([
                    'assignment_status' => 'unassigned',
                    'unassigned_at' => now(),
                    'reason' => $reason ?: 'Unassigned by Super Admin',
                ]);

            $locked->forceFill([
                'owner_user_id' => null,
                'owner_id' => null,
            ])->save();

            AuditService::log(
                $actor,
                'device.unassigned',
                'device',
                $locked->device_id,
                ['owner_user_id' => $previousOwnerId],
                ['owner_user_id' => null, 'reason' => $reason],
                'api',
                $request
            );

            return $locked->fresh();
        });
    }

    /**
     * Transfer ownership atomically (unassign previous active owner -> assign new owner).
     * Historical telemetry remains tied to device_id & previous owner_user_id (Section 3.3 #5-6).
     */
    public function reassign(Device $device, User $newUser, User $actor, ?string $reason = null, ?Request $request = null): DeviceAssignment
    {
        return DB::transaction(function () use ($device, $newUser, $actor, $reason, $request) {
            /** @var Device $locked */
            $locked = Device::where('id', $device->id)->lockForUpdate()->firstOrFail();

            if ($locked->device_status === 'inactive') {
                throw ValidationException::withMessages([
                    'device_id' => 'Perangkat nonaktif tidak dapat dipindahkan kepemilikannya.',
                ]);
            }

            if ($newUser->status !== 'active') {
                throw ValidationException::withMessages([
                    'user_id' => 'Akun User tujuan tidak aktif.',
                ]);
            }

            if ($locked->owner_user_id !== null && (int) $locked->owner_user_id === (int) $newUser->id) {
                throw ValidationException::withMessages([
                    'user_id' => 'Perangkat sudah dimiliki oleh User tersebut.',
                ]);
            }

            $previousOwnerId = $locked->owner_user_id;

            DeviceAssignment::where('device_id', $locked->id)
                ->where('assignment_status', 'active')
                ->update([
                    'assignment_status' => 'transferred',
                    'unassigned_at' => now(),
                    'reason' => $reason ?: 'Transferred to new owner by Super Admin',
                ]);

            $assignment = DeviceAssignment::create([
                'device_id' => $locked->id,
                'user_id' => $newUser->id,
                'assigned_by' => $actor->id,
                'assignment_status' => 'active',
                'assigned_at' => now(),
                'reason' => $reason ?: 'Reassigned by Super Admin',
            ]);

            $locked->forceFill([
                'owner_user_id' => $newUser->id,
                'owner_id' => $newUser->id,
            ])->save();

            AuditService::log(
                $actor,
                'device.reassigned',
                'device',
                $locked->device_id,
                ['owner_user_id' => $previousOwnerId],
                ['owner_user_id' => $newUser->id, 'owner_email' => $newUser->email, 'reason' => $reason],
                'api',
                $request
            );

            return $assignment->load(['user:id,name,email', 'assigner:id,name,email']);
        });
    }
}

