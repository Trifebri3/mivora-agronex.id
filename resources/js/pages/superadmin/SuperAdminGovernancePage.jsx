import React, { useEffect, useState } from 'react';
import { FolderLock, ShieldCheck } from 'lucide-react';
import { apiRequest, formatTime } from '../../lib/api';
import ProjectsPage from '../ProjectsPage';

export default function SuperAdminGovernancePage({ refreshSignal }) {
    const [tab, setTab] = useState('audit');
    const [logs, setLogs] = useState([]);

    useEffect(() => {
        if (tab === 'audit') {
            apiRequest('/admin/audit-logs', { query: { limit: 100 } }).then((r) => setLogs(r.audit_logs || []));
        }
    }, [tab, refreshSignal]);

    return (
        <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" /> Governance, Project File Isolation & Audit Trail
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Audit Log Sistem & Ruang Proyek Privat
                    </h2>
                </div>
                <div className="flex bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3] self-start sm:self-center">
                    <button
                        type="button"
                        onClick={() => setTab('audit')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                            tab === 'audit' ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                        }`}
                    >
                        <ShieldCheck className="w-3.5 h-3.5" /> Audit Trail ({logs.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('projects')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                            tab === 'projects' ? 'bg-[#5c7335] text-white' : 'text-[#4c602b]'
                        }`}
                    >
                        <FolderLock className="w-3.5 h-3.5" /> Project Files
                    </button>
                </div>
            </div>

            {tab === 'audit' ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                    <div className="space-y-2 text-xs">
                        {logs.map((a) => (
                            <div key={a.id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                    <span className="font-mono font-bold text-[#5c7335]">{a.action}</span>
                                    <span className="text-[#6a7765]"> • {a.target_type} ({a.target_id || '—'}) • aktor: </span>
                                    <span className="font-semibold text-[#1a2417]">{a.actor_label}</span>
                                    {a.after_state && (
                                        <div className="text-[11px] font-mono text-[#6a7765] mt-0.5 break-all">
                                            {JSON.stringify(a.after_state)}
                                        </div>
                                    )}
                                </div>
                                <div className="text-[11px] text-[#7a8775] shrink-0">
                                    {formatTime(a.created_at, true)}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <ProjectsPage isSuperAdmin />
            )}
        </div>
    );
}

