<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

class AuditService
{
    public static function log(
        ?User $actor,
        string $action,
        string $targetType,
        ?string $targetId = null,
        ?array $before = null,
        ?array $after = null,
        string $source = 'api',
        ?Request $request = null,
        ?string $actorLabel = null
    ): AuditLog {
        return AuditLog::create([
            'actor_id' => $actor?->id,
            'actor_label' => $actorLabel ?? $actor?->email ?? 'system',
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'before_state' => $before,
            'after_state' => $after,
            'source' => $source,
            'ip_address' => $request?->ip(),
            'created_at' => now(),
        ]);
    }
}

