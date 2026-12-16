import React, { useState } from 'react';
import {
    AlertTriangle,
    ArrowRight,
    Clock,
    Droplets,
    FlaskConical,
    OctagonAlert,
    Power,
    ShieldAlert,
    Sun,
} from 'lucide-react';
import { ACTUATOR_META, apiRequest, formatTime } from '../lib/api';

const MODES = [
    { id: 'automatic', label: 'Otomatis', desc: 'Siklus terjadwal dengan interlock lokal aktif' },
    { id: 'semi_automatic', label: 'Semi-Otomatis', desc: 'Rekomendasi butuh persetujuan operator' },
    { id: 'manual', label: 'Manual', desc: 'Kontrol langsung dengan batas aman interlock' },
];

export default function ControlsPage({ device, commands = [], onRefresh }) {
    const actuators = device?.latest_actuators || {};
    const trays = device?.trays || [];
    const [busyKey, setBusyKey] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [durationMap, setDurationMap] = useState({
        pump_a: 20,
        pump_b: 20,
        pump_c: 25,
        pump_d: 30,
        dose_a: 5,
        dose_b: 5,
    });
    const [drainModalOpen, setDrainModalOpen] = useState(false);

    const [lightForms, setLightForms] = useState(() =>
        Object.fromEntries(
            trays.map((t) => [
                t.tray_code,
                {
                    enabled: Boolean(t.light_schedule?.enabled),
                    start_time: t.light_schedule?.start_time || '06:00',
                    end_time: t.light_schedule?.end_time || '20:00',
                    photoperiod_hours: t.light_schedule?.photoperiod_hours ?? 14,
                },
            ])
        )
    );

    const sendCommand = async (commandType, payload, keyLabel) => {
        setBusyKey(keyLabel);
        setFeedback(null);
        try {
            const res = await apiRequest(`/devices/${device.device_id}/commands`, {
                method: 'POST',
                body: { command_type: commandType, payload },
            });
            setFeedback({ type: 'success', text: res.message || 'Perintah berhasil dikirim ke antrean perangkat.' });
            onRefresh();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message || 'Perintah ditolak oleh interlock keamanan.' });
        } finally {
            setBusyKey(null);
        }
    };

    const handleToggleActuator = (act) => {
        const isCurrentlyOn = Boolean(actuators[act.key]);
        if (act.key === 'pump_d' && !isCurrentlyOn) {
            setDrainModalOpen(true);
            return;
        }
        sendCommand(
            'relay_control',
            {
                actuator: act.key,
                relay: act.relay,
                state: !isCurrentlyOn,
                ...(act.group !== 'lighting' && !isCurrentlyOn ? { duration_sec: Number(durationMap[act.key] || 15) } : {}),
            },
            act.key
        );
    };

    const handleModeChange = async (mode) => {
        setBusyKey('mode');
        setFeedback(null);
        try {
            await apiRequest(`/devices/${device.device_id}`, {
                method: 'PATCH',
                body: { automation_mode: mode },
            });
            setFeedback({ type: 'success', text: `Mode otomasi diubah ke ${mode}.` });
            onRefresh();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setBusyKey(null);
        }
    };

    const saveTrayLight = async (tray) => {
        const form = lightForms[tray.tray_code] || {
            enabled: true,
            start_time: '06:00',
            end_time: '20:00',
            photoperiod_hours: 14,
        };
        setBusyKey(tray.tray_code);
        setFeedback(null);
        try {
            const res = await apiRequest(`/trays/${tray.tray_code}/lighting`, {
                method: 'PUT',
                body: form,
            });
            setFeedback({ type: 'success', text: res.message });
            onRefresh();
        } catch (err) {
            setFeedback({ type: 'error', text: err.message });
        } finally {
            setBusyKey(null);
        }
    };

    const statusChip = (st) => {
        const map = {
            completed: 'bg-[#edf5e1] text-[#3d4d23]',
            accepted: 'bg-sky-50 text-sky-700',
            dispatched: 'bg-amber-50 text-amber-800',
            pending: 'bg-slate-100 text-slate-700',
            rejected: 'bg-rose-50 text-rose-700',
            expired: 'bg-slate-100 text-slate-500',
            failed: 'bg-rose-50 text-rose-700',
        };
        return map[st] || 'bg-slate-100 text-slate-600';
    };

    return (
        <div className="space-y-6">
            {/* Feedback Banner */}
            {feedback && (
                <div
                    className={`rounded-2xl px-4 py-3.5 text-xs sm:text-sm font-semibold border flex items-center gap-2.5 ${
                        feedback.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-[#f4f7ef] border-[#c8dca9] text-[#323f1e]'
                    }`}
                >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* Mode Otomasi & Safety Actions */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-extrabold text-[#1a2417]">Kontrol Air, Nutrisi, Pencahayaan & Interlock</h2>
                        <p className="text-xs text-[#6a7765] mt-0.5">
                            Mode operasi tanpa sensor level aktif — durasi pompa dibatasi secara ketat dan divalidasi ulang oleh ATmega2560.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={busyKey === 'all_off'}
                            onClick={() => sendCommand('all_off', {}, 'all_off')}
                            className="px-4 py-2 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1.5"
                        >
                            <Power className="w-3.5 h-3.5" /> Matikan Semua Relay
                        </button>
                        <button
                            type="button"
                            disabled={busyKey === 'estop'}
                            onClick={() => sendCommand('emergency_stop', {}, 'estop')}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                        >
                            <OctagonAlert className="w-3.5 h-3.5" /> EMERGENCY STOP
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4">
                    {MODES.map((m) => {
                        const active = device?.automation_mode === m.id;
                        return (
                            <button
                                key={m.id}
                                type="button"
                                disabled={busyKey === 'mode'}
                                onClick={() => handleModeChange(m.id)}
                                className={`text-left p-3.5 rounded-xl border transition-all ${
                                    active
                                        ? 'bg-[#5c7335] text-white border-[#5c7335] shadow-sm'
                                        : 'bg-[#fbfcf9] text-[#1a2417] border-[#e3eadc] hover:border-[#5c7335]'
                                }`}
                            >
                                <div className="text-xs font-bold">{m.label}</div>
                                <div className={`text-[11px] mt-0.5 ${active ? 'text-white/85' : 'text-[#6a7765]'}`}>
                                    {m.desc}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Visual Water & Nutrient Process Flow */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                        <Droplets className="w-4 h-4 text-[#5c7335]" />
                        <h3 className="text-sm font-bold text-[#1a2417]">Alur Sirkulasi Chamber A/B & Proteksi Interlock</h3>
                    </div>
                    <span className="text-[11px] font-semibold text-[#5c7335] bg-[#f4f7ef] px-2.5 py-1 rounded-full">
                        Pump C ⟂ Pump D • Dose A ⟂ Dose B
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    {[
                        { label: 'Chamber A (Air Baku)', active: actuators.pump_a },
                        { label: 'Pump A', active: actuators.pump_a, pill: true },
                        { label: 'Chamber B (Mixing)', active: actuators.dose_a || actuators.dose_b || actuators.pump_b },
                        { label: 'Dose A / B (Terpisah)', active: actuators.dose_a || actuators.dose_b, pill: true },
                        { label: 'Pump B', active: actuators.pump_b, pill: true },
                        { label: 'Tray 1 & Tray 2', active: actuators.pump_b || actuators.pump_c },
                        { label: 'Pump C (Return)', active: actuators.pump_c, pill: true },
                        { label: 'Pump D (Drain)', active: actuators.pump_d, pill: true, danger: true },
                    ].map((node, i, arr) => (
                        <React.Fragment key={node.label}>
                            <div
                                className={`px-3 py-2 rounded-xl border font-semibold ${
                                    node.active
                                        ? node.danger
                                            ? 'bg-rose-600 text-white border-rose-600'
                                            : 'bg-[#5c7335] text-white border-[#5c7335]'
                                        : 'bg-[#f8faf6] text-[#3d4d23] border-[#dce4d3]'
                                }`}
                            >
                                {node.label}
                            </div>
                            {i < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-[#9eb086] shrink-0" />}
                        </React.Fragment>
                    ))}
                </div>
            </div>

            {/* 6 Pump Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {ACTUATOR_META.filter((a) => a.group !== 'lighting').map((act) => {
                    const on = Boolean(actuators[act.key]);
                    const isDose = act.group === 'nutrient';
                    return (
                        <div key={act.key} className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex flex-col justify-between">
                            <div>
                                <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-xl bg-[#f4f7ef] text-[#5c7335] flex items-center justify-center">
                                            {isDose ? <FlaskConical className="w-4 h-4" /> : <Droplets className="w-4 h-4" />}
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-[#1a2417]">{act.name}</div>
                                            <div className="text-[11px] text-[#6a7765]">Relay {act.relay} • {act.pin}</div>
                                        </div>
                                    </div>
                                    <span
                                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                            on ? 'bg-[#5c7335] text-white' : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        {on ? 'AKTIF' : 'OFF'}
                                    </span>
                                </div>
                                <p className="text-xs text-[#596654] mb-3">{act.role}</p>
                            </div>

                            <div className="flex items-center gap-2 pt-3 border-t border-[#f1f5ec]">
                                <div className="flex items-center gap-1.5 bg-[#f8faf6] border border-[#dce4d3] rounded-xl px-2.5 py-1.5">
                                    <Clock className="w-3.5 h-3.5 text-[#5c7335]" />
                                    <input
                                        type="number"
                                        min="1"
                                        max={isDose ? 10 : 60}
                                        value={durationMap[act.key] ?? 15}
                                        onChange={(e) =>
                                            setDurationMap((prev) => ({ ...prev, [act.key]: e.target.value }))
                                        }
                                        className="w-12 bg-transparent text-xs font-bold text-[#1a2417] focus:outline-none tabular-nums"
                                    />
                                    <span className="text-[11px] text-[#6a7765]">dtk</span>
                                </div>
                                <button
                                    type="button"
                                    disabled={busyKey === act.key}
                                    onClick={() => handleToggleActuator(act)}
                                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                                        on
                                            ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                            : act.danger
                                            ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                            : 'bg-[#5c7335] hover:bg-[#4c602b] text-white'
                                    }`}
                                >
                                    {busyKey === act.key
                                        ? 'Mengirim...'
                                        : on
                                        ? 'Matikan'
                                        : act.danger
                                        ? 'Drain (Konfirmasi)'
                                        : 'Jalankan'}
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Independent Lighting Schedules (Tray 1 & Tray 2) */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex items-center gap-2 mb-4">
                    <Sun className="w-4 h-4 text-[#5c7335]" />
                    <h3 className="text-sm font-bold text-[#1a2417]">Kontrol & Jadwal Lampu Independen (Tray 1 & Tray 2)</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {trays.map((tray) => {
                        const act = ACTUATOR_META.find((a) => a.relay === tray.light_relay_channel);
                        const lightOn = Boolean(actuators[act?.key]);
                        const form = lightForms[tray.tray_code] || {
                            enabled: Boolean(tray.light_schedule?.enabled),
                            start_time: tray.light_schedule?.start_time || '06:00',
                            end_time: tray.light_schedule?.end_time || '20:00',
                            photoperiod_hours: tray.light_schedule?.photoperiod_hours ?? 14,
                        };
                        return (
                            <div key={tray.id} className="rounded-xl border border-[#e3eadc] bg-[#fbfcf9] p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <div className="text-sm font-bold text-[#1a2417]">{tray.name}</div>
                                        <div className="text-[11px] text-[#6a7765]">Relay {tray.light_relay_channel} • {act?.pin}</div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={busyKey === act?.key}
                                        onClick={() => act && handleToggleActuator(act)}
                                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                                            lightOn
                                                ? 'bg-amber-500 text-white hover:bg-amber-600'
                                                : 'bg-[#5c7335] text-white hover:bg-[#4c602b]'
                                        }`}
                                    >
                                        {lightOn ? 'Lampu ON — Matikan' : 'Lampu OFF — Nyalakan'}
                                    </button>
                                </div>

                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#e8eee1]">
                                    <div>
                                        <label className="block text-[10px] font-semibold text-[#6a7765] mb-1">Mulai</label>
                                        <input
                                            type="time"
                                            value={form.start_time}
                                            onChange={(e) =>
                                                setLightForms((p) => ({
                                                    ...p,
                                                    [tray.tray_code]: { ...form, start_time: e.target.value },
                                                }))
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#dce4d3] bg-white text-xs font-semibold"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-semibold text-[#6a7765] mb-1">Selesai</label>
                                        <input
                                            type="time"
                                            value={form.end_time}
                                            onChange={(e) =>
                                                setLightForms((p) => ({
                                                    ...p,
                                                    [tray.tray_code]: { ...form, end_time: e.target.value },
                                                }))
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#dce4d3] bg-white text-xs font-semibold"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-semibold text-[#6a7765] mb-1">Fotoperiode</label>
                                        <input
                                            type="number"
                                            min="0"
                                            max="24"
                                            value={form.photoperiod_hours}
                                            onChange={(e) =>
                                                setLightForms((p) => ({
                                                    ...p,
                                                    [tray.tray_code]: { ...form, photoperiod_hours: Number(e.target.value) },
                                                }))
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#dce4d3] bg-white text-xs font-semibold"
                                        />
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3d4d23] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={form.enabled}
                                            onChange={(e) =>
                                                setLightForms((p) => ({
                                                    ...p,
                                                    [tray.tray_code]: { ...form, enabled: e.target.checked },
                                                }))
                                            }
                                            className="accent-[#5c7335] rounded"
                                        />
                                        Aktifkan jadwal otomatis
                                    </label>
                                    <button
                                        type="button"
                                        disabled={busyKey === tray.tray_code}
                                        onClick={() => saveTrayLight(tray)}
                                        className="px-3 py-1.5 rounded-lg bg-white border border-[#5c7335] text-[#5c7335] hover:bg-[#5c7335] hover:text-white text-xs font-bold transition-colors"
                                    >
                                        Simpan Jadwal
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Command Lifecycle Queue */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <h3 className="text-sm font-bold text-[#1a2417] mb-3">Antrean & Status Konfirmasi Perintah (Command Lifecycle)</h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">ID Perintah</th>
                                <th className="py-2 pr-3">Aksi</th>
                                <th className="py-2 pr-3">Operator</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2 pr-3">Waktu</th>
                                <th className="py-2">Catatan ACK</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {commands.map((c) => (
                                <tr key={c.id}>
                                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#3d4d23]">{c.command_id}</td>
                                    <td className="py-2.5 pr-3">
                                        <span className="font-semibold">{c.command_type}</span>
                                        {c.payload?.actuator && (
                                            <span className="text-[#6a7765]"> ({c.payload.actuator} → {c.payload.state ? 'ON' : 'OFF'})</span>
                                        )}
                                    </td>
                                    <td className="py-2.5 pr-3 text-[#596654]">{c.actor?.name || 'Sistem'}</td>
                                    <td className="py-2.5 pr-3">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusChip(c.status)}`}>
                                            {c.status}
                                        </span>
                                    </td>
                                    <td className="py-2.5 pr-3 text-[#6a7765]">{formatTime(c.created_at, true)}</td>
                                    <td className="py-2.5 text-[#596654]">{c.ack_message || 'Menunggu ACK kontroler'}</td>
                                </tr>
                            ))}
                            {commands.length === 0 && (
                                <tr>
                                    <td colSpan="6" className="py-6 text-center text-[#7a8775]">
                                        Belum ada riwayat perintah ke perangkat ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Drain Pump D Confirmation Modal */}
            {drainModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#e3eadc]">
                        <div className="flex items-center gap-2.5 text-amber-700 mb-3">
                            <AlertTriangle className="w-5 h-5" />
                            <h4 className="text-base font-extrabold">Konfirmasi Pengurasan Chamber B (Pompa D)</h4>
                        </div>
                        <p className="text-xs text-[#596654] leading-relaxed mb-4">
                            Sesuai aturan interlock MIVORA, pastikan selang pembuangan sudah terpasang aman dan Pompa B serta Pompa C dalam keadaan mati. Pompa D akan berjalan maksimal <strong>{durationMap.pump_d} detik</strong>.
                        </p>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDrainModalOpen(false)}
                                className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold text-[#42503e]"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setDrainModalOpen(false);
                                    sendCommand(
                                        'relay_control',
                                        {
                                            actuator: 'pump_d',
                                            relay: 4,
                                            state: true,
                                            duration_sec: Number(durationMap.pump_d || 30),
                                            confirmed: true,
                                        },
                                        'pump_d'
                                    );
                                }}
                                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                            >
                                Ya, Jalankan Pompa D
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

