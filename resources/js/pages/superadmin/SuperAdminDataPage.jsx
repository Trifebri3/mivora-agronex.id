import React, { useEffect, useState } from 'react';
import { BarChart3, BrainCircuit, Database, Download, FileSpreadsheet, Filter } from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { apiRequest, downloadCsv, formatTime } from '../../lib/api';

export default function SuperAdminDataPage({ refreshSignal }) {
    const [tab, setTab] = useState('explorer'); // explorer | dataset | analytics | models
    const [explorerSub, setExplorerSub] = useState('sensor'); // sensor | ops | cult | ai | feedback
    const [filters, setFilters] = useState({ user_id: '', device_id: '', crop: '', data_status: '', from: '', to: '' });

    const [explorer, setExplorer] = useState(null);
    const [analytics, setAnalytics] = useState(null);
    const [models, setModels] = useState([]);
    const [notice, setNotice] = useState('');

    const loadExplorer = () => {
        apiRequest('/super-admin/data-explorer', { query: filters }).then(setExplorer);
    };

    useEffect(() => {
        if (tab === 'explorer' || tab === 'dataset') {
            loadExplorer();
        } else if (tab === 'analytics') {
            apiRequest('/super-admin/research-analytics').then(setAnalytics);
        } else if (tab === 'models') {
            apiRequest('/admin/models').then((r) => setModels(r.models || []));
        }
    }, [tab, refreshSignal]);

    const handleExport = (type, format) => {
        const ext = format === 'xls' ? 'xls' : 'csv';
        downloadCsv(
            '/super-admin/datasets/export',
            { ...filters, type, format, reason: `Super Admin TA Export (${type})` },
            `mivora-ta-${type}.${ext}`
        );
        setNotice(`Ekspor ${type} (.${ext}) dimulai dan telah dicatat pada Audit Log.`);
    };

    const updateModelDeployment = async (modelCode, status) => {
        const res = await apiRequest(`/admin/models/${modelCode}`, {
            method: 'PATCH',
            body: { deployment_status: status },
        });
        setNotice(res.message);
        apiRequest('/admin/models').then((r) => setModels(r.models || []));
    };

    const q = explorer?.quality_report || {};
    const kpis = analytics?.kpis || {};

    return (
        <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Database className="w-4 h-4" /> Advanced Data Management — Data Kebutuhan TA & Riset
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Eksplorasi Data, Kualitas Dataset, Research Analytics & Evaluasi Model AI
                    </h2>
                </div>
                <div className="flex flex-wrap gap-1.5 bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                    {[
                        { id: 'explorer', label: 'Data Explorer', icon: Filter },
                        { id: 'dataset', label: 'Dataset & Export', icon: FileSpreadsheet },
                        { id: 'analytics', label: 'Research Analytics', icon: BarChart3 },
                        { id: 'models', label: 'AI Model Evaluation', icon: BrainCircuit },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                                    tab === t.id ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" /> {t.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {/* TAB 1: DATA EXPLORER (5 Data Categories + Multi-Filter) */}
            {tab === 'explorer' && (
                <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs">
                        <select
                            value={filters.user_id}
                            onChange={(e) => setFilters({ ...filters, user_id: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3] bg-white"
                        >
                            <option value="">Semua User</option>
                            {(explorer?.filters_meta?.users || []).map((u) => (
                                <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                        </select>
                        <select
                            value={filters.device_id}
                            onChange={(e) => setFilters({ ...filters, device_id: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3] bg-white"
                        >
                            <option value="">Semua Device</option>
                            {(explorer?.filters_meta?.devices || []).map((d) => (
                                <option key={d.device_id} value={d.device_id}>{d.unit_code} — {d.device_id}</option>
                            ))}
                        </select>
                        <select
                            value={filters.crop}
                            onChange={(e) => setFilters({ ...filters, crop: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3] bg-white"
                        >
                            <option value="">Semua Varietas</option>
                            {(explorer?.filters_meta?.crops || []).map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                        <select
                            value={filters.data_status}
                            onChange={(e) => setFilters({ ...filters, data_status: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3] bg-white"
                        >
                            <option value="">Status: Semua</option>
                            <option value="valid">Valid Penuh</option>
                            <option value="invalid">Ada Missing/Invalid</option>
                        </select>
                        <input
                            type="date"
                            value={filters.from}
                            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3]"
                        />
                        <input
                            type="date"
                            value={filters.to}
                            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                            className="px-2.5 py-2 rounded-xl border border-[#dce4d3]"
                        />
                        <button
                            type="button"
                            onClick={loadExplorer}
                            className="px-3 py-2 rounded-xl bg-[#5c7335] text-white font-bold"
                        >
                            Filter Data
                        </button>
                    </div>

                    {/* 5 Sub-Tabs (A-E Section 5.2) */}
                    <div className="flex flex-wrap gap-2">
                        {[
                            { id: 'sensor', label: `A. Sensor Data (${(explorer?.sensor_data || []).length})` },
                            { id: 'ops', label: `B. Device Operation (${(explorer?.device_operations || []).length})` },
                            { id: 'cult', label: `C. Cultivation & Panen (${(explorer?.cultivation_data || []).length})` },
                            { id: 'ai', label: `D. AI Predictions (${(explorer?.ai_predictions || []).length})` },
                            { id: 'feedback', label: `E. Operational Feedback (${(explorer?.operational_feedback || []).length})` },
                        ].map((st) => (
                            <button
                                key={st.id}
                                type="button"
                                onClick={() => setExplorerSub(st.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                                    explorerSub === st.id
                                        ? 'bg-[#293419] text-white border-[#293419]'
                                        : 'bg-white text-[#3d4d23] border-[#dce4d3]'
                                }`}
                            >
                                {st.label}
                            </button>
                        ))}
                    </div>

                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 overflow-x-auto">
                        {explorerSub === 'sensor' && (
                            <table className="w-full text-xs text-left tabular-nums">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">Waktu</th>
                                        <th className="py-2 pr-3">Device / Pemilik</th>
                                        <th className="py-2 pr-3">pH</th>
                                        <th className="py-2 pr-3">TDS / EC</th>
                                        <th className="py-2 pr-3">Air °C</th>
                                        <th className="py-2 pr-3">Udara °C / RH%</th>
                                        <th className="py-2">Cahaya (lux)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {(explorer?.sensor_data || []).slice(0, 50).map((r) => (
                                        <tr key={r.id}>
                                            <td className="py-2 pr-3 text-[#6a7765] whitespace-nowrap">{formatTime(r.received_at, true)}</td>
                                            <td className="py-2 pr-3">
                                                <span className="font-mono font-bold text-[#3d4d23]">{r.device?.unit_code}</span>
                                                <span className="text-[11px] text-[#7a8775]"> • {r.owner_user?.name || 'Unassigned'}</span>
                                            </td>
                                            <td className="py-2 pr-3 font-bold">{r.ph ?? '—'}</td>
                                            <td className="py-2 pr-3">{r.tds_ppm ?? '—'} ppm / {r.ec_us_cm ?? '—'} µS</td>
                                            <td className="py-2 pr-3">{r.water_temp_c ?? '—'}</td>
                                            <td className="py-2 pr-3">{r.air_temp_c ?? '—'}°C / {r.humidity_pct ?? '—'}%</td>
                                            <td className="py-2">{r.light_lux ?? '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {explorerSub === 'ops' && (
                            <table className="w-full text-xs text-left">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">Command ID</th>
                                        <th className="py-2 pr-3">Device</th>
                                        <th className="py-2 pr-3">Aksi & Payload</th>
                                        <th className="py-2 pr-3">Status</th>
                                        <th className="py-2">Waktu</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {(explorer?.device_operations || []).map((c) => (
                                        <tr key={c.id}>
                                            <td className="py-2 pr-3 font-mono font-bold">{c.command_id}</td>
                                            <td className="py-2 pr-3">{c.device?.device_id}</td>
                                            <td className="py-2 pr-3 font-mono text-[11px]">{c.command_type} {JSON.stringify(c.payload)}</td>
                                            <td className="py-2 pr-3 uppercase font-bold text-[10px]">{c.status}</td>
                                            <td className="py-2 text-[#6a7765]">{formatTime(c.created_at, true)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {explorerSub === 'cult' && (
                            <table className="w-full text-xs text-left">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">Cultivation / Batch</th>
                                        <th className="py-2 pr-3">Device / Pemilik</th>
                                        <th className="py-2 pr-3">Varietas & Tray</th>
                                        <th className="py-2 pr-3">Stage / Status</th>
                                        <th className="py-2">Hasil Panen</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {(explorer?.cultivation_data || []).map((c) => (
                                        <tr key={c.id}>
                                            <td className="py-2 pr-3 font-mono font-bold text-[#3d4d23]">{c.cultivation_code} ({c.batch_id})</td>
                                            <td className="py-2 pr-3">{c.device?.unit_code} • {c.device?.owner_user?.name || '—'}</td>
                                            <td className="py-2 pr-3">{c.crop_profile?.crop} • {c.tray?.name}</td>
                                            <td className="py-2 pr-3 uppercase text-[10px] font-bold">{c.current_stage} ({c.status})</td>
                                            <td className="py-2 font-bold text-[#5c7335]">
                                                {c.harvest_records?.[0] ? `${c.harvest_records[0].fresh_mass_g} g (Grade ${c.harvest_records[0].quality_grade})` : 'Berjalan'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {explorerSub === 'ai' && (
                            <table className="w-full text-xs text-left tabular-nums">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">Kode Prediksi</th>
                                        <th className="py-2 pr-3">Device / Batch</th>
                                        <th className="py-2 pr-3">Model</th>
                                        <th className="py-2 pr-3">Prediksi (g)</th>
                                        <th className="py-2 pr-3">Aktual (g)</th>
                                        <th className="py-2">Confidence / ±Unc</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {(explorer?.ai_predictions || []).map((p) => (
                                        <tr key={p.id}>
                                            <td className="py-2 pr-3 font-mono font-bold text-[#3d4d23]">{p.prediction_code}</td>
                                            <td className="py-2 pr-3">{p.device?.unit_code} • {p.cultivation?.batch_id}</td>
                                            <td className="py-2 pr-3 font-mono text-[11px]">v{p.model_version}</td>
                                            <td className="py-2 pr-3 font-bold">{p.predicted_value} g</td>
                                            <td className="py-2 pr-3 font-bold text-[#5c7335]">{p.actual_value !== null ? `${p.actual_value} g` : 'Menunggu Panen'}</td>
                                            <td className="py-2">{Math.round((p.confidence || 0) * 100)}% (±{p.uncertainty ?? 0}g)</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {explorerSub === 'feedback' && (
                            <table className="w-full text-xs text-left">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">Rekomendasi</th>
                                        <th className="py-2 pr-3">Operator</th>
                                        <th className="py-2 pr-3">Keputusan</th>
                                        <th className="py-2 pr-3">Alasan</th>
                                        <th className="py-2">Outcome</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {(explorer?.operational_feedback || []).map((f) => (
                                        <tr key={f.id}>
                                            <td className="py-2 pr-3 font-bold">{f.recommendation?.title}</td>
                                            <td className="py-2 pr-3">{f.actor?.name}</td>
                                            <td className="py-2 pr-3 uppercase text-[10px] font-bold text-[#5c7335]">{f.decision}</td>
                                            <td className="py-2 pr-3">{f.reason || '—'}</td>
                                            <td className="py-2 text-[#596654]">{f.outcome_notes || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2: DATASET QUALITY & AUDITED EXPORT (CSV + EXCEL) */}
            {tab === 'dataset' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-xs text-[#6a7765]">Total Rekaman Mentah</div>
                            <div className="text-2xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{q.total_records ?? 0}</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-xs text-[#6a7765]">Kelengkapan Dataset</div>
                            <div className="text-2xl font-extrabold text-[#5c7335] mt-1 tabular-nums">{q.completeness_pct ?? 100}%</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-xs text-[#6a7765]">Duplikasi event_id</div>
                            <div className="text-2xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{q.duplicate_event_ids ?? 0}</div>
                            <div className="text-[10px] text-[#5c7335]">Dijaga unique constraint</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-xs text-[#6a7765]">Pembacaan Out-of-Range</div>
                            <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{q.invalid_range_readings ?? 0}</div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                        <h3 className="text-sm font-bold text-[#1a2417]">Pusat Ekspor Dataset Teraudit (CSV & Excel .xls)</h3>
                        <p className="text-xs text-[#6a7765]">
                            Data mentah tidak pernah ditimpa. Setiap ekspor mencatat aktor Super Admin, waktu, filter, dan alasan ke dalam Audit Log.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {[
                                { type: 'raw_sensor', title: 'Raw Sensor Dataset', desc: 'Seluruh pembacaan pH, TDS, EC, suhu, kelembapan, cahaya + owner_user_id.' },
                                { type: 'cultivations', title: 'Cultivation Records', desc: 'Siklus budidaya, varietas, batch, densitas semai & fase.' },
                                { type: 'harvests', title: 'Harvest Records', desc: 'Bobot segar, bobot kering, germinasi & grade panen.' },
                                { type: 'ai_predictions', title: 'AI Prediction Records', desc: 'Prediksi vs hasil aktual beserta confidence & uncertainty.' },
                                { type: 'model_evaluation', title: 'Model Evaluation Report', desc: 'Daftar versi model, MAE, RMSE, R², dataset & status deployment.' },
                            ].map((ds) => (
                                <div key={ds.type} className="p-4 rounded-xl bg-[#fbfcf9] border border-[#e3eadc] flex flex-col justify-between gap-3">
                                    <div>
                                        <div className="text-sm font-bold text-[#1a2417]">{ds.title}</div>
                                        <div className="text-[11px] text-[#6a7765] mt-1">{ds.desc}</div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleExport(ds.type, 'csv')}
                                            className="flex-1 py-1.5 rounded-lg bg-[#5c7335] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                                        >
                                            <Download className="w-3.5 h-3.5" /> CSV
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleExport(ds.type, 'xls')}
                                            className="flex-1 py-1.5 rounded-lg bg-white border border-[#5c7335] text-[#5c7335] text-xs font-bold inline-flex items-center justify-center gap-1"
                                        >
                                            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 3: RESEARCH ANALYTICS */}
            {tab === 'analytics' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[11px] text-[#6a7765]">Avg Harvest Mass</div>
                            <div className="text-xl font-extrabold text-[#5c7335] mt-1 tabular-nums">{kpis.avg_harvest_mass_g ?? 0} g</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[11px] text-[#6a7765]">Avg Durasi Tanam</div>
                            <div className="text-xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{kpis.avg_growth_duration_days ?? 0} hari</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[11px] text-[#6a7765]">AI Live MAE</div>
                            <div className="text-xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{kpis.ai_live_mae_g ?? '—'} g</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[11px] text-[#6a7765]">Acceptance Rate</div>
                            <div className="text-xl font-extrabold text-[#5c7335] mt-1 tabular-nums">{kpis.recommendation_acceptance_rate ?? 0}%</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[11px] text-[#6a7765]">Device Uptime</div>
                            <div className="text-xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{kpis.device_uptime_pct ?? 0}%</div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <h3 className="text-sm font-bold text-[#1a2417] mb-3">Perbandingan Hasil Panen per Varietas (gram segar)</h3>
                            <div className="h-60">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={analytics?.charts?.harvest_by_variety || []}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                        <XAxis dataKey="crop" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} />
                                        <Tooltip />
                                        <Bar dataKey="avg_fresh_mass_g" name="Rata-rata Panen (g)" fill="#5c7335" radius={[8, 8, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <h3 className="text-sm font-bold text-[#1a2417] mb-3">Evaluasi Prediksi AI vs Hasil Panen Aktual (gram)</h3>
                            <div className="h-60">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={analytics?.charts?.prediction_vs_actual || []}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                        <XAxis dataKey="batch" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} />
                                        <Tooltip />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar dataKey="predicted" name="Prediksi AI (g)" fill="#9ab36e" radius={[6, 6, 0, 0]} />
                                        <Bar dataKey="actual" name="Aktual Panen (g)" fill="#5c7335" radius={[6, 6, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 4: AI MODEL EVALUATION */}
            {tab === 'models' && (
                <div className="space-y-4">
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={() => handleExport('model_evaluation', 'csv')}
                            className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                            <Download className="w-3.5 h-3.5" /> Ekspor Evaluasi Model (CSV)
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {models.map((m) => (
                            <div key={m.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="font-mono text-[11px] font-bold text-[#5c7335]">
                                            {m.model_code} • v{m.version} • {m.model_type}
                                        </div>
                                        <h3 className="text-base font-extrabold text-[#1a2417] mt-0.5">{m.name}</h3>
                                        <div className="text-xs text-[#6a7765]">{m.algorithm}</div>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                        m.deployment_status === 'active'
                                            ? 'bg-[#edf5e1] text-[#3d4d23]'
                                            : 'bg-slate-100 text-slate-600'
                                    }`}>
                                        {m.deployment_status}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs bg-[#fbfcf9] border border-[#eaf0e3] rounded-xl p-3">
                                    <div><span className="text-[#7a8775]">Dataset:</span> <strong>{m.dataset_version}</strong></div>
                                    <div><span className="text-[#7a8775]">Validasi:</span> <strong>{m.validation_method}</strong></div>
                                    <div><span className="text-[#7a8775]">MAE / RMSE:</span> <strong>{m.metrics?.mae ?? '—'} / {m.metrics?.rmse ?? '—'}</strong></div>
                                    <div><span className="text-[#7a8775]">R² / F1:</span> <strong>{m.metrics?.r2 ?? '—'} / {m.metrics?.f1_score ?? '—'}</strong></div>
                                </div>
                                {m.rollback_reference && (
                                    <div className="text-[11px] text-[#6a7765]">
                                        Rollback reference: <code className="font-bold text-[#3d4d23]">{m.rollback_reference}</code>
                                    </div>
                                )}
                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#f1f5ec]">
                                    {['active', 'staging', 'rolled_back', 'archived'].map((st) => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => updateModelDeployment(m.model_code, st)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                                m.deployment_status === st ? 'bg-[#5c7335] text-white' : 'bg-[#f4f7ef] text-[#4c602b]'
                                            }`}
                                        >
                                            {st}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

