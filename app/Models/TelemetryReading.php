<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TelemetryReading extends Model
{
    protected $fillable = [
        'event_id',
        'device_id',
        'owner_user_id',
        'cultivation_id',
        'tray_code',
        'firmware_version',
        'fsm_state',
        'time_quality',
        'ph',
        'tds_ppm',
        'ec_us_cm',
        'water_temp_c',
        'air_temp_c',
        'humidity_pct',
        'light_lux',
        'actuators',
        'sensor_quality',
        'raw_payload',
        'device_at',
        'received_at',
    ];

    protected function casts(): array
    {
        return [
            'ph' => 'float',
            'tds_ppm' => 'float',
            'ec_us_cm' => 'float',
            'water_temp_c' => 'float',
            'air_temp_c' => 'float',
            'humidity_pct' => 'float',
            'light_lux' => 'float',
            'actuators' => 'array',
            'sensor_quality' => 'array',
            'raw_payload' => 'array',
            'device_at' => 'datetime',
            'received_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function ownerUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function cultivation(): BelongsTo
    {
        return $this->belongsTo(Cultivation::class);
    }
}
