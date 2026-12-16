import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, KeyRound, Webhook } from 'lucide-react';
import { apiRequest, formatRelativeTime, formatTime } from '../../lib/api';

export default function SuperAdminApiPage({ refreshSignal }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [logTab, setLogTab] = useState('recent');
    const [rotated, setRotated] = useState(null);

    const load = () => {
        setLoading(true);
        apiRequest('/super-admin/api-integration')
            .then(setData)
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
    }, [refreshSignal]);

    const rotateToken = async (deviceId) => {
        if (!window.confirm(`Rotasi token ${deviceId}? Perangkat lama harus diperbarui dengan token baru.`)) return;
        const res = await apiRequest(`/devices/${deviceId}/rotate-token`, { method: 'POST' });
        setRotated(res);
        load();
    };

    if (loading || !data) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                Memuat konfigurasi & monitoring API...
            </div>
        );
    }

    const cfg = data.config || {};
    const logs = logTab === 'errors' ? data.error_logs || [] : data.recent_logs || [];

    return (
        <div className="space-y-6">
            {/* API Global Config Summary */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                            <Webhook className="w-4 h-4" /> API Integration Management
                        </div>
                        <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                            Konfigurasi Komunikasi IoT & Kontrak Endpoint
                        </h2>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#edf5e1] text-[#3d4d23] text-xs font-bold border border-[#c8dca9] self-start">
                        API {cfg.api_version} • TLS Active
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e3eadc]">
                        <div className="text-[10px] font-bold uppercase text-[#7a8775]">API Base URL</div>
                        <div className="font-mono font-bold text-[#3d4d23] mt-1">{cfg.api_base_url}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e3eadc]">
                        <div className="text-[10px] font-bold uppercase text-[#7a8775]">Autentikasi Perangkat</div>
                        <div className="font-semibold text-[#1a2417] mt-1">{cfg.auth_scheme}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e3eadc]">
                        <div className="text-[10px] font-bold uppercase text-[#7a8775]">Request / Error Tercatat</div>
                        <div className="font-extrabold text-[#1a2417] mt-1 tabular-nums">
                            {data.stats?.total_requests_logged ?? 0} total •{' '}
                            <span className="text-rose-600">{data.stats?.error_requests_logged ?? 0} error</span>
                        </div>
                    </div>
                </div>
            </div>

            {rotated && (
                <div className="bg-[#293419] text-white rounded-2xl p-5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                        <span className="font-extrabold flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 text-[#b7d683]" /> Token Baru — {rotated.device_id}
                        </span>
                        <button type="button" onClick={() => setRotated(null)} className="text-white/75">Tutup</button>
                    </div>
                    <div className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-2 font-mono">
                        <span className="truncate font-bold">{rotated.device_token}</span>
                        <button type="button" onClick={() => navigator.clipboard?.writeText(rotated.device_token)}>
                            <Copy className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Device Tokens & API Connection Status */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <h3 className="text-sm font-bold text-[#1a2417] mb-3">Status Koneksi API & Token Perangkat (Masked)</h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">Device ID</th>
                                <th className="py-2 pr-3">Pemilik</th>
                                <th className="py-2 pr-3">Masked Token</th>
                                <th className="py-2 pr-3">Last API Request</th>
                                <th className="py-2 pr-3">Last Response</th>
                                <th className="py-2 text-right">Keamanan</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {(data.devices || []).map((d) => (
                                <tr key={d.id}>
                                    <td className="py-2.5 pr-3 font-mono font-bold text-[#3d4d23]">{d.device_id}</td>
                                    <td className="py-2.5 pr-3">{d.owner_user?.name || 'Unassigned'}</td>
                                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6a7765]">{d.api_token_hint}</td>
                                    <td className="py-2.5 pr-3 text-[#6a7765]">{formatRelativeTime(d.last_api_request_at || d.last_seen_at)}</td>
                                    <td className="py-2.5 pr-3">
                                        {d.last_api_response_code ? (
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                d.last_api_response_code < 400 ? 'bg-[#edf5e1] text-[#3d4d23]' : 'bg-rose-50 text-rose-700'
                                            }`}>
                                                HTTP {d.last_api_response_code}
                                            </span>
                                        ) : '—'}
                                    </td>
                                    <td className="py-2.5 text-right">
                                        <button
                                            type="button"
                                            onClick={() => rotateToken(d.device_id)}
                                            className="px-3 py-1 rounded-lg border border-[#dce4d3] hover:border-[#5c7335] text-[11px] font-bold text-[#3d4d23]"
                                        >
                                            Rotasi Token
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Endpoint Contract Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <h3 className="text-sm font-bold text-[#1a2417] mb-3">Kontrak Endpoint Terintegrasi</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {(cfg.endpoints || []).map((ep) => (
                        <div key={`${ep.method}-${ep.path}`} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex items-start gap-2.5">
                            <span className="px-2 py-0.5 rounded bg-[#5c7335] text-white font-mono text-[10px] font-bold shrink-0">
                                {ep.method}
                            </span>
                            <div className="min-w-0">
                                <div className="font-mono font-bold text-[#1a2417] break-all">{ep.path}</div>
                                <div className="text-[11px] text-[#6a7765] mt-0.5">{ep.group} • {ep.desc}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* API Request & Error Logs */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-[#1a2417]">Log Komunikasi API Perangkat</h3>
                    <div className="flex bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                        <button
                            type="button"
                            onClick={() => setLogTab('recent')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold ${logTab === 'recent' ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'}`}
                        >
                            Semua Request
                        </button>
                        <button
                            type="button"
                            onClick={() => setLogTab('errors')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold ${logTab === 'errors' ? 'bg-rose-600 text-white' : 'text-[#4c602b]'}`}
                        >
                            Error Logs ({(data.error_logs || []).length})
                        </button>
                    </div>
                </div>
                <div className="space-y-2 text-xs">
                    {logs.map((l) => (
                        <div key={l.id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                {l.status_code < 400 ? (
                                    <CheckCircle2 className="w-4 h-4 text-[#5c7335] shrink-0" />
                                ) : (
                                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                )}
                                <span className="font-mono font-bold text-[#3d4d23]">{l.method}</span>
                                <span className="font-mono truncate text-[#1a2417]">{l.endpoint}</span>
                                {l.error_message && <span className="text-rose-600 font-semibold">— {l.error_message}</span>}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-[#6a7765] shrink-0">
                                <span className="font-bold">HTTP {l.status_code}</span>
                                <span>•</span>
                                <span>{formatTime(l.created_at, true)}</span>
                            </div>
                        </div>
                    ))}
                    {logs.length === 0 && <div className="py-6 text-center text-[#7a8775]">Belum ada log pada kategori ini.</div>}
                </div>
            </div>
        </div>
    );
}

