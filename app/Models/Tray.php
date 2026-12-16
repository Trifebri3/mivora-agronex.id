<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Tray extends Model
{
    protected $fillable = [
        'tray_code',
        'device_id',
        'tray_number',
        'name',
        'light_relay_channel',
        'light_schedule',
        'capabilities',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'light_schedule' => 'array',
            'capabilities' => 'array',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function cultivations(): HasMany
    {
        return $this->hasMany(Cultivation::class)->orderByDesc('sowing_at');
    }

    public function activeCultivation(): HasOne
    {
        return $this->hasOne(Cultivation::class)->where('status', 'active')->latestOfMany('sowing_at');
    }
}

