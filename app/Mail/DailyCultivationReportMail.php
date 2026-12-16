<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class DailyCultivationReportMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly array $report,
        public readonly ?string $csvContent = null,
        public readonly ?string $csvFilename = null
    ) {}

    public function envelope(): Envelope
    {
        $prefix = ! empty($this->report['is_test']) ? '[TES] ' : '';

        return new Envelope(
            subject: "{$prefix}Laporan Harian AGRONEX MIVORA — {$this->report['report_date_label']}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.daily-report',
            with: ['report' => $this->report],
        );
    }

    public function attachments(): array
    {
        if (! $this->csvContent || ! $this->csvFilename) {
            return [];
        }

        return [
            Attachment::fromData(fn () => $this->csvContent, $this->csvFilename)
                ->withMime('text/csv'),
        ];
    }
}
