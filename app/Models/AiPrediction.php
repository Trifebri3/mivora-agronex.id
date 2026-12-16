<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiPrediction extends Model
{
    protected $fillable = [
        'prediction_code',
        'device_id',
        'cultivation_id',
        'model_registry_id',
        'model_version',
        'target_metric',
        'predicted_value',
        'actual_value',
        'confidence',
        'uncertainty',
        'feature_input',
        'predicted_at',
    ];

    protected function casts(): array
    {
        return [
            'predicted_value' => 'float',
            'actual_value' => 'float',
            'confidence' => 'float',
            'uncertainty' => 'float',
            'feature_input' => 'array',
            'predicted_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function cultivation(): BelongsTo
    {
        return $this->belongsTo(Cultivation::class);
    }

    public function model(): BelongsTo
    {
        return $this->belongsTo(ModelRegistry::class, 'model_registry_id');
    }
}

