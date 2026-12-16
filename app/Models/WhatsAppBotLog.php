<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsAppBotLog extends Model
{
    public $timestamps = false;

    protected $table = 'whatsapp_bot_logs';

    protected $fillable = [
        'user_id',
        'direction',
        'phone_number',
        'event_type',
        'message_body',
        'provider',
        'status',
        'provider_response',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'provider_response' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
