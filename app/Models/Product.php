<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    protected $fillable = [
        'product_id',
        'name',
        'family',
        'schema_version',
        'description',
        'default_capabilities',
    ];

    protected function casts(): array
    {
        return [
            'default_capabilities' => 'array',
        ];
    }

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class, 'product_id', 'product_id');
    }
}

