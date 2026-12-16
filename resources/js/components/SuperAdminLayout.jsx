import React, { useState } from 'react';
import {
    BrainCircuit,
    Cpu,
    Database,
    FolderLock,
    LayoutDashboard,
    LogOut,
    Menu,
    Radio,
    RefreshCw,
    ShieldCheck,
    Users,
    Webhook,
    X,
    Zap,
} from 'lucide-react';

const SUPER_ADMIN_NAV = [
    { id: 'sa-overview', label: 'Dashboard Super Admin', short: 'Overview', icon: LayoutDashboard },
    { id: 'sa-devices', label: 'Device & Assignment', short: 'Devices', icon: Cpu },
    { id: 'sa-api', label: 'API Integration', short: 'API', icon: Webhook },
    { id: 'sa-users', label: 'User Management', short: 'Users', icon: Users },
    { id: 'sa-data', label: 'Data TA & AI Analytics', short: 'Data TA', icon: Database },
    { id: 'sa-ai-lab', label: 'AI Intelligence Lab', short: 'AI Lab', icon: BrainCircuit },
    { id: 'sa-ahead', label: 'AHEAD Research Lab', short: 'AHEAD', icon: Zap },
    { id: 'sa-governance', label: 'Project Files & Audit', short: 'Audit', icon: FolderLock },
    { id: 'sa-live', label: 'Inspeksi Unit Live', short: 'Live', icon: Radio },
];

export default function SuperAdminLayout({
    user,
    activePage,
    onNavigate,
    onRefresh,
    refreshing,
    onLogout,
    children,
}) {
    const [drawerOpen, setDrawerOpen] = useState(false);

    const handleNav = (id) => {
        onNavigate(id);
        setDrawerOpen(false);
    };

    const NavList = () => (
        <div className="space-y-1">
            {SUPER_ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                            active
                                ? 'bg-[#5c7335] text-white shadow-sm shadow-[#5c7335]/20'
                                : 'text-[#42503e] hover:bg-[#f4f7ef] hover:text-[#293419]'
                        }`}
                    >
                        <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#5c7335]'}`} />
                        <span>{item.label}</span>
                    </button>
                );
            })}
        </div>
    );

    const currentTitle = SUPER_ADMIN_NAV.find((n) => n.id === activePage)?.label || 'Super Admin Console';

    return (
        <div className="min-h-screen bg-[#f8faf6] flex flex-col lg:flex-row">
            {/* Dedicated Super Admin Desktop Sidebar */}
            <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-white border-r border-[#e6ece0] z-30">
                <div className="px-5 py-5 border-b border-[#eef2ea]">
                    <img src="/logoagronex.png" alt="AGRONEX Nusantara" className="h-9 w-auto object-contain" />
                    <div className="mt-3 flex items-center justify-between bg-[#293419] text-white rounded-xl px-3 py-2.5">
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#b7d683]" />
                            <div>
                                <div className="text-[11px] font-extrabold uppercase tracking-wider">SUPER ADMIN</div>
                                <div className="text-[10px] text-white/75">Platform Control Center</div>
                            </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-[#d7ebb3]">
                            v1.0
                        </span>
                    </div>
                </div>

                <nav className="flex-1 overflow-y-auto px-4 py-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7a8775] px-2 mb-2">
                        Pusat Pengelolaan Platform
                    </div>
                    <NavList />
                </nav>

                <div className="p-4 border-t border-[#eef2ea] bg-[#fbfcf9]">
                    <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1a2417] truncate">{user?.name}</div>
                            <div className="text-[11px] text-[#5c7335] font-semibold truncate">{user?.email}</div>
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            title="Keluar"
                            className="p-2 rounded-lg text-[#6a7765] hover:text-rose-600 hover:bg-rose-50"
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
                    <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
                        <div className="px-4 py-4 border-b border-[#eef2ea] flex items-center justify-between">
                            <img src="/logoagronex.png" alt="AGRONEX" className="h-8 w-auto" />
                            <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 rounded-lg text-[#596654]">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <nav className="flex-1 overflow-y-auto p-4">
                            <NavList />
                        </nav>
                        <div className="p-4 border-t border-[#eef2ea] flex items-center justify-between">
                            <div className="min-w-0">
                                <div className="text-xs font-bold truncate">{user?.name}</div>
                                <div className="text-[10px] text-[#5c7335] uppercase font-bold">Super Admin</div>
                            </div>
                            <button
                                type="button"
                                onClick={onLogout}
                                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-bold inline-flex items-center gap-1"
                            >
                                <LogOut className="w-3.5 h-3.5" /> Keluar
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
                                className="lg:hidden p-2 -ml-2 rounded-xl text-[#42503e] hover:bg-[#f4f7ef]"
                            >
                                <Menu className="w-5 h-5" />
                            </button>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h1 className="text-sm sm:text-base font-extrabold text-[#1a2417] truncate">
                                        {currentTitle}
                                    </h1>
                                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#edf5e1] text-[#3d4d23] border border-[#c8dca9] text-[10px] font-bold">
                                        SUPER ADMIN
                                    </span>
                                </div>
                                <div className="hidden sm:block text-xs text-[#6a7765]">
                                    AGRONEX MIVORA Multi-User & Multi-Device Platform • mivora.agronex.id
                                </div>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onRefresh}
                            disabled={refreshing}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#dce4d3] bg-white text-[#3d4d23] hover:bg-[#f4f7ef]"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                            <span>Muat Ulang</span>
                        </button>
                    </div>
                </header>

                <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
                    {children}
                </main>

                {/* Mobile Bottom Nav */}
                <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-[#e6ece0] z-30 px-2 py-1.5">
                    <div className="grid grid-cols-5 gap-1">
                        {SUPER_ADMIN_NAV.slice(0, 5).map((item) => {
                            const Icon = item.icon;
                            const active = activePage === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleNav(item.id)}
                                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold ${
                                        active ? 'text-[#5c7335] bg-[#f4f7ef]' : 'text-[#6a7765]'
                                    }`}
                                >
                                    <Icon className="w-4 h-4 mb-0.5" />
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

