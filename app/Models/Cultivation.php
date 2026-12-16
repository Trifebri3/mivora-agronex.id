<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Cultivation extends Model
{
    protected $fillable = [
        'cultivation_code',
        'device_id',
        'tray_id',
        'crop_profile_id',
        'batch_id',
        'seed_lot',
        'medium',
        'sowing_density_g',
        'current_stage',
        'status',
        'sowing_at',
        'expected_harvest_at',
        'closed_at',
        'notes',
        'observations',
        'created_by',
    ];

    protected $appends = ['growth_day'];

    protected function casts(): array
    {
        return [
            'sowing_density_g' => 'float',
            'sowing_at' => 'datetime',
            'expected_harvest_at' => 'datetime',
            'closed_at' => 'datetime',
            'observations' => 'array',
        ];
    }

    public function getGrowthDayAttribute(): int
    {
        if (! $this->sowing_at) {
            return 0;
        }

        $end = $this->closed_at ?? now();

        return max(1, (int) $this->sowing_at->diffInDays($end) + 1);
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function tray(): BelongsTo
    {
        return $this->belongsTo(Tray::class);
    }

    public function cropProfile(): BelongsTo
    {
        return $this->belongsTo(CropProfile::class);
    }

    public function harvestRecords(): HasMany
    {
        return $this->hasMany(HarvestRecord::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(AiRecommendation::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

