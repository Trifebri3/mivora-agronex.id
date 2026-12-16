import React, { useEffect, useState } from 'react';
import {
    AlertTriangle,
    ArrowUpRight,
    Cpu,
    Database,
    Link2Off,
    Scale,
    Sprout,
    Users,
    Wifi,
    WifiOff,
} from 'lucide-react';
import { apiRequest, formatRelativeTime, formatTime } from '../../lib/api';

function StatCard({ label, value, sub, icon: Icon, accent = false, warn = false }) {
    return (
        <div className={`rounded-2xl border p-4 shadow-xs ${accent ? 'bg-[#5c7335] text-white border-[#5c7335]' : 'bg-white border-[#e6ece0]'}`}>
            <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold ${accent ? 'text-white/85' : 'text-[#6a7765]'}`}>{label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    accent ? 'bg-white/15 text-white' : warn ? 'bg-amber-50 text-amber-600' : 'bg-[#f4f7ef] text-[#5c7335]'
                }`}>
                    <Icon className="w-4 h-4" />
                </div>
            </div>
            <div className={`text-2xl font-extrabold tabular-nums ${accent ? 'text-white' : 'text-[#1a2417]'}`}>
                {value}
            </div>
            {sub && <div className={`text-[11px] mt-1 ${accent ? 'text-white/80' : 'text-[#7a8775]'}`}>{sub}</div>}
        </div>
    );
}

