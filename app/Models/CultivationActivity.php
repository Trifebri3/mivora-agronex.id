<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CultivationActivity extends Model
{
    protected $fillable = [
        'activity_code',
        'cultivation_id',
        'device_id',
        'tray_id',
        'day_number',
        'scheduled_date',
        'scheduled_time',
        'activity_type',
        'title',
        'instructions',
        'reason',
        'automation_eligibility',
        'status',
        'adjustment_reason',
        'linked_command_id',
        'completed_by',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_date' => 'date',
            'completed_at' => 'datetime',
        ];
    }

    public function cultivation(): BelongsTo
    {
        return $this->belongsTo(Cultivation::class);
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function tray(): BelongsTo
    {
        return $this->belongsTo(Tray::class);
    }

    public function completer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by');
    }
}

