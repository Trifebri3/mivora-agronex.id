import React, { useEffect, useState } from 'react';
import {
    Activity,
    AlertCircle,
    CheckCircle2,
    Droplets,
    FlaskConical,
    RefreshCw,
    SlidersHorizontal,
    Sun,
    Thermometer,
    Wind,
} from 'lucide-react';
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { apiRequest, formatShortHour, formatTime } from '../lib/api';

const RANGES = [
    { hours: 6, label: '6 Jam' },
    { hours: 24, label: '24 Jam' },
    { hours: 72, label: '3 Hari' },
    { hours: 168, label: '7 Hari' },
];

const LIVE_SENSORS = [
    { key: 'solution_ph', rowKey: 'ph', label: 'pH Air', unit: 'pH', digits: 2, icon: Droplets },
    { key: 'solution_tds', rowKey: 'tds_ppm', label: 'TDS Larutan', unit: 'ppm', digits: 1, icon: FlaskConical },
    { key: 'solution_ec', rowKey: 'ec_us_cm', label: 'EC Larutan', unit: 'µS/cm', digits: 0, icon: Activity },
    { key: 'water_temperature', rowKey: 'water_temp_c', label: 'Suhu Air', unit: '°C', digits: 1, icon: Thermometer },
    { key: 'air_temperature', rowKey: 'air_temp_c', label: 'Suhu Udara', unit: '°C', digits: 1, icon: Thermometer },
    { key: 'air_humidity', rowKey: 'humidity_pct', label: 'Kelembapan', unit: '%RH', digits: 1, icon: Wind },
    { key: 'light_intensity', rowKey: 'light_lux', label: 'Intensitas Cahaya', unit: 'lux', digits: 0, icon: Sun },
];

