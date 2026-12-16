import React, { useState } from 'react';
import {
    Activity,
    CheckCircle2,
    FolderLock,
    Mail,
    MessageCircle,
    OctagonAlert,
    Settings,
    ShieldCheck,
    SlidersHorizontal,
    Type,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import EmailReportSettingsPage from '../EmailReportSettingsPage';
import WhatsAppBotSettingsPage from '../WhatsAppBotSettingsPage';
import ProjectsPage from '../ProjectsPage';
import ControlsPage from '../ControlsPage';
import MonitoringPage from '../MonitoringPage';

const SETTINGS_TABS = [
    { id: 'general', label: 'Tampilan & Cara Kerja', icon: SlidersHorizontal },
    { id: 'email', label: 'Laporan Email', icon: Mail },
    { id: 'whatsapp', label: 'Bot WhatsApp', icon: MessageCircle },
    { id: 'projects', label: 'File Proyek', icon: FolderLock },
    { id: 'advanced', label: 'Detail Angka', icon: Activity },
];

export default function UserSettingsPage({
    user,
    garden,
    dashboard,
    uiPreferences,
    onPreferencesUpdated,
    onRefresh,
    onEmergencyStop,
}) {
    const [tab, setTab] = useState('general');
    const [savingPrefs, setSavingPrefs] = useState(false);
    const [savingMode, setSavingMode] = useState(false);
    const [showManualControls, setShowManualControls] = useState(
        garden?.selected_device?.automation_mode === 'manual'
    );
    const [notice, setNotice] = useState('');

    const selectedDevice = dashboard?.selected_device || garden?.selected_device || null;
    const allModes = garden?.all_modes || [
        {
            id: 'automatic',
            label: 'Biarkan Sistem Mengatur',
            description:
                'AGRONEX akan membantu mengatur pencahayaan, sirkulasi air, dan kegiatan budidaya sesuai jadwal serta kondisi tanaman.',
        },
        {
            id: 'semi_automatic',
            label: 'Periksa Sebelum Menjalankan',
            description:
                'AGRONEX akan memberikan saran dan meminta persetujuan Anda sebelum menjalankan kegiatan yang memerlukan tindakan.',
        },
        {
            id: 'manual',
            label: 'Saya Atur Sendiri',
            description:
                'Anda dapat mengatur perangkat secara langsung. AGRONEX tetap membantu memantau kondisi dan memberikan peringatan.',
        },
    ];

    const currentMode = garden?.selected_device?.automation_mode || 'semi_automatic';
    const textSize = uiPreferences?.text_size || 'normal';
    const timezone = user?.timezone || 'Asia/Jakarta';

    const savePrefs = async (patch) => {
        setSavingPrefs(true);
        setNotice('');
        try {
            const res = await apiRequest('/garden/preferences', {
                method: 'PATCH',
                body: patch,
            });
            onPreferencesUpdated(res.ui_preferences, res.timezone);
            setNotice(res.message || 'Pengaturan tampilan berhasil disimpan.');
        } catch (err) {
            setNotice(err.message || 'Pengaturan belum dapat disimpan saat ini.');
        } finally {
            setSavingPrefs(false);
        }
    };

    const changeMode = async (modeId) => {
        if (!selectedDevice?.device_id) return;
        setSavingMode(true);
        setNotice('');
        try {
            await apiRequest(`/devices/${selectedDevice.device_id}`, {
                method: 'PATCH',
                body: { automation_mode: modeId },
            });
            if (modeId === 'manual') {
                setShowManualControls(true);
            }
            const label = allModes.find((m) => m.id === modeId)?.label || modeId;
            setNotice(`Cara kerja sistem berhasil diubah ke "${label}".`);
            await onRefresh();
        } catch (err) {
            setNotice(err.message || 'Cara kerja sistem belum dapat diubah.');
        } finally {
            setSavingMode(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 shadow-xs">
                <h2 className="text-2xl font-extrabold text-[#1a2417] flex items-center gap-2.5">
                    <Settings className="w-6 h-6 text-[#5c7335]" /> Pengaturan Kebun & Akun
                </h2>
                <p className="text-sm text-[#596654] mt-1">
                    Atur ukuran teks, cara kerja sistem, laporan email harian, Bot WhatsApp, dan file proyek Anda di sini.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                    {SETTINGS_TABS.map((t) => {
                        const Icon = t.icon;
                        const active = tab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id)}
                                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold border transition-all ${
                                    active
                                        ? 'bg-[#5c7335] text-white border-[#5c7335] shadow-sm'
                                        : 'bg-[#fbfcf9] text-[#42503e] border-[#dce4d3] hover:bg-[#f4f7ef]'
                                }`}
                            >
                                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#5c7335]'}`} />
                                {t.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {notice && (
                <div className="bg-[#edf5e1] border border-[#c8dca9] text-[#2f3d19] rounded-2xl px-4 py-3 text-sm font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5c7335]" />
                    <span>{notice}</span>
                </div>
            )}

            {/* Tab 1: Tampilan, Mode Operasi & Kontrol Manual Aman */}
            {tab === 'general' && (
                <div className="space-y-6">
                    {/* Ukuran Teks & Zona Waktu */}
                    <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 shadow-xs space-y-5">
                        <div>
                            <h3 className="text-lg font-extrabold text-[#1a2417] flex items-center gap-2">
                                <Type className="w-5 h-5 text-[#5c7335]" /> Ukuran Teks & Kenyamanan Baca
                            </h3>
                            <p className="text-sm text-[#596654] mt-1">
                                Pilih ukuran tulisan yang paling nyaman untuk mata Anda.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                disabled={savingPrefs}
                                onClick={() => savePrefs({ text_size: 'normal' })}
                                className={`text-left p-4 rounded-2xl border transition-all ${
                                    textSize === 'normal'
                                        ? 'bg-[#f4f7ef] border-[#5c7335] ring-2 ring-[#5c7335]/20'
                                        : 'bg-white border-[#e6ece0] hover:border-[#b7ca9a]'
                                }`}
                            >
                                <div className="text-base font-bold text-[#1a2417]">Ukuran Normal</div>
                                <p className="text-xs text-[#596654] mt-1">
                                    Tampilan ringkas dan seimbang untuk layar ponsel maupun komputer.
                                </p>
                            </button>
                            <button
                                type="button"
                                disabled={savingPrefs}
                                onClick={() => savePrefs({ text_size: 'large' })}
                                className={`text-left p-4 rounded-2xl border transition-all ${
                                    textSize === 'large'
                                        ? 'bg-[#f4f7ef] border-[#5c7335] ring-2 ring-[#5c7335]/20'
                                        : 'bg-white border-[#e6ece0] hover:border-[#b7ca9a]'
                                }`}
                            >
                                <div className="text-lg font-extrabold text-[#1a2417]">Ukuran Besar (Ramah Mata)</div>
                                <p className="text-sm text-[#596654] mt-1">
                                    Tulisan lebih besar dan lega agar sangat mudah dibaca sehari-hari.
                                </p>
                            </button>
                        </div>

                        <div className="pt-2 border-t border-[#eef2ea]">
                            <label className="block text-sm font-bold text-[#1a2417] mb-2">
                                Zona Waktu Jadwal Kebun
                            </label>
                            <select
                                value={timezone}
                                disabled={savingPrefs}
                                onChange={(e) => savePrefs({ timezone: e.target.value })}
                                className="w-full sm:w-80 px-4 py-3 rounded-2xl border border-[#dce4d3] bg-[#fbfcf9] text-sm font-semibold text-[#1a2417]"
                            >
                                <option value="Asia/Jakarta">WIB — Waktu Indonesia Barat</option>
                                <option value="Asia/Makassar">WITA — Waktu Indonesia Tengah</option>
                                <option value="Asia/Jayapura">WIT — Waktu Indonesia Timur</option>
                            </select>
                        </div>
                    </div>

                    {/* Cara Kerja Sistem (3 Friendly Modes) */}
                    {selectedDevice && (
                        <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 shadow-xs space-y-4">
                            <div>
                                <h3 className="text-lg font-extrabold text-[#1a2417] flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-[#5c7335]" /> Cara Kerja Sistem
                                </h3>
                                <p className="text-sm text-[#596654] mt-1">
                                    Pilih seberapa besar peran AGRONEX dalam membantu perawatan kebun Anda. Pengamanan perangkat tetap selalu aktif pada semua pilihan.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                {allModes.map((m) => {
                                    const active = currentMode === m.id;
                                    return (
                                        <button
                                            key={m.id}
                                            type="button"
                                            disabled={savingMode}
                                            onClick={() => changeMode(m.id)}
                                            className={`text-left p-5 rounded-2xl border transition-all ${
                                                active
                                                    ? 'bg-[#5c7335] text-white border-[#5c7335] shadow-sm'
                                                    : 'bg-[#fbfcf9] text-[#1a2417] border-[#e3eadc] hover:border-[#5c7335]'
                                            }`}
                                        >
                                            <div className="text-base font-extrabold">{m.label}</div>
                                            <p
                                                className={`text-xs mt-2 leading-relaxed ${
                                                    active ? 'text-white/90' : 'text-[#596654]'
                                                }`}
                                            >
                                                {m.description}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Pengaturan Perangkat Langsung & Hentikan Darurat */}
                            <div className="pt-4 border-t border-[#eef2ea] flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <div className="text-sm font-bold text-[#1a2417]">
                                        Pengaturan Perangkat Langsung
                                    </div>
                                    <p className="text-xs text-[#596654]">
                                        Nyalakan lampu, jalankan penyiraman, atau hentikan seluruh perangkat secara aman.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowManualControls((v) => !v)}
                                        className="px-4 py-2.5 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23]"
                                    >
                                        {showManualControls ? 'Tutup Pengaturan Langsung' : 'Buka Pengaturan Langsung'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onEmergencyStop}
                                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                                    >
                                        <OctagonAlert className="w-4 h-4" /> Hentikan Semua Sekarang
                                    </button>
                                </div>
                            </div>

                            {showManualControls && dashboard?.selected_device && (
                                <div className="pt-4 border-t border-[#eef2ea]">
                                    <ControlsPage
                                        device={dashboard.selected_device}
                                        commands={dashboard.recent_commands || []}
                                        onRefresh={onRefresh}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Tab 2: Laporan Email Harian */}
            {tab === 'email' && <EmailReportSettingsPage />}

            {/* Tab 3: Bot WhatsApp AGRONEX */}
            {tab === 'whatsapp' && <WhatsAppBotSettingsPage />}

            {/* Tab 4: File Proyek Saya (Private Isolated) */}
            {tab === 'projects' && <ProjectsPage />}

            {/* Tab 5: Detail Angka Kebun (Opsional, disembunyikan dari Beranda) */}
            {tab === 'advanced' && (
                <div className="space-y-4">
                    <div className="bg-[#f4f7ef] border border-[#dce4d3] rounded-2xl px-4 py-3 text-xs text-[#42503e]">
                        Bagian ini bersifat <strong>opsional</strong> bagi Anda yang ingin melihat grafik angka pengukuran kebun secara rinci. Untuk pemantauan harian yang sederhana, cukup gunakan halaman <strong>Beranda</strong>.
                    </div>
                    {dashboard?.selected_device ? (
                        <MonitoringPage device={dashboard.selected_device} />
                    ) : (
                        <div className="bg-white rounded-3xl border border-[#e3eadc] p-8 text-center text-sm text-[#596654]">
                            Belum ada perangkat kebun yang terhubung ke akun Anda.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
