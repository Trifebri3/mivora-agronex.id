<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Laporan Harian AGRONEX MIVORA</title>
</head>
<body style="margin:0;padding:0;background-color:#f8faf6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1a2417;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8faf6;padding:24px 12px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background-color:#ffffff;border:1px solid #e3eadc;border-radius:16px;overflow:hidden;">
                    <!-- Header -->
                    <tr>
                        <td style="background-color:#5c7335;padding:24px 28px;color:#ffffff;">
                            <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#d7ebb3;">
                                AGRONEX MIVORA • LAPORAN HARIAN OTOMATIS
                            </div>
                            <h1 style="margin:6px 0 4px 0;font-size:22px;font-weight:800;color:#ffffff;">
                                Ringkasan Budidaya — {{ $report['report_date_label'] }}
                            </h1>
                            <div style="font-size:13px;color:#edf5e1;">
                                Halo {{ $report['user']['name'] }}, berikut laporan 24 jam terakhir untuk {{ count($report['devices']) }} perangkat Anda.
                                @if(!empty($report['is_test']))
                                    <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:99px;background:#ffffff;color:#3d4d23;font-size:11px;font-weight:700;">EMAIL UJI COBA</span>
                                @endif
                            </div>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding:24px 28px;">
                            @forelse($report['devices'] as $dev)
                                <div style="border:1px solid #e3eadc;border-radius:12px;padding:16px;margin-bottom:18px;background-color:#fbfcf9;">
                                    <div style="margin-bottom:12px;">
                                        <span style="font-size:11px;font-weight:700;color:#5c7335;font-family:monospace;">{{ $dev['device_id'] }}</span>
                                        <span style="float:right;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:{{ $dev['status'] === 'online' ? '#edf5e1' : '#f1f5f9' }};color:{{ $dev['status'] === 'online' ? '#3d4d23' : '#475569' }};">
                                            {{ strtoupper($dev['status']) }}
                                        </span>
                                        <div style="font-size:16px;font-weight:800;color:#1a2417;margin-top:2px;">{{ $dev['name'] }}</div>
                                    </div>

                                    @if(!empty($report['sections']['sensor_summary']))
                                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#5c7335;margin-bottom:8px;">
                                            Ringkasan Sensor 24 Jam ({{ $dev['telemetry']['samples'] }} sampel)
                                        </div>
                                        <table width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:12px;background:#ffffff;border:1px solid #e6ece0;border-radius:8px;margin-bottom:12px;">
                                            <tr style="background:#f4f7ef;color:#3d4d23;font-weight:700;">
                                                <td style="border-bottom:1px solid #e6ece0;">Parameter</td>
                                                <td style="border-bottom:1px solid #e6ece0;">Rata-rata</td>
                                                <td style="border-bottom:1px solid #e6ece0;">Min – Max</td>
                                            </tr>
                                            <tr>
                                                <td style="border-bottom:1px solid #f1f5ec;">pH Larutan</td>
                                                <td style="border-bottom:1px solid #f1f5ec;font-weight:700;">{{ $dev['telemetry']['avg_ph'] ?? '—' }} pH</td>
                                                <td style="border-bottom:1px solid #f1f5ec;color:#6a7765;">{{ $dev['telemetry']['min_ph'] ?? '—' }} – {{ $dev['telemetry']['max_ph'] ?? '—' }}</td>
                                            </tr>
                                            <tr>
                                                <td style="border-bottom:1px solid #f1f5ec;">TDS Larutan</td>
                                                <td style="border-bottom:1px solid #f1f5ec;font-weight:700;">{{ $dev['telemetry']['avg_tds_ppm'] ?? '—' }} ppm</td>
                                                <td style="border-bottom:1px solid #f1f5ec;color:#6a7765;">EC ~{{ $dev['telemetry']['avg_ec_us_cm'] ?? '—' }} µS/cm</td>
                                            </tr>
                                            <tr>
                                                <td style="border-bottom:1px solid #f1f5ec;">Suhu Air / Udara</td>
                                                <td style="border-bottom:1px solid #f1f5ec;font-weight:700;">{{ $dev['telemetry']['avg_water_temp_c'] ?? '—' }}°C / {{ $dev['telemetry']['avg_air_temp_c'] ?? '—' }}°C</td>
                                                <td style="border-bottom:1px solid #f1f5ec;color:#6a7765;">RH {{ $dev['telemetry']['avg_humidity_pct'] ?? '—' }}%</td>
                                            </tr>
                                            <tr>
                                                <td>Intensitas Cahaya</td>
                                                <td style="font-weight:700;">{{ $dev['telemetry']['avg_light_lux'] ?? '—' }} lux</td>
                                                <td style="color:#6a7765;">Lux (bukan PPFD)</td>
                                            </tr>
                                        </table>
                                    @endif

                                    @if(!empty($report['sections']['cultivation_status']) && count($dev['trays']) > 0)
                                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#5c7335;margin-bottom:6px;">
                                            Status Budidaya & Tray
                                        </div>
                                        @foreach($dev['trays'] as $tray)
                                            <div style="font-size:12px;padding:6px 10px;background:#ffffff;border:1px solid #e6ece0;border-radius:8px;margin-bottom:6px;">
                                                <strong>{{ $tray['name'] }}:</strong>
                                                @if($tray['active_crop'])
                                                    {{ $tray['active_crop'] }} — Hari ke-{{ $tray['growth_day'] }} (Fase: {{ $tray['stage'] }})
                                                @else
                                                    <span style="color:#7a8775;">Tidak ada siklus aktif</span>
                                                @endif
                                            </div>
                                        @endforeach
                                    @endif

                                    @if(!empty($report['sections']['water_and_pumps']))
                                        <div style="font-size:12px;color:#42503e;margin-top:8px;">
                                            <strong>Operasi 24 Jam:</strong> {{ $dev['commands_count'] }} perintah aktuator dijalankan • {{ $dev['alerts_count'] }} peringatan tercatat.
                                        </div>
                                    @endif
                                </div>
                            @empty
                                <div style="padding:16px;text-align:center;color:#6a7765;font-size:13px;">
                                    Belum ada perangkat aktif yang terhubung ke akun Anda.
                                </div>
                            @endforelse

                            @if(!empty($report['sections']['ai_recommendations']) && count($report['recommendations']) > 0)
                                <div style="margin-top:16px;">
                                    <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#5c7335;margin-bottom:8px;">
                                        Rekomendasi AI Terbaru
                                    </div>
                                    @foreach($report['recommendations'] as $rec)
                                        <div style="border-left:3px solid #5c7335;background:#f4f7ef;padding:10px 12px;border-radius:0 8px 8px 0;margin-bottom:8px;font-size:12px;">
                                            <div style="font-weight:700;color:#1a2417;">{{ $rec['title'] }} ({{ $rec['confidence_pct'] }}%)</div>
                                            <div style="color:#42503e;margin-top:2px;">{{ $rec['proposed_action'] }}</div>
                                        </div>
                                    @endforeach
                                </div>
                            @endif

                            <div style="margin-top:22px;text-align:center;">
                                <a href="{{ $report['dashboard_url'] }}" style="display:inline-block;padding:11px 22px;background-color:#5c7335;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">
                                    Buka Dashboard MIVORA
                                </a>
                            </div>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="padding:16px 28px;background-color:#f4f7ef;border-top:1px solid #e3eadc;font-size:11px;color:#596654;text-align:center;">
                            Email ini dikirim otomatis oleh <strong>AGRONEX MIVORA</strong> ({{ $report['domain'] }}).<br>
                            Anda dapat mengubah jadwal, penerima, atau menonaktifkan laporan harian pada menu <em>Laporan Email</em> di workspace Anda.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
