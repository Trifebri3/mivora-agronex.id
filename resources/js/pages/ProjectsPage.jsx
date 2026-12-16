import React, { useEffect, useState } from 'react';
import { Download, FileText, FolderLock, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest, apiUpload, downloadCsv, formatTime } from '../lib/api';

export default function ProjectsPage({ isSuperAdmin = false }) {
    const [projects, setProjects] = useState([]);
    const [namespace, setNamespace] = useState('');
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');
    const [showNew, setShowNew] = useState(false);
    const [newProj, setNewProj] = useState({ name: '', description: '' });
    const [uploadingCode, setUploadingCode] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/projects');
            setProjects(res.projects || []);
            setNamespace(res.storage_namespace || '');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const createProject = async (e) => {
        e.preventDefault();
        setNotice('');
        try {
            const res = await apiRequest('/projects', { method: 'POST', body: newProj });
            setNotice(res.message);
            setNewProj({ name: '', description: '' });
            setShowNew(false);
            load();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const handleFileUpload = async (projectCode, e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingCode(projectCode);
        setNotice('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('category', 'document');
            const res = await apiUpload(`/projects/${projectCode}/files`, fd);
            setNotice(res.message);
            load();
        } catch (err) {
            setNotice(err.message);
        } finally {
            setUploadingCode(null);
            e.target.value = '';
        }
    };

    const handleDelete = async (fileCode, fileName) => {
        if (!window.confirm(`Hapus file "${fileName}" dari penyimpanan privat?`)) return;
        const res = await apiRequest(`/project-files/${fileCode}`, { method: 'DELETE' });
        setNotice(res.message);
        load();
    };

    const fmtSize = (bytes) => {
        if (!bytes) return '0 B';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <FolderLock className="w-4 h-4" /> Ruang File Proyek Terisolasi (Private Storage)
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        {isSuperAdmin ? 'Tata Kelola File Proyek Pengguna' : 'Dokumen & File Proyek Saya'}
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Disimpan pada penyimpanan privat terisolasi <code className="text-[#5c7335] font-semibold">{namespace}</code>. Setiap unduhan divalidasi kepemilikannya di backend & dicatat pada audit log.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-center"
                >
                    <Plus className="w-4 h-4" /> Buat Proyek Baru
                </button>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {showNew && (
                <form onSubmit={createProject} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#1a2417]">Buat Ruang Proyek Privat Baru</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                            type="text"
                            required
                            placeholder="Nama proyek (misal: Uji Coba Radish Batch 3)"
                            value={newProj.name}
                            onChange={(e) => setNewProj({ ...newProj, name: e.target.value })}
                            className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold"
                        />
                        <input
                            type="text"
                            placeholder="Deskripsi singkat proyek"
                            value={newProj.description}
                            onChange={(e) => setNewProj({ ...newProj, description: e.target.value })}
                            className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold">
                            Batal
                        </button>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold">
                            Simpan Proyek
                        </button>
                    </div>
                </form>
            )}

            {loading ? (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-10 text-center text-xs text-[#6a7765]">
                    Memuat ruang file proyek privat...
                </div>
            ) : (
                <div className="space-y-4">
                    {projects.map((prj) => (
                        <div key={prj.id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#f4f7ef] text-[#4c602b]">
                                            {prj.project_code}
                                        </span>
                                        <span className="font-mono text-[11px] text-[#7a8775]">/{prj.storage_prefix}/</span>
                                        {isSuperAdmin && prj.owner && (
                                            <span className="text-[11px] font-semibold text-[#5c7335]">
                                                • Pemilik: {prj.owner.name}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-base font-extrabold text-[#1a2417] mt-1">{prj.name}</h3>
                                    {prj.description && <p className="text-xs text-[#6a7765]">{prj.description}</p>}
                                </div>
                                <label className="cursor-pointer px-3.5 py-2 rounded-xl border border-[#5c7335] text-[#5c7335] hover:bg-[#5c7335] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors self-start">
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>{uploadingCode === prj.project_code ? 'Mengunggah...' : 'Unggah File'}</span>
                                    <input
                                        type="file"
                                        className="hidden"
                                        disabled={uploadingCode === prj.project_code}
                                        onChange={(e) => handleFileUpload(prj.project_code, e)}
                                    />
                                </label>
                            </div>

                            <div className="divide-y divide-[#f1f5ec] border-t border-[#f1f5ec]">
                                {(prj.files || []).map((f) => (
                                    <div key={f.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <FileText className="w-4 h-4 text-[#5c7335] shrink-0" />
                                            <div className="min-w-0">
                                                <div className="font-bold text-[#1a2417] truncate">{f.original_name}</div>
                                                <div className="text-[11px] text-[#7a8775]">
                                                    {f.file_code} • {fmtSize(f.size_bytes)} • {formatTime(f.created_at)}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => downloadCsv(`/project-files/${f.file_code}/download`, {}, f.original_name)}
                                                className="px-3 py-1.5 rounded-lg bg-[#f4f7ef] hover:bg-[#e6eedb] text-[#3d4d23] font-bold inline-flex items-center gap-1"
                                            >
                                                <Download className="w-3.5 h-3.5" /> Unduh
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(f.file_code, f.original_name)}
                                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                                                title="Hapus file"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                {(!prj.files || prj.files.length === 0) && (
                                    <div className="py-5 text-center text-xs text-[#7a8775]">
                                        Belum ada file di ruang proyek ini.
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

