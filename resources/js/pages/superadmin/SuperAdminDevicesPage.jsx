import React, { useEffect, useState } from 'react';
import {
    ArrowLeftRight,
    Copy,
    Cpu,
    Eye,
    KeyRound,
    Link2,
    Link2Off,
    Plus,
    Search,
    X,
} from 'lucide-react';
import { apiRequest, formatRelativeTime, formatTime } from '../../lib/api';

export default function SuperAdminDevicesPage({ refreshSignal }) {
    const [devices, setDevices] = useState([]);
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState('');
    const [ownershipFilter, setOwnershipFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');

    // Register modal
    const [showRegister, setShowRegister] = useState(false);
    const [regForm, setRegForm] = useState({
        product_id: 'mivora',
        unit_code: 'D001',
        name: 'MIVORA Unit Baru (D001)',
        hardware_revision: 'MIVORA-HW-REV-A',
        firmware_version: '1.0.0',
        mac_address: '',
        owner_user_id: '',
    });
    const [issuedToken, setIssuedToken] = useState(null);

    // Assignment modal (assign / reassign)
    const [assignModal, setAssignModal] = useState(null); // { mode: 'assign'|'reassign', device }
    const [assignUserId, setAssignUserId] = useState('');
    const [assignReason, setAssignReason] = useState('');

    // Device detail drawer
    const [detail, setDetail] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const res = await apiRequest('/super-admin/devices', {
                query: { search, ownership: ownershipFilter, device_status: statusFilter },
            });
            setDevices(res.devices || []);
            setUsers(res.assignable_users || []);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [refreshSignal, ownershipFilter, statusFilter]);

    const handleRegister = async (e) => {
        e.preventDefault();
        setNotice('');
        try {
            const payload = { ...regForm, owner_user_id: regForm.owner_user_id ? Number(regForm.owner_user_id) : null };
            const res = await apiRequest('/devices/register', { method: 'POST', body: payload });
            setIssuedToken({
                device_id: res.device.device_id,
                token: res.device_token,
                endpoint: res.api_endpoint,
            });
            setNotice(res.message);
            setShowRegister(false);
            load();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const submitAssignment = async (e) => {
        e.preventDefault();
        if (!assignModal) return;
        setNotice('');
        try {
            const ep = assignModal.mode === 'assign'
                ? `/super-admin/devices/${assignModal.device.device_id}/assign`
                : `/super-admin/devices/${assignModal.device.device_id}/reassign`;
            const res = await apiRequest(ep, {
                method: 'POST',
                body: { user_id: Number(assignUserId), reason: assignReason },
            });
            setNotice(res.message);
            setAssignModal(null);
            setAssignUserId('');
            setAssignReason('');
            load();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const handleUnassign = async (device) => {
        const reason = window.prompt(`Alasan melepas kepemilikan ${device.device_id} dari ${device.owner_user?.name}?`, 'Relokasi / penyesuaian akun');
        if (reason === null) return;
        try {
            const res = await apiRequest(`/super-admin/devices/${device.device_id}/unassign`, {
                method: 'POST',
                body: { reason },
            });
            setNotice(res.message);
            load();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const changeDeviceStatus = async (device, nextStatus) => {
        try {
            const res = await apiRequest(`/super-admin/devices/${device.device_id}`, {
                method: 'PATCH',
                body: { device_status: nextStatus },
            });
            setNotice(res.message);
            load();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const openDetail = async (deviceId) => {
        const res = await apiRequest(`/super-admin/devices/${deviceId}`);
        setDetail(res);
    };

    return (
        <div className="space-y-5">
            {/* Header & Controls */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Cpu className="w-4 h-4" /> Strict 1-to-N Device Registry & Ownership Assignment
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Manajemen Perangkat IoT & Relasi User
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        1 User dapat memiliki banyak perangkat; 1 perangkat hanya dapat dimiliki 1 User aktif pada satu waktu.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowRegister(!showRegister)}
                    className="px-4 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5 self-start lg:self-center"
                >
                    <Plus className="w-4 h-4" /> Registrasi Perangkat Baru
                </button>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {/* One-Time Device Token Reveal */}
            {issuedToken && (
                <div className="bg-[#293419] text-white rounded-2xl p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                        <div className="text-sm font-extrabold flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-[#b7d683]" /> Token Perangkat Baru — {issuedToken.device_id}
                        </div>
                        <button type="button" onClick={() => setIssuedToken(null)} className="text-xs text-white/75">Tutup</button>
                    </div>
                    <p className="text-xs text-white/80">
                        Salin token ini untuk konfigurasi ESP8266. Token disimpan ter-hash di database dan tidak dapat dilihat penuh lagi.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                        <div className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
                            <span className="font-mono font-bold truncate">{issuedToken.token}</span>
                            <button
                                type="button"
                                onClick={() => navigator.clipboard?.writeText(issuedToken.token)}
                                className="p-1.5 rounded bg-white/15"
                            >
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3 font-mono truncate">{issuedToken.endpoint}</div>
                    </div>
                </div>
            )}

            {/* Register New Device Form */}
            {showRegister && (
                <form onSubmit={handleRegister} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#1a2417]">Registrasi Unit Perangkat Baru</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Product ID</label>
                            <input
                                type="text"
                                required
                                value={regForm.product_id}
                                onChange={(e) => setRegForm({ ...regForm, product_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Unit Code (cth: D001)</label>
                            <input
                                type="text"
                                required
                                value={regForm.unit_code}
                                onChange={(e) => setRegForm({ ...regForm, unit_code: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold uppercase"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Nama Perangkat</label>
                            <input
                                type="text"
                                required
                                value={regForm.name}
                                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">MAC Address (Opsional)</label>
                            <input
                                type="text"
                                placeholder="A4:CF:12:88:00:05"
                                value={regForm.mac_address}
                                onChange={(e) => setRegForm({ ...regForm, mac_address: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-mono"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Firmware Version</label>
                            <input
                                type="text"
                                value={regForm.firmware_version}
                                onChange={(e) => setRegForm({ ...regForm, firmware_version: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-mono"
                            />
                        </div>
                        <div>
                            <label className="block font-semibold text-[#42503e] mb-1">Assign Langsung ke User (Opsional)</label>
                            <select
                                value={regForm.owner_user_id}
                                onChange={(e) => setRegForm({ ...regForm, owner_user_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                            >
                                <option value="">— Biarkan Unassigned —</option>
                                {users.map((u) => (
                                    <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowRegister(false)} className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold">
                            Batal
                        </button>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold">
                            Simpan & Generate Token
                        </button>
                    </div>
                </form>
            )}

            {/* Filter Bar */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#7a8775] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        placeholder="Cari Device ID, unit code, nama, MAC..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && load()}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#dce4d3] text-xs bg-[#fbfcf9]"
                    />
                </div>
                <select
                    value={ownershipFilter}
                    onChange={(e) => setOwnershipFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold bg-white"
                >
                    <option value="">Semua Kepemilikan</option>
                    <option value="assigned">Sudah Ada Pemilik</option>
                    <option value="unassigned">Belum Di-assign</option>
                </select>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold bg-white"
                >
                    <option value="">Semua Device Status</option>
                    <option value="active">Active</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="inactive">Inactive</option>
                </select>
                <button type="button" onClick={load} className="px-3.5 py-2 rounded-xl bg-[#f4f7ef] text-[#3d4d23] text-xs font-bold">
                    Cari
                </button>
            </div>

            {/* Full Device Registry Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                {loading ? (
                    <div className="py-10 text-center text-xs text-[#6a7765]">Memuat Device Registry...</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                                <tr>
                                    <th className="py-2 pr-3">Device / Unit</th>
                                    <th className="py-2 pr-3">HW / FW / MAC</th>
                                    <th className="py-2 pr-3">Assigned User (1-to-N)</th>
                                    <th className="py-2 pr-3">Koneksi & Heartbeat</th>
                                    <th className="py-2 pr-3">Device Status</th>
                                    <th className="py-2 text-right">Assignment & Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#f1f5ec]">
                                {devices.map((d) => (
                                    <tr key={d.id}>
                                        <td className="py-3 pr-3">
                                            <div className="font-mono font-bold text-[#3d4d23]">{d.device_id}</div>
                                            <div className="font-semibold text-[#1a2417]">{d.name}</div>
                                            <div className="text-[10px] text-[#7a8775]">
                                                {d.product_id} • {d.telemetry_readings_count ?? 0} telemetry • Reg {formatTime(d.registered_at || d.created_at)}
                                            </div>
                                        </td>
                                        <td className="py-3 pr-3 font-mono text-[11px] text-[#596654]">
                                            <div>{d.hardware_revision} / v{d.firmware_version}</div>
                                            <div className="text-[10px] text-[#7a8775]">{d.mac_address || 'MAC belum tercatat'}</div>
                                        </td>
                                        <td className="py-3 pr-3">
                                            {d.owner_user ? (
                                                <div>
                                                    <div className="font-bold text-[#1a2417]">{d.owner_user.name}</div>
                                                    <div className="text-[11px] text-[#6a7765]">{d.owner_user.email}</div>
                                                </div>
                                            ) : (
                                                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                                    Belum Di-assign
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3 pr-3">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                d.computed_status === 'online'
                                                    ? 'bg-[#edf5e1] text-[#3d4d23]'
                                                    : d.computed_status === 'degraded'
                                                    ? 'bg-amber-50 text-amber-800'
                                                    : 'bg-slate-100 text-slate-600'
                                            }`}>
                                                {d.computed_status}
                                            </span>
                                            <div className="text-[10px] text-[#7a8775] mt-0.5">{formatRelativeTime(d.last_seen_at)}</div>
                                        </td>
                                        <td className="py-3 pr-3">
                                            <select
                                                value={d.device_status}
                                                onChange={(e) => changeDeviceStatus(d, e.target.value)}
                                                className="px-2 py-1 rounded-lg border border-[#dce4d3] bg-[#fbfcf9] text-[11px] font-bold text-[#3d4d23]"
                                            >
                                                <option value="active">Active</option>
                                                <option value="maintenance">Maintenance</option>
                                                <option value="inactive">Inactive</option>
                                            </select>
                                        </td>
                                        <td className="py-3 text-right">
                                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                                                {!d.owner_user ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setAssignModal({ mode: 'assign', device: d });
                                                            setAssignUserId(String(users[0]?.id || ''));
                                                        }}
                                                        className="px-2.5 py-1.5 rounded-lg bg-[#5c7335] text-white text-[11px] font-bold inline-flex items-center gap-1"
                                                    >
                                                        <Link2 className="w-3 h-3" /> Assign User
                                                    </button>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setAssignModal({ mode: 'reassign', device: d });
                                                                setAssignUserId('');
                                                            }}
                                                            className="px-2.5 py-1.5 rounded-lg bg-[#f4f7ef] border border-[#dce6cd] text-[#3d4d23] text-[11px] font-bold inline-flex items-center gap-1"
                                                        >
                                                            <ArrowLeftRight className="w-3 h-3" /> Pindah
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUnassign(d)}
                                                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                                                        >
                                                            <Link2Off className="w-3 h-3" /> Lepas
                                                        </button>
                                                    </>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openDetail(d.device_id)}
                                                    className="px-2.5 py-1.5 rounded-lg border border-[#dce4d3] text-[#42503e] hover:border-[#5c7335] text-[11px] font-bold inline-flex items-center gap-1"
                                                >
                                                    <Eye className="w-3 h-3" /> Detail
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Assign / Reassign Modal */}
            {assignModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
                    <form onSubmit={submitAssignment} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between">
                            <h4 className="text-base font-extrabold text-[#1a2417]">
                                {assignModal.mode === 'assign' ? 'Hubungkan Perangkat ke User' : 'Pindahkan Kepemilikan Perangkat'}
                            </h4>
                            <button type="button" onClick={() => setAssignModal(null)}><X className="w-4 h-4" /></button>
                        </div>
                        <div className="p-3 rounded-xl bg-[#f8faf6] border border-[#e3eadc] text-xs">
                            <div className="font-mono font-bold text-[#5c7335]">{assignModal.device.device_id}</div>
                            {assignModal.device.owner_user && (
                                <div className="text-[#6a7765] mt-0.5">
                                    Pemilik saat ini: <strong>{assignModal.device.owner_user.name}</strong> (data historis pemilik lama tetap terisolasi).
                                </div>
                            )}
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Pilih User Pemilik Baru</label>
                            <select
                                required
                                value={assignUserId}
                                onChange={(e) => setAssignUserId(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold"
                            >
                                <option value="">— Pilih User Aktif —</option>
                                {users.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} ({u.email}) — {u.devices_count} alat
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Alasan / Catatan Audit</label>
                            <input
                                type="text"
                                placeholder="Misal: Penyerahan unit produksi batch 2"
                                value={assignReason}
                                onChange={(e) => setAssignReason(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setAssignModal(null)} className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold">
                                Batal
                            </button>
                            <button type="submit" className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold">
                                Konfirmasi Assignment
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Device Detail Modal (Ownership History + Connection History) */}
            {detail && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
                    <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl space-y-5">
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="font-mono text-xs font-bold text-[#5c7335]">{detail.device.device_id}</div>
                                <h4 className="text-lg font-extrabold text-[#1a2417]">{detail.device.name}</h4>
                            </div>
                            <button type="button" onClick={() => setDetail(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div>
                            <h5 className="text-xs font-bold uppercase text-[#5c7335] mb-2">Histori Perubahan Kepemilikan</h5>
                            <div className="space-y-2 text-xs">
                                {(detail.ownership_history || []).map((a) => (
                                    <div key={a.id} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#e6ece0] flex items-center justify-between gap-2">
                                        <div>
                                            <span className="font-bold text-[#1a2417]">{a.user?.name || `User #${a.user_id}`}</span>
                                            <span className="text-[#6a7765]"> • {a.reason || 'Assignment'}</span>
                                            <div className="text-[11px] text-[#7a8775]">
                                                Mulai: {formatTime(a.assigned_at)} {a.unassigned_at ? `• Berakhir: ${formatTime(a.unassigned_at)}` : ''}
                                            </div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                            a.assignment_status === 'active' ? 'bg-[#edf5e1] text-[#3d4d23]' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {a.assignment_status}
                                        </span>
                                    </div>
                                ))}
                                {(!detail.ownership_history || detail.ownership_history.length === 0) && (
                                    <div className="text-[#7a8775]">Belum ada riwayat kepemilikan.</div>
                                )}
                            </div>
                        </div>

                        <div>
                            <h5 className="text-xs font-bold uppercase text-[#5c7335] mb-2">Histori Koneksi & Event Perangkat</h5>
                            <div className="space-y-1.5 text-xs">
                                {(detail.connection_history || []).slice(0, 8).map((ev) => (
                                    <div key={ev.id} className="p-2.5 rounded-lg bg-[#fbfcf9] border border-[#eef2ea] flex items-center justify-between gap-2">
                                        <div>
                                            <span className="font-mono font-bold text-[#3d4d23]">{ev.event_type}</span>
                                            <span className="text-[#596654]"> — {ev.message}</span>
                                        </div>
                                        <span className="text-[10px] text-[#7a8775] shrink-0">{formatTime(ev.received_at, true)}</span>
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

