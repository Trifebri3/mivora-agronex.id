import React, { useState } from 'react';
import {
    Activity,
    CalendarDays,
    ChevronDown,
    HelpCircle,
    History,
    Home,
    LogOut,
    Menu,
    RefreshCw,
    Settings,
    Sprout,
    Wifi,
    WifiOff,
    X,
} from 'lucide-react';

// Core User Menus — Simple, Warm, Human-Centered + Direct Sensor Monitoring
const USER_NAV = [
    { id: 'home', label: 'Beranda', short: 'Beranda', icon: Home },
    { id: 'monitoring', label: 'Monitoring Sensor', short: 'Monitoring', icon: Activity },
    { id: 'garden', label: 'Kebun Saya', short: 'Kebun', icon: Sprout },
    { id: 'schedule', label: 'Jadwal', short: 'Jadwal', icon: CalendarDays },
    { id: 'history', label: 'Riwayat', short: 'Riwayat', icon: History },
    { id: 'help', label: 'Bantuan', short: 'Bantuan', icon: HelpCircle },
];

export default function Layout({
    user,
    devices = [],
    selectedDevice,
    onSelectDevice,
    activePage,
    onNavigate,
    onRefresh,
    refreshing,
    onLogout,
    pendingRecommendationsCount = 0,
    textSize = 'normal',
    children,
}) {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const status = selectedDevice?.computed_status || 'offline';

    const statusBadge = {
        online: { label: 'Terhubung', cls: 'bg-[#edf5e1] text-[#2f3d19] border-[#c8dca9]', dot: 'bg-[#5c7335]' },
        degraded: { label: 'Perlu Cek', cls: 'bg-amber-50 text-amber-900 border-amber-200', dot: 'bg-amber-500' },
        offline: { label: 'Terputus', cls: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
    }[status] || { label: 'Terputus', cls: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' };

    const handleNav = (id) => {
        onNavigate(id);
        setDrawerOpen(false);
    };

    const NavItems = () => (
        <div className="space-y-1.5">
            {USER_NAV.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-base font-bold transition-all ${
                            active
                                ? 'bg-[#5c7335] text-white shadow-sm shadow-[#5c7335]/20'
                                : 'text-[#3b4837] hover:bg-[#f4f7ef] hover:text-[#293419]'
                        }`}
                    >
                        <span className="flex items-center gap-3">
                            <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-[#5c7335]'}`} />
                            <span>{item.label}</span>
                        </span>
                        {item.id === 'home' && pendingRecommendationsCount > 0 && (
                            <span
                                className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                                    active ? 'bg-white/20 text-white' : 'bg-[#5c7335]/15 text-[#3d4d23]'
                                }`}
                            >
                                {pendingRecommendationsCount}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );

    return (
        <div className={`min-h-screen bg-[#f8faf6] flex flex-col lg:flex-row ${textSize === 'large' ? 'mivora-text-large' : ''}`}>
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-white border-r border-[#e6ece0] z-30">
                <div className="px-5 py-5 border-b border-[#eef2ea]">
                    <img src="/logoagronex.png" alt="AGRONEX Nusantara" className="h-9 w-auto object-contain" />
                    <div className="mt-3 bg-[#f4f7ef] border border-[#dfe7d2] rounded-2xl px-3.5 py-2.5">
                        <div className="text-xs font-extrabold text-[#3d4d23]">Asisten Kebun MIVORA</div>
                        <div className="text-xs text-[#596654]">Grow More. Waste Less.</div>
                    </div>
                </div>

                {/* Friendly Garden / Unit Switcher (only shown prominently when user has devices) */}
                {devices.length > 1 && (
                    <div className="px-4 pt-4 pb-2">
                        <label className="block text-xs font-bold text-[#596654] mb-1.5 px-1">
                            Pilih Kebun Anda ({devices.length})
                        </label>
                        <div className="relative">
                            <select
                                value={selectedDevice?.device_id || ''}
                                onChange={(e) => onSelectDevice(e.target.value)}
                                className="w-full appearance-none bg-[#f8faf6] border border-[#dce4d3] hover:border-[#5c7335] rounded-2xl pl-3.5 pr-9 py-2.5 text-sm font-bold text-[#1a2417] focus:outline-none focus:ring-2 focus:ring-[#5c7335]/25"
                            >
                                {devices.map((d) => (
                                    <option key={d.device_id} value={d.device_id}>
                                        {d.name}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="w-4 h-4 text-[#5c7335] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    </div>
                )}

                <nav className="flex-1 overflow-y-auto px-4 py-4">
                    <NavItems />
                </nav>

                {/* Secondary Settings + Account Footer */}
                <div className="p-4 border-t border-[#eef2ea] bg-[#fbfcf9] space-y-3">
                    <button
                        type="button"
                        onClick={() => handleNav('settings')}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-bold border transition-all ${
                            activePage === 'settings'
                                ? 'bg-[#3d4d23] text-white border-[#3d4d23]'
                                : 'bg-white text-[#42503e] border-[#dce4d3] hover:bg-[#f4f7ef]'
                        }`}
                    >
                        <Settings className={`w-4 h-4 ${activePage === 'settings' ? 'text-white' : 'text-[#5c7335]'}`} />
                        <span>Pengaturan</span>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1a2417] truncate">{user?.name}</div>
                            <div className="text-xs text-[#6a7765] truncate">{user?.email}</div>
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            title="Keluar"
                            className="p-2 rounded-xl text-[#6a7765] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Mobile Drawer */}
            {drawerOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div className="fixed inset-0 bg-black/30 backdrop-blur-[1px]" onClick={() => setDrawerOpen(false)} />
                    <div className="relative w-76 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
                        <div className="px-4 py-4 border-b border-[#eef2ea] flex items-center justify-between">
                            <img src="/logoagronex.png" alt="AGRONEX" className="h-8 w-auto" />
                            <button
                                type="button"
                                onClick={() => setDrawerOpen(false)}
                                className="p-2 rounded-xl text-[#596654] hover:bg-[#f4f7ef]"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        {devices.length > 1 && (
                            <div className="p-4 border-b border-[#eef2ea]">
                                <label className="block text-xs font-bold text-[#596654] mb-1.5">
                                    Pilih Kebun ({devices.length})
                                </label>
                                <select
                                    value={selectedDevice?.device_id || ''}
                                    onChange={(e) => {
                                        onSelectDevice(e.target.value);
                                        setDrawerOpen(false);
                                    }}
                                    className="w-full bg-[#f8faf6] border border-[#dce4d3] rounded-2xl px-3 py-2.5 text-sm font-bold text-[#1a2417]"
                                >
                                    {devices.map((d) => (
                                        <option key={d.device_id} value={d.device_id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <nav className="flex-1 overflow-y-auto p-4 space-y-4">
                            <NavItems />
                            <div className="pt-3 border-t border-[#eef2ea]">
                                <button
                                    type="button"
                                    onClick={() => handleNav('settings')}
                                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold border ${
                                        activePage === 'settings'
                                            ? 'bg-[#3d4d23] text-white border-[#3d4d23]'
                                            : 'bg-[#fbfcf9] text-[#42503e] border-[#dce4d3]'
                                    }`}
                                >
                                    <Settings className="w-4 h-4" /> Pengaturan (Teks, Email, WA, Proyek)
                                </button>
                            </div>
                        </nav>
                        <div className="p-4 border-t border-[#eef2ea] flex items-center justify-between">
                            <div className="min-w-0">
                                <div className="text-sm font-bold truncate">{user?.name}</div>
                                <div className="text-xs text-[#6a7765] truncate">{user?.email}</div>
                            </div>
                            <button
                                type="button"
                                onClick={onLogout}
                                className="flex items-center gap-1.5 text-xs font-bold text-rose-600 px-3 py-2 rounded-xl bg-rose-50"
                            >
                                <LogOut className="w-4 h-4" /> Keluar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Main Content */}
            <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
                <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#e6ece0]">
                    <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setDrawerOpen(true)}
                                aria-label="Buka menu"
                                className="lg:hidden p-2 -ml-2 rounded-xl text-[#42503e] hover:bg-[#f4f7ef]"
                            >
                                <Menu className="w-5 h-5" />
                            </button>
                            <img src="/logo.svg" alt="MIVORA" className="lg:hidden h-8 w-8 object-contain shrink-0" />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h1 className="text-sm sm:text-base font-extrabold text-[#1a2417] truncate">
                                        {selectedDevice?.name || 'Kebun AGRONEX MIVORA'}
                                    </h1>
                                    {selectedDevice && (
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusBadge.cls}`}
                                        >
                                            {status === 'online' ? (
                                                <Wifi className="w-3 h-3 text-[#5c7335]" />
                                            ) : (
                                                <WifiOff className="w-3 h-3" />
                                            )}
                                            {statusBadge.label}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={onRefresh}
                                disabled={refreshing}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-[#dce4d3] bg-white text-[#3d4d23] hover:bg-[#f4f7ef]"
                            >
                                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                                <span className="hidden sm:inline">Perbarui</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleNav('settings')}
                                aria-label="Pengaturan"
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                                    activePage === 'settings'
                                        ? 'bg-[#5c7335] text-white border-[#5c7335]'
                                        : 'border-[#dce4d3] bg-white text-[#3d4d23] hover:bg-[#f4f7ef]'
                                }`}
                            >
                                <Settings className="w-4 h-4" />
                                <span className="hidden sm:inline">Pengaturan</span>
                            </button>
                        </div>
                    </div>
                </header>

                <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 max-w-5xl w-full mx-auto">
                    {children}
                </main>

                {/* Mobile Bottom Bar */}
                <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-[#e6ece0] z-30 px-1.5 py-2">
                    <div className="grid grid-cols-6 gap-0.5">
                        {USER_NAV.map((item) => {
                            const Icon = item.icon;
                            const active = activePage === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleNav(item.id)}
                                    className={`flex flex-col items-center justify-center py-1.5 rounded-2xl text-[11px] font-bold transition-colors ${
                                        active ? 'text-[#5c7335] bg-[#f4f7ef]' : 'text-[#6a7765]'
                                    }`}
                                >
                                    <Icon className="w-5 h-5 mb-0.5" />
                                    <span>{item.short}</span>
                                </button>
                            );
                        })}
                    </div>
                </nav>
            </div>
        </div>
    );
}
