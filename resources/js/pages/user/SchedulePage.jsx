import React, { useEffect, useState } from 'react';
import { Calendar, Check, Clock, Edit3 } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const STATUS_STYLE = {
    completed: { label: 'Selesai', cls: 'bg-[#edf5e1] text-[#2f3d19]' },
    automatic: { label: 'Otomatis', cls: 'bg-sky-50 text-sky-800' },
    scheduled: { label: 'Terjadwal', cls: 'bg-[#f4f7ef] text-[#4c602b]' },
    waiting: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-800' },
    adjusted: { label: 'Diubah', cls: 'bg-amber-50 text-amber-800' },
};

export default function SchedulePage({ device }) {
    const [scope, setScope] = useState('today'); // today | week | all
    const [activities, setActivities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');

    const load = async () => {
        if (!device?.device_id) return;
        setLoading(true);
        try {
            const res = await apiRequest('/garden/schedule', {
                query: { device_id: device.device_id, scope },
            });
            setActivities(res.activities || []);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [device?.device_id, scope]);

    const complete = async (code) => {
        const res = await apiRequest(`/garden/activities/${code}/complete`, { method: 'POST' });
        setNotice(res.message);
        load();
    };

    const reschedule = async (act) => {
        const newTime = window.prompt(`Ubah jam kegiatan "${act.title}" (format HH:mm, misal 09:30):`, act.scheduled_time);
        if (!newTime || !/^\d{2}:\d{2}$/.test(newTime)) return;
        const res = await apiRequest(`/garden/activities/${act.activity_code}/reschedule`, {
            method: 'PATCH',
            body: { scheduled_time: newTime },
        });
        setNotice(res.message);
        load();
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-[#1a2417] flex items-center gap-2">
                        <Calendar className="w-6 h-6 text-[#5c7335]" /> Jadwal Kegiatan Kebun
                    </h2>
                    <p className="text-sm text-[#596654] mt-1">
                        Jadwal disusun otomatis mengikuti tanaman dan hari pertumbuhan Anda.
                    </p>
                </div>
                <div className="flex bg-[#f4f7ef] p-1 rounded-2xl border border-[#dce4d3] self-start sm:self-center">
                    {[
                        { id: 'today', label: 'Hari Ini' },
                        { id: 'week', label: '7 Hari' },
                        { id: 'all', label: 'Semua' },
                    ].map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => setScope(s.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                                scope === s.id ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </div>

            {notice && (
                <div className="px-5 py-3.5 rounded-2xl bg-[#f4f7ef] border border-[#c8dca9] text-sm font-semibold text-[#2f3d19]">
                    {notice}
                </div>
            )}

            {loading ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-sm text-[#6a7765]">
                    Memuat jadwal kegiatan...
                </div>
            ) : (
                <div className="space-y-3">
                    {activities.map((act) => {
                        const st = STATUS_STYLE[act.status] || STATUS_STYLE.waiting;
                        const done = act.status === 'completed';
                        return (
                            <div key={act.activity_code} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-3.5">
                                        <div className="px-3.5 py-2 rounded-xl bg-[#f4f7ef] text-[#3d4d23] text-center shrink-0">
                                            <div className="text-sm font-extrabold flex items-center gap-1">
                                                <Clock className="w-3.5 h-3.5 text-[#5c7335]" />
                                                {act.scheduled_time}
                                            </div>
                                            <div className="text-[11px] font-semibold text-[#6a7765]">Hari ke-{act.day_number}</div>
                                        </div>
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-base font-extrabold text-[#1a2417]">{act.title}</span>
                                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${st.cls}`}>{st.label}</span>
                                            </div>
                                            <div className="text-xs font-semibold text-[#5c7335] mt-0.5">
                                                {act.cultivation?.crop_profile?.crop} • {act.tray?.name} • {String(act.scheduled_date).slice(0, 10)}
                                            </div>
                                            <p className="text-sm text-[#42503e] mt-1.5 leading-relaxed">{act.instructions}</p>
                                            {act.reason && (
                                                <p className="text-xs text-[#6a7765] mt-1">Alasan: {act.reason}</p>
                                            )}
                                            {act.adjustment_reason && (
                                                <p className="text-xs text-amber-800 mt-1 font-semibold">Catatan perubahan: {act.adjustment_reason}</p>
                                            )}
                                        </div>
                                    </div>

                                    {!done && (
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => reschedule(act)}
                                                className="px-3.5 py-2.5 rounded-xl border border-[#dce4d3] hover:bg-[#f4f7ef] text-xs font-bold text-[#3d4d23] inline-flex items-center gap-1"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" /> Ubah Jam
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => complete(act.activity_code)}
                                                className="px-4 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                            >
                                                <Check className="w-4 h-4" /> Selesai
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    {activities.length === 0 && (
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-8 text-center text-sm text-[#6a7765]">
                            Belum ada kegiatan untuk periode ini. Mulai tanam di menu <strong>Kebun Saya</strong> agar jadwal dibuat otomatis.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

