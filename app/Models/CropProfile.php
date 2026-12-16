<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CropProfile extends Model
{
    protected $fillable = [
        'profile_code',
        'crop',
        'cultivar',
        'scientific_name',
        'version',
        'nutrient_protocol',
        'cycle_days',
        'germination_days',
        'growth_stages',
        'target_ranges',
        'watering_policy',
        'lighting_policy',
        'nutrient_policy',
        'harvest_criteria',
        'source_reference',
        'care_summary',
        'common_issues',
        'icon_key',
        'is_approved',
        'approved_by',
        'approved_at',
    ];

    protected function casts(): array
    {
        return [
            'growth_stages' => 'array',
            'target_ranges' => 'array',
            'watering_policy' => 'array',
            'lighting_policy' => 'array',
            'nutrient_policy' => 'array',
            'harvest_criteria' => 'array',
            'is_approved' => 'boolean',
            'approved_at' => 'datetime',
        ];
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function cultivations(): HasMany
    {
        return $this->hasMany(Cultivation::class);
    }
}

