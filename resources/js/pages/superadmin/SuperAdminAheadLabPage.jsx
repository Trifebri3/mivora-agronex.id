import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity,
    BarChart3,
    CheckCircle2,
    Cpu,
    Database,
    Download,
    FlaskConical,
    Gauge,
    Layers,
    Power,
    RotateCcw,
    ShieldCheck,
    Sliders,
    Zap,
} from 'lucide-react';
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

const FLAG_LIST = [
    { key: 'ahead_enabled', label: 'AHEAD Master Layer', desc: 'Aktifkan seluruh lapisan optimasi HTTP AHEAD (non-destruktif).' },
    { key: 'shadow_mode', label: 'Shadow Mode (Observasi)', desc: 'Jalankan logging & skor APADES tanpa mengubah perilaku jalur operasional.' },
    { key: 'priority_queue_enabled', label: 'Priority Queue (P0–P4)', desc: 'P0 Emergency & P1 Command selalu diproses lebih dulu tanpa antre.' },
    { key: 'delta_encoding_enabled', label: 'Delta Encoding (Resync-Safe)', desc: 'Kirim hanya parameter yang berubah dengan full snapshot berkala.' },
    { key: 'adaptive_batching_enabled', label: 'Adaptive Batching (P3)', desc: 'Gabungkan telemetry rutin P3 dalam 1 request HTTP (bukan P0/P1).' },
    { key: 'event_coalescing_enabled', label: 'Event Coalescing', desc: 'Rangkum pembaruan redundan latest-state tanpa menghapus alarm/perintah.' },
    { key: 'keep_alive_enabled', label: 'HTTP Keep-Alive Reuse', desc: 'Gunakan ulang koneksi TCP/TLS untuk memangkas overhead handshake.' },
    { key: 'sse_enabled', label: 'Server-Sent Events (SSE)', desc: 'Alirkan pembaruan real-time server ke dashboard via /stream.' },
];

