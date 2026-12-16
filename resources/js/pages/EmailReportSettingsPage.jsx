import React, { useEffect, useState } from 'react';
import {
    CheckCircle2,
    Clock,
    Eye,
    Mail,
    MailCheck,
    Save,
    Send,
    X,
} from 'lucide-react';
import { apiRequest, formatTime } from '../lib/api';

const SECTION_OPTIONS = [
    { key: 'sensor_summary', label: 'Ringkasan Sensor 24 Jam', desc: 'Rata-rata, min & max pH, TDS/EC, suhu air, suhu udara, RH, cahaya.' },
    { key: 'cultivation_status', label: 'Status Budidaya & Tray', desc: 'Kultivar aktif, hari tanam, dan fase pertumbuhan pada Tray 1 & 2.' },
    { key: 'water_and_pumps', label: 'Ringkasan Operasi Air & Pompa', desc: 'Jumlah perintah aktuator & status sirkulasi 24 jam terakhir.' },
    { key: 'ai_recommendations', label: 'Rekomendasi AI Terbaru', desc: 'Ringkasan saran agronomi beserta tingkat keyakinan.' },
    { key: 'alerts_anomalies', label: 'Peringatan & Anomali Sensor', desc: 'Sensor terputus, penyimpangan pH/kelembapan, atau interlock aktif.' },
    { key: 'attach_csv', label: 'Lampirkan File CSV Telemetry 24 Jam', desc: 'Sertakan lampiran CSV data sensor harian pada email.' },
];

