<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ModelRegistry extends Model
{
    protected $fillable = [
        'model_code',
        'name',
        'version',
        'task',
        'model_type',
        'algorithm',
        'feature_schema',
        'dataset_version',
        'validation_method',
        'training_date',
        'metrics',
        'deployment_status',
        'rollback_reference',
        'approved_by',
        'evaluated_at',
    ];

    protected function casts(): array
    {
        return [
            'feature_schema' => 'array',
            'metrics' => 'array',
            'training_date' => 'datetime',
            'evaluated_at' => 'datetime',
        ];
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function predictions(): HasMany
    {
        return $this->hasMany(AiPrediction::class);
    }
}
