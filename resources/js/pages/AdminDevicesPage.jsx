import React, { useEffect, useState } from 'react';
import { Copy, Cpu, KeyRound, Plus, Sliders, Wifi } from 'lucide-react';
import { apiRequest, formatRelativeTime, formatTime } from '../lib/api';

export default function AdminDevicesPage({ selectedDevice, onRefreshParent }) {
    const [devices, setDevices] = useState([]);
    const [calibrations, setCalibrations] = useState([]);
    const [showRegister, setShowRegister] = useState(false);
    const [showCalForm, setShowCalForm] = useState(false);
    const [createdTokenInfo, setCreatedTokenInfo] = useState(null);
    const [notice, setNotice] = useState('');

    const [regForm, setRegForm] = useState({
        product_id: 'mivora',
        unit_code: 'A002',
        name: 'MIVORA Unit Kedua (A002)',
        hardware_revision: 'MIVORA-HW-REV-A',
        firmware_version: '1.0.0',
    });

    const [calForm, setCalForm] = useState({
        component: 'ph_sensor',
        method: 'Two-point buffer calibration (pH 4.01 & 6.86)',
        slope: '-5.70',
        offset: '25.60',
        flow_ml_sec: '32.5',
        test_duration_sec: '10',
        measured_volume_ml: '325',
        notes: '',
    });

    const loadAll = async () => {
        const [dRes, cRes] = await Promise.all([
            apiRequest('/devices'),
            apiRequest('/calibrations', { query: { device_id: selectedDevice?.device_id } }),
        ]);
        setDevices(dRes.devices || []);
        setCalibrations(cRes.calibrations || []);
    };

    useEffect(() => {
        loadAll();
    }, [selectedDevice?.device_id]);

    const registerDevice = async (e) => {
        e.preventDefault();
        setNotice('');
        try {
            const res = await apiRequest('/devices/register', {
                method: 'POST',
                body: regForm,
            });
            setCreatedTokenInfo({
                device_id: res.device.device_id,
                token: res.device_token,
                endpoint: res.api_endpoint,
            });
            setNotice(res.message);
            setShowRegister(false);
            loadAll();
            onRefreshParent();
        } catch (err) {
            setNotice(err.message);
        }
    };

    const rotateToken = async (deviceId) => {
        const res = await apiRequest(`/devices/${deviceId}/rotate-token`, { method: 'POST' });
        setCreatedTokenInfo({
            device_id: res.device_id,
            token: res.device_token,
            endpoint: `https://mivora.agronex.id/api/v1/devices/${res.device_id}/telemetry`,
        });
        setNotice(res.message);
        loadAll();
    };

    const saveCalibration = async (e) => {
        e.preventDefault();
        const isSensor = calForm.component === 'ph_sensor' || calForm.component === 'tds_sensor';
        const values = isSensor
            ? { slope: Number(calForm.slope), calibration_offset: Number(calForm.offset) }
            : {
                  flow_ml_per_sec: Number(calForm.flow_ml_sec),
                  test_duration_sec: Number(calForm.test_duration_sec),
                  measured_volume_ml: Number(calForm.measured_volume_ml),
              };
        const res = await apiRequest('/calibrations', {
            method: 'POST',
            body: {
                device_id: selectedDevice.device_id,
                component: calForm.component,
                method: calForm.method,
                values,
                notes: calForm.notes,
            },
        });
        setNotice(res.message);
        setShowCalForm(false);
        loadAll();
    };

    const copyText = (text) => {
        navigator.clipboard?.writeText(text);
        setNotice('Disalin ke clipboard!');
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <Cpu className="w-4 h-4" /> Admin Console — Multi-Device Registry
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        Manajemen Unit Perangkat & Kalibrasi
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Daftarkan unit MIVORA tambahan (A002, A003, dst.) atau produk AGRONEX lainnya dengan token autentikasi unik per perangkat.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setShowCalForm(!showCalForm)}
                        className="px-3.5 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold text-[#3d4d23] hover:bg-[#f4f7ef] inline-flex items-center gap-1.5"
                    >
                        <Sliders className="w-3.5 h-3.5" /> Catat Kalibrasi
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowRegister(!showRegister)}
                        className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                        <Plus className="w-4 h-4" /> Daftarkan Alat Baru
                    </button>
                </div>
            </div>

            {notice && (
                <div className="px-4 py-3 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-xs font-semibold text-[#323f1e]">
                    {notice}
                </div>
            )}

            {/* Newly Issued Device Token Box */}
            {createdTokenInfo && (
                <div className="bg-[#293419] text-white rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="text-sm font-extrabold flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-[#b7d683]" />
                            Kredensial ESP8266 — {createdTokenInfo.device_id}
                        </div>
                        <button
                            type="button"
                            onClick={() => setCreatedTokenInfo(null)}
                            className="text-xs text-white/70 hover:text-white"
                        >
                            Tutup
                        </button>
                    </div>
                    <p className="text-xs text-white/80">
                        Salin token ini sekarang dan masukkan pada portal setup ESP8266 (<code>192.168.4.1</code>) atau konstanta firmware. Token hanya ditampilkan satu kali.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="text-[10px] uppercase text-[#c7e09b]">X-Device-Token</div>
                                <div className="font-mono font-bold truncate">{createdTokenInfo.token}</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => copyText(createdTokenInfo.token)}
                                className="p-2 rounded-lg bg-white/15 hover:bg-white/25"
                            >
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="text-[10px] uppercase text-[#c7e09b]">Endpoint Telemetry</div>
                                <div className="font-mono truncate">{createdTokenInfo.endpoint}</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => copyText(createdTokenInfo.endpoint)}
                                className="p-2 rounded-lg bg-white/15 hover:bg-white/25"
                            >
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Register New Device Form */}
            {showRegister && (
                <form onSubmit={registerDevice} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#1a2417]">Registrasi Unit Perangkat Baru</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Produk</label>
                            <input
                                type="text"
                                required
                                value={regForm.product_id}
                                onChange={(e) => setRegForm({ ...regForm, product_id: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Kode Unit (misal A002)</label>
                            <input
                                type="text"
                                required
                                value={regForm.unit_code}
                                onChange={(e) => setRegForm({ ...regForm, unit_code: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold uppercase"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Nama Tampilan Unit</label>
                            <input
                                type="text"
                                required
                                value={regForm.name}
                                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setShowRegister(false)}
                            className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold"
                        >
                            Buat Unit & Generate Token ESP8266
                        </button>
                    </div>
                </form>
            )}

            {/* Calibration Form */}
            {showCalForm && (
                <form onSubmit={saveCalibration} className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#1a2417]">
                        Tambah Catatan Kalibrasi — {selectedDevice?.device_id}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Komponen</label>
                            <select
                                value={calForm.component}
                                onChange={(e) => setCalForm({ ...calForm, component: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-semibold"
                            >
                                <option value="ph_sensor">Sensor pH (A1)</option>
                                <option value="tds_sensor">Sensor TDS/EC (A0)</option>
                                <option value="pump_a">Pompa A (Transfer)</option>
                                <option value="pump_b">Pompa B (Irigasi)</option>
                                <option value="pump_c">Pompa C (Return)</option>
                                <option value="pump_d">Pompa D (Drain)</option>
                                <option value="dose_a">Dosing Pump A</option>
                                <option value="dose_b">Dosing Pump B</option>
                            </select>
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-[#42503e] mb-1">Metode Kalibrasi</label>
                            <input
                                type="text"
                                required
                                value={calForm.method}
                                onChange={(e) => setCalForm({ ...calForm, method: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs"
                            />
                        </div>
                        {calForm.component === 'ph_sensor' || calForm.component === 'tds_sensor' ? (
                            <>
                                <div>
                                    <label className="block text-xs font-semibold text-[#42503e] mb-1">Slope</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={calForm.slope}
                                        onChange={(e) => setCalForm({ ...calForm, slope: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#42503e] mb-1">Calibration Offset</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={calForm.offset}
                                        onChange={(e) => setCalForm({ ...calForm, offset: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div>
                                    <label className="block text-xs font-semibold text-[#42503e] mb-1">Debit (mL/detik)</label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={calForm.flow_ml_sec}
                                        onChange={(e) => setCalForm({ ...calForm, flow_ml_sec: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#42503e] mb-1">Durasi Uji (detik)</label>
                                    <input
                                        type="number"
                                        value={calForm.test_duration_sec}
                                        onChange={(e) => setCalForm({ ...calForm, test_duration_sec: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#42503e] mb-1">Volume Terukur (mL)</label>
                                    <input
                                        type="number"
                                        value={calForm.measured_volume_ml}
                                        onChange={(e) => setCalForm({ ...calForm, measured_volume_ml: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] text-xs font-mono"
                                    />
                                </div>
                            </>
                        )}
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowCalForm(false)} className="px-4 py-2 rounded-xl border border-[#dce4d3] text-xs font-bold">
                            Batal
                        </button>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#5c7335] text-white text-xs font-bold">
                            Simpan Kalibrasi
                        </button>
                    </div>
                </form>
            )}

            {/* Registered Devices Table */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <h3 className="text-sm font-bold text-[#1a2417] mb-3">Daftar Semua Unit Terdaftar ({devices.length})</h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="text-[11px] uppercase text-[#6a7765] border-b border-[#eef2ea]">
                            <tr>
                                <th className="py-2 pr-3">Device ID</th>
                                <th className="py-2 pr-3">Nama & Produk</th>
                                <th className="py-2 pr-3">Firmware / HW</th>
                                <th className="py-2 pr-3">Koneksi</th>
                                <th className="py-2 pr-3">Token Hint</th>
                                <th className="py-2 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f1f5ec]">
                            {devices.map((d) => (
                                <tr key={d.id}>
                                    <td className="py-3 pr-3 font-mono font-bold text-[#3d4d23]">{d.device_id}</td>
                                    <td className="py-3 pr-3">
                                        <div className="font-bold text-[#1a2417]">{d.name}</div>
                                        <div className="text-[11px] text-[#6a7765]">{d.product_id} • {d.site?.name}</div>
                                    </td>
                                    <td className="py-3 pr-3 font-mono text-[11px] text-[#596654]">
                                        v{d.firmware_version} / {d.hardware_revision}
                                    </td>
                                    <td className="py-3 pr-3">
                                        <div className="inline-flex items-center gap-1.5 font-bold uppercase text-[10px]">
                                            <Wifi className={`w-3.5 h-3.5 ${d.computed_status === 'online' ? 'text-[#5c7335]' : 'text-slate-400'}`} />
                                            <span>{d.computed_status}</span>
                                        </div>
                                        <div className="text-[10px] text-[#7a8775]">{formatRelativeTime(d.last_seen_at)}</div>
                                    </td>
                                    <td className="py-3 pr-3 font-mono text-[11px] text-[#6a7765]">{d.api_token_hint}</td>
                                    <td className="py-3 text-right">
                                        <button
                                            type="button"
                                            onClick={() => rotateToken(d.device_id)}
                                            className="px-3 py-1.5 rounded-lg border border-[#dce4d3] hover:border-[#5c7335] text-[11px] font-bold text-[#3d4d23]"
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

            {/* Calibration History */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                <h3 className="text-sm font-bold text-[#1a2417] mb-3">
                    Riwayat Kalibrasi — {selectedDevice?.device_id}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {calibrations.map((c) => (
                        <div key={c.id} className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e3eadc] text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="font-mono font-bold text-[#5c7335] uppercase">{c.component}</span>
                                <span className="text-[10px] text-[#7a8775]">{formatTime(c.performed_at)}</span>
                            </div>
                            <div className="font-semibold text-[#1a2417]">{c.method}</div>
                            <div className="font-mono text-[11px] text-[#42503e] bg-white p-2 rounded-lg border border-[#eef2ea]">
                                {JSON.stringify(c.values)}
                            </div>
                            {c.notes && <div className="text-[11px] text-[#6a7765]">{c.notes}</div>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

