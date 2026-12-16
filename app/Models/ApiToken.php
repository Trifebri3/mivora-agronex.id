<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class ApiToken extends Model
{
    protected $fillable = [
        'user_id',
        'name',
        'token_hash',
        'abilities',
        'last_used_at',
        'expires_at',
    ];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return [
            'abilities' => 'array',
            'last_used_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function issueFor(User $user, string $name = 'spa', int $ttlDays = 30): array
    {
        $plain = 'mvr_' . Str::random(48);

        $record = self::create([
            'user_id' => $user->id,
            'name' => $name,
            'token_hash' => hash('sha256', $plain),
            'abilities' => $user->isAdmin() ? ['*'] : ['workspace'],
            'expires_at' => now()->addDays($ttlDays),
        ]);

        return ['token' => $plain, 'record' => $record];
    }

    public static function findByPlainToken(?string $plain): ?self
    {
        if (! $plain) {
            return null;
        }

        $record = self::with('user')
            ->where('token_hash', hash('sha256', $plain))
            ->first();

        if (! $record) {
            return null;
        }

        if ($record->expires_at && $record->expires_at->isPast()) {
            return null;
        }

        return $record;
    }
}

