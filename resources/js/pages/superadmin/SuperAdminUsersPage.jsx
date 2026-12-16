import React, { useEffect, useState } from 'react';
import { Eye, KeyRound, Plus, Search, UserCheck, UserX, Users, X } from 'lucide-react';
import { apiRequest, formatTime } from '../../lib/api';

export default function SuperAdminUsersPage({ refreshSignal }) {
    const [users, setUsers] = useState([]);
    const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [deviceFilter, setDeviceFilter] = useState('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');

    // Create User Form
    const [showCreate, setShowCreate] = useState(false);
    const [createForm, setCreateForm] = useState({
        name: '',
        email: '',
        phone: '',
        password: '',
        status: 'active',
        admin_notes: '',
    });

    // User Detail Modal
    const [detail, setDetail] = useState(null);

    const load = async (targetPage = page) => {
        setLoading(true);
        try {
            const res = await apiRequest('/super-admin/users', {
                query: {
                    search,
                    status: statusFilter,
                    device_filter: deviceFilter,
                    page: targetPage,
                    per_page: 12,
                },
            });
            setUsers(res.users || []);
            setPagination(res.pagination || { current_page: 1, last_page: 1, total: 0 });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load(page);
    }, [refreshSignal, statusFilter, deviceFilter, page]);

    const handleCreate = async (e) => {
        e.preventDefault();
        setNotice('');
        try {
            const res = await apiRequest('/super-admin/users', { method: 'POST', body: createForm });
            setNotice(res.message);
            setShowCreate(false);
            setCreateForm({ name: '', email: '', phone: '', password: '', status: 'active', admin_notes: '' });
            load(1);
        } catch (err) {
            setNotice(err.message);
        }
    };

    const toggleActive = async (u) => {
        if (u.status === 'active') {
            try {
                const res = await apiRequest(`/super-admin/users/${u.id}`, { method: 'DELETE' });
                setNotice(res.message);
                load();
            } catch (err) {
                if (err.data?.requires_unassign) {
                    if (window.confirm(`${err.message}\n\nLepaskan perangkat milik ${u.name} secara otomatis lalu nonaktifkan akun?`)) {
                        const res2 = await apiRequest(`/super-admin/users/${u.id}`, {
                            method: 'DELETE',
                            body: { unassign_devices: true },
                        });
                        setNotice(res2.message);
                        load();
                    }
                } else {
                    setNotice(err.message);
                }
            }
        } else {
            const res = await apiRequest(`/super-admin/users/${u.id}`, {
                method: 'PATCH',
                body: { status: 'active' },
            });
            setNotice(res.message);
            load();
        }
    };

    const handleResetPassword = async (u) => {
        const newPassword = window.prompt(`Masukkan password baru untuk ${u.name} (minimal 8 karakter):`);
        if (!newPassword || newPassword.length < 8) return;
        try {
            const res = await apiRequest(`/super-admin/users/${u.id}/reset-password`, {
                method: 'POST',
                body: { new_password: newPassword },
            });
            setNotice(res.message);
        } catch (err) {
            setNotice(err.message);
        }
    };

    const openDetail = async (id) => {
        const res = await apiRequest(`/super-admin/users/${id}`);
        setDetail(res);
    };

    return (
        <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Users className="w-4 h-4" /> User Management CRUD
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Manajemen Akun Pengguna ({pagination.total})
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Penonaktifan akun tidak menghapus telemetry maupun histori budidaya sesuai kebijakan retensi data.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowCreate(!showCreate)}
                    className="px-4 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-center"
                >
                    <Plus className="w-4 h-4" /> Tambah User Baru
                </button>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {showCreate && (
                <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#1a2417]">Buat Akun User Baru (+ Workspace Proyek Privat Otomatis)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Nama Lengkap</label>
                            <input
                                type="text"
                                required
                                value={createForm.name}
                                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Email</label>
                            <input
                                type="email"
                                required
                                value={createForm.email}
                                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Nomor Telepon</label>
                            <input
                                type="text"
                                value={createForm.phone}
                                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Password Awal (min 6 karakter)</label>
                            <input
                                type="password"
                                required
                                minLength={6}
                                value={createForm.password}
                                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block font-semibold text-[#42503e] mb-1">Catatan Administrasi (Opsional)</label>
                            <input
                                type="text"
                                value={createForm.admin_notes}
                                onChange={(e) => setCreateForm({ ...createForm, admin_notes: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold">
                            Batal
                        </button>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold">
                            Simpan Akun User
                        </button>
                    </div>
                </form>
            )}

            {/* Search & Filters */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#7a8775] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        placeholder="Cari nama, email, telepon..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && load(1)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#dce4d3] text-xs bg-[#fbfcf9]"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold bg-white"
                >
                    <option value="">Semua Status</option>
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                </select>
                <select
                    value={deviceFilter}
                    onChange={(e) => { setDeviceFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold bg-white"
                >
                    <option value="">Semua Jumlah Perangkat</option>
                    <option value="with_devices">Memiliki Perangkat (&ge;1)</option>
                    <option value="without_devices">Belum Ada Perangkat (0)</option>
                </select>
                <button type="button" onClick={() => load(1)} className="px-3.5 py-2 rounded-xl bg-[#f4f7ef] text-[#3d4d23] text-xs font-bold">
                    Terapkan
                </button>
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                {loading ? (
                    <div className="py-10 text-center text-xs text-[#6a7765]">Memuat daftar pengguna...</div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                    <tr>
                                        <th className="py-2 pr-3">ID & Pengguna</th>
                                        <th className="py-2 pr-3">Role</th>
                                        <th className="py-2 pr-3">Perangkat Dimiliki</th>
                                        <th className="py-2 pr-3">Registrasi / Login</th>
                                        <th className="py-2 pr-3">Status</th>
                                        <th className="py-2 text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#f1f5ec]">
                                    {users.map((u) => (
                                        <tr key={u.id}>
                                            <td className="py-3 pr-3">
                                                <div className="font-bold text-[#1a2417]">#{u.id} — {u.name}</div>
                                                <div className="text-[11px] text-[#6a7765]">{u.email} {u.phone ? `• ${u.phone}` : ''}</div>
                                            </td>
                                            <td className="py-3 pr-3">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                    u.role === 'super_admin' || u.role === 'admin'
                                                        ? 'bg-[#293419] text-white'
                                                        : 'bg-[#f4f7ef] text-[#4c602b]'
                                                }`}>
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td className="py-3 pr-3">
                                                <div className="font-bold text-[#3d4d23]">{u.devices_count ?? 0} Perangkat</div>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {(u.devices || []).map((d) => (
                                                        <span key={d.id} className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#f8faf6] border border-[#dce4d3]">
                                                            {d.unit_code}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="py-3 pr-3 text-[11px] text-[#6a7765]">
                                                <div>Reg: {formatTime(u.created_at)}</div>
                                                <div>Login: {u.last_login_at ? formatTime(u.last_login_at) : 'Belum pernah'}</div>
                                            </td>
                                            <td className="py-3 pr-3">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                    u.status === 'active' ? 'bg-[#edf5e1] text-[#3d4d23]' : 'bg-rose-50 text-rose-700'
                                                }`}>
                                                    {u.status}
                                                </span>
                                            </td>
                                            <td className="py-3 text-right">
                                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openDetail(u.id)}
                                                        className="px-2.5 py-1 rounded-lg border border-[#dce4d3] hover:border-[#5c7335] text-[11px] font-bold inline-flex items-center gap-1"
                                                    >
                                                        <Eye className="w-3 h-3" /> Detail
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleResetPassword(u)}
                                                        className="px-2.5 py-1 rounded-lg border border-[#dce4d3] hover:border-[#5c7335] text-[11px] font-bold inline-flex items-center gap-1"
                                                    >
                                                        <KeyRound className="w-3 h-3" /> Reset PW
                                                    </button>
                                                    {u.role === 'user' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleActive(u)}
                                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                                                                u.status === 'active'
                                                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                                                    : 'bg-[#5c7335] text-white'
                                                            }`}
                                                        >
                                                            {u.status === 'active' ? <><UserX className="w-3 h-3" /> Nonaktifkan</> : <><UserCheck className="w-3 h-3" /> Aktifkan</>}
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {pagination.last_page > 1 && (
                            <div className="mt-4 flex items-center justify-between text-xs">
                                <span className="text-[#6a7765]">Halaman {pagination.current_page} dari {pagination.last_page}</span>
                                <div className="flex gap-2">
                                    <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1 rounded-lg border border-[#dce4d3] disabled:opacity-50">Prev</button>
                                    <button disabled={page >= pagination.last_page} onClick={() => setPage(page + 1)} className="px-3 py-1 rounded-lg border border-[#dce4d3] disabled:opacity-50">Next</button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Section 4.3: User Detail Modal */}
            {detail && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
                    <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 shadow-2xl space-y-5">
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="text-xs font-bold text-[#5c7335] uppercase">Detail Pengguna #{detail.user.id}</div>
                                <h4 className="text-lg font-extrabold text-[#1a2417]">{detail.user.name}</h4>
                                <div className="text-xs text-[#6a7765]">{detail.user.email} • {detail.user.phone || 'Tanpa telepon'}</div>
                            </div>
                            <button type="button" onClick={() => setDetail(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                            <div className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                                <div className="text-[10px] text-[#7a8775]">Status Akun</div>
                                <div className="font-extrabold uppercase text-[#3d4d23] mt-0.5">{detail.user.status}</div>
                            </div>
                            <div className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                                <div className="text-[10px] text-[#7a8775]">Connected Devices</div>
                                <div className="font-extrabold text-[#1a2417] mt-0.5">{detail.user.devices?.length ?? 0}</div>
                            </div>
                            <div className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                                <div className="text-[10px] text-[#7a8775]">Total Siklus</div>
                                <div className="font-extrabold text-[#1a2417] mt-0.5">{detail.cultivation_overview?.total_cycles ?? 0}</div>
                            </div>
                            <div className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc]">
                                <div className="text-[10px] text-[#7a8775]">Total Panen</div>
                                <div className="font-extrabold text-[#5c7335] mt-0.5">{detail.cultivation_overview?.total_harvests ?? 0}</div>
                            </div>
                        </div>

                        <div>
                            <h5 className="text-xs font-bold uppercase text-[#5c7335] mb-2">Perangkat Terhubung</h5>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                {(detail.user.devices || []).map((d) => (
                                    <div key={d.id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="font-mono font-bold text-[#3d4d23]">{d.device_id}</div>
                                        <div className="font-semibold text-[#1a2417]">{d.name}</div>
                                        <div className="text-[11px] text-[#6a7765]">Status: {d.computed_status} • FW v{d.firmware_version}</div>
                                    </div>
                                ))}
                                {(!detail.user.devices || detail.user.devices.length === 0) && (
                                    <div className="text-xs text-[#7a8775]">Belum ada perangkat yang terhubung ke akun ini.</div>
                                )}
                            </div>
                        </div>

                        <div>
                            <h5 className="text-xs font-bold uppercase text-[#5c7335] mb-2">Histori Assignment & Aktivitas Sistem</h5>
                            <div className="space-y-1.5 text-xs">
                                {(detail.assignment_history || []).map((a) => (
                                    <div key={a.id} className="p-2.5 rounded-lg bg-[#fbfcf9] border border-[#eef2ea] flex items-center justify-between">
                                        <span><strong>{a.device?.device_id}</strong> — {a.assignment_status} ({a.reason})</span>
                                        <span className="text-[10px] text-[#7a8775]">{formatTime(a.assigned_at)}</span>
                                    </div>
                                ))}
                                {(detail.system_activity || []).slice(0, 6).map((act) => (
                                    <div key={act.id} className="p-2.5 rounded-lg bg-white border border-[#eef2ea] flex items-center justify-between">
                                        <span><strong className="font-mono text-[#5c7335]">{act.action}</strong> ({act.target_type}:{act.target_id})</span>
                                        <span className="text-[10px] text-[#7a8775]">{formatTime(act.created_at, true)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

