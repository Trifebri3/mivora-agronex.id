<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DailyReportLog extends Model
{
    protected $fillable = [
        'user_id',
        'recipient_email',
        'report_date',
        'devices_count',
        'status',
        'summary_snapshot',
        'error_message',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'report_date' => 'date',
            'summary_snapshot' => 'array',
            'sent_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
