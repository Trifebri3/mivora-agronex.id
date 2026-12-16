<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, SoftDeletes;

    protected $fillable = [
        'name',
        'email',
        'role',
        'status',
        'phone',
        'timezone',
        'admin_notes',
        'ui_preferences',
        'password',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'ui_preferences' => 'array',
            'password' => 'hashed',
        ];
    }

    public function isSuperAdmin(): bool
    {
        return in_array($this->role, ['super_admin', 'admin'], true);
    }

    public function isAdmin(): bool
    {
        return $this->isSuperAdmin();
    }

    public function apiTokens(): HasMany
    {
        return $this->hasMany(ApiToken::class);
    }

    /**
     * Strict 1-to-N ownership: 1 User owns many Devices via owner_user_id.
     */
    public function devices(): HasMany
    {
        return $this->hasMany(Device::class, 'owner_user_id');
    }

    public function deviceAssignments(): HasMany
    {
        return $this->hasMany(DeviceAssignment::class, 'user_id');
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class, 'owner_id');
    }

    public function projectFiles(): HasMany
    {
        return $this->hasMany(ProjectFile::class, 'owner_id');
    }

    public function canAccessDevice(Device $device): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return $device->owner_user_id !== null && (int) $device->owner_user_id === (int) $this->id;
    }
}
