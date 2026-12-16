<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OperatorFeedback extends Model
{
    protected $table = 'operator_feedback';

    protected $fillable = [
        'recommendation_id',
        'actor_id',
        'decision',
        'manual_override',
        'reason',
        'outcome_notes',
    ];

    protected function casts(): array
    {
        return [
            'manual_override' => 'boolean',
        ];
    }

    public function recommendation(): BelongsTo
    {
        return $this->belongsTo(AiRecommendation::class, 'recommendation_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id')->withTrashed();
    }
}

