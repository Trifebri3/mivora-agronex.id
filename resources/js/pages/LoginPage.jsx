import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, Sprout, User } from 'lucide-react';
import { apiRequest, setToken } from '../lib/api';

export default function LoginPage({ onSuccess }) {
    const [email, setEmail] = useState('user001@agronex.id');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await apiRequest('/auth/login', {
                method: 'POST',
                body: { email, password, device_name: 'mivora-web-spa' },
            });
            setToken(res.token);
            onSuccess(res.user);
        } catch (err) {
            setError(err.message || 'Gagal masuk. Periksa kembali kredensial Anda.');
        } finally {
            setLoading(false);
        }
    };

    const fillAccount = (which) => {
        if (which === 'super_admin') {
            setEmail('admin@agronex.id');
            setPassword('agronex2026');
        } else {
            setEmail('user001@agronex.id');
            setPassword('mivora2026');
        }
    };

    return (
        <div className="min-h-screen bg-[#f8faf6] flex flex-col justify-center items-center p-4 sm:p-6">
            <div className="w-full max-w-md">
                <div className="bg-white rounded-3xl border border-[#e3eadc] shadow-xl shadow-[#5c7335]/5 p-7 sm:p-9">
                    <div className="flex flex-col items-center text-center mb-7">
                        <img src="/logoagronex.png" alt="AGRONEX Nusantara" className="h-12 w-auto object-contain mb-4" />
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f4f7ef] border border-[#dce6cd] text-xs font-bold text-[#5c7335] tracking-wide mb-2">
                            <Sprout className="w-3.5 h-3.5" />
                            MIVORA MULTI-USER PLATFORM
                        </div>
                        <p className="text-sm text-[#596654]">
                            Setiap role masuk ke dashboard dan ruang file proyek yang terisolasi.
                        </p>
                    </div>

                    {error && (
                        <div className="mb-4 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-[#3d4d23] mb-1.5">Email Akun</label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-[#7a8775] absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm focus:bg-white focus:outline-none focus:border-[#5c7335]"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#3d4d23] mb-1.5">Kata Sandi</label>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-[#7a8775] absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-sm focus:bg-white focus:outline-none focus:border-[#5c7335]"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-[#5c7335]/20 disabled:opacity-60"
                        >
                            <span>{loading ? 'Memverifikasi...' : 'Masuk ke Platform'}</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    </form>

                    <div className="mt-6 pt-5 border-t border-[#eef2ea]">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7a8775] mb-2.5 text-center">
                            Pilih Akses Akun
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => fillAccount('user001')}
                                className="flex flex-col items-center gap-1 py-2.5 px-3 rounded-xl border border-[#dce4d3] bg-[#f8faf6] hover:border-[#5c7335] text-xs font-bold text-[#3d4d23]"
                            >
                                <User className="w-4 h-4 text-[#5c7335]" />
                                User 001 (Alat 1)
                            </button>
                            <button
                                type="button"
                                onClick={() => fillAccount('super_admin')}
                                className="flex flex-col items-center gap-1 py-2.5 px-3 rounded-xl border border-[#dce4d3] bg-[#f8faf6] hover:border-[#5c7335] text-xs font-bold text-[#3d4d23]"
                            >
                                <ShieldCheck className="w-4 h-4 text-[#5c7335]" />
                                Super Admin
                            </button>
                        </div>
                    </div>
                </div>

                <div className="mt-5 text-center text-xs text-[#6a7765]">
                    <strong>mivora.agronex.id</strong> • Intelligent Microgreen Cultivation System
                </div>
            </div>
        </div>
    );
}
