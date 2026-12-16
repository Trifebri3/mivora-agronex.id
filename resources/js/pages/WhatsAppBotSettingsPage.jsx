import React, { useEffect, useState } from 'react';
import {
    Bot,
    CheckCircle2,
    Clock,
    MessageCircle,
    Save,
    Send,
    ShieldAlert,
    ShieldCheck,
    Smartphone,
} from 'lucide-react';
import { apiRequest, formatTime } from '../lib/api';

const NOTIFY_OPTIONS = [
    { key: 'daily_summary', label: 'Ringkasan Harian WhatsApp', desc: 'Kirim ringkasan sensor & kondisi tray setiap hari.' },
    { key: 'sensor_alert', label: 'Peringatan Anomali Sensor', desc: 'Notifikasi cepat jika pH/suhu/RH keluar target atau sensor terputus.' },
    { key: 'pump_interlock', label: 'Notifikasi Interlock & E-STOP', desc: 'Kirim alert jika interlock pompa aktif atau emergency stop dipicu.' },
    { key: 'device_offline', label: 'Perangkat Offline / Terputus', desc: 'Beri tahu jika ESP8266 tidak mengirim heartbeat.' },
    { key: 'ai_recommendation', label: 'Rekomendasi AI Baru', desc: 'Kirim ringkasan saran agronomi baru dari AI Advisory.' },
    { key: 'harvest_reminder', label: 'Pengingat Siap Panen', desc: 'Notifikasi saat siklus microgreen memasuki hari panen.' },
];

export default function WhatsAppBotSettingsPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [ownedDevices, setOwnedDevices] = useState([]);
    const [botInfo, setBotInfo] = useState(null);
    const [logs, setLogs] = useState([]);

    const [isVerified, setIsVerified] = useState(false);
    const [otpInput, setOtpInput] = useState('');
    const [devOtpHint, setDevOtpHint] = useState(null);
    const [otpSent, setOtpSent] = useState(false);

    // Interactive Bot Simulator
    const [chatInput, setChatInput] = useState('');
    const [chatMessages, setChatMessages] = useState([
        { from: 'bot', text: 'Halo! Saya Bot AGRONEX MIVORA. Ketik *STATUS*, *SENSOR*, *TRAY*, *AI*, atau *BANTUAN* untuk menguji interaksi langsung.' },
    ]);
    const [chatBusy, setChatBusy] = useState(false);

    const [form, setForm] = useState({
        enabled: false,
        phone_number: '',
        all_devices: true,
        device_ids: [],
        daily_summary_time: '07:00',
        timezone: 'Asia/Jakarta',
        allow_bot_commands: true,
        allow_remote_estop: false,
        notify_events: {
            daily_summary: true,
            sensor_alert: true,
            pump_interlock: true,
            device_offline: true,
            ai_recommendation: true,
            harvest_reminder: true,
        },
    });

    const load = async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/user/whatsapp-bot');
            const s = res.setting || {};
            setOwnedDevices(res.owned_devices || []);
            setBotInfo(res.bot_info || {});
            setLogs(res.logs || []);
            setIsVerified(Boolean(s.is_verified));
            setForm({
                enabled: Boolean(s.enabled),
                phone_number: s.phone_number || '',
                all_devices: !Array.isArray(s.device_ids) || s.device_ids.length === 0,
                device_ids: Array.isArray(s.device_ids) ? s.device_ids : [],
                daily_summary_time: s.daily_summary_time || '07:00',
                timezone: s.timezone || 'Asia/Jakarta',
                allow_bot_commands: s.allow_bot_commands !== false,
                allow_remote_estop: Boolean(s.allow_remote_estop),
                notify_events: {
                    daily_summary: true,
                    sensor_alert: true,
                    pump_interlock: true,
                    device_offline: true,
                    ai_recommendation: true,
                    harvest_reminder: true,
                    ...(s.notify_events || {}),
                },
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const toggleDevice = (devId) => {
        setForm((prev) => {
            const exists = prev.device_ids.includes(devId);
            return {
                ...prev,
                device_ids: exists ? prev.device_ids.filter((x) => x !== devId) : [...prev.device_ids, devId],
            };
        });
    };

    const toggleNotify = (key) => {
        setForm((prev) => ({
            ...prev,
            notify_events: { ...prev.notify_events, [key]: !prev.notify_events[key] },
        }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        setNotice(null);
        try {
            const res = await apiRequest('/user/whatsapp-bot', {
                method: 'PUT',
                body: {
                    enabled: form.enabled,
                    phone_number: form.phone_number,
                    device_ids: form.all_devices ? null : form.device_ids,
                    notify_events: form.notify_events,
                    daily_summary_time: form.daily_summary_time,
                    timezone: form.timezone,
                    allow_bot_commands: form.allow_bot_commands,
                    allow_remote_estop: form.allow_remote_estop,
                },
            });
            setNotice({ type: 'success', text: res.message });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const handleSendOtp = async () => {
        setNotice(null);
        try {
            const res = await apiRequest('/user/whatsapp-bot/send-otp', {
                method: 'POST',
                body: { phone_number: form.phone_number },
            });
            setOtpSent(true);
            setDevOtpHint(res.dev_otp_hint || null);
            setNotice({ type: 'success', text: res.message });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setNotice(null);
        try {
            const res = await apiRequest('/user/whatsapp-bot/verify-otp', {
                method: 'POST',
                body: { code: otpInput },
            });
            setOtpInput('');
            setOtpSent(false);
            setDevOtpHint(null);
            setNotice({ type: 'success', text: res.message });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        }
    };

    const handleSendTest = async () => {
        setNotice(null);
        try {
            const res = await apiRequest('/user/whatsapp-bot/send-test', { method: 'POST' });
            setNotice({ type: 'success', text: res.message });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        }
    };

    const sendChat = async (textOverride = null) => {
        const msg = (textOverride ?? chatInput).trim();
        if (!msg) return;
        setChatInput('');
        setChatMessages((prev) => [...prev, { from: 'user', text: msg }]);
        setChatBusy(true);
        try {
            const res = await apiRequest('/user/whatsapp-bot/simulate-chat', {
                method: 'POST',
                body: { message: msg },
            });
            setChatMessages((prev) => [...prev, { from: 'bot', text: res.reply }]);
            load();
        } catch (err) {
            setChatMessages((prev) => [...prev, { from: 'bot', text: `Error: ${err.message}` }]);
        } finally {
            setChatBusy(false);
        }
    };

    if (loading) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-12 text-center text-xs text-[#6a7765]">
                Memuat pengaturan Bot WhatsApp AGRONEX...
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4" /> Integrasi Bot WhatsApp AGRONEX
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Aktifkan Bot WhatsApp untuk Monitoring & Notifikasi
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Nomor resmi Bot AGRONEX: <strong className="text-[#3d4d23]">{botInfo?.bot_number}</strong> • Terisolasi khusus perangkat milik akun Anda.
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                    <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
                            isVerified && form.enabled
                                ? 'bg-[#edf5e1] text-[#3d4d23] border-[#c8dca9]'
                                : isVerified
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                    >
                        {isVerified ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                        {isVerified && form.enabled ? 'Bot Aktif & Terverifikasi' : isVerified ? 'Terverifikasi (Nonaktif)' : 'Belum Verifikasi OTP'}
                    </span>
                    <button
                        type="button"
                        disabled={!form.phone_number}
                        onClick={handleSendTest}
                        className="px-3.5 py-2 rounded-xl bg-[#293419] hover:bg-[#3d4d23] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                        <Send className="w-3.5 h-3.5" /> Kirim Tes WA
                    </button>
                </div>
            </div>

            {notice && (
                <div
                    className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
                        notice.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-[#f4f7ef] border-[#c8dca9] text-[#323f1e]'
                    }`}
                >
                    {notice.text}
                </div>
            )}

            {/* Main Grid: Setup Form + Interactive Bot Simulator */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Setup & OTP Verification */}
                <form onSubmit={handleSave} className="lg:col-span-7 bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-5">
                    {/* Step 1: Phone & OTP Verification */}
                    <div className="p-4 rounded-xl bg-[#f8faf6] border border-[#dce6cd] space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="text-xs font-extrabold text-[#3d4d23] uppercase flex items-center gap-1.5">
                                <Smartphone className="w-4 h-4 text-[#5c7335]" /> 1. Nomor WhatsApp & Aktivasi OTP
                            </div>
                            {isVerified && (
                                <span className="text-[11px] font-bold text-[#5c7335] inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Terverifikasi
                                </span>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                required
                                value={form.phone_number}
                                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                                placeholder="Contoh: 081234567890 atau 6281234567890"
                                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-white text-sm font-mono font-semibold"
                            />
                            <button
                                type="button"
                                onClick={handleSendOtp}
                                className="px-4 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold shrink-0"
                            >
                                Kirim Kode OTP
                            </button>
                        </div>

                        {(otpSent || !isVerified) && (
                            <div className="pt-2 border-t border-[#e3eadc] space-y-2">
                                {devOtpHint && (
                                    <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                                        Mode simulasi lokal (<code>WHATSAPP_PROVIDER=log</code>) — Kode OTP Anda:{' '}
                                        <strong className="font-mono text-sm">{devOtpHint}</strong>
                                    </div>
                                )}
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        maxLength={6}
                                        value={otpInput}
                                        onChange={(e) => setOtpInput(e.target.value)}
                                        placeholder="Masukkan 6 digit kode OTP"
                                        className="flex-1 px-3 py-2 rounded-xl border border-[#dce4d3] bg-white text-xs font-mono tracking-widest font-bold"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleVerifyOtp}
                                        disabled={otpInput.length !== 6}
                                        className="px-4 py-2 rounded-xl bg-[#293419] text-white text-xs font-bold disabled:opacity-40"
                                    >
                                        Verifikasi & Aktifkan
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Step 2: Master Toggle & Schedule */}
                    <div className="flex items-center justify-between p-4 rounded-xl bg-[#f4f7ef] border border-[#dce6cd]">
                        <div>
                            <div className="text-sm font-extrabold text-[#1a2417]">Aktifkan Bot WhatsApp AGRONEX</div>
                            <div className="text-xs text-[#596654]">Terima notifikasi otomatis & balas perintah chat WA.</div>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={form.enabled}
                            onClick={() => setForm((p) => ({ ...p, enabled: !p.enabled }))}
                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors ${
                                form.enabled ? 'bg-[#5c7335]' : 'bg-slate-300'
                            }`}
                        >
                            <span
                                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-1 ${
                                    form.enabled ? 'translate-x-6' : 'translate-x-1'
                                }`}
                            />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                            <label className="block font-bold text-[#3d4d23] mb-1">
                                <Clock className="w-3.5 h-3.5 inline mr-1 text-[#5c7335]" /> Jam Ringkasan Harian WA
                            </label>
                            <input
                                type="time"
                                value={form.daily_summary_time}
                                onChange={(e) => setForm({ ...form, daily_summary_time: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] font-bold"
                            />
                        </div>
                        <div>
                            <label className="block font-bold text-[#3d4d23] mb-1">Zona Waktu</label>
                            <select
                                value={form.timezone}
                                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] font-semibold"
                            >
                                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                            </select>
                        </div>
                    </div>

                    {/* Step 3: Owned Devices */}
                    <div className="space-y-2 text-xs pt-2 border-t border-[#eef2ea]">
                        <div className="font-bold text-[#3d4d23]">Perangkat Terhubung ke Bot WA</div>
                        <label className="flex items-center gap-2 font-semibold cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.all_devices}
                                onChange={(e) => setForm({ ...form, all_devices: e.target.checked })}
                                className="accent-[#5c7335]"
                            />
                            Semua perangkat milik saya ({ownedDevices.length} unit)
                        </label>
                        {!form.all_devices && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {ownedDevices.map((d) => (
                                    <label key={d.device_id} className="flex items-center gap-2 p-2 rounded-xl bg-[#fbfcf9] border border-[#e3eadc] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={form.device_ids.includes(d.device_id)}
                                            onChange={() => toggleDevice(d.device_id)}
                                            className="accent-[#5c7335]"
                                        />
                                        <span><strong className="font-mono text-[#5c7335]">{d.unit_code}</strong> — {d.name}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Step 4: Notification Preferences & 2-Way Permissions */}
                    <div className="space-y-2 pt-2 border-t border-[#eef2ea]">
                        <div className="text-xs font-bold text-[#3d4d23]">Jenis Notifikasi & Interaksi 2-Arah</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {NOTIFY_OPTIONS.map((opt) => (
                                <label key={opt.key} className="flex items-start gap-2 p-2.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] cursor-pointer text-xs">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(form.notify_events[opt.key])}
                                        onChange={() => toggleNotify(opt.key)}
                                        className="mt-0.5 accent-[#5c7335]"
                                    />
                                    <div>
                                        <div className="font-bold text-[#1a2417]">{opt.label}</div>
                                        <div className="text-[11px] text-[#6a7765]">{opt.desc}</div>
                                    </div>
                                </label>
                            ))}
                        </div>

                        <div className="pt-2 space-y-2 text-xs">
                            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f4f7ef] border border-[#dce6cd] cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.allow_bot_commands}
                                    onChange={(e) => setForm({ ...form, allow_bot_commands: e.target.checked })}
                                    className="accent-[#5c7335]"
                                />
                                <span><strong>Izinkan Chat 2-Arah</strong> (Balas STATUS, SENSOR, TRAY, AI, BANTUAN via WhatsApp)</span>
                            </label>
                            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.allow_remote_estop}
                                    onChange={(e) => setForm({ ...form, allow_remote_estop: e.target.checked })}
                                    className="accent-rose-600"
                                />
                                <span className="text-rose-900"><strong>Izinkan Perintah Darurat ESTOP via WhatsApp</strong> (Mematikan seluruh pompa & lampu perangkat Anda)</span>
                            </label>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full py-3 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                    >
                        <Save className="w-4 h-4" />
                        <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Bot WhatsApp'}</span>
                    </button>
                </form>

                {/* Right: Live Interactive AGRONEX Bot Simulator */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#e6ece0] flex flex-col overflow-hidden">
                    <div className="px-5 py-4 bg-[#5c7335] text-white flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center">
                                <Bot className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="text-sm font-extrabold">Bot AGRONEX MIVORA</div>
                                <div className="text-[11px] text-[#d7ebb3]">Uji Interaksi Chat Langsung</div>
                            </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">LIVE ENGINE</span>
                    </div>

                    {/* Chat History Window */}
                    <div className="flex-1 p-4 space-y-3 bg-[#f4f7ef]/60 overflow-y-auto min-h-[300px] max-h-[420px]">
                        {chatMessages.map((m, i) => (
                            <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-wrap leading-relaxed shadow-xs ${
                                        m.from === 'user'
                                            ? 'bg-[#5c7335] text-white rounded-br-sm'
                                            : 'bg-white border border-[#e3eadc] text-[#1a2417] rounded-bl-sm'
                                    }`}
                                >
                                    {m.text}
                                </div>
                            </div>
                        ))}
                        {chatBusy && <div className="text-[11px] text-[#6a7765] italic">Bot AGRONEX sedang mengetik...</div>}
                    </div>

                    {/* Quick Command Chips */}
                    <div className="px-4 py-2.5 bg-white border-t border-[#eef2ea] flex flex-wrap gap-1.5">
                        {['STATUS', 'SENSOR', 'TRAY', 'AI', 'BANTUAN'].map((cmd) => (
                            <button
                                key={cmd}
                                type="button"
                                onClick={() => sendChat(cmd)}
                                className="px-2.5 py-1 rounded-full bg-[#f4f7ef] hover:bg-[#5c7335] hover:text-white text-[#3d4d23] text-[11px] font-bold border border-[#dce6cd] transition-colors"
                            >
                                {cmd}
                            </button>
                        ))}
                    </div>

                    {/* Chat Input */}
                    <div className="p-3 bg-white border-t border-[#eef2ea] flex gap-2">
                        <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), sendChat())}
                            placeholder="Ketik perintah (misal: SENSOR)..."
                            className="flex-1 px-3.5 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs focus:outline-none focus:border-[#5c7335]"
                        />
                        <button
                            type="button"
                            disabled={chatBusy}
                            onClick={() => sendChat()}
                            className="px-3.5 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* WhatsApp Message Log Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 className="text-sm font-bold text-[#1a2417]">Riwayat Aktivitas Pesan Bot WhatsApp</h3>
                    <span className="text-[11px] text-[#6a7765]">
                        Provider: <code className="font-bold text-[#3d4d23]">{botInfo?.provider}</code> • Webhook:{' '}
                        <code className="font-mono text-[#5c7335]">{botInfo?.webhook_url}</code>
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">Waktu</th>
                                <th className="py-2 pr-3">Arah</th>
                                <th className="py-2 pr-3">Nomor</th>
                                <th className="py-2 pr-3">Tipe</th>
                                <th className="py-2 pr-3">Pesan</th>
                                <th className="py-2">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {logs.map((l) => (
                                <tr key={l.id}>
                                    <td className="py-2.5 pr-3 text-[#6a7765] whitespace-nowrap">{formatTime(l.created_at, true)}</td>
                                    <td className="py-2.5 pr-3">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                            l.direction === 'inbound' ? 'bg-sky-50 text-sky-700' : 'bg-[#edf5e1] text-[#3d4d23]'
                                        }`}>
                                            {l.direction}
                                        </span>
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono text-[11px]">{l.phone_number}</td>
                                    <td className="py-2.5 pr-3 text-[#596654]">{l.event_type}</td>
                                    <td className="py-2.5 pr-3 max-w-xs truncate text-[#1a2417]">{l.message_body}</td>
                                    <td className="py-2.5 uppercase text-[10px] font-bold text-[#5c7335]">{l.status}</td>
                                </tr>
                            ))}
                            {logs.length === 0 && (
                                <tr>
                                    <td colSpan="6" className="py-6 text-center text-[#7a8775]">
                                        Belum ada riwayat pesan WhatsApp. Mulai dengan mengirim Kode OTP atau uji chat di panel kanan.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
