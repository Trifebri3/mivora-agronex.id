<?php

namespace App\Modules\Ahead\Services;

/**
 * Section 6: APADES — Adaptive Priority-Aware Data and Event Scheduling.
 *
 * S(message) = w1 * PriorityScore + w2 * AgeScore + w3 * QueuePressure + w4 * FreshnessScore
 * Invariant: P0 (Emergency/Safety) & P1 (Control Command/ACK) ALWAYS bypass batching/deferral!
 */
class ApadesSchedulerService
{
    public const PRIORITY_WEIGHTS = [
        'P0' => 1.00, // Emergency & safety events
        'P1' => 0.90, // Control commands & acknowledgements
        'P2' => 0.70, // Significant sensor state shift
        'P3' => 0.40, // Routine telemetry (eligible for adaptive batching & delta)
        'P4' => 0.15, // Diagnostic logs & statistics (deferrable)
    ];

    public function score(array $message, array $weights = []): array
    {
        $w1 = (float) ($weights['w1'] ?? 0.45);
        $w2 = (float) ($weights['w2'] ?? 0.20);
        $w3 = (float) ($weights['w3'] ?? 0.20);
        $w4 = (float) ($weights['w4'] ?? 0.15);

        $priority = strtoupper((string) ($message['priority_class'] ?? 'P3'));
        $pScore = self::PRIORITY_WEIGHTS[$priority] ?? 0.40;
        $ageMs = max(0.0, (float) ($message['age_ms'] ?? 0.0));
        $ageScore = min(1.0, $ageMs / 10000.0);
        $qLen = max(0.0, (float) ($message['queue_length'] ?? 0.0));
        $qCap = max(1.0, (float) ($message['queue_capacity'] ?? 20.0));
        $qPressure = min(1.0, $qLen / $qCap);
        $freshness = (float) ($message['freshness_score'] ?? ($priority === 'P2' ? 0.85 : 0.45));

        $score = round(($w1 * $pScore) + ($w2 * $ageScore) + ($w3 * $qPressure) + ($w4 * $freshness), 4);

        // Deterministic safety/urgency invariant: P0 & P1 NEVER wait for a batch
        if (in_array($priority, ['P0', 'P1'], true)) {
            $action = 'send_immediate';
        } elseif ($priority === 'P2' || $score >= 0.72) {
            $action = 'send_immediate';
        } elseif ($qLen >= 3 || $ageMs >= 4000) {
            $action = 'batch_delta';
        } elseif ($priority === 'P4' && $qPressure > 0.5) {
            $action = 'defer';
        } else {
            $action = 'coalesce_or_batch';
        }

        return [
            'priority_class' => $priority,
            'scheduling_score' => $score,
            'selected_action' => $action,
            'components' => [
                'priority_score' => $pScore,
                'age_score' => round($ageScore, 4),
                'queue_pressure' => round($qPressure, 4),
                'freshness_score' => round($freshness, 4),
            ],
        ];
    }
}
