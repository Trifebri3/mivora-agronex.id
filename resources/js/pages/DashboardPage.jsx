import React from 'react';
import {
    AlertTriangle,
    ArrowUpRight,
    CheckCircle2,
    Cpu,
    Droplets,
    FlaskConical,
    Gauge,
    Sparkles,
    Sprout,
    Sun,
    Thermometer,
    Wind,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { ACTUATOR_META, STAGE_LABELS, formatRelativeTime, formatShortHour, formatTime } from '../lib/api';

function SensorCard({ icon: Icon, label, value, unit, sublabel, quality = 'valid', targetText }) {
    const isDisconnected = quality === 'disconnected' || quality === 'invalid' || value === null || value === undefined;
    return (
        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 sm:p-5 shadow-xs hover:border-[#c6d6b0] transition-all">
            <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#f4f7ef] border border-[#e0ead2] flex items-center justify-center text-[#5c7335]">
                        <Icon className="w-4 h-4" />
                    </div>
                    <div>
                        <div className="text-xs font-semibold text-[#596654]">{label}</div>
                        <div className="text-[11px] text-[#83917e]">{sublabel}</div>
                    </div>
                </div>
                <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isDisconnected
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-[#f4f7ef] text-[#4c602b] border-[#d6e2c5]'
                    }`}
                >
                    {isDisconnected ? 'Terputus' : 'Valid'}
                </span>
            </div>
            <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1a2417] tabular-nums">
                    {isDisconnected ? '—' : Number(value).toFixed(unit === 'lux' || unit === 'ppm' ? 0 : 2)}
                </span>
                <span className="text-xs font-semibold text-[#5c7335]">{unit}</span>
            </div>
            {targetText && (
                <div className="mt-2.5 pt-2.5 border-t border-[#f1f5ec] text-[11px] text-[#6a7765] flex items-center justify-between">
                    <span>{targetText}</span>
                </div>
            )}
        </div>
    );
}

export default function DashboardPage({ data, onNavigate }) {
    const device = data?.selected_device;
    const readings = device?.latest_readings || {};
    const actuators = device?.latest_actuators || {};
    const trays = device?.trays || [];
    const telemetry = data?.telemetry_24h || [];
    const events = data?.recent_events || [];
    const recommendations = data?.recommendations || [];

    const chartData = telemetry.slice(-24).map((r) => ({
        time: formatShortHour(r.received_at),
        ph: r.ph,
        airTemp: r.air_temp_c,
        humidity: r.humidity_pct,
        tds: r.tds_ppm,
    }));

    const modeLabels = {
        automatic: 'Otomatis',
        semi_automatic: 'Semi-Otomatis',
        manual: 'Manual Terkawal',
    };

    return (
        <div className="space-y-6">
            {/* Hero Status Strip */}
            <div className="bg-white rounded-2xl border border-[#e3eadc] p-5 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5c7335] mb-1">
                            <Cpu className="w-3.5 h-3.5" />
                            <span>{device?.product?.name || 'AGRONEX MIVORA'}</span>
                            <span className="text-[#b6c4a6]">•</span>
                            <span>{device?.site?.name || 'Site Utama'}</span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-[#1a2417]">
                            Ringkasan Operasional Unit {device?.unit_code}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#596654] mt-1">
                            Semua perintah aktuator divalidasi oleh interlock keamanan lokal ATmega2560 & server.
                        </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
                        <div className="bg-[#f8faf6] border border-[#e3eadc] rounded-xl px-3.5 py-2.5">
                            <div className="text-[10px] font-semibold uppercase text-[#6a7765]">Mode</div>
                            <div className="text-xs sm:text-sm font-bold text-[#3d4d23] mt-0.5">
                                {modeLabels[device?.automation_mode] || device?.automation_mode}
                            </div>
                        </div>
                        <div className="bg-[#f8faf6] border border-[#e3eadc] rounded-xl px-3.5 py-2.5">
                            <div className="text-[10px] font-semibold uppercase text-[#6a7765]">FSM State</div>
                            <div className="text-xs sm:text-sm font-bold text-[#1a2417] mt-0.5 font-mono">
                                {device?.fsm_state || 'IDLE'}
                            </div>
                        </div>
                        <div className="bg-[#f8faf6] border border-[#e3eadc] rounded-xl px-3.5 py-2.5">
                            <div className="text-[10px] font-semibold uppercase text-[#6a7765]">Sinyal Wi-Fi</div>
                            <div className="text-xs sm:text-sm font-bold text-[#1a2417] mt-0.5 tabular-nums">
                                {device?.wifi_rssi ? `${device.wifi_rssi} dBm` : '—'}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 6 Sensor Live Cards */}
            <section>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#3d4d23]">
                        Pembacaan Sensor Real-Time
                    </h3>
                    <button
                        type="button"
                        onClick={() => onNavigate('monitoring')}
                        className="text-xs font-semibold text-[#5c7335] hover:underline inline-flex items-center gap-1"
                    >
                        Lihat Grafik Lengkap <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                    <SensorCard
                        icon={FlaskConical}
                        label="pH Larutan (Chamber B)"
                        sublabel="Pin A1 • Probe pH"
                        value={readings.solution_ph?.value}
                        unit="pH"
                        quality={readings.solution_ph?.quality}
                        targetText="Target optimal: 5.8 – 6.5 pH"
                    />
                    <SensorCard
                        icon={Gauge}
                        label="TDS / EC Larutan"
                        sublabel="Pin A0 • Kompensasi Suhu"
                        value={readings.solution_tds?.value}
                        unit="ppm"
                        quality={readings.solution_tds?.quality}
                        targetText={
                            readings.solution_ec?.value != null
                                ? `EC terhitung: ${Number(readings.solution_ec.value).toFixed(0)} µS/cm (faktor 0.5)`
                                : 'Konversi EC terdokumentasi (0.5)'
                        }
                    />
                    <SensorCard
                        icon={Thermometer}
                        label="Suhu Air (Chamber B)"
                        sublabel="Pin D7 • DS18B20"
                        value={readings.water_temperature?.value}
                        unit="°C"
                        quality={readings.water_temperature?.quality}
                        targetText="Rentang aman: 19.0 – 26.0 °C"
                    />
                    <SensorCard
                        icon={Thermometer}
                        label="Suhu Udara Ruang Tanam"
                        sublabel="Pin D8 • DHT22"
                        value={readings.air_temperature?.value}
                        unit="°C"
                        quality={readings.air_temperature?.quality}
                        targetText="Rentang aman: 20.0 – 27.0 °C"
                    />
                    <SensorCard
                        icon={Wind}
                        label="Kelembapan Relatif"
                        sublabel="Pin D8 • DHT22"
                        value={readings.air_humidity?.value}
                        unit="%RH"
                        quality={readings.air_humidity?.quality}
                        targetText="Target: 60 – 80 %RH (cegah jamur)"
                    />
                    <SensorCard
                        icon={Sun}
                        label="Intensitas Cahaya"
                        sublabel="I2C • BH1750 (Lux ≠ PPFD)"
                        value={readings.light_intensity?.value}
                        unit="lux"
                        quality={readings.light_intensity?.quality}
                        targetText="Catatan: lux bukan pengukuran PPFD"
                    />
                </div>
            </section>

            {/* Independent Tray 1 & Tray 2 + Actuators Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Trays */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Sprout className="w-4 h-4 text-[#5c7335]" />
                            <h3 className="text-sm font-bold text-[#1a2417]">Status Tray Independen</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => onNavigate('cultivation')}
                            className="text-xs font-semibold text-[#5c7335] hover:underline"
                        >
                            Kelola Budidaya
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {trays.map((tray) => {
                            const active = tray.active_cultivation;
                            const lightKey = tray.tray_number === 1 ? 'tray_1_light' : 'tray_2_light';
                            const lightOn = Boolean(actuators[lightKey]);
                            return (
                                <div
                                    key={tray.id}
                                    className="rounded-xl border border-[#e3eadc] bg-[#fbfcf9] p-4 flex flex-col justify-between"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <span className="text-xs font-bold text-[#5c7335] uppercase tracking-wide">
                                                {tray.name}
                                            </span>
                                            <span
                                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                    lightOn
                                                        ? 'bg-amber-100 text-amber-800'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                Lampu {lightOn ? 'ON' : 'OFF'}
                                            </span>
                                        </div>
                                        {active ? (
                                            <>
                                                <div className="text-base font-bold text-[#1a2417]">
                                                    {active.crop_profile?.crop}
                                                </div>
                                                <div className="text-xs text-[#6a7765] mb-3">
                                                    {active.crop_profile?.cultivar} • Batch {active.batch_id}
                                                </div>
                                                <div className="flex items-center justify-between text-xs bg-white border border-[#e6ece0] rounded-lg px-3 py-2">
                                                    <span className="text-[#596654]">
                                                        Hari ke-<strong className="text-[#1a2417]">{active.growth_day}</strong> / {active.crop_profile?.cycle_days}
                                                    </span>
                                                    <span className="font-semibold text-[#5c7335]">
                                                        {STAGE_LABELS[active.current_stage] || active.current_stage}
                                                    </span>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="py-5 text-center text-xs text-[#7a8775]">
                                                Belum ada siklus aktif di tray ini.
                                            </div>
                                        )}
                                    </div>
                                    <div className="mt-3 pt-2.5 border-t border-[#eaf0e3] flex items-center justify-between text-[11px] text-[#6a7765]">
                                        <span>
                                            Jadwal: {tray.light_schedule?.enabled ? `${tray.light_schedule.start_time}–${tray.light_schedule.end_time}` : 'Nonaktif'}
                                        </span>
                                        <span>Relay {tray.light_relay_channel}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* 8-Channel Actuator Matrix */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Droplets className="w-4 h-4 text-[#5c7335]" />
                            <h3 className="text-sm font-bold text-[#1a2417]">Status 8 Kanal Aktuator</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => onNavigate('controls')}
                            className="text-xs font-semibold text-[#5c7335] hover:underline"
                        >
                            Kontrol & Interlock
                        </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {ACTUATOR_META.map((act) => {
                            const on = Boolean(actuators[act.key]);
                            return (
                                <div
                                    key={act.key}
                                    className={`px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between ${
                                        on
                                            ? 'bg-[#edf5e1] border-[#5c7335] text-[#293419]'
                                            : 'bg-[#fbfcf9] border-[#e8eee1] text-[#596654]'
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <div className="font-bold truncate">{act.name}</div>
                                        <div className="text-[10px] opacity-75 truncate">{act.pin}</div>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                            on ? 'bg-[#5c7335] text-white' : 'bg-slate-200/80 text-slate-600'
                                        }`}
                                    >
                                        {on ? 'ON' : 'OFF'}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* 24h Trend + AI Insights & Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="text-sm font-bold text-[#1a2417]">Tren Lingkungan 24 Jam</h3>
                            <p className="text-xs text-[#6a7765]">Suhu Udara (°C) & Kelembapan (%RH)</p>
                        </div>
                        <span className="text-xs font-semibold text-[#5c7335] bg-[#f4f7ef] px-2.5 py-1 rounded-lg">
                            {telemetry.length} titik data
                        </span>
                    </div>
                    <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="oliveFill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#5c7335" stopOpacity={0.25} />
                                        <stop offset="95%" stopColor="#5c7335" stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#6a7765' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#6a7765' }} />
                                <Tooltip
                                    contentStyle={{
                                        borderRadius: 12,
                                        borderColor: '#dce4d3',
                                        fontSize: 12,
                                    }}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="humidity"
                                    name="Kelembapan (%RH)"
                                    stroke="#5c7335"
                                    strokeWidth={2}
                                    fill="url(#oliveFill)"
                                />
                                <Area
                                    type="monotone"
                                    dataKey="airTemp"
                                    name="Suhu Udara (°C)"
                                    stroke="#94a86b"
                                    strokeWidth={2}
                                    fillOpacity={0}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* AI Insights & Recent Events */}
                <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-[#5c7335]" />
                                <h3 className="text-sm font-bold text-[#1a2417]">Ringkasan Rekomendasi AI</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => onNavigate('insights')}
                                className="text-xs font-semibold text-[#5c7335] hover:underline"
                            >
                                Semua
                            </button>
                        </div>
                        <div className="space-y-2.5">
                            {recommendations.slice(0, 2).map((rec) => (
                                <div key={rec.id} className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                        <span className="text-xs font-bold text-[#1a2417]">{rec.title}</span>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#d6e2c5] text-[#4c602b]">
                                            {Math.round((rec.confidence || 0.8) * 100)}%
                                        </span>
                                    </div>
                                    <p className="text-xs text-[#596654] line-clamp-2">{rec.observation}</p>
                                </div>
                            ))}
                            {recommendations.length === 0 && (
                                <p className="text-xs text-[#7a8775]">Belum ada rekomendasi aktif.</p>
                            )}
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-bold text-[#1a2417]">Aktivitas Terbaru</h3>
                            <button
                                type="button"
                                onClick={() => onNavigate('reports')}
                                className="text-xs font-semibold text-[#5c7335] hover:underline"
                            >
                                Riwayat
                            </button>
                        </div>
                        <div className="space-y-2.5">
                            {events.slice(0, 4).map((ev) => (
                                <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                                    {ev.severity === 'warning' || ev.severity === 'critical' ? (
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                    ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[#5c7335] shrink-0 mt-0.5" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[#1a2417] font-medium leading-snug">{ev.message || ev.event_type}</div>
                                        <div className="text-[11px] text-[#7a8775]">{formatTime(ev.received_at)}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

