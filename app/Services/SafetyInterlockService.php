<?php

namespace App\Services;

use App\Models\Device;

class SafetyInterlockService
{
    public const RELAY_MAP = [
        1 => 'pump_a',
        2 => 'pump_b',
        3 => 'pump_c',
        4 => 'pump_d',
        5 => 'dose_a',
        6 => 'dose_b',
        7 => 'tray_1_light',
        8 => 'tray_2_light',
    ];

    public const ACTUATOR_TO_RELAY = [
        'pump_a' => 1,
        'pump_b' => 2,
        'pump_c' => 3,
        'pump_d' => 4,
        'dose_a' => 5,
        'dose_b' => 6,
        'tray_1_light' => 7,
        'tray_2_light' => 8,
    ];

    /**
     * Validate a command against MIVORA mandatory safety interlocks (Section 6.2).
     *
     * @return array{allowed: bool, reason?: string, normalized_payload?: array}
     */
    public function validate(Device $device, string $commandType, array $payload): array
    {
        if (in_array($commandType, ['emergency_stop', 'all_off', 'set_mode', 'sync_config'], true)) {
            return ['allowed' => true, 'normalized_payload' => $payload];
        }

        $actuators = $device->latest_actuators ?? [];
        $config = $device->latestConfiguration?->payload ?? [];
        $limits = $config['safety_limits'] ?? [
            'pump_a_max_sec' => 45,
            'pump_b_max_sec' => 35,
            'pump_c_max_sec' => 45,
            'pump_d_max_sec' => 60,
            'dose_a_max_sec' => 10,
            'dose_b_max_sec' => 10,
        ];

        if ($commandType === 'relay_control' || $commandType === 'relay_pulse') {
            $actuator = $payload['actuator'] ?? null;
            $relay = isset($payload['relay']) ? (int) $payload['relay'] : null;

            if (! $actuator && $relay && isset(self::RELAY_MAP[$relay])) {
                $actuator = self::RELAY_MAP[$relay];
            } elseif ($actuator && ! $relay && isset(self::ACTUATOR_TO_RELAY[$actuator])) {
                $relay = self::ACTUATOR_TO_RELAY[$actuator];
            }

            if (! $actuator || ! $relay || ! isset(self::RELAY_MAP[$relay])) {
                return ['allowed' => false, 'reason' => 'Aktuator atau nomor relay (1-8) tidak dikenali.'];
            }

            $turnOn = ($commandType === 'relay_pulse')
                ? true
                : (bool) ($payload['state'] ?? false);

            if ($turnOn) {
                // Rule 1: Pump C and Pump D must never run simultaneously
                if ($actuator === 'pump_c' && ! empty($actuators['pump_d'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Pompa C (Return) tidak dapat dinyalakan saat Pompa D (Drain) sedang aktif.'];
                }
                if ($actuator === 'pump_d' && ! empty($actuators['pump_c'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Pompa D (Drain) tidak dapat dinyalakan saat Pompa C (Return) sedang aktif.'];
                }

                // Rule 2: Pump B and Pump D must never run simultaneously
                if ($actuator === 'pump_b' && ! empty($actuators['pump_d'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Pompa B (Irigasi) diblokir saat Pompa D (Drain) aktif.'];
                }
                if ($actuator === 'pump_d' && ! empty($actuators['pump_b'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Pompa D (Drain) diblokir saat Pompa B (Irigasi) aktif.'];
                }

                // Rule 3: Pump D requires explicit operator confirmation
                if ($actuator === 'pump_d' && empty($payload['confirmed'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Pompa D (Drain) memerlukan konfirmasi supervisi operator (confirmed=true).'];
                }

                // Rule 4: Never dose concentrated A and B simultaneously
                if ($actuator === 'dose_a' && ! empty($actuators['dose_b'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Dosing Pump A dan B tidak boleh menyala bersamaan. Berikan jeda pengadukan.'];
                }
                if ($actuator === 'dose_b' && ! empty($actuators['dose_a'])) {
                    return ['allowed' => false, 'reason' => 'INTERLOCK: Dosing Pump B dan A tidak boleh menyala bersamaan. Berikan jeda pengadukan.'];
                }

                // Rule 5: Hard max runtime cap for pumps
                $maxKey = $actuator . '_max_sec';
                if (isset($limits[$maxKey])) {
                    $maxSec = (int) $limits[$maxKey];
                    $requested = isset($payload['duration_sec']) ? (int) $payload['duration_sec'] : $maxSec;
                    if ($requested > $maxSec) {
                        return [
                            'allowed' => false,
                            'reason' => "INTERLOCK: Durasi {$requested}s melebihi batas aman maksimum {$maxSec}s untuk {$actuator}.",
                        ];
                    }
                    $payload['duration_sec'] = max(1, $requested);
                }
            }

            $payload['actuator'] = $actuator;
            $payload['relay'] = $relay;
            $payload['state'] = $turnOn;

            return ['allowed' => true, 'normalized_payload' => $payload];
        }

        if ($commandType === 'start_water_cycle') {
            $step = $payload['step'] ?? 'prepare';
            if (! in_array($step, ['prepare', 'irrigate', 'return', 'replace'], true)) {
                return ['allowed' => false, 'reason' => 'Tahap siklus air tidak valid.'];
            }
            if ($step === 'replace' && empty($payload['confirmed'])) {
                return ['allowed' => false, 'reason' => 'INTERLOCK: Penggantian/drain larutan memerlukan konfirmasi operator.'];
            }

            return ['allowed' => true, 'normalized_payload' => $payload];
        }

        return ['allowed' => false, 'reason' => "Tipe perintah '{$commandType}' tidak didukung."];
    }
}