export default function SuperAdminDashboardPage({ refreshSignal, onNavigate }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        apiRequest('/super-admin/overview')
            .then(setData)
            .finally(() => setLoading(false));
    }, [refreshSignal]);

    if (loading || !data) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-12 text-center text-xs text-[#6a7765]">
                Memuat ringkasan platform Super Admin...
            </div>
        );
    }

    const c = data.summary_cards || {};
    const devices = data.device_overview?.devices || [];
    const unassigned = data.device_overview?.unassigned_devices || [];
    const userDist = data.user_overview?.device_distribution || [];
    const dataOv = data.data_overview || {};

    return (
        <div className="space-y-6">
            {/* 8 Summary Cards (Section 6.1) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <StatCard label="Total Users" value={c.total_users ?? 0} sub={`${data.user_overview?.active ?? 0} aktif • ${data.user_overview?.inactive ?? 0} nonaktif`} icon={Users} accent />
                <StatCard label="Registered Devices" value={c.total_registered_devices ?? 0} sub="Semua produk AGRONEX" icon={Cpu} />
                <StatCard label="Active / Online" value={c.active_devices ?? 0} sub="Heartbeat < 90 detik" icon={Wifi} />
                <StatCard label="Offline Devices" value={c.offline_devices ?? 0} sub={`${c.degraded_devices ?? 0} degraded`} icon={WifiOff} />
                <StatCard label="Tanpa Pemilik" value={c.devices_without_owner ?? 0} sub="Siap di-assign ke User" icon={Link2Off} warn={(c.devices_without_owner ?? 0) > 0} />
                <StatCard label="Cultivation Cycles" value={c.total_cultivation_cycles ?? 0} sub={`${dataOv.active_cultivations ?? 0} siklus aktif`} icon={Sprout} />
                <StatCard label="Harvest Records" value={c.total_harvest_records ?? 0} sub="Data panen terukur" icon={Scale} />
                <StatCard label="Telemetry Records" value={c.total_telemetry_records ?? 0} sub={`${dataOv.invalid_telemetry ?? 0} catatan invalid`} icon={Database} />
            </div>

            {/* Unassigned Device Alert */}
            {unassigned.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                            <div className="font-bold">Terdapat {unassigned.length} perangkat belum memiliki pemilik (Unassigned)</div>
                            <div className="text-amber-800/90 mt-0.5">
                                {unassigned.map((d) => d.device_id).join(', ')} — Hubungkan ke akun User pada halaman Device & Assignment.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onNavigate('sa-devices')}
                        className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
                    >
                        Kelola Assignment
                    </button>
                </div>
            )}

            {/* Section 6.2 Device Overview */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex items-center justify-between mb-3.5">
                    <div>
                        <h3 className="text-sm font-bold text-[#1a2417]">Device Overview (Multi-Device Registry)</h3>
                        <p className="text-xs text-[#6a7765]">Status koneksi, kepemilikan 1-to-N, firmware, dan heartbeat terakhir</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onNavigate('sa-devices')}
                        className="text-xs font-bold text-[#5c7335] hover:underline inline-flex items-center gap-1"
                    >
                        Kelola Perangkat <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">Device ID</th>
                                <th className="py-2 pr-3">Pemilik (Assigned User)</th>
                                <th className="py-2 pr-3">Koneksi</th>
                                <th className="py-2 pr-3">Device Status</th>
                                <th className="py-2 pr-3">Firmware</th>
                                <th className="py-2">Last Heartbeat</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {devices.map((d) => (
                                <tr key={d.id}>
                                    <td className="py-2.5 pr-3">
                                        <div className="font-mono font-bold text-[#3d4d23]">{d.device_id}</div>
                                        <div className="text-[11px] text-[#7a8775]">{d.name}</div>
                                    </td>
                                    <td className="py-2.5 pr-3">
                                        {d.owner_user ? (
                                            <div>
                                                <div className="font-semibold text-[#1a2417]">{d.owner_user.name}</div>
                                                <div className="text-[11px] text-[#7a8775]">{d.owner_user.email}</div>
                                            </div>
                                        ) : (
                                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                                Belum Di-assign
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-2.5 pr-3">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                            d.computed_status === 'online'
                                                ? 'bg-[#edf5e1] text-[#3d4d23]'
                                                : d.computed_status === 'degraded'
                                                ? 'bg-amber-50 text-amber-800'
                                                : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {d.computed_status}
                                        </span>
                                    </td>
                                    <td className="py-2.5 pr-3 uppercase text-[10px] font-bold text-[#42503e]">{d.device_status}</td>
                                    <td className="py-2.5 pr-3 font-mono text-[11px]">v{d.firmware_version}</td>
                                    <td className="py-2.5 text-[#6a7765]">{formatRelativeTime(d.last_seen_at)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Section 6.3 User Overview & 6.4 Data Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="flex items-center justify-between mb-3.5">
                        <h3 className="text-sm font-bold text-[#1a2417]">Distribusi Perangkat per User</h3>
                        <button
                            type="button"
                            onClick={() => onNavigate('sa-users')}
                            className="text-xs font-bold text-[#5c7335] hover:underline"
                        >
                            Kelola User
                        </button>
                    </div>
                    <div className="space-y-2.5">
                        {userDist.map((u) => (
                            <div key={u.user_id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                    <div className="font-bold text-[#1a2417] truncate">{u.name}</div>
                                    <div className="text-[11px] text-[#7a8775] truncate">{u.email}</div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="px-2.5 py-1 rounded-lg bg-[#f4f7ef] text-[#3d4d23] font-bold">
                                        {u.devices_count} Perangkat
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                        u.status === 'active' ? 'bg-[#edf5e1] text-[#3d4d23]' : 'bg-rose-50 text-rose-700'
                                    }`}>
                                        {u.status}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="lg:col-span-6 bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="flex items-center justify-between mb-3.5">
                        <h3 className="text-sm font-bold text-[#1a2417]">Data Overview (Telemetry Terbaru)</h3>
                        <button
                            type="button"
                            onClick={() => onNavigate('sa-data')}
                            className="text-xs font-bold text-[#5c7335] hover:underline"
                        >
                            Data Explorer TA
                        </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mb-3 text-xs">
                        <div className="p-2.5 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                            <div className="text-[10px] text-[#7a8775]">Total Masuk</div>
                            <div className="font-extrabold text-[#1a2417] tabular-nums">{dataOv.total_telemetry ?? 0}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                            <div className="text-[10px] text-[#7a8775]">Invalid / Missing</div>
                            <div className="font-extrabold text-amber-700 tabular-nums">{dataOv.invalid_telemetry ?? 0}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                            <div className="text-[10px] text-[#7a8775]">File Proyek Privat</div>
                            <div className="font-extrabold text-[#5c7335] tabular-nums">{dataOv.total_project_files ?? 0}</div>
                        </div>
                    </div>
                    <div className="space-y-1.5 text-xs">
                        {(dataOv.latest_readings || []).slice(0, 5).map((r) => (
                            <div key={r.id} className="px-3 py-2 rounded-lg bg-[#fbfcf9] border border-[#eef2ea] flex items-center justify-between tabular-nums">
                                <span className="font-mono font-bold text-[#3d4d23]">{r.device?.unit_code}</span>
                                <span className="text-[#42503e]">
                                    pH <strong>{r.ph ?? '—'}</strong> • TDS <strong>{r.tds_ppm ?? '—'}</strong> • {r.air_temp_c ?? '—'}°C
                                </span>
                                <span className="text-[10px] text-[#7a8775]">{formatTime(r.received_at)}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