export default function EmailReportSettingsPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [sendingTest, setSendingTest] = useState(false);
    const [notice, setNotice] = useState(null);
    const [ownedDevices, setOwnedDevices] = useState([]);
    const [logs, setLogs] = useState([]);
    const [mailerDriver, setMailerDriver] = useState('log');
    const [previewHtml, setPreviewHtml] = useState(null);

    const [form, setForm] = useState({
        enabled: false,
        recipient_email: '',
        cc_text: '',
        send_time: '07:00',
        timezone: 'Asia/Jakarta',
        all_devices: true,
        device_ids: [],
        include_sections: {
            sensor_summary: true,
            cultivation_status: true,
            water_and_pumps: true,
            ai_recommendations: true,
            alerts_anomalies: true,
            attach_csv: false,
        },
    });

    const load = async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/user/daily-report-settings');
            const s = res.setting || {};
            setOwnedDevices(res.owned_devices || []);
            setLogs(res.logs || []);
            setMailerDriver(res.mailer_driver || 'log');
            setForm({
                enabled: Boolean(s.enabled),
                recipient_email: s.recipient_email || '',
                cc_text: Array.isArray(s.cc_emails) ? s.cc_emails.join(', ') : '',
                send_time: s.send_time || '07:00',
                timezone: s.timezone || 'Asia/Jakarta',
                all_devices: !Array.isArray(s.device_ids) || s.device_ids.length === 0,
                device_ids: Array.isArray(s.device_ids) ? s.device_ids : [],
                include_sections: {
                    sensor_summary: true,
                    cultivation_status: true,
                    water_and_pumps: true,
                    ai_recommendations: true,
                    alerts_anomalies: true,
                    attach_csv: false,
                    ...(s.include_sections || {}),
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
            const next = exists ? prev.device_ids.filter((id) => id !== devId) : [...prev.device_ids, devId];
            return { ...prev, device_ids: next };
        });
    };

    const toggleSection = (key) => {
        setForm((prev) => ({
            ...prev,
            include_sections: {
                ...prev.include_sections,
                [key]: !prev.include_sections[key],
            },
        }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        setNotice(null);
        try {
            const ccList = form.cc_text
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);

            const res = await apiRequest('/user/daily-report-settings', {
                method: 'PUT',
                body: {
                    enabled: form.enabled,
                    recipient_email: form.recipient_email,
                    cc_emails: ccList,
                    send_time: form.send_time,
                    timezone: form.timezone,
                    device_ids: form.all_devices ? null : form.device_ids,
                    include_sections: form.include_sections,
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

    const handleSendTest = async () => {
        setSendingTest(true);
        setNotice(null);
        try {
            const res = await apiRequest('/user/daily-report-settings/send-test', {
                method: 'POST',
                body: { recipient_email: form.recipient_email },
            });
            setNotice({ type: 'success', text: res.message });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setSendingTest(false);
        }
    };

    const openPreview = async () => {
        const res = await apiRequest('/user/daily-report-settings/preview');
        setPreviewHtml(res.html);
    };

    if (loading) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-12 text-center text-xs text-[#6a7765]">
                Memuat pengaturan email laporan harian...
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Mail className="w-4 h-4" /> Pengaturan Email Laporan Harian
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Terima Ringkasan Budidaya Otomatis ke Email Anda
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Laporan harian hanya merangkum perangkat milik akun Anda sendiri dan dikirim sesuai jadwal pilihan Anda.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={openPreview}
                        className="px-3.5 py-2 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1.5"
                    >
                        <Eye className="w-3.5 h-3.5" /> Pratinjau Email
                    </button>
                    <button
                        type="button"
                        disabled={sendingTest || !form.recipient_email}
                        onClick={handleSendTest}
                        className="px-4 py-2 rounded-xl bg-[#293419] hover:bg-[#3d4d23] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                        <Send className="w-3.5 h-3.5" /> {sendingTest ? 'Mengirim...' : 'Kirim Email Tes'}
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

            {/* Main Form */}
            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-5">
                    {/* Active Toggle */}
                    <div className="flex items-center justify-between p-4 rounded-xl bg-[#f4f7ef] border border-[#dce6cd]">
                        <div>
                            <div className="text-sm font-extrabold text-[#1a2417]">Aktifkan Pengiriman Laporan Harian</div>
                            <div className="text-xs text-[#596654] mt-0.5">
                                Kirim ringkasan sensor, budidaya tray, dan rekomendasi AI setiap hari secara otomatis.
                            </div>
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

                    {/* Email & Schedule */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="sm:col-span-2">
                            <label className="block font-bold text-[#3d4d23] mb-1.5">Email Penerima Utama</label>
                            <input
                                type="email"
                                required
                                value={form.recipient_email}
                                onChange={(e) => setForm({ ...form, recipient_email: e.target.value })}
                                placeholder="nama@email.com"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm focus:bg-white focus:outline-none focus:border-[#5c7335]"
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block font-bold text-[#3d4d23] mb-1.5">
                                Email CC Tambahan <span className="font-normal text-[#7a8775]">(Opsional, pisahkan dengan koma)</span>
                            </label>
                            <input
                                type="text"
                                value={form.cc_text}
                                onChange={(e) => setForm({ ...form, cc_text: e.target.value })}
                                placeholder="tim1@agronex.id, tim2@agronex.id"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs focus:bg-white focus:outline-none focus:border-[#5c7335]"
                            />
                        </div>

                        <div>
                            <label className="block font-bold text-[#3d4d23] mb-1.5">
                                <Clock className="w-3.5 h-3.5 inline mr-1 text-[#5c7335]" />
                                Jam Pengiriman Harian
                            </label>
                            <input
                                type="time"
                                required
                                value={form.send_time}
                                onChange={(e) => setForm({ ...form, send_time: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm font-bold"
                            />
                        </div>

                        <div>
                            <label className="block font-bold text-[#3d4d23] mb-1.5">Zona Waktu</label>
                            <select
                                value={form.timezone}
                                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm font-semibold"
                            >
                                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                                <option value="UTC">UTC</option>
                            </select>
                        </div>
                    </div>

                    {/* Owned Devices Selection */}
                    <div className="pt-3 border-t border-[#eef2ea] space-y-2.5">
                        <div className="text-xs font-bold text-[#3d4d23]">Perangkat yang Disertakan dalam Laporan</div>
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#1a2417] cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.all_devices}
                                onChange={(e) => setForm({ ...form, all_devices: e.target.checked })}
                                className="accent-[#5c7335]"
                            />
                            Sertakan semua perangkat milik saya ({ownedDevices.length} unit)
                        </label>
                        {!form.all_devices && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                {ownedDevices.map((d) => (
                                    <label
                                        key={d.device_id}
                                        className="flex items-center gap-2 p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e3eadc] text-xs cursor-pointer"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={form.device_ids.includes(d.device_id)}
                                            onChange={() => toggleDevice(d.device_id)}
                                            className="accent-[#5c7335]"
                                        />
                                        <span>
                                            <strong className="font-mono text-[#5c7335]">{d.unit_code}</strong> — {d.name}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Column: Content Sections + Save */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col justify-between space-y-5">
                    <div>
                        <h3 className="text-sm font-bold text-[#1a2417] mb-3">Konten Laporan Harian</h3>
                        <div className="space-y-2.5">
                            {SECTION_OPTIONS.map((opt) => (
                                <label
                                    key={opt.key}
                                    className="flex items-start gap-2.5 p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] hover:border-[#c8dca9] cursor-pointer"
                                >
                                    <input
                                        type="checkbox"
                                        checked={Boolean(form.include_sections[opt.key])}
                                        onChange={() => toggleSection(opt.key)}
                                        className="mt-0.5 accent-[#5c7335]"
                                    />
                                    <div className="text-xs">
                                        <div className="font-bold text-[#1a2417]">{opt.label}</div>
                                        <div className="text-[11px] text-[#6a7765]">{opt.desc}</div>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-[#eef2ea]">
                        <button
                            type="submit"
                            disabled={saving}
                            className="w-full py-3 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                        >
                            <Save className="w-4 h-4" />
                            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Email'}</span>
                        </button>
                        <div className="text-[11px] text-[#6a7765] text-center">
                            Mail driver server saat ini: <code className="font-bold text-[#3d4d23]">{mailerDriver}</code>
                            {mailerDriver === 'log' && ' (ubah MAIL_MAILER=smtp di .env saat deploy ke mivora.agronex.id)'}
                        </div>
                    </div>
                </div>
            </form>

            {/* Delivery History */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex items-center gap-2 mb-3">
                    <MailCheck className="w-4 h-4 text-[#5c7335]" />
                    <h3 className="text-sm font-bold text-[#1a2417]">Riwayat Pengiriman Email Laporan Harian</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">Waktu Kirim</th>
                                <th className="py-2 pr-3">Penerima</th>
                                <th className="py-2 pr-3">Jumlah Unit</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2">Catatan</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {logs.map((l) => (
                                <tr key={l.id}>
                                    <td className="py-2.5 pr-3 text-[#6a7765]">{formatTime(l.sent_at, true)}</td>
                                    <td className="py-2.5 pr-3 font-semibold text-[#1a2417]">{l.recipient_email}</td>
                                    <td className="py-2.5 pr-3">{l.devices_count} perangkat</td>
                                    <td className="py-2.5 pr-3">
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                l.status === 'failed'
                                                    ? 'bg-rose-50 text-rose-700'
                                                    : 'bg-[#edf5e1] text-[#3d4d23]'
                                            }`}
                                        >
                                            <CheckCircle2 className="w-3 h-3" /> {l.status}
                                        </span>
                                    </td>
                                    <td className="py-2.5 text-[#596654]">
                                        {l.error_message || `Mailer: ${l.summary_snapshot?.mailer || 'smtp'}${l.summary_snapshot?.attach_csv ? ' • +CSV' : ''}`}
                                    </td>
                                </tr>
                            ))}
                            {logs.length === 0 && (
                                <tr>
                                    <td colSpan="5" className="py-6 text-center text-[#7a8775]">
                                        Belum ada riwayat pengiriman email. Klik <strong>Kirim Email Tes</strong> untuk mencoba sekarang.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Email Preview Modal */}
            {previewHtml && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
                    <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
                        <div className="px-5 py-3.5 border-b border-[#eef2ea] flex items-center justify-between">
                            <span className="text-sm font-extrabold text-[#1a2417]">Pratinjau Email Laporan Harian</span>
                            <button type="button" onClick={() => setPreviewHtml(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <iframe
                            title="Pratinjau Email Laporan Harian"
                            srcDoc={previewHtml}
                            className="w-full h-[70vh] border-0 bg-[#f8faf6]"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
