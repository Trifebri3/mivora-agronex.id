<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Evaluasi jadwal email laporan harian User setiap menit (cron server: * * * * * php artisan schedule:run)
Schedule::command('mivora:send-daily-reports')->everyMinute()->withoutOverlapping();
