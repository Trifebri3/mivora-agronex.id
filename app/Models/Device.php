<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;

class Device extends Model
{
    protected $fillable = [
        'device_id',
        'product_id',
        'unit_code',
        'name',
        'hardware_revision',
        'firmware_version',
        'mac_address',
        'site_id',
        'owner_id',
        'owner_user_id',
        'api_token_hash',
        'api_token_hint',
        'connectivity_status',
        'device_status',
        'registered_at',
        'automation_mode',
        'fsm_state',
        'wifi_rssi',
        'ip_address',
        'last_seen_at',
        'last_api_request_at',
        'last_api_response_code',
        'last_error_message',
        'latest_readings',
        'latest_actuators',
        'sensor_health',
        'is_active',
    ];

    protected $hidden = ['api_token_hash'];

    protected $appends = ['computed_status'];

    protected function casts(): array
    {
        return [
            'registered_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'last_api_request_at' => 'datetime',
            'latest_readings' => 'array',
            'latest_actuators' => 'array',
            'sensor_health' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function getComputedStatusAttribute(): string
    {
        if ($this->device_status === 'inactive' || ! $this->is_active) {
            return 'offline';
        }

        if (! $this->last_seen_at) {
            return 'offline';
        }

        if ($this->last_seen_at->gt(now()->subSeconds(90))) {
            return $this->connectivity_status === 'degraded' ? 'degraded' : 'online';
        }

        if ($this->last_seen_at->gt(now()->subMinutes(10))) {
            return 'degraded';
        }

        return 'offline';
    }

    public static function generateTokenPair(): array
    {
        $plain = 'dev_' . Str::random(40);

        return [
            'plain' => $plain,
            'hash' => hash('sha256', $plain),
            'hint' => substr($plain, 0, 8) . '...' . substr($plain, -4),
        ];
    }

    public function verifyToken(?string $plain): bool
    {
        if (! $plain) {
            return false;
        }

        return hash_equals($this->api_token_hash, hash('sha256', $plain));
    }

    public function isOperational(): bool
    {
        return $this->is_active && $this->device_status === 'active';
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id', 'product_id');
    }

    public function site(): BelongsTo
    {
        return $this->belongsTo(Site::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function ownerUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(DeviceAssignment::class)->orderByDesc('assigned_at');
    }

    public function activeAssignment(): HasOne
    {
        return $this->hasOne(DeviceAssignment::class)->where('assignment_status', 'active');
    }

    public function capabilities(): HasMany
    {
        return $this->hasMany(DeviceCapability::class);
    }

    public function configurations(): HasMany
    {
        return $this->hasMany(DeviceConfiguration::class)->orderByDesc('config_version');
    }

    public function latestConfiguration(): HasOne
    {
        return $this->hasOne(DeviceConfiguration::class)->latestOfMany('config_version');
    }

    public function trays(): HasMany
    {
        return $this->hasMany(Tray::class)->orderBy('tray_number');
    }

    public function cultivations(): HasMany
    {
        return $this->hasMany(Cultivation::class);
    }

    public function telemetryReadings(): HasMany
    {
        return $this->hasMany(TelemetryReading::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(DeviceEvent::class);
    }

    public function commands(): HasMany
    {
        return $this->hasMany(Command::class);
    }

    public function calibrations(): HasMany
    {
        return $this->hasMany(Calibration::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(AiRecommendation::class);
    }

    public function predictions(): HasMany
    {
        return $this->hasMany(AiPrediction::class);
    }

    public function apiLogs(): HasMany
    {
        return $this->hasMany(ApiRequestLog::class);
    }
}
