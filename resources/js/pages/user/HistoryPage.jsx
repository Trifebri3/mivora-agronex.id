import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, History } from 'lucide-react';
import { apiRequest, downloadCsv, formatTime } from '../../lib/api';

export default function HistoryPage({ device }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!device?.device_id) return;
        setLoading(true);
        apiRequest('/garden/history', { query: { device_id: device.device_id } })
            .then((res) => setItems(res.history || []))
            .finally(() => setLoading(false));
    }, [device?.device_id]);

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-[#1a2417] flex items-center gap-2">
                        <History className="w-6 h-6 text-[#5c7335]" /> Riwayat Kegiatan Kebun
                    </h2>
                    <p className="text-sm text-[#596654] mt-1">
                        Catatan ringkas seluruh perawatan, penyiraman, pencahayaan, dan hasil panen Anda.
                    </p>
                </div>
                {device && (
                    <button
                        type="button"
                        onClick={() =>
                            downloadCsv(
                                '/reports/export',
                                { device_id: device.device_id, days: 7 },
                                `ringkasan-kebun-${device.unit_code}.csv`
                            )
                        }
                        className="px-4 py-2.5 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1.5 self-start sm:self-center"
                    >
                        <Download className="w-4 h-4 text-[#5c7335]" /> Unduh Ringkasan
                    </button>
                )}
            </div>

            {loading ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-sm text-[#6a7765]">
                    Memuat riwayat kegiatan...
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((ev) => (
                        <div key={ev.id} className="bg-white rounded-2xl border border-[#e6ece0] p-4 sm:p-5 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                {ev.tone === 'warning' ? (
                                    <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                ) : (
                                    <CheckCircle2 className="w-5 h-5 text-[#5c7335] shrink-0 mt-0.5" />
                                )}
                                <div>
                                    <div className="text-sm sm:text-base font-extrabold text-[#1a2417]">{ev.title}</div>
                                    <div className="text-xs sm:text-sm text-[#596654] mt-0.5">{ev.description}</div>
                                </div>
                            </div>
                            <span className="text-xs text-[#7a8775] shrink-0">{formatTime(ev.occurred_at)}</span>
                        </div>
                    ))}
                    {items.length === 0 && (
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-8 text-center text-sm text-[#6a7765]">
                            Belum ada kegiatan yang tercatat.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

