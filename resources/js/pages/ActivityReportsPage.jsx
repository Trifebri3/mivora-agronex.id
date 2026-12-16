import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, History } from 'lucide-react';
import { apiRequest, downloadCsv, formatTime } from '../lib/api';

export default function ActivityReportsPage({ device }) {
    const [tab, setTab] = useState('reports');
    const [days, setDays] = useState(7);
    const [summary, setSummary] = useState(null);
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!device?.device_id) return;
        let active = true;
        setLoading(true);
        Promise.all([
            apiRequest('/reports/summary', { query: { device_id: device.device_id, days } }),
            apiRequest(`/devices/${device.device_id}/events`, { query: { limit: 80 } }),
        ])
            .then(([rRes, eRes]) => {
                if (active) {
                    setSummary(rRes);
                    setEvents(eRes.events || []);
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [device?.device_id, days]);

    const t = summary?.telemetry_summary || {};

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4" /> Riwayat Aktivitas & Laporan Budidaya
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Ringkasan Operasional — {device?.name}
                    </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                        <button
                            type="button"
                            onClick={() => setTab('reports')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                                tab === 'reports' ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                            }`}
                        >
                            Laporan
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('events')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                                tab === 'events' ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                            }`}
                        >
                            Log Aktivitas
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            downloadCsv(
                                '/reports/export',
                                { device_id: device.device_id, days },
                                `laporan-${device.unit_code}-${days}hari.csv`
                            )
                        }
                        className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                        <Download className="w-3.5 h-3.5" /> Ekspor CSV ({days} Hari)
                    </button>
                </div>
            </div>

            {tab === 'reports' ? (
                <div className="space-y-5">
                    <div className="flex items-center gap-2">
                        {[7, 14, 30].map((d) => (
                            <button
                                key={d}
                                type="button"
                                onClick={() => setDays(d)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                                    days === d
                                        ? 'bg-[#5c7335] text-white border-[#5c7335]'
                                        : 'bg-white text-[#4c602b] border-[#dce4d3]'
                                }`}
                            >
                                {d} Hari Terakhir
                            </button>
                        ))}
                    </div>

                    {loading ? (
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                            Menyusun ringkasan laporan...
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <div className="text-xs text-[#6a7765]">Total Sampel Telemetry</div>
                                    <div className="text-2xl font-extrabold text-[#1a2417] mt-1 tabular-nums">{t.samples || 0}</div>
                                </div>
                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <div className="text-xs text-[#6a7765]">Rata-rata pH</div>
                                    <div className="text-2xl font-extrabold text-[#5c7335] mt-1 tabular-nums">{t.avg_ph ?? '—'}</div>
                                    <div className="text-[11px] text-[#7a8775]">Min {t.min_ph ?? '—'} • Max {t.max_ph ?? '—'}</div>
                                </div>
                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <div className="text-xs text-[#6a7765]">Rata-rata TDS</div>
                                    <div className="text-2xl font-extrabold text-[#1a2417] mt-1 tabular-nums">
                                        {t.avg_tds_ppm ?? '—'} <span className="text-xs font-semibold text-[#5c7335]">ppm</span>
                                    </div>
                                </div>
                                <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                                    <div className="text-xs text-[#6a7765]">Total Panen Tercatat</div>
                                    <div className="text-2xl font-extrabold text-[#5c7335] mt-1 tabular-nums">
                                        {summary?.total_harvest_fresh_mass_g || 0} <span className="text-xs font-semibold">g</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                                <h3 className="text-sm font-bold text-[#1a2417] mb-3">Ringkasan Siklus Budidaya</h3>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                            <tr>
                                                <th className="py-2 pr-3">Kode</th>
                                                <th className="py-2 pr-3">Tray</th>
                                                <th className="py-2 pr-3">Tanaman</th>
                                                <th className="py-2 pr-3">Status</th>
                                                <th className="py-2 pr-3">Hari Tanam</th>
                                                <th className="py-2">Panen Segar</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#f1f5ec]">
                                            {(summary?.cultivations || []).map((c) => (
                                                <tr key={c.id}>
                                                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#3d4d23]">{c.cultivation_code}</td>
                                                    <td className="py-2.5 pr-3">{c.tray?.name}</td>
                                                    <td className="py-2.5 pr-3 font-semibold">{c.crop_profile?.crop}</td>
                                                    <td className="py-2.5 pr-3 uppercase text-[10px] font-bold">{c.status}</td>
                                                    <td className="py-2.5 pr-3">Hari {c.growth_day}</td>
                                                    <td className="py-2.5 font-bold text-[#5c7335]">
                                                        {c.harvest_records?.[0]?.fresh_mass_g
                                                            ? `${c.harvest_records[0].fresh_mass_g} g (Grade ${c.harvest_records[0].quality_grade})`
                                                            : '—'}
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
            ) : (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <History className="w-4 h-4 text-[#5c7335]" />
                        <h3 className="text-sm font-bold text-[#1a2417]">Log Kronologis Peristiwa Perangkat</h3>
                    </div>
                    <div className="space-y-2.5">
                        {events.map((ev) => (
                            <div key={ev.id} className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-[11px] font-bold text-[#5c7335]">{ev.event_type}</span>
                                        <span
                                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                                ev.severity === 'critical' || ev.severity === 'error'
                                                    ? 'bg-rose-100 text-rose-700'
                                                    : ev.severity === 'warning'
                                                    ? 'bg-amber-100 text-amber-800'
                                                    : 'bg-[#edf5e1] text-[#3d4d23]'
                                            }`}
                                        >
                                            {ev.severity}
                                        </span>
                                    </div>
                                    <div className="text-xs text-[#1a2417] mt-1">{ev.message}</div>
                                </div>
                                <div className="text-[11px] text-[#7a8775] shrink-0">{formatTime(ev.received_at, true)}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

