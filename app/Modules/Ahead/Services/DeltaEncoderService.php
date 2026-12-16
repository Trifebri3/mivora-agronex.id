<?php

namespace App\Modules\Ahead\Services;

use App\Models\Device;

/**
 * Section 5.2: Delta Encoding Reconstructor.
 * Rebuilds full sensor payload from delta-only changes (`changed: {...}`) using
 * the device's latest stored baseline readings. Signals `resync_required` if baseline is missing.
 */
class DeltaEncoderService
{
    public const FIELD_MAP = [
        'ph' => 'solution_ph',
        'tds' => 'solution_tds',
        'ec' => 'solution_ec',
        'wt' => 'water_temperature',
        'water_temp' => 'water_temperature',
        'at' => 'air_temperature',
        'air_temp' => 'air_temperature',
        'rh' => 'air_humidity',
        'humidity' => 'air_humidity',
        'lux' => 'light_intensity',
        'light' => 'light_intensity',
    ];

    /**
     * Expand a delta telemetry item into full readings using device baseline.
     *
     * @return array{item: array, was_delta: bool, resync_required: bool}
     */
    public function expandIfDelta(Device $device, array $item): array
    {
        $isDelta = ! empty($item['delta_mode']) || isset($item['changed']);
        if (! $isDelta) {
            return ['item' => $item, 'was_delta' => false, 'resync_required' => false];
        }

        $baseline = $device->latest_readings ?? [];
        if (empty($baseline)) {
            // No baseline yet — still ingest changed fields but instruct ESP to send a full snapshot next
            $readings = [];
            foreach (($item['changed'] ?? []) as $k => $v) {
                $target = self::FIELD_MAP[$k] ?? $k;
                $readings[$target] = $v;
            }
            $item['readings'] = array_merge($item['readings'] ?? [], $readings);

            return ['item' => $item, 'was_delta' => true, 'resync_required' => true];
        }

        // Start from latest known valid baseline
        $merged = [];
        foreach ($baseline as $k => $entry) {
            if (is_array($entry) && array_key_exists('value', $entry)) {
                $merged[$k] = $entry['value'];
            }
        }

        // Apply delta mutations
        foreach (($item['changed'] ?? []) as $k => $v) {
            $target = self::FIELD_MAP[$k] ?? $k;
            $merged[$target] = $v;
        }

        $item['readings'] = array_merge($merged, $item['readings'] ?? []);

        return ['item' => $item, 'was_delta' => true, 'resync_required' => false];
    }
}
