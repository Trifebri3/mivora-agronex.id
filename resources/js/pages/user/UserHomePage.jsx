import React, { useState } from 'react';
import {
    AlertCircle,
    ArrowRight,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Droplets,
    FlaskConical,
    HelpCircle,
    Leaf,
    OctagonAlert,
    Power,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Sprout,
    Sun,
    Thermometer,
    X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

// Alat 1: 8 Relay Hardware Mapping (4 Pompa Biasa, 2 Pompa Dosing, 2 Lampu)
const RELAY_GROUPS = [
    {
        id: 'pumps',
        title: '4 Pompa Biasa (Air & Sirkulasi)',
        subtitle: 'Atur isi air, penyiraman, pengembalian, dan kuras wadah air.',
        icon: Droplets,
        items: [
            { key: 'pump_a', relay: 1, label: 'Pompa A — Isi Air', desc: 'Alirkan air dari wadah cadangan ke wadah utama', maxSec: 45, defaultSec: 15 },
            { key: 'pump_b', relay: 2, label: 'Pompa B — Penyiraman', desc: 'Siram media tanam microgreen di rak', maxSec: 35, defaultSec: 15 },
            { key: 'pump_c', relay: 3, label: 'Pompa C — Sirkulasi Balik', desc: 'Kembalikan sisa air dari rak ke wadah utama', maxSec: 45, defaultSec: 15 },
            { key: 'pump_d', relay: 4, label: 'Pompa D — Kuras Air', desc: 'Buang air lama saat penggantian air', maxSec: 60, defaultSec: 20, confirmOn: true },
        ],
    },
    {
        id: 'dosing',
        title: '2 Pompa Dosing (Nutrisi AB)',
        subtitle: 'Pemberian nutrisi A & B secara terpisah demi keamanan larutan.',
        icon: FlaskConical,
        items: [
            { key: 'dose_a', relay: 5, label: 'Pompa Dosing A', desc: 'Teteskan konsentrat Nutrisi A', maxSec: 10, defaultSec: 3 },
            { key: 'dose_b', relay: 6, label: 'Pompa Dosing B', desc: 'Teteskan konsentrat Nutrisi B', maxSec: 10, defaultSec: 3 },
        ],
    },
    {
        id: 'lights',
        title: '2 Lampu Pertumbuhan',
        subtitle: 'Nyalakan atau matikan pencahayaan masing-masing rak tanam.',
        icon: Sun,
        items: [
            { key: 'tray_1_light', relay: 7, label: 'Lampu Tray 1', desc: 'Lampu pertumbuhan rak bagian atas', isLight: true },
            { key: 'tray_2_light', relay: 8, label: 'Lampu Tray 2', desc: 'Lampu pertumbuhan rak bagian bawah', isLight: true },
        ],
    },
];

const ITEM_ICON = {
    water: Droplets,
    climate: Thermometer,
    lighting: Sun,
    watering: Droplets,
    nutrient: Leaf,
};

const TONE_STYLE = {
    good: 'bg-[#edf5e1] text-[#2f3d19] border-[#c8dca9]',
    attention: 'bg-amber-50 text-amber-900 border-amber-200',
    warning: 'bg-rose-50 text-rose-800 border-rose-200',
    neutral: 'bg-slate-50 text-slate-700 border-slate-200',
};

const STATUS_BADGE = {
    completed: { label: 'Selesai', cls: 'bg-[#edf5e1] text-[#2f3d19]' },
    automatic: { label: 'Otomatis', cls: 'bg-sky-50 text-sky-800' },
    scheduled: { label: 'Terjadwal', cls: 'bg-[#f4f7ef] text-[#4c602b]' },
    waiting: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-800' },
    adjusted: { label: 'Diubah', cls: 'bg-amber-50 text-amber-800' },
};

export default function UserHomePage({ garden, onRefresh, onNavigate }) {
    const [expandedTask, setExpandedTask] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [toast, setToast] = useState(null);
    const [manualFeedback, setManualFeedback] = useState(null);
    const [durations, setDurations] = useState({
        pump_a: 15,
        pump_b: 15,
        pump_c: 15,
        pump_d: 20,
        dose_a: 3,
        dose_b: 3,
    });

    if (!garden) {
        return (
            <div className="bg-white rounded-3xl border border-[#e6ece0] p-10 text-center text-sm text-[#596654]">
                Sedang menyiapkan kondisi kebun Anda...
            </div>
        );
    }

    const firstName = (garden.user_name || 'Sahabat').split('—').pop().trim().split(' ')[0];
    const condition = garden.garden_condition;
    const gardens = garden.active_gardens || [];
    const tasks = garden.today_tasks || [];
    const recs = garden.recommendations || [];
    const alerts = condition?.recovery_alerts || [];
    const allModes = garden.all_modes || [];
    const currentMode = garden.selected_device?.automation_mode || 'semi_automatic';

    const showNotice = (msg) => {
        setToast(msg);
        setTimeout(() => setToast(null), 4000);
    };

    const completeTask = async (code) => {
        setBusyId(code);
        try {
            const res = await apiRequest(`/garden/activities/${code}/complete`, { method: 'POST' });
            showNotice(res.message);
            onRefresh();
        } finally {
            setBusyId(null);
        }
    };

    const respondRec = async (rec, decision) => {
        setBusyId(rec.recommendation_code);
        try {
            const res = await apiRequest(`/recommendations/${rec.recommendation_code}/feedback`, {
                method: 'POST',
                body: {
                    decision,
                    execute_suggested_command: decision === 'approved' && rec.has_command,
                },
            });
            showNotice(
                decision === 'approved'
                    ? 'Jadwal disetujui! Sistem akan menindaklanjuti secara aman.'
                    : 'Saran ditolak dan dicatat.'
            );
            onRefresh();
        } catch (err) {
            showNotice('Tindakan belum dapat dijalankan sekarang. Silakan coba beberapa saat lagi.');
        } finally {
            setBusyId(null);
        }
    };

    const changeMode = async (modeId) => {
        if (!garden.selected_device?.device_id) return;
        setBusyId(modeId);
        try {
            await apiRequest(`/devices/${garden.selected_device.device_id}`, {
                method: 'PATCH',
                body: { automation_mode: modeId },
            });
            const label = allModes.find((m) => m.id === modeId)?.label || modeId;
            showNotice(`Cara kerja sistem diubah ke "${label}".`);
            onRefresh();
        } finally {
            setBusyId(null);
        }
    };

    const actuators = garden.selected_device?.latest_actuators || {};

    const toggleRelay = async (item) => {
        const deviceId = garden.selected_device?.device_id;
        if (!deviceId) return;
        const isOn = Boolean(actuators[item.key]);

        if (!isOn && item.confirmOn) {
            const ok = window.confirm(
                `Jalankan "${item.label}" selama ${durations[item.key] || item.defaultSec} detik? Pastikan saluran pembuangan air sudah siap.`
            );
            if (!ok) return;
        }

        setBusyId(item.key);
        setManualFeedback(null);
        try {
            const dur = Math.max(1, Math.min(item.maxSec || 60, Number(durations[item.key] || item.defaultSec || 10)));
            const res = await apiRequest(`/devices/${deviceId}/commands`, {
                method: 'POST',
                body: {
                    command_type: 'relay_control',
                    payload: {
                        actuator: item.key,
                        relay: item.relay,
                        state: !isOn,
                        ...(!item.isLight && !isOn ? { duration_sec: dur } : {}),
                    },
                },
            });
            setManualFeedback({
                type: 'success',
                text: res.message || `${item.label} berhasil ${!isOn ? 'dinyalakan' : 'dimatikan'}.`,
            });
            onRefresh();
            setTimeout(() => onRefresh(), 2000);
        } catch (err) {
            setManualFeedback({
                type: 'error',
                text: err.message || 'Perintah ditahan demi keamanan perangkat.',
            });
        } finally {
            setBusyId(null);
        }
    };

    const stopAllRelays = async () => {
        const deviceId = garden.selected_device?.device_id;
        if (!deviceId) return;
        if (!window.confirm('Matikan seluruh 8 relay (semua pompa dan lampu) sekarang?')) return;
        setBusyId('estop');
        setManualFeedback(null);
        try {
            await apiRequest(`/devices/${deviceId}/commands`, {
                method: 'POST',
                body: { command_type: 'emergency_stop', payload: {} },
            });
            setManualFeedback({
                type: 'error',
                text: 'Semua 8 relay (pompa & lampu) telah diperintahkan berhenti dengan aman.',
            });
            onRefresh();
        } catch (err) {
            setManualFeedback({
                type: 'error',
                text: err.message || 'Perintah penghentian belum dapat dikirim.',
            });
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="space-y-6">
            {/* Warm Greeting Banner */}
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="text-xs font-semibold text-[#5c7335] mb-1">{garden.today_label}</div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1a2417] tracking-tight">
                            {garden.greeting}, {firstName}!
                        </h2>
                        <p className="text-sm sm:text-base text-[#596654] mt-1">
                            Mari periksa kebun Anda hari ini.
                        </p>
                    </div>
                    {condition?.overall && (
                        <div
                            className={`px-4 py-3 rounded-2xl border self-start sm:self-center flex items-center gap-2.5 ${
                                TONE_STYLE[condition.overall.tone] || TONE_STYLE.good
                            }`}
                        >
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <div>
                                <div className="text-[11px] font-semibold opacity-80">Status Kebun</div>
                                <div className="text-sm font-extrabold">{condition.overall.label}</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {toast && (
                <div className="px-5 py-3.5 rounded-2xl bg-[#f4f7ef] border border-[#c8dca9] text-sm font-semibold text-[#2f3d19]">
                    {toast}
                </div>
            )}

            {/* Friendly Recovery Alerts (Section 8 — zero technical jargon!) */}
            {alerts.map((al, idx) => (
                <div key={idx} className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <div className="text-sm font-extrabold text-amber-950">{al.title}</div>
                        <p className="text-sm text-amber-900 leading-relaxed">{al.message}</p>
                        <div className="text-xs font-bold text-amber-800 pt-1">Langkah mudah: {al.action_hint}</div>
                    </div>
                </div>
            ))}

            {/* Active Plants Hero Cards (Kebun Saya) */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#1a2417]">Tanaman Anda Saat Ini</h3>
                    <button
                        type="button"
                        onClick={() => onNavigate('garden')}
                        className="text-sm font-bold text-[#5c7335] hover:underline inline-flex items-center gap-1"
                    >
                        Lihat Kebun Saya <ArrowRight className="w-4 h-4" />
                    </button>
                </div>

                {gardens.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {gardens.map((g) => (
                            <div
                                key={g.cultivation_code}
                                className="bg-white rounded-3xl border border-[#e3eadc] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3.5">
                                        <div className="w-12 h-12 rounded-2xl bg-[#f4f7ef] border border-[#dce6cd] flex items-center justify-center text-[#5c7335] shrink-0">
                                            <Sprout className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <div className="text-xs font-bold text-[#5c7335]">{g.tray_name}</div>
                                            <div className="text-lg font-extrabold text-[#1a2417]">{g.crop_name}</div>
                                        </div>
                                    </div>
                                    <span className="px-3 py-1 rounded-full bg-[#edf5e1] text-[#2f3d19] text-xs font-extrabold shrink-0">
                                        Hari ke-{g.growth_day}
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    <div className="w-full h-2.5 bg-[#eef2ea] rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-[#5c7335] rounded-full transition-all"
                                            style={{ width: `${Math.min(100, Math.round((g.growth_day / (g.cycle_days || 10)) * 100))}%` }}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-[#596654]">
                                        <span>Mulai ditanam: <strong>{g.sowing_date_label}</strong></span>
                                        <span>Perkiraan panen: <strong>{g.expected_harvest_label}</strong></span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="bg-white rounded-3xl border border-[#e3eadc] p-8 text-center space-y-3">
                        <div className="w-14 h-14 rounded-2xl bg-[#f4f7ef] text-[#5c7335] flex items-center justify-center mx-auto">
                            <Sprout className="w-7 h-7" />
                        </div>
                        <div className="text-lg font-extrabold text-[#1a2417]">Belum ada tanaman aktif</div>
                        <p className="text-sm text-[#596654] max-w-md mx-auto">
                            Pilih jenis microgreen yang ingin Anda tanam, dan AGRONEX akan menyiapkan jadwal perawatannya secara otomatis.
                        </p>
                        <button
                            type="button"
                            onClick={() => onNavigate('garden')}
                            className="px-6 py-3 rounded-2xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-sm font-bold shadow-sm"
                        >
                            Mulai Tanam Baru
                        </button>
                    </div>
                )}
            </section>

            {/* Friendly Garden Condition Cards (NO raw numbers on home; shortcut to Monitoring) */}
            {condition?.items && (
                <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold text-[#1a2417]">Kondisi Kebun Anda</h3>
                        <button
                            type="button"
                            onClick={() => onNavigate('monitoring')}
                            className="text-sm font-bold text-[#5c7335] hover:underline inline-flex items-center gap-1"
                        >
                            Lihat Monitoring Sensor <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {condition.items.map((item) => {
                            const Icon = ITEM_ICON[item.key] || Leaf;
                            return (
                                <div key={item.key} className="bg-white rounded-2xl border border-[#e6ece0] p-4 space-y-2">
                                    <div className="flex items-center gap-2 text-[#5c7335]">
                                        <Icon className="w-4 h-4 shrink-0" />
                                        <span className="text-xs font-bold text-[#596654]">{item.title}</span>
                                    </div>
                                    <div className={`inline-block px-2.5 py-1 rounded-xl border text-xs font-extrabold ${TONE_STYLE[item.tone] || TONE_STYLE.good}`}>
                                        {item.label}
                                    </div>
                                    <p className="text-xs text-[#6a7765] leading-relaxed">{item.note}</p>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* What needs to be done today? */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#1a2417]">Apa yang perlu dilakukan hari ini?</h3>
                    <button
                        type="button"
                        onClick={() => onNavigate('schedule')}
                        className="text-sm font-bold text-[#5c7335] hover:underline inline-flex items-center gap-1"
                    >
                        Semua Jadwal <ArrowRight className="w-4 h-4" />
                    </button>
                </div>

                <div className="space-y-3">
                    {tasks.map((task) => {
                        const badge = STATUS_BADGE[task.status] || STATUS_BADGE.waiting;
                        const isOpen = expandedTask === task.activity_code;
                        const done = task.status === 'completed';
                        return (
                            <div
                                key={task.activity_code}
                                className="bg-white rounded-2xl border border-[#e6ece0] p-4 sm:p-5 transition-all"
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-3.5">
                                        <div className="px-3 py-2 rounded-xl bg-[#f4f7ef] text-[#3d4d23] font-extrabold text-sm shrink-0 flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5 text-[#5c7335]" />
                                            {task.scheduled_time}
                                        </div>
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-base font-extrabold text-[#1a2417]">{task.title}</span>
                                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${badge.cls}`}>
                                                    {badge.label}
                                                </span>
                                            </div>
                                            <p className="text-sm text-[#596654] mt-1">{task.reason || task.instructions}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setExpandedTask(isOpen ? null : task.activity_code)}
                                            className="px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1"
                                        >
                                            <span>Panduan</span>
                                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                        </button>
                                        {!done && (
                                            <button
                                                type="button"
                                                disabled={busyId === task.activity_code}
                                                onClick={() => completeTask(task.activity_code)}
                                                className="px-4 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                            >
                                                <Check className="w-4 h-4" /> Selesai
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {isOpen && (
                                    <div className="mt-3 pt-3 border-t border-[#eef2ea] text-sm text-[#2f3d19] bg-[#f8faf6] rounded-xl p-3.5">
                                        <strong>Cara melakukan:</strong> {task.instructions}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {tasks.length === 0 && (
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-6 text-center text-sm text-[#6a7765]">
                            Tidak ada tugas tambahan hari ini. Sistem tetap menjaga kebun Anda dengan aman.
                        </div>
                    )}
                </div>
            </section>

            {/* Friendly AI Assistant Recommendations */}
            {recs.length > 0 && (
                <section className="space-y-3">
                    <h3 className="text-base font-extrabold text-[#1a2417] flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#5c7335]" /> Saran Asisten AGRONEX
                    </h3>
                    <div className="space-y-3">
                        {recs.map((rec) => (
                            <div key={rec.recommendation_code} className="bg-[#f4f7ef] border border-[#d6e2c5] rounded-2xl p-5 space-y-3">
                                <div className="text-base font-extrabold text-[#1a2417]">{rec.title}</div>
                                <p className="text-sm text-[#2f3d19] leading-relaxed">{rec.summary}</p>
                                <p className="text-xs text-[#596654]">Alasan: {rec.reason}</p>
                                {rec.has_action && (
                                    <div className="flex flex-wrap gap-2.5 pt-1">
                                        <button
                                            type="button"
                                            disabled={busyId === rec.recommendation_code}
                                            onClick={() => respondRec(rec, 'approved')}
                                            className="px-5 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-sm font-bold inline-flex items-center gap-1.5"
                                        >
                                            <Check className="w-4 h-4" /> Setujui Jadwal
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === rec.recommendation_code}
                                            onClick={() => respondRec(rec, 'rejected')}
                                            className="px-4 py-2.5 rounded-xl bg-white border border-[#dce4d3] hover:bg-rose-50 hover:text-rose-700 text-[#42503e] text-sm font-bold inline-flex items-center gap-1.5"
                                        >
                                            <X className="w-4 h-4" /> Tolak
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Simple Operating Mode Selector (Section 5) */}
            <section className="bg-white rounded-3xl border border-[#e6ece0] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <h3 className="text-base font-extrabold text-[#1a2417] flex items-center gap-2">
                            <SlidersHorizontal className="w-4 h-4 text-[#5c7335]" /> Cara Kerja Kebun Anda
                        </h3>
                        <p className="text-xs text-[#6a7765] mt-0.5">
                            Pilih seberapa banyak Anda ingin AGRONEX membantu merawat kebun secara otomatis.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onNavigate('help')}
                        className="text-xs font-bold text-[#5c7335] inline-flex items-center gap-1"
                    >
                        <HelpCircle className="w-4 h-4" /> Butuh bantuan?
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {allModes.map((m) => {
                        const active = currentMode === m.id;
                        return (
                            <button
                                key={m.id}
                                type="button"
                                disabled={busyId === m.id}
                                onClick={() => changeMode(m.id)}
                                className={`text-left p-4 rounded-2xl border-2 transition-all ${
                                    active
                                        ? 'bg-[#5c7335] text-white border-[#5c7335] shadow-md shadow-[#5c7335]/15'
                                        : 'bg-[#fbfcf9] text-[#1a2417] border-[#e3eadc] hover:border-[#5c7335]'
                                }`}
                            >
                                <div className="text-sm font-extrabold">{m.label}</div>
                                <p className={`text-xs mt-1.5 leading-relaxed ${active ? 'text-white/90' : 'text-[#596654]'}`}>
                                    {m.description}
                                </p>
                            </button>
                        );
                    })}
                </div>

                {/* 8-Relay Manual Control Panel — Appears Immediately When "Saya Atur Sendiri" (manual) Is Selected! */}
                {currentMode === 'manual' && garden.selected_device && (
                    <div className="mt-5 pt-5 border-t border-[#e6ece0] space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#f4f7ef] border border-[#d6e2c5] rounded-2xl p-4">
                            <div className="flex items-start gap-2.5">
                                <ShieldCheck className="w-5 h-5 text-[#5c7335] shrink-0 mt-0.5" />
                                <div>
                                    <div className="text-sm font-extrabold text-[#1a2417]">
                                        Kontrol Langsung 8 Relay — {garden.selected_device.name}
                                    </div>
                                    <p className="text-xs text-[#4c5b47] mt-0.5">
                                        4 Pompa Biasa, 2 Pompa Dosing, dan 2 Lampu siap dikontrol langsung. Pengaman perangkat (batas durasi & cegah bentrok pompa) tetap selalu aktif.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={busyId === 'estop'}
                                onClick={stopAllRelays}
                                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-xs"
                            >
                                <OctagonAlert className="w-4 h-4" /> Matikan Semua (8 Relay)
                            </button>
                        </div>

                        {manualFeedback && (
                            <div
                                className={`px-4 py-3 rounded-2xl border text-xs font-bold ${
                                    manualFeedback.type === 'error'
                                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                                        : 'bg-[#edf5e1] border-[#c8dca9] text-[#2f3d19]'
                                }`}
                            >
                                {manualFeedback.text}
                            </div>
                        )}

                        {RELAY_GROUPS.map((group) => {
                            const GroupIcon = group.icon;
                            return (
                                <div key={group.id} className="space-y-3">
                                    <div>
                                        <h4 className="text-sm font-extrabold text-[#1a2417] flex items-center gap-2">
                                            <GroupIcon className="w-4 h-4 text-[#5c7335]" /> {group.title}
                                        </h4>
                                        <p className="text-xs text-[#6a7765]">{group.subtitle}</p>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {group.items.map((item) => {
                                            const isOn = Boolean(actuators[item.key]);
                                            const isBusy = busyId === item.key;
                                            return (
                                                <div
                                                    key={item.key}
                                                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                                                        isOn
                                                            ? 'bg-[#edf5e1] border-[#5c7335] shadow-xs'
                                                            : 'bg-[#fbfcf9] border-[#e3eadc]'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white border border-[#d6e2c5] text-[#4c602b]">
                                                                    Relay {item.relay}
                                                                </span>
                                                                <span
                                                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                                                        isOn
                                                                            ? 'bg-[#5c7335] text-white'
                                                                            : 'bg-slate-100 text-slate-600'
                                                                    }`}
                                                                >
                                                                    {isOn ? 'Sedang Menyala' : 'Mati'}
                                                                </span>
                                                            </div>
                                                            <div className="text-sm font-extrabold text-[#1a2417] mt-1.5">
                                                                {item.label}
                                                            </div>
                                                            <p className="text-xs text-[#596654] mt-0.5">{item.desc}</p>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e6ece0]">
                                                        {!item.isLight ? (
                                                            <div className="flex items-center gap-1.5 text-xs">
                                                                <span className="text-[#596654] font-semibold">Durasi:</span>
                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    max={item.maxSec}
                                                                    value={durations[item.key] ?? item.defaultSec}
                                                                    onChange={(e) =>
                                                                        setDurations((prev) => ({
                                                                            ...prev,
                                                                            [item.key]: e.target.value,
                                                                        }))
                                                                    }
                                                                    className="w-16 px-2 py-1.5 rounded-xl border border-[#cdd8be] bg-white font-bold text-center text-[#1a2417]"
                                                                />
                                                                <span className="text-[#6a7765]">dtk (maks {item.maxSec})</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs font-semibold text-[#596654]">
                                                                Sakelar ON / OFF langsung
                                                            </span>
                                                        )}

                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => toggleRelay(item)}
                                                            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                                                                isOn
                                                                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                                                    : 'bg-[#5c7335] hover:bg-[#4c602b] text-white'
                                                            }`}
                                                        >
                                                            <Power className="w-3.5 h-3.5" />
                                                            {isBusy ? 'Mengirim...' : isOn ? 'Matikan' : 'Nyalakan'}
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}

