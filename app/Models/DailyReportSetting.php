<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DailyReportSetting extends Model
{
    protected $fillable = [
        'user_id',
        'enabled',
        'recipient_email',
        'cc_emails',
        'send_time',
        'timezone',
        'device_ids',
        'include_sections',
        'last_sent_at',
        'last_status',
        'last_error',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'cc_emails' => 'array',
            'device_ids' => 'array',
            'include_sections' => 'array',
            'last_sent_at' => 'datetime',
        ];
    }

    public static function defaultSections(): array
    {
        return [
            'sensor_summary' => true,
            'cultivation_status' => true,
            'water_and_pumps' => true,
            'ai_recommendations' => true,
            'alerts_anomalies' => true,
            'attach_csv' => false,
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
