import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Leaf, Plus, Scale, Sprout, X } from 'lucide-react';
import { apiRequest, formatTime } from '../../lib/api';

const STAGE_FRIENDLY = {
    germination: 'Masa Perkecambahan',
    blackout: 'Masa Istirahat Gelap',
    light_exposure: 'Masa Pertumbuhan Daun',
    harvest: 'Siap Dipanen',
};

export default function MyGardenPage({ device, onRefreshHome }) {
    const [cultivations, setCultivations] = useState([]);
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');

    // 3-step visual "Mulai Tanam Baru" wizard
    const [wizardOpen, setWizardOpen] = useState(false);
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [trayId, setTrayId] = useState('');
    const [sowingDate, setSowingDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Harvest modal
    const [harvestTarget, setHarvestTarget] = useState(null);
    const [harvestForm, setHarvestForm] = useState({ fresh_mass_g: 185, quality_grade: 'A', notes: '' });

    const load = async () => {
        if (!device?.device_id) return;
        setLoading(true);
        try {
            const [cRes, pRes] = await Promise.all([
                apiRequest('/cultivations', { query: { device_id: device.device_id } }),
                apiRequest('/crop-profiles'),
            ]);
            setCultivations(cRes.cultivations || []);
            setProfiles(pRes.crop_profiles || []);
            if (!trayId && device.trays?.[0]) {
                setTrayId(String(device.trays[0].id));
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [device?.device_id]);

    const startPlanting = async (e) => {
        e.preventDefault();
        if (!selectedProfile || !trayId) return;
        setSubmitting(true);
        setNotice('');
        try {
            const res = await apiRequest('/cultivations', {
                method: 'POST',
                body: {
                    device_id: device.device_id,
                    tray_id: Number(trayId),
                    crop_profile_id: selectedProfile.id,
                    sowing_at: sowingDate,
                    notes,
                },
            });
            setNotice(res.message);
            setWizardOpen(false);
            setSelectedProfile(null);
            setNotes('');
            load();
            onRefreshHome();
        } catch (err) {
            setNotice(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const submitHarvest = async (e) => {
        e.preventDefault();
        if (!harvestTarget) return;
        const res = await apiRequest(`/cultivations/${harvestTarget.cultivation_code}/harvest`, {
            method: 'POST',
            body: {
                fresh_mass_g: Number(harvestForm.fresh_mass_g),
                quality_grade: harvestForm.quality_grade,
                notes: harvestForm.notes,
                close_cycle: true,
            },
        });
        setNotice(`Selamat! Hasil panen ${harvestForm.fresh_mass_g} gram berhasil dicatat.`);
        setHarvestTarget(null);
        load();
        onRefreshHome();
    };

    const activeList = cultivations.filter((c) => c.status === 'active');
    const pastList = cultivations.filter((c) => c.status !== 'active');

    return (
        <div className="space-y-6">
            {/* Header + Primary Big Action */}
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-[#1a2417]">Kebun Saya</h2>
                    <p className="text-sm text-[#596654] mt-1">
                        Pilih tanaman yang ingin Anda tanam, sistem akan membuatkan jadwal perawatannya otomatis.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setWizardOpen(!wizardOpen)}
                    className="px-6 py-3.5 rounded-2xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5c7335]/20 shrink-0"
                >
                    <Plus className="w-5 h-5" /> Mulai Tanam Baru
                </button>
            </div>

            {notice && (
                <div className="px-5 py-3.5 rounded-2xl bg-[#f4f7ef] border border-[#c8dca9] text-sm font-semibold text-[#2f3d19]">
                    {notice}
                </div>
            )}

            {/* Visual Plant Selection Wizard (Section 3.1) */}
            {wizardOpen && (
                <form onSubmit={startPlanting} className="bg-white rounded-3xl border-2 border-[#5c7335]/40 p-6 space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-extrabold text-[#1a2417]">Mulai Tanam Baru</h3>
                            <p className="text-xs text-[#6a7765]">Cukup 2 langkah: pilih tanaman lalu pilih tray tanam Anda.</p>
                        </div>
                        <button type="button" onClick={() => setWizardOpen(false)} className="p-2 rounded-xl hover:bg-[#f4f7ef]">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Step 1: Visual Crop Cards */}
                    <div>
                        <div className="text-sm font-extrabold text-[#3d4d23] mb-3">1. Pilih Tanaman yang Ingin Ditanam</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {profiles.map((p) => {
                                const picked = selectedProfile?.id === p.id;
                                return (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => setSelectedProfile(p)}
                                        className={`text-left p-4 rounded-2xl border-2 transition-all flex flex-col justify-between gap-2 ${
                                            picked
                                                ? 'bg-[#5c7335] text-white border-[#5c7335] shadow-md'
                                                : 'bg-[#fbfcf9] text-[#1a2417] border-[#e3eadc] hover:border-[#5c7335]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <Leaf className={`w-5 h-5 ${picked ? 'text-[#d7ebb3]' : 'text-[#5c7335]'}`} />
                                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${picked ? 'bg-white/20 text-white' : 'bg-[#edf5e1] text-[#3d4d23]'}`}>
                                                ~{p.cycle_days} hari
                                            </span>
                                        </div>
                                        <div>
                                            <div className="text-sm font-extrabold">{p.crop}</div>
                                            <div className={`text-[11px] mt-1 line-clamp-2 ${picked ? 'text-white/85' : 'text-[#6a7765]'}`}>
                                                {p.care_summary || (p.nutrient_protocol === 'water_only' ? 'Cukup air bersih tanpa nutrisi tambahan.' : 'Perawatan standar microgreen.')}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Step 2: Tray & Date */}
                    {selectedProfile && (
                        <div className="pt-4 border-t border-[#eef2ea] space-y-4">
                            <div className="text-sm font-extrabold text-[#3d4d23]">
                                2. Atur Tempat & Tanggal Tanam ({selectedProfile.crop})
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-[#42503e] mb-1.5">Pilih Tray Tanam</label>
                                    <select
                                        required
                                        value={trayId}
                                        onChange={(e) => setTrayId(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm font-bold"
                                    >
                                        {(device?.trays || []).map((t) => (
                                            <option key={t.id} value={t.id}>{t.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[#42503e] mb-1.5">Tanggal Mulai Tanam</label>
                                    <input
                                        type="date"
                                        required
                                        value={sowingDate}
                                        onChange={(e) => setSowingDate(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm font-bold"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[#42503e] mb-1.5">Catatan Pribadi (Opsional)</label>
                                    <input
                                        type="text"
                                        placeholder="Misal: Benih baru beli"
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setWizardOpen(false)}
                                    className="px-5 py-3 rounded-xl border border-[#dce4d3] text-sm font-bold text-[#42503e]"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="px-6 py-3 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-sm font-extrabold shadow-sm disabled:opacity-60"
                                >
                                    {submitting ? 'Menyiapkan Jadwal...' : 'Konfirmasi & Buat Jadwal Otomatis'}
                                </button>
                            </div>
                        </div>
                    )}
                </form>
            )}

            {/* Active Garden Cards */}
            <section className="space-y-3">
                <h3 className="text-base font-extrabold text-[#1a2417]">Sedang Ditanam ({activeList.length})</h3>
                {loading ? (
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-sm text-[#6a7765]">
                        Memuat kebun Anda...
                    </div>
                ) : activeList.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-8 text-center text-sm text-[#6a7765]">
                        Belum ada tanaman aktif. Klik tombol <strong>Mulai Tanam Baru</strong> di atas.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {activeList.map((c) => (
                            <div key={c.id} className="bg-white rounded-3xl border border-[#e3eadc] p-5 sm:p-6 space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3.5">
                                        <div className="w-12 h-12 rounded-2xl bg-[#f4f7ef] border border-[#dce6cd] flex items-center justify-center text-[#5c7335]">
                                            <Sprout className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <div className="text-xs font-bold text-[#5c7335]">{c.tray?.name}</div>
                                            <h4 className="text-lg font-extrabold text-[#1a2417]">{c.crop_profile?.crop}</h4>
                                            <div className="text-xs text-[#6a7765]">{STAGE_FRIENDLY[c.current_stage] || c.current_stage}</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-xl font-extrabold text-[#5c7335]">Hari {c.growth_day}</div>
                                        <div className="text-xs text-[#6a7765]">dari ~{c.crop_profile?.cycle_days} hari</div>
                                    </div>
                                </div>

                                {c.crop_profile?.care_summary && (
                                    <p className="text-xs text-[#42503e] bg-[#f8faf6] border border-[#eaf0e3] rounded-xl p-3 leading-relaxed">
                                        {c.crop_profile.care_summary}
                                    </p>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#eef2ea]">
                                    <span className="text-xs text-[#6a7765] inline-flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-[#5c7335]" />
                                        Ditanam {formatTime(c.sowing_at)}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setHarvestTarget(c)}
                                        className="px-4 py-2.5 rounded-xl bg-[#293419] hover:bg-[#3d4d23] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                    >
                                        <Scale className="w-3.5 h-3.5" /> Catat Panen
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Completed Harvests */}
            {pastList.length > 0 && (
                <section className="space-y-3">
                    <h3 className="text-base font-extrabold text-[#1a2417]">Selesai Dipanen</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {pastList.slice(0, 6).map((c) => (
                            <div key={c.id} className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <CheckCircle2 className="w-5 h-5 text-[#5c7335] shrink-0" />
                                    <div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">{c.crop_profile?.crop}</div>
                                        <div className="text-xs text-[#6a7765]">{c.tray?.name} • {formatTime(c.sowing_at)}</div>
                                    </div>
                                </div>
                                {c.harvest_records?.[0] && (
                                    <span className="px-3 py-1 rounded-full bg-[#edf5e1] text-[#2f3d19] text-xs font-extrabold">
                                        {c.harvest_records[0].fresh_mass_g} gram
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Simple Harvest Modal */}
            {harvestTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
                    <form onSubmit={submitHarvest} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
                        <h4 className="text-lg font-extrabold text-[#1a2417]">
                            Catat Hasil Panen — {harvestTarget.crop_profile?.crop}
                        </h4>
                        <div>
                            <label className="block text-xs font-bold text-[#3d4d23] mb-1">Perkiraan Berat Panen Segar (gram)</label>
                            <input
                                type="number"
                                step="1"
                                required
                                value={harvestForm.fresh_mass_g}
                                onChange={(e) => setHarvestForm({ ...harvestForm, fresh_mass_g: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] text-base font-extrabold"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-[#3d4d23] mb-1">Kualitas Hasil Panen</label>
                            <select
                                value={harvestForm.quality_grade}
                                onChange={(e) => setHarvestForm({ ...harvestForm, quality_grade: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] text-sm font-bold"
                            >
                                <option value="A">Sangat Segar & Bagus</option>
                                <option value="B">Cukup Baik</option>
                                <option value="C">Perlu Sortir</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-[#3d4d23] mb-1">Catatan (Opsional)</label>
                            <input
                                type="text"
                                placeholder="Misal: Rasanya renyah dan segar"
                                value={harvestForm.notes}
                                onChange={(e) => setHarvestForm({ ...harvestForm, notes: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce4d3] text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setHarvestTarget(null)} className="px-4 py-2.5 rounded-xl border border-[#dce4d3] text-sm font-bold">
                                Batal
                            </button>
                            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#5c7335] text-white text-sm font-extrabold">
                                Simpan Hasil Panen
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