function MetricChart({ title, subtitle, data, lines }) {
    return (
        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
            <div className="mb-4">
                <h3 className="text-sm font-bold text-[#1a2417]">{title}</h3>
                <p className="text-xs text-[#6a7765]">{subtitle}</p>
            </div>
            <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 6, right: 10, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6a7765' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#6a7765' }} />
                        <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#dce4d3', fontSize: 12 }} />
                        {lines.map((line) => (
                            <Line
                                key={line.key}
                                type="monotone"
                                dataKey={line.key}
                                name={line.name}
                                stroke={line.color}
                                strokeWidth={2.2}
                                dot={false}
                                connectNulls
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

export default function MonitoringPage({ device }) {
    const [hours, setHours] = useState(24);
    const [readings, setReadings] = useState([]);
    const [latestPayload, setLatestPayload] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadAll = async (silent = false) => {
        if (!device?.device_id) return;
        if (!silent) setLoading(true);
        else setRefreshing(true);
        try {
            const [histRes, latestRes] = await Promise.all([
                apiRequest(`/devices/${device.device_id}/telemetry`, { query: { hours, limit: 400 } }),
                apiRequest(`/devices/${device.device_id}/telemetry/latest`).catch(() => null),
            ]);
            setReadings(histRes?.readings || []);
            if (latestRes) setLatestPayload(latestRes);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadAll(false);
        const timer = setInterval(() => loadAll(true), 5000);
        return () => clearInterval(timer);
    }, [device?.device_id, hours]);

    const latestReadingsMap = latestPayload?.latest_readings || device?.latest_readings || {};
    const latestRow = latestPayload?.latest_record || (readings.length ? readings[readings.length - 1] : null);
    const lastUpdated = latestPayload?.last_seen_at || latestRow?.received_at || device?.last_seen_at;

    const getLiveValue = (sensor) => {
        const mapEntry = latestReadingsMap?.[sensor.key];
        const rowVal = latestRow?.[sensor.rowKey];
        const rawVal = mapEntry?.value !== undefined && mapEntry?.value !== null ? mapEntry.value : rowVal;
        const quality = mapEntry?.quality || latestRow?.sensor_quality?.[sensor.rowKey] || (rawVal !== null && rawVal !== undefined ? 'valid' : 'disconnected');
        const isValid = rawVal !== null && rawVal !== undefined && Number(rawVal) > -900 && quality !== 'disconnected' && quality !== 'invalid';
        return {
            value: isValid ? Number(rawVal).toFixed(sensor.digits) : '—',
            valid: isValid,
            quality,
        };
    };

    const chartRows = readings.map((r) => ({
        label: hours <= 24 ? formatShortHour(r.received_at) : formatTime(r.received_at),
        ph: r.ph,
        tds_ppm: r.tds_ppm,
        ec_us_cm: r.ec_us_cm,
        water_temp_c: r.water_temp_c,
        air_temp_c: r.air_temp_c,
        humidity_pct: r.humidity_pct,
        light_lux: r.light_lux,
    }));

    const calcStats = (key) => {
        const vals = readings.map((r) => r[key]).filter((v) => v !== null && v !== undefined && Number(v) > -900);
        if (!vals.length) return { min: '—', avg: '—', max: '—' };
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        return { min: min.toFixed(2), avg: avg.toFixed(2), max: max.toFixed(2) };
    };

    const recentRows = [...readings].reverse().slice(0, 10);
    const sensorCaps = (device?.capabilities || []).filter((c) => c.category === 'sensor');
    const health = device?.sensor_health || {};

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl border border-[#e6ece0] p-5 shadow-xs">
                <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#5c7335] uppercase">
                        <Activity className="w-4 h-4" /> Monitoring Sensor Live & Historis
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Angka Sensor — {device?.name || 'Perangkat MIVORA'}
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Diperbarui otomatis setiap 5 detik dari perangkat.{' '}
                        {lastUpdated ? `Data terakhir masuk: ${formatTime(lastUpdated, true)}` : 'Menunggu data sensor pertama.'}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                    <button
                        type="button"
                        onClick={() => loadAll(true)}
                        disabled={refreshing}
                        className="px-3 py-2 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1.5"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Segarkan
                    </button>
                    <div className="flex items-center gap-1 bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                        {RANGES.map((r) => (
                            <button
                                key={r.hours}
                                type="button"
                                onClick={() => setHours(r.hours)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                    hours === r.hours
                                        ? 'bg-[#5c7335] text-white shadow-xs'
                                        : 'text-[#4c602b] hover:bg-white/70'
                                }`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* LIVE NUMERIC SENSOR CARDS (Real-Time Incoming Readings) */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1a2417]">Pembacaan Sensor Live Saat Ini</h3>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#edf5e1] text-[#3d4d23] border border-[#c8dca9]">
                        Auto-Sync 5 Detik
                    </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {LIVE_SENSORS.map((s) => {
                        const Icon = s.icon;
                        const live = getLiveValue(s);
                        const stat = calcStats(s.rowKey);
                        return (
                            <div
                                key={s.key}
                                className={`rounded-2xl border p-4 shadow-xs transition-all ${
                                    live.valid ? 'bg-white border-[#dce6cd]' : 'bg-amber-50/50 border-amber-200'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-[#5c7335] flex items-center gap-1.5">
                                        <Icon className="w-4 h-4" /> {s.label}
                                    </span>
                                    <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                            live.valid ? 'bg-[#edf5e1] text-[#2f3d19]' : 'bg-amber-100 text-amber-800'
                                        }`}
                                    >
                                        {live.valid ? 'Aktif' : 'Terputus'}
                                    </span>
                                </div>
                                <div className="text-2xl font-extrabold text-[#1a2417] tabular-nums mt-2">
                                    {live.value}{' '}
                                    <span className="text-xs font-semibold text-[#6a7765]">{s.unit}</span>
                                </div>
                                <div className="text-[11px] text-[#6a7765] mt-1.5 tabular-nums">
                                    Min {stat.min} • Avg {stat.avg} • Max {stat.max}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Historical Charts */}
            {loading ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-12 text-center text-sm text-[#6a7765]">
                    Memuat grafik data sensor...
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <MetricChart
                        title="pH Larutan (Chamber B)"
                        subtitle="Rentang target microgreen umum: 5.8 – 6.6 pH"
                        data={chartRows}
                        lines={[{ key: 'ph', name: 'pH', color: '#5c7335' }]}
                    />
                    <MetricChart
                        title="TDS (ppm) & EC (µS/cm)"
                        subtitle="Konduktivitas total larutan nutrisi"
                        data={chartRows}
                        lines={[
                            { key: 'tds_ppm', name: 'TDS (ppm)', color: '#5c7335' },
                            { key: 'ec_us_cm', name: 'EC (µS/cm)', color: '#9ab36e' },
                        ]}
                    />
                    <MetricChart
                        title="Suhu Air & Suhu Udara (°C)"
                        subtitle="DS18B20 (Air) vs DHT22 (Ruang Tanam)"
                        data={chartRows}
                        lines={[
                            { key: 'water_temp_c', name: 'Suhu Air (°C)', color: '#3b82f6' },
                            { key: 'air_temp_c', name: 'Suhu Udara (°C)', color: '#5c7335' },
                        ]}
                    />
                    <MetricChart
                        title="Kelembapan (%RH) & Intensitas Cahaya (lux)"
                        subtitle="Pemantauan kelembapan udara dan pencahayaan"
                        data={chartRows}
                        lines={[
                            { key: 'humidity_pct', name: 'Kelembapan (%RH)', color: '#0d9488' },
                            { key: 'light_lux', name: 'Cahaya (lux)', color: '#d97706' },
                        ]}
                    />
                </div>
            )}

            {/* Recent Incoming Sensor Packets Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1a2417]">10 Data Sensor Terbaru Masuk</h3>
                    <span className="text-xs text-[#6a7765]">Total dalam rentang: {readings.length} rekaman</span>
                </div>
                <div className="overflow-x-auto border border-[#eef2ea] rounded-xl">
                    <table className="min-w-full text-left text-xs">
                        <thead className="bg-[#f4f7ef] text-[#3d4d23]">
                            <tr>
                                <th className="px-3 py-2 font-bold">Waktu</th>
                                <th className="px-3 py-2 font-bold">pH</th>
                                <th className="px-3 py-2 font-bold">TDS (ppm)</th>
                                <th className="px-3 py-2 font-bold">EC (µS/cm)</th>
                                <th className="px-3 py-2 font-bold">Suhu Air</th>
                                <th className="px-3 py-2 font-bold">Suhu Udara</th>
                                <th className="px-3 py-2 font-bold">Kelembapan</th>
                                <th className="px-3 py-2 font-bold">Cahaya (lux)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef2ea] tabular-nums">
                            {recentRows.map((r) => (
                                <tr key={r.id} className="hover:bg-[#fbfcf9]">
                                    <td className="px-3 py-2 whitespace-nowrap text-[#596654]">{formatTime(r.received_at, true)}</td>
                                    <td className="px-3 py-2 font-bold text-[#1a2417]">{r.ph ?? '—'}</td>
                                    <td className="px-3 py-2">{r.tds_ppm ?? '—'}</td>
                                    <td className="px-3 py-2">{r.ec_us_cm ?? '—'}</td>
                                    <td className="px-3 py-2">{r.water_temp_c != null ? `${r.water_temp_c}°C` : '—'}</td>
                                    <td className="px-3 py-2">{r.air_temp_c != null ? `${r.air_temp_c}°C` : '—'}</td>
                                    <td className="px-3 py-2">{r.humidity_pct != null ? `${r.humidity_pct}%` : '—'}</td>
                                    <td className="px-3 py-2">{r.light_lux ?? '—'}</td>
                                </tr>
                            ))}
                            {recentRows.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-3 py-6 text-center text-[#6a7765]">
                                        Belum ada data sensor masuk dalam rentang waktu ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Hardware Sensor Inventory & Health */}
            {sensorCaps.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="flex items-center gap-2 mb-3">
                        <SlidersHorizontal className="w-4 h-4 text-[#5c7335]" />
                        <h3 className="text-sm font-bold text-[#1a2417]">Inventaris & Kesehatan Sensor Terpasang</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {sensorCaps.map((cap) => {
                            const hKey = cap.capability_key.includes('ph')
                                ? 'ph'
                                : cap.capability_key.includes('tds')
                                ? 'tds'
                                : cap.capability_key.includes('water')
                                ? 'water_temp'
                                : cap.capability_key.includes('light')
                                ? 'light'
                                : 'air_temp';
                            const ok = (health[hKey] || 'valid') === 'valid';
                            return (
                                <div key={cap.id} className="p-3.5 rounded-xl bg-[#f8faf6] border border-[#e3eadc] flex items-center justify-between">
                                    <div>
                                        <div className="text-xs font-bold text-[#1a2417]">{cap.label}</div>
                                        <div className="text-[11px] text-[#6a7765] font-mono">
                                            {cap.pin_mapping} • Satuan: {cap.unit}
                                        </div>
                                    </div>
                                    {ok ? (
                                        <CheckCircle2 className="w-4 h-4 text-[#5c7335] shrink-0" />
                                    ) : (
                                        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
