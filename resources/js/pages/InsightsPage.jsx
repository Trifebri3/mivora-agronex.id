import React, { useEffect, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { apiRequest, formatTime } from '../lib/api';

export default function InsightsPage({ device, onRefreshParent }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');
    const [reasons, setReasons] = useState({});

    const load = async () => {
        if (!device?.device_id) return;
        setLoading(true);
        try {
            const res = await apiRequest('/recommendations', { query: { device_id: device.device_id } });
            setItems(res.recommendations || []);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [device?.device_id]);

    const respond = async (rec, decision, execute = false) => {
        setNotice('');
        try {
            const res = await apiRequest(`/recommendations/${rec.recommendation_code}/feedback`, {
                method: 'POST',
                body: {
                    decision,
                    reason: reasons[rec.recommendation_code] || '',
                    execute_suggested_command: execute,
                },
            });
            setNotice(res.message);
            load();
            onRefreshParent();
        } catch (err) {
            setNotice(err.message);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Human-in-the-Loop AI Advisory
                </div>
                <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                    Rekomendasi & Analisis Budidaya — {device?.unit_code}
                </h2>
                <p className="text-xs text-[#6a7765] mt-1">
                    Setiap rekomendasi menjelaskan observasi sensor, alasan agronomi, tingkat keyakinan, dan tidak pernah melewati interlock keamanan lokal.
                </p>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {loading ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                    Memuat rekomendasi AI...
                </div>
            ) : (
                <div className="space-y-4">
                    {items.map((rec) => (
                        <div key={rec.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#f4f7ef] text-[#4c602b] border border-[#dce6cd]">
                                            {rec.category}
                                        </span>
                                        <span className="text-[11px] font-mono text-[#6a7765]">{rec.model_version}</span>
                                    </div>
                                    <h3 className="text-base font-extrabold text-[#1a2417]">{rec.title}</h3>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-[#f8faf6] border border-[#dce4d3] text-[#3d4d23]">
                                        Keyakinan {Math.round((rec.confidence || 0.8) * 100)}%
                                    </span>
                                    <span
                                        className={`text-[11px] font-bold uppercase px-2.5 py-1 rounded-xl ${
                                            rec.status === 'approved'
                                                ? 'bg-[#edf5e1] text-[#3d4d23]'
                                                : rec.status === 'rejected'
                                                ? 'bg-rose-50 text-rose-700'
                                                : rec.status === 'pending'
                                                ? 'bg-amber-50 text-amber-800'
                                                : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        {rec.status}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3]">
                                    <div className="text-[10px] font-bold uppercase text-[#5c7335] mb-1">1. Observasi</div>
                                    <p className="text-[#2c3829] leading-relaxed">{rec.observation}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3]">
                                    <div className="text-[10px] font-bold uppercase text-[#5c7335] mb-1">2. Mengapa Penting</div>
                                    <p className="text-[#2c3829] leading-relaxed">{rec.rationale}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#f4f7ef] border border-[#d6e2c5]">
                                    <div className="text-[10px] font-bold uppercase text-[#4c602b] mb-1">3. Usulan Tindakan</div>
                                    <p className="text-[#1a2417] font-medium leading-relaxed">{rec.proposed_action}</p>
                                </div>
                            </div>

                            {rec.status === 'pending' ? (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#f1f5ec]">
                                    <input
                                        type="text"
                                        placeholder="Catatan / alasan keputusan operator (opsional)..."
                                        value={reasons[rec.recommendation_code] || ''}
                                        onChange={(e) =>
                                            setReasons((p) => ({ ...p, [rec.recommendation_code]: e.target.value }))
                                        }
                                        className="flex-1 px-3 py-2 rounded-xl border border-[#dce4d3] text-xs bg-[#fbfcf9]"
                                    />
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => respond(rec, 'rejected', false)}
                                            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                                        >
                                            <X className="w-3.5 h-3.5" /> Tolak
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => respond(rec, 'approved', Boolean(rec.suggested_command))}
                                            className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1"
                                        >
                                            <Check className="w-3.5 h-3.5" />
                                            {rec.suggested_command ? 'Setujui & Jalankan Aman' : 'Setujui'}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-[11px] text-[#6a7765] pt-1 flex items-center justify-between">
                                    <span>Dibuat: {formatTime(rec.created_at)}</span>
                                    {rec.responder && (
                                        <span>
                                            Ditanggapi oleh <strong>{rec.responder.name}</strong> ({formatTime(rec.responded_at)})
                                            {rec.feedback_reason ? ` — "${rec.feedback_reason}"` : ''}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

