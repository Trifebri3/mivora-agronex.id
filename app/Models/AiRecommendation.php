<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiRecommendation extends Model
{
    protected $fillable = [
        'recommendation_code',
        'device_id',
        'cultivation_id',
        'model_version',
        'category',
        'severity',
        'title',
        'observation',
        'rationale',
        'proposed_action',
        'suggested_command',
        'confidence',
        'input_ref',
        'status',
        'responded_by',
        'feedback_reason',
        'responded_at',
    ];

    protected function casts(): array
    {
        return [
            'suggested_command' => 'array',
            'input_ref' => 'array',
            'confidence' => 'float',
            'responded_at' => 'datetime',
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

    public function responder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responded_by');
    }
}

