import React, { useEffect, useState } from 'react';
import { BrainCircuit, Database, Download, ShieldCheck, Users } from 'lucide-react';
import { apiRequest, downloadCsv, formatTime } from '../lib/api';

export default function AdminIntelligencePage({ selectedDevice }) {
    const [tab, setTab] = useState('explorer');
    const [explorer, setExplorer] = useState(null);
    const [models, setModels] = useState([]);
    const [users, setUsers] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [notice, setNotice] = useState('');

    useEffect(() => {
        if (tab === 'explorer') {
            apiRequest('/admin/data-explorer', {
                query: { device_id: selectedDevice?.device_id, limit: 80 },
            }).then(setExplorer);
        } else if (tab === 'models') {
            apiRequest('/admin/models').then((r) => setModels(r.models || []));
        } else if (tab === 'users') {
            apiRequest('/admin/users').then((r) => setUsers(r.users || []));
        } else if (tab === 'audit') {
            apiRequest('/admin/audit-logs').then((r) => setAuditLogs(r.audit_logs || []));
        }
    }, [tab, selectedDevice?.device_id]);

    const changeModelStatus = async (modelCode, deploymentStatus) => {
        const res = await apiRequest(`/admin/models/${modelCode}`, {
            method: 'PATCH',
            body: { deployment_status: deploymentStatus },
        });
        setNotice(res.message);
        const r = await apiRequest('/admin/models');
        setModels(r.models || []);
    };

    const toggleUserStatus = async (u) => {
        const nextStatus = u.status === 'active' ? 'inactive' : 'active';
        const res = await apiRequest(`/admin/users/${u.id}`, {
            method: 'PATCH',
            body: { status: nextStatus },
        });
        setNotice(res.message);
        const r = await apiRequest('/admin/users');
        setUsers(r.users || []);
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" /> Admin Data Intelligence & Governance
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Data Explorer, Model Registry, Pengguna & Audit Trail
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Terbatas hanya untuk akun Admin (terproteksi server-side RBAC).
                    </p>
                </div>
                <div className="flex flex-wrap gap-1.5 bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                    {[
                        { id: 'explorer', label: 'Data Explorer', icon: Database },
                        { id: 'models', label: 'AI Models', icon: BrainCircuit },
                        { id: 'users', label: 'Pengguna', icon: Users },
                        { id: 'audit', label: 'Audit Trail', icon: ShieldCheck },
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

            {tab === 'explorer' && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[#596654]">
                            Total rekaman database: <strong className="text-[#1a2417]">{explorer?.total_records ?? 0}</strong> •
                            Peringatan kualitas pada sampel: <strong className="text-amber-700">{explorer?.quality_warnings ?? 0}</strong>
                        </div>
                        <button
                            type="button"
                            onClick={() =>
                                downloadCsv(
                                    '/admin/datasets/export',
                                    { device_id: selectedDevice?.device_id, reason: 'Admin Data Explorer Export' },
                                    `dataset-mivora-${selectedDevice?.unit_code || 'all'}.csv`
                                )
                            }
                            className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                            <Download className="w-3.5 h-3.5" /> Ekspor Dataset Mentah (Audited CSV)
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                <tr>
                                    <th className="py-2 pr-3">Waktu</th>
                                    <th className="py-2 pr-3">Event ID</th>
                                    <th className="py-2 pr-3">pH</th>
                                    <th className="py-2 pr-3">TDS</th>
                                    <th className="py-2 pr-3">Air °C</th>
                                    <th className="py-2 pr-3">Udara °C</th>
                                    <th className="py-2 pr-3">RH %</th>
                                    <th className="py-2 pr-3">Lux</th>
                                    <th className="py-2">Time Quality</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#f1f5ec] tabular-nums">
                                {(explorer?.records || []).slice(0, 40).map((r) => (
                                    <tr key={r.id}>
                                        <td className="py-2 pr-3 text-[#6a7765] whitespace-nowrap">{formatTime(r.received_at, true)}</td>
                                        <td className="py-2 pr-3 font-mono text-[11px] text-[#3d4d23]">{r.event_id}</td>
                                        <td className="py-2 pr-3 font-semibold">{r.ph ?? '—'}</td>
                                        <td className="py-2 pr-3">{r.tds_ppm ?? '—'}</td>
                                        <td className="py-2 pr-3">{r.water_temp_c ?? '—'}</td>
                                        <td className="py-2 pr-3">{r.air_temp_c ?? '—'}</td>
                                        <td className="py-2 pr-3">{r.humidity_pct ?? '—'}</td>
                                        <td className="py-2 pr-3">{r.light_lux ?? '—'}</td>
                                        <td className="py-2 text-[11px] text-[#5c7335] font-semibold">{r.time_quality}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {tab === 'models' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {models.map((m) => (
                        <div key={m.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="font-mono text-[11px] font-bold text-[#5c7335]">{m.model_code} • v{m.version}</div>
                                    <h3 className="text-base font-extrabold text-[#1a2417] mt-0.5">{m.name}</h3>
                                    <div className="text-xs text-[#6a7765]">{m.algorithm}</div>
                                </div>
                                <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#f4f7ef] text-[#3d4d23] border border-[#d6e2c5]">
                                    {m.deployment_status}
                                </span>
                            </div>
                            <div className="bg-[#fbfcf9] border border-[#eaf0e3] rounded-xl p-3 text-xs font-mono">
                                Metrics: {JSON.stringify(m.metrics)}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#f1f5ec]">
                                {['active', 'staging', 'rolled_back', 'archived'].map((st) => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => changeModelStatus(m.model_code, st)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                            m.deployment_status === st
                                                ? 'bg-[#5c7335] text-white'
                                                : 'bg-[#f4f7ef] text-[#4c602b]'
                                        }`}
                                    >
                                        {st}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {tab === 'users' && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                <tr>
                                    <th className="py-2 pr-3">Nama</th>
                                    <th className="py-2 pr-3">Email</th>
                                    <th className="py-2 pr-3">Role</th>
                                    <th className="py-2 pr-3">Status</th>
                                    <th className="py-2 pr-3">Login Terakhir</th>
                                    <th className="py-2 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#f1f5ec]">
                                {users.map((u) => (
                                    <tr key={u.id}>
                                        <td className="py-2.5 pr-3 font-bold text-[#1a2417]">{u.name}</td>
                                        <td className="py-2.5 pr-3 text-[#596654]">{u.email}</td>
                                        <td className="py-2.5 pr-3 uppercase font-bold text-[#5c7335]">{u.role}</td>
                                        <td className="py-2.5 pr-3 uppercase text-[10px] font-bold">{u.status}</td>
                                        <td className="py-2.5 pr-3 text-[#6a7765]">{formatTime(u.last_login_at)}</td>
                                        <td className="py-2.5 text-right">
                                            <button
                                                type="button"
                                                onClick={() => toggleUserStatus(u)}
                                                className="px-3 py-1 rounded-lg border border-[#dce4d3] text-[11px] font-bold text-[#3d4d23] hover:border-[#5c7335]"
                                            >
                                                {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {tab === 'audit' && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="space-y-2">
                        {auditLogs.map((a) => (
                            <div key={a.id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                <div>
                                    <span className="font-mono font-bold text-[#5c7335]">{a.action}</span>
                                    <span className="text-[#6a7765]"> • {a.target_type} ({a.target_id}) • oleh </span>
                                    <span className="font-semibold text-[#1a2417]">{a.actor_label}</span>
                                </div>
                                <div className="text-[11px] text-[#7a8775]">{formatTime(a.created_at, true)}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

