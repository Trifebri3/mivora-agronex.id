<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeviceCapability extends Model
{
    protected $fillable = [
        'device_id',
        'capability_key',
        'category',
        'label',
        'pin_mapping',
        'unit',
        'capability_version',
        'enabled',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'meta' => 'array',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }
}

