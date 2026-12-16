<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HarvestRecord extends Model
{
    protected $fillable = [
        'harvest_code',
        'cultivation_id',
        'harvested_at',
        'fresh_mass_g',
        'dry_mass_g',
        'germination_pct',
        'quality_grade',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'harvested_at' => 'datetime',
            'fresh_mass_g' => 'float',
            'dry_mass_g' => 'float',
            'germination_pct' => 'float',
        ];
    }

    public function cultivation(): BelongsTo
    {
        return $this->belongsTo(Cultivation::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}

