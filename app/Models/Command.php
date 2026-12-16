<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Command extends Model
{
    protected $fillable = [
        'command_id',
        'device_id',
        'actor_id',
        'idempotency_key',
        'command_type',
        'payload',
        'status',
        'expires_at',
        'dispatched_at',
        'ack_at',
        'ack_message',
        'ack_payload',
    ];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'ack_payload' => 'array',
            'expires_at' => 'datetime',
            'dispatched_at' => 'datetime',
            'ack_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}

