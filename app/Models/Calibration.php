<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Calibration extends Model
{
    protected $fillable = [
        'calibration_code',
        'device_id',
        'component',
        'method',
        'values',
        'notes',
        'is_valid',
        'performed_by',
        'performed_at',
    ];

    protected function casts(): array
    {
        return [
            'values' => 'array',
            'is_valid' => 'boolean',
            'performed_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function performer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }
}

