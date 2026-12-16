import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, ClipboardList, Plus, Scale, Sprout } from 'lucide-react';
import { STAGE_LABELS, apiRequest, formatTime } from '../lib/api';

export default function CultivationPage({ device, user, onRefreshParent }) {
    const [cultivations, setCultivations] = useState([]);
    const [profiles, setProfiles] = useState([]);
    const [tab, setTab] = useState('cycles');
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');

    // New Cycle Form
    const [showNew, setShowNew] = useState(false);
    const [form, setForm] = useState({
        tray_id: '',
        crop_profile_id: '',
        batch_id: '',
        seed_lot: '',
        medium: 'Kain flanel budidaya (2 lapis)',
        sowing_density_g: 30,
        notes: '',
    });

    // Harvest Modal
    const [harvestTarget, setHarvestTarget] = useState(null);
    const [harvestForm, setHarvestForm] = useState({
        fresh_mass_g: 180,
        germination_pct: 95,
        quality_grade: 'A',
        notes: '',
    });

    const loadAll = async () => {
        if (!device?.device_id) return;
        setLoading(true);
        try {
            const [cRes, pRes] = await Promise.all([
                apiRequest('/cultivations', { query: { device_id: device.device_id } }),
                apiRequest('/crop-profiles'),
            ]);
            setCultivations(cRes.cultivations || []);
            setProfiles(pRes.crop_profiles || []);
            if (!form.tray_id && device.trays?.[0]) {
                setForm((f) => ({
                    ...f,
                    tray_id: String(device.trays[0].id),
                    crop_profile_id: String(pRes.crop_profiles?.[0]?.id || ''),
                }));
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, [device?.device_id]);

    const createCycle = async (e) => {
        e.preventDefault();
        setNotice('');
        try {
            const res = await apiRequest('/cultivations', {
                method: 'POST',
                body: {
                    ...form,
                    device_id: device.device_id,
                    tray_id: Number(form.tray_id),
                    crop_profile_id: Number(form.crop_profile_id),
                    sowing_density_g: Number(form.sowing_density_g),
                },
            });
            setNotice(res.message);
            setShowNew(false);
            loadAll();
            onRefreshParent();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const updateStage = async (code, stage) => {
        await apiRequest(`/cultivations/${code}`, { method: 'PATCH', body: { current_stage: stage } });
        loadAll();
        onRefreshParent();
    };

    const submitHarvest = async (e) => {
        e.preventDefault();
        if (!harvestTarget) return;
        const res = await apiRequest(`/cultivations/${harvestTarget.cultivation_code}/harvest`, {
            method: 'POST',
            body: {
                fresh_mass_g: Number(harvestForm.fresh_mass_g),
                germination_pct: Number(harvestForm.germination_pct),
                quality_grade: harvestForm.quality_grade,
                notes: harvestForm.notes,
                close_cycle: true,
            },
        });
        setNotice(res.message);
        setHarvestTarget(null);
        loadAll();
        onRefreshParent();
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Sprout className="w-4 h-4" /> Manajemen Budidaya & Tray
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Siklus Tanam Independen — {device?.unit_code}
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Tray 1 dan Tray 2 memiliki catatan kultivar, batch, jadwal cahaya, dan panen yang terpisah.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setTab(tab === 'cycles' ? 'profiles' : 'cycles')}
                        className="px-3.5 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold text-[#3d4d23] hover:bg-[#f4f7ef]"
                    >
                        {tab === 'cycles' ? 'Lihat Profil Tanaman' : 'Kembali ke Siklus'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowNew(!showNew)}
                        className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                        <Plus className="w-4 h-4" /> Mulai Siklus Baru
                    </button>
                </div>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {showNew && (
                <form onSubmit={createCycle} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#1a2417]">Buat Siklus Budidaya Baru</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Pilih Tray</label>
                            <select
                                required
                                value={form.tray_id}
                                onChange={(e) => setForm({ ...form, tray_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs font-semibold"
                            >
                                {(device?.trays || []).map((t) => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Profil Tanaman</label>
                            <select
                                required
                                value={form.crop_profile_id}
                                onChange={(e) => setForm({ ...form, crop_profile_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs font-semibold"
                            >
                                {profiles.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.crop} ({p.cultivar}) — {p.cycle_days} hari
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Densitas Semai (gram)</label>
                            <input
                                type="number"
                                step="0.5"
                                value={form.sowing_density_g}
                                onChange={(e) => setForm({ ...form, sowing_density_g: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs font-semibold"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Kode Batch (Opsional)</label>
                            <input
                                type="text"
                                placeholder="Otomatis jika kosong"
                                value={form.batch_id}
                                onChange={(e) => setForm({ ...form, batch_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Lot Benih</label>
                            <input
                                type="text"
                                placeholder="Misal: LOT-RD-2026"
                                value={form.seed_lot}
                                onChange={(e) => setForm({ ...form, seed_lot: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Media Tanam</label>
                            <input
                                type="text"
                                value={form.medium}
                                onChange={(e) => setForm({ ...form, medium: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setShowNew(false)}
                            className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold text-[#42503e]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold"
                        >
                            Simpan & Mulai Siklus
                        </button>
                    </div>
                </form>
            )}

            {tab === 'cycles' ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {loading ? (
                        <div className="col-span-full bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                            Memuat data siklus budidaya...
                        </div>
                    ) : (
                        cultivations.map((c) => (
                            <div key={c.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#f4f7ef] text-[#4c602b] border border-[#dce6cd]">
                                                {c.tray?.name}
                                            </span>
                                            <span
                                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                                    c.status === 'active'
                                                        ? 'bg-[#5c7335] text-white'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {c.status}
                                            </span>
                                        </div>
                                        <h3 className="text-base font-extrabold text-[#1a2417] mt-2">
                                            {c.crop_profile?.crop}
                                        </h3>
                                        <p className="text-xs text-[#6a7765]">
                                            {c.crop_profile?.cultivar} • {c.cultivation_code} • Batch {c.batch_id}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-lg font-extrabold text-[#5c7335] tabular-nums">
                                            Hari {c.growth_day}
                                        </div>
                                        <div className="text-[11px] text-[#6a7765]">
                                            Target {c.crop_profile?.cycle_days} hari
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-xs bg-[#fbfcf9] border border-[#eaf0e3] rounded-xl p-3">
                                    <div>
                                        <div className="text-[10px] text-[#7a8775]">Protokol</div>
                                        <div className="font-semibold text-[#1a2417]">
                                            {c.crop_profile?.nutrient_protocol === 'water_only' ? 'Water-Only' : 'Nutrisi AB'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] text-[#7a8775]">Densitas</div>
                                        <div className="font-semibold text-[#1a2417]">{c.sowing_density_g || '—'} g</div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] text-[#7a8775]">Semai</div>
                                        <div className="font-semibold text-[#1a2417]">{formatTime(c.sowing_at)}</div>
                                    </div>
                                </div>

                                {c.status === 'active' && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f1f5ec]">
                                        <div className="flex flex-wrap gap-1">
                                            {Object.entries(STAGE_LABELS).map(([k, lbl]) => (
                                                <button
                                                    key={k}
                                                    type="button"
                                                    onClick={() => updateStage(c.cultivation_code, k)}
                                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                                        c.current_stage === k
                                                            ? 'bg-[#5c7335] text-white'
                                                            : 'bg-[#f4f7ef] text-[#4c602b] hover:bg-[#e5eed9]'
                                                    }`}
                                                >
                                                    {lbl}
                                                </button>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setHarvestTarget(c)}
                                            className="px-3 py-1.5 rounded-xl bg-[#1a2417] hover:bg-[#2f3d19] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                        >
                                            <Scale className="w-3.5 h-3.5" /> Catat Panen
                                        </button>
                                    </div>
                                )}

                                {c.harvest_records?.length > 0 && (
                                    <div className="rounded-xl bg-[#f4f7ef] border border-[#d6e2c5] p-3 text-xs flex items-center justify-between">
                                        <span className="flex items-center gap-1.5 font-bold text-[#323f1e]">
                                            <CheckCircle2 className="w-4 h-4 text-[#5c7335]" />
                                            Panen: {c.harvest_records[0].fresh_mass_g} g segar (Grade {c.harvest_records[0].quality_grade})
                                        </span>
                                        <span className="text-[11px] text-[#596654]">
                                            {formatTime(c.harvest_records[0].harvested_at)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {profiles.map((p) => (
                        <div key={p.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3">
                            <div className="flex items-start justify-between">
                                <div>
                                    <div className="text-base font-extrabold text-[#1a2417]">{p.crop}</div>
                                    <div className="text-xs text-[#6a7765]">{p.cultivar} • v{p.version}</div>
                                </div>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#f4f7ef] text-[#4c602b]">
                                    {p.nutrient_protocol === 'water_only' ? 'Water-Only' : 'Nutrient-Assisted'}
                                </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                                <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3]">
                                    <div className="text-[10px] text-[#7a8775]">Target pH</div>
                                    <div className="font-bold">{p.target_ranges?.ph?.min}–{p.target_ranges?.ph?.max}</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3]">
                                    <div className="text-[10px] text-[#7a8775]">Target TDS</div>
                                    <div className="font-bold">{p.target_ranges?.tds_ppm?.min}–{p.target_ranges?.tds_ppm?.max} ppm</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3]">
                                    <div className="text-[10px] text-[#7a8775]">Siklus Panen</div>
                                    <div className="font-bold">{p.cycle_days} Hari</div>
                                </div>
                            </div>
                            <div className="text-[11px] text-[#6a7765]">
                                Sumber: {p.source_reference || 'AGRONEX Baseline'}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Harvest Recording Modal */}
            {harvestTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]">
                    <form onSubmit={submitHarvest} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                        <h4 className="text-base font-extrabold text-[#1a2417]">
                            Catat Hasil Panen — {harvestTarget.crop_profile?.crop}
                        </h4>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-[#42503e] mb-1">Massa Segar (gram)</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    required
                                    value={harvestForm.fresh_mass_g}
                                    onChange={(e) => setHarvestForm({ ...harvestForm, fresh_mass_g: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-sm font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#42503e] mb-1">Grade Kualitas</label>
                                <select
                                    value={harvestForm.quality_grade}
                                    onChange={(e) => setHarvestForm({ ...harvestForm, quality_grade: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-sm font-bold"
                                >
                                    <option value="A">Grade A (Prima)</option>
                                    <option value="B">Grade B (Standar)</option>
                                    <option value="C">Grade C (Sortir)</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Germinasi (%)</label>
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={harvestForm.germination_pct}
                                onChange={(e) => setHarvestForm({ ...harvestForm, germination_pct: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Catatan Visual Panen</label>
                            <textarea
                                rows="2"
                                value={harvestForm.notes}
                                onChange={(e) => setHarvestForm({ ...harvestForm, notes: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setHarvestTarget(null)}
                                className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold"
                            >
                                Simpan & Tutup Siklus
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