export default function SuperAdminAheadLabPage({ refreshSignal }) {
    const [tab, setTab] = useState('comparison'); // comparison | flags | registry | experiments
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);

    const [status, setStatus] = useState(null);
    const [config, setConfig] = useState(null);
    const [perf, setPerf] = useState(null);
    const [scenario, setScenario] = useState('Scenario_A_Normal');

    const [draftConfig, setDraftConfig] = useState(null);

    const showNotice = (msg, type = 'success') => {
        setNotice({ msg, type });
        setTimeout(() => setNotice(null), 5000);
    };

    const loadAll = async () => {
        setLoading(true);
        try {
            const [st, cfg, pf] = await Promise.all([
                apiRequest('/ahead/status'),
                apiRequest('/ahead/config'),
                apiRequest('/research/performance'),
            ]);
            setStatus(st);
            setConfig(cfg.config);
            setDraftConfig({
                ahead_enabled: !!cfg.config?.ahead_enabled,
                shadow_mode: !!cfg.config?.shadow_mode,
                priority_queue_enabled: !!cfg.config?.priority_queue_enabled,
                delta_encoding_enabled: !!cfg.config?.delta_encoding_enabled,
                adaptive_batching_enabled: !!cfg.config?.adaptive_batching_enabled,
                event_coalescing_enabled: !!cfg.config?.event_coalescing_enabled,
                keep_alive_enabled: !!cfg.config?.keep_alive_enabled,
                sse_enabled: !!cfg.config?.sse_enabled,
                active_algorithm_version: cfg.config?.active_algorithm_version || 'APADES-1.0',
                apades_weights: cfg.config?.apades_weights || {
                    w1: 0.45,
                    w2: 0.2,
                    w3: 0.2,
                    w4: 0.15,
                    max_batch_size: 5,
                    max_batch_wait_ms: 4000,
                    full_snapshot_every: 10,
                },
            });
            setPerf(pf);
        } catch (err) {
            showNotice(err.message || 'Gagal memuat data AGRONEX AHEAD Research Lab.', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, [refreshSignal]);

    const scenarios = useMemo(() => {
        const set = new Set((perf?.runs || []).map((r) => r.network_profile));
        return Array.from(set);
    }, [perf]);

    useEffect(() => {
        if (scenarios.length > 0 && scenario !== 'ALL' && !scenarios.includes(scenario)) {
            setScenario(scenarios[0]);
        }
    }, [scenarios, scenario]);

    const filteredRuns = useMemo(() => {
        const list = perf?.runs || [];
        if (scenario === 'ALL') return list;
        return list.filter((r) => r.network_profile === scenario);
    }, [perf, scenario]);

    const chartData = useMemo(
        () =>
            filteredRuns.map((r) => ({
                name: scenario === 'ALL' ? `${r.group_code} (${r.network_profile.replace('Scenario_', '')})` : r.group_code,
                algo: r.algorithm_version,
                avg_ms: Number(r.average_latency_ms || 0),
                p50_ms: Number(r.p50_latency_ms || 0),
                p95_ms: Number(r.p95_latency_ms || 0),
                p99_ms: Number(r.p99_latency_ms || 0),
                p0_p1_ms: Number(r.p0_p1_latency_ms || 0),
                payload_bytes: Number(r.average_payload_bytes || 0),
                reduction_pct: Number(r.payload_reduction_percent || 0),
                throughput: Number(r.throughput_msg_per_sec || 0),
                delivery_pct: Number((Number(r.delivery_ratio || 0) * 100).toFixed(2)),
            })),
        [filteredRuns, scenario]
    );

    const handleToggleMaster = async (enable) => {
        setBusy(true);
        try {
            const res = await apiRequest(enable ? '/ahead/enable' : '/ahead/disable', { method: 'POST' });
            showNotice(res.message);
            await loadAll();
        } catch (err) {
            showNotice(err.message || 'Gagal mengubah status AHEAD.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleSaveConfig = async (e) => {
        e.preventDefault();
        if (!draftConfig) return;
        setBusy(true);
        try {
            const res = await apiRequest('/ahead/config', { method: 'POST', body: draftConfig });
            showNotice(res.message || 'Konfigurasi AHEAD disimpan.');
            await loadAll();
        } catch (err) {
            showNotice(err.message || 'Gagal menyimpan konfigurasi AHEAD.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleExport = async (format) => {
        try {
            await downloadCsv(`/research/export?format=${format}`, `agronex-ahead-research-dataset.${format}`);
            showNotice(`Dataset AHEAD (${format.toUpperCase()}) berhasil diunduh & dicatat di audit log.`);
        } catch (err) {
            showNotice(err.message || 'Gagal mengunduh dataset.', 'error');
        }
    };

    if (loading && !perf) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-sm font-semibold text-[#596654]">
                Memuat AGRONEX AHEAD & APADES Performance Research Lab...
            </div>
        );
    }

    const ov = perf?.overview || {};
    const latencyGainPct =
        ov.baseline_avg_latency_ms && ov.apades_avg_latency_ms
            ? (((ov.baseline_avg_latency_ms - ov.apades_avg_latency_ms) / ov.baseline_avg_latency_ms) * 100).toFixed(1)
            : null;

    return (
        <div className="space-y-5">
            {notice && (
                <div
                    className={`px-4 py-3 rounded-xl text-xs font-bold border ${
                        notice.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-[#edf5e1] border-[#c8dca9] text-[#2f3d19]'
                    }`}
                >
                    {notice.msg}
                </div>
            )}

            {/* Header Hero Banner */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#edf5e1] text-[#3d4d23] border border-[#c8dca9] text-[11px] font-extrabold">
                            <Zap className="w-3.5 h-3.5 text-[#5c7335]" /> AGRONEX AHEAD + APADES
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                status?.ahead_enabled
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                            {status?.ahead_enabled ? 'AHEAD AKTIF' : 'MODE BASELINE (ROLLBACK)'} • v{status?.config_version || 1}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f4f7ef] text-[#42503e] text-[11px] font-bold">
                            Algoritma: {status?.active_algorithm_version || 'APADES-1.0'}
                        </span>
                    </div>
                    <h2 className="text-lg font-extrabold text-[#1a2417]">
                        Adaptive HTTP Event Acceleration & Performance Research Lab
                    </h2>
                    <p className="text-xs text-[#596654] max-w-3xl">
                        Lapisan optimasi komunikasi HTTP modular non-destruktif untuk AGRONEX MIVORA (Mega 2560 + ESP8266).{' '}
                        <span className="font-bold text-[#3d4d23]">
                            Safety Invariant: Arduino Mega 2560 tetap menjadi otoritas akhir keselamatan perangkat fisik.
                        </span>
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {status?.ahead_enabled ? (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleMaster(false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                        >
                            <RotateCcw className="w-3.5 h-3.5" /> Rollback ke HTTP Existing
                        </button>
                    ) : (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleMaster(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#5c7335] text-white hover:bg-[#4b5f2b]"
                        >
                            <Power className="w-3.5 h-3.5" /> Aktifkan AHEAD Layer
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => handleExport('csv')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[#dce4d3] bg-white text-[#3d4d23] hover:bg-[#f4f7ef]"
                    >
                        <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                    <div className="text-[11px] font-bold uppercase text-[#6a7765] flex items-center gap-1.5">
                        <Gauge className="w-3.5 h-3.5 text-[#5c7335]" /> Avg Latency (G0 → APADES)
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-xl font-extrabold text-[#1a2417]">
                            {ov.apades_avg_latency_ms != null ? `${Number(ov.apades_avg_latency_ms).toFixed(1)} ms` : '—'}
                        </span>
                        {latencyGainPct !== null && (
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                                -{latencyGainPct}%
                            </span>
                        )}
                    </div>
                    <div className="mt-1 text-[11px] text-[#6a7765]">
                        Baseline G0: {ov.baseline_avg_latency_ms != null ? `${Number(ov.baseline_avg_latency_ms).toFixed(1)} ms` : 'Belum diukur'}
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                    <div className="text-[11px] font-bold uppercase text-[#6a7765] flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[#5c7335]" /> Tail & P0/P1 Command
                    </div>
                    <div className="mt-2 text-xl font-extrabold text-[#1a2417]">
                        {ov.apades_p0_p1_latency_ms != null ? `${Number(ov.apades_p0_p1_latency_ms).toFixed(1)} ms` : '—'}
                    </div>
                    <div className="mt-1 text-[11px] text-[#6a7765]">
                        P95: {ov.apades_p95_latency_ms != null ? `${Number(ov.apades_p95_latency_ms).toFixed(1)} ms` : '—'} • P99:{' '}
                        {ov.apades_p99_latency_ms != null ? `${Number(ov.apades_p99_latency_ms).toFixed(1)} ms` : '—'}
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                    <div className="text-[11px] font-bold uppercase text-[#6a7765] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#5c7335]" /> Reduksi Payload (Delta)
                    </div>
                    <div className="mt-2 text-xl font-extrabold text-[#5c7335]">
                        {ov.apades_payload_reduction_pct != null ? `${Number(ov.apades_payload_reduction_pct).toFixed(1)}%` : '—'}
                    </div>
                    <div className="mt-1 text-[11px] text-[#6a7765]">
                        Delivery Ratio: {ov.apades_delivery_ratio != null ? `${(Number(ov.apades_delivery_ratio) * 100).toFixed(2)}%` : '—'}
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                    <div className="text-[11px] font-bold uppercase text-[#6a7765] flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-[#5c7335]" /> Total Data Eksperimen
                    </div>
                    <div className="mt-2 text-xl font-extrabold text-[#1a2417]">
                        {(ov.total_messages_measured || 0).toLocaleString('id-ID')} msg
                    </div>
                    <div className="mt-1 text-[11px] text-[#6a7765]">
                        {ov.total_experiments || 0} Eksperimen • {ov.total_runs || 0} Run ({status?.algorithms_registered || 0} Algoritma)
                    </div>
                </div>
            </div>

            {/* Tab Switcher */}
            <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-[#e6ece0]">
                {[
                    { id: 'comparison', label: 'Perbandingan G0–G6 & Grafik', icon: BarChart3 },
                    { id: 'flags', label: 'Feature Flags & Bobot APADES', icon: Sliders },
                    { id: 'registry', label: 'Algorithm Registry', icon: Cpu },
                    { id: 'experiments', label: 'Eksperimen & Ekspor Dataset', icon: FlaskConical },
                ].map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                                active ? 'bg-[#5c7335] text-white shadow-xs' : 'text-[#42503e] hover:bg-[#f4f7ef]'
                            }`}
                        >
                            <Icon className="w-3.5 h-3.5" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: COMPARISON CHARTS & METRICS TABLE */}
            {tab === 'comparison' && (
                <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs font-bold text-[#1a2417]">Filter Skenario Pengujian:</div>
                        <div className="flex flex-wrap gap-1.5">
                            {scenarios.map((sc) => (
                                <button
                                    key={sc}
                                    type="button"
                                    onClick={() => setScenario(sc)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                                        scenario === sc
                                            ? 'bg-[#5c7335] text-white border-[#5c7335]'
                                            : 'bg-[#fbfcf9] text-[#42503e] border-[#dce4d3] hover:bg-[#f4f7ef]'
                                    }`}
                                >
                                    {sc.replaceAll('_', ' ')}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => setScenario('ALL')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                                    scenario === 'ALL'
                                        ? 'bg-[#293419] text-white border-[#293419]'
                                        : 'bg-[#fbfcf9] text-[#42503e] border-[#dce4d3] hover:bg-[#f4f7ef]'
                                }`}
                            >
                                Semua Skenario
                            </button>
                        </div>
                    </div>

                    {chartData.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                            Belum ada data benchmark eksperimen yang tersimpan. Jalankan pipeline benchmark AHEAD untuk mengisi tabel riset.
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <h3 className="text-xs font-extrabold text-[#1a2417] mb-3">
                                        Latensi End-to-End per Grup (Avg, P95, P99 ms) — Lebih Rendah Lebih Baik
                                    </h3>
                                    <div className="h-64">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} unit="ms" />
                                                <Tooltip />
                                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                                <Bar dataKey="avg_ms" name="Avg (ms)" fill="#5c7335" radius={[4, 4, 0, 0]} />
                                                <Bar dataKey="p95_ms" name="P95 (ms)" fill="#8ea85e" radius={[4, 4, 0, 0]} />
                                                <Bar dataKey="p99_ms" name="P99 (ms)" fill="#293419" radius={[4, 4, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>

                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <h3 className="text-xs font-extrabold text-[#1a2417] mb-3">
                                        Rata-rata Ukuran Payload (Bytes) & Reduksi (%)
                                    </h3>
                                    <div className="h-64">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip />
                                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                                <Bar dataKey="payload_bytes" name="Payload (Bytes)" fill="#5c7335" radius={[4, 4, 0, 0]} />
                                                <Bar dataKey="reduction_pct" name="Reduksi (%)" fill="#2f855a" radius={[4, 4, 0, 0]} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            </div>

                            {/* Quantitative Table */}
                            <div className="bg-white rounded-2xl border border-[#e6ece0] overflow-hidden">
                                <div className="px-4 py-3 border-b border-[#eef2ea] flex items-center justify-between">
                                    <h3 className="text-xs font-extrabold text-[#1a2417]">
                                        Tabel Evaluasi Kuantitatif ({filteredRuns.length} Run Terukur)
                                    </h3>
                                    <span className="text-[11px] text-[#6a7765]">Sumber: ahead_performance_summaries</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-[#f8faf6] text-[#42503e] font-bold border-b border-[#e6ece0]">
                                            <tr>
                                                <th className="px-3 py-2.5">Grup</th>
                                                <th className="px-3 py-2.5">Algoritma</th>
                                                <th className="px-3 py-2.5">Skenario</th>
                                                <th className="px-3 py-2.5 text-right">Avg (ms)</th>
                                                <th className="px-3 py-2.5 text-right">P50</th>
                                                <th className="px-3 py-2.5 text-right">P95</th>
                                                <th className="px-3 py-2.5 text-right">P99</th>
                                                <th className="px-3 py-2.5 text-right">P0/P1 (ms)</th>
                                                <th className="px-3 py-2.5 text-right">Payload (B)</th>
                                                <th className="px-3 py-2.5 text-right">Reduksi</th>
                                                <th className="px-3 py-2.5 text-right">Throughput</th>
                                                <th className="px-3 py-2.5 text-right">Delivery</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#eef2ea]">
                                            {filteredRuns.map((r) => (
                                                <tr
                                                    key={r.run_code}
                                                    className={r.group_code === 'G6' ? 'bg-[#f4f8ec] font-semibold' : 'hover:bg-[#fbfcf9]'}
                                                >
                                                    <td className="px-3 py-2 font-extrabold text-[#293419]">{r.group_code}</td>
                                                    <td className="px-3 py-2">{r.algorithm_version}</td>
                                                    <td className="px-3 py-2 text-[#596654]">{r.network_profile.replaceAll('_', ' ')}</td>
                                                    <td className="px-3 py-2 text-right font-mono">{Number(r.average_latency_ms).toFixed(2)}</td>
                                                    <td className="px-3 py-2 text-right font-mono">{Number(r.p50_latency_ms).toFixed(2)}</td>
                                                    <td className="px-3 py-2 text-right font-mono">{Number(r.p95_latency_ms).toFixed(2)}</td>
                                                    <td className="px-3 py-2 text-right font-mono">{Number(r.p99_latency_ms).toFixed(2)}</td>
                                                    <td className="px-3 py-2 text-right font-mono text-[#5c7335]">
                                                        {r.p0_p1_latency_ms != null ? Number(r.p0_p1_latency_ms).toFixed(2) : '—'}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono">{Number(r.average_payload_bytes).toFixed(0)}</td>
                                                    <td className="px-3 py-2 text-right font-mono text-emerald-700">
                                                        {Number(r.payload_reduction_percent).toFixed(1)}%
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono">
                                                        {Number(r.throughput_msg_per_sec).toFixed(1)}/s
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono">
                                                        {(Number(r.delivery_ratio) * 100).toFixed(1)}%
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* TAB 2: FEATURE FLAGS & APADES WEIGHTS */}
            {tab === 'flags' && draftConfig && (
                <form onSubmit={handleSaveConfig} className="space-y-4">
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-extrabold text-[#1a2417]">AHEAD Feature Flags & Non-Disruptive Controls</h3>
                                <p className="text-xs text-[#6a7765]">
                                    Setiap fitur dapat diaktifkan/dinonaktifkan secara terpisah untuk eksperimen ablasi atau rollback cepat.
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5c7335] bg-[#edf5e1] px-2.5 py-1 rounded-full">
                                <ShieldCheck className="w-3.5 h-3.5" /> Safe Rollback Ready
                            </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {FLAG_LIST.map((f) => (
                                <label
                                    key={f.key}
                                    className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-[#e6ece0] bg-[#fbfcf9] cursor-pointer hover:border-[#c8dca9]"
                                >
                                    <div>
                                        <div className="text-xs font-extrabold text-[#1a2417]">{f.label}</div>
                                        <div className="text-[11px] text-[#6a7765] mt-0.5">{f.desc}</div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={!!draftConfig[f.key]}
                                        onChange={(e) => setDraftConfig({ ...draftConfig, [f.key]: e.target.checked })}
                                        className="mt-1 h-4 w-4 accent-[#5c7335]"
                                    />
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                        <div>
                            <h3 className="text-sm font-extrabold text-[#1a2417]">Parameter Bobot Algoritma APADES</h3>
                            <p className="text-xs text-[#6a7765]">
                                Rumus penjadwalan: Score = w1·Priority + w2·Age + w3·QueuePressure + w4·Freshness (P0 & P1 selalu bypass batch).
                            </p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {['w1', 'w2', 'w3', 'w4'].map((w) => (
                                <div key={w}>
                                    <label className="block text-[11px] font-bold text-[#42503e] mb-1 uppercase">{w}</label>
                                    <input
                                        type="number"
                                        step="0.05"
                                        min="0"
                                        max="1"
                                        value={draftConfig.apades_weights?.[w] ?? 0}
                                        onChange={(e) =>
                                            setDraftConfig({
                                                ...draftConfig,
                                                apades_weights: { ...draftConfig.apades_weights, [w]: Number(e.target.value) },
                                            })
                                        }
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold text-[#42503e] mb-1">Max Batch Size (P3)</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={draftConfig.apades_weights?.max_batch_size ?? 5}
                                    onChange={(e) =>
                                        setDraftConfig({
                                            ...draftConfig,
                                            apades_weights: { ...draftConfig.apades_weights, max_batch_size: Number(e.target.value) },
                                        })
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-[#42503e] mb-1">Max Batch Wait (ms)</label>
                                <input
                                    type="number"
                                    min="500"
                                    max="30000"
                                    step="500"
                                    value={draftConfig.apades_weights?.max_batch_wait_ms ?? 4000}
                                    onChange={(e) =>
                                        setDraftConfig({
                                            ...draftConfig,
                                            apades_weights: { ...draftConfig.apades_weights, max_batch_wait_ms: Number(e.target.value) },
                                        })
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-[#42503e] mb-1">Full Snapshot Setiap (N Frame)</label>
                                <input
                                    type="number"
                                    min="2"
                                    max="50"
                                    value={draftConfig.apades_weights?.full_snapshot_every ?? 10}
                                    onChange={(e) =>
                                        setDraftConfig({
                                            ...draftConfig,
                                            apades_weights: { ...draftConfig.apades_weights, full_snapshot_every: Number(e.target.value) },
                                        })
                                    }
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={busy}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5c7335] text-white text-xs font-bold hover:bg-[#4a5e2a]"
                            >
                                <CheckCircle2 className="w-4 h-4" /> Simpan Konfigurasi AHEAD
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {/* TAB 3: ALGORITHM REGISTRY */}
            {tab === 'registry' && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#eef2ea]">
                        <h3 className="text-xs font-extrabold text-[#1a2417]">Algorithm Registry (G0 Baseline → G6 APADES 1.0)</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-[#f8faf6] text-[#42503e] font-bold border-b border-[#e6ece0]">
                                <tr>
                                    <th className="px-4 py-2.5">Kode</th>
                                    <th className="px-4 py-2.5">Nama Algoritma</th>
                                    <th className="px-4 py-2.5">Versi</th>
                                    <th className="px-4 py-2.5">Kategori</th>
                                    <th className="px-4 py-2.5">Deskripsi</th>
                                    <th className="px-4 py-2.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#eef2ea]">
                                {(perf?.algorithms || []).map((a) => (
                                    <tr key={a.id} className="hover:bg-[#fbfcf9]">
                                        <td className="px-4 py-2.5 font-extrabold text-[#5c7335]">{a.algorithm_code}</td>
                                        <td className="px-4 py-2.5 font-bold text-[#1a2417]">{a.algorithm_name}</td>
                                        <td className="px-4 py-2.5 font-mono">{a.algorithm_version}</td>
                                        <td className="px-4 py-2.5">{a.algorithm_type}</td>
                                        <td className="px-4 py-2.5 text-[#596654] max-w-md">{a.description}</td>
                                        <td className="px-4 py-2.5">
                                            <span className="px-2 py-0.5 rounded-full bg-[#edf5e1] text-[#3d4d23] text-[10px] font-bold uppercase">
                                                {a.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 4: EXPERIMENTS & EXPORT */}
            {tab === 'experiments' && (
                <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h3 className="text-sm font-extrabold text-[#1a2417]">Ekspor Dataset Riset Tervalidasi</h3>
                            <p className="text-xs text-[#6a7765]">
                                Seluruh ekspor dicatat ke audit log sistem untuk ketertelusuran publikasi ilmiah.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => handleExport('csv')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold hover:bg-[#4a5e2a]"
                            >
                                <Download className="w-3.5 h-3.5" /> Unduh Dataset CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => handleExport('json')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#dce4d3] bg-white text-[#3d4d23] text-xs font-bold hover:bg-[#f4f7ef]"
                            >
                                <Download className="w-3.5 h-3.5" /> Unduh Dataset JSON
                            </button>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-[#e6ece0] overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#eef2ea]">
                            <h3 className="text-xs font-extrabold text-[#1a2417]">Daftar Eksperimen AHEAD</h3>
                        </div>
                        <div className="divide-y divide-[#eef2ea]">
                            {(perf?.experiments || []).map((exp) => (
                                <div key={exp.id} className="p-4 space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-extrabold text-[#5c7335]">{exp.experiment_code}</span>
                                            <span className="text-sm font-bold text-[#1a2417]">{exp.experiment_name}</span>
                                        </div>
                                        <span className="px-2.5 py-0.5 rounded-full bg-[#edf5e1] text-[#3d4d23] text-[10px] font-bold uppercase">
                                            {exp.status}
                                        </span>
                                    </div>
                                    <p className="text-xs text-[#596654]">{exp.research_objective}</p>
                                    {exp.hypothesis && (
                                        <p className="text-[11px] text-[#6a7765] italic">Hipotesis: {exp.hypothesis}</p>
                                    )}
                                    <div className="text-[11px] text-[#7a8775]">
                                        Baseline: {exp.baseline_type} • Dimulai: {formatTime(exp.start_at)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
