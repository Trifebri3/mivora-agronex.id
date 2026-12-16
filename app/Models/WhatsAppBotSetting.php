<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsAppBotSetting extends Model
{
    protected $table = 'whatsapp_bot_settings';

    protected $fillable = [
        'user_id',
        'enabled',
        'phone_number',
        'verified_at',
        'verification_code',
        'verification_expires_at',
        'device_ids',
        'notify_events',
        'daily_summary_time',
        'timezone',
        'allow_bot_commands',
        'allow_remote_estop',
        'last_message_at',
    ];

    protected $hidden = ['verification_code'];

    protected $appends = ['is_verified'];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'verified_at' => 'datetime',
            'verification_expires_at' => 'datetime',
            'device_ids' => 'array',
            'notify_events' => 'array',
            'allow_bot_commands' => 'boolean',
            'allow_remote_estop' => 'boolean',
            'last_message_at' => 'datetime',
        ];
    }

    public function getIsVerifiedAttribute(): bool
    {
        return $this->verified_at !== null;
    }

    public static function defaultNotifyEvents(): array
    {
        return [
            'daily_summary' => true,
            'sensor_alert' => true,
            'pump_interlock' => true,
            'device_offline' => true,
            'ai_recommendation' => true,
            'harvest_reminder' => true,
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
