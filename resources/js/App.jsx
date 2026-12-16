import React, { useCallback, useEffect, useState } from 'react';
import Layout from './components/Layout';
import SuperAdminLayout from './components/SuperAdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import MonitoringPage from './pages/MonitoringPage';
import UserHomePage from './pages/user/UserHomePage';
import MyGardenPage from './pages/user/MyGardenPage';
import SchedulePage from './pages/user/SchedulePage';
import HistoryPage from './pages/user/HistoryPage';
import HelpPage from './pages/user/HelpPage';
import UserSettingsPage from './pages/user/UserSettingsPage';
import SuperAdminDashboardPage from './pages/superadmin/SuperAdminDashboardPage';
import SuperAdminDevicesPage from './pages/superadmin/SuperAdminDevicesPage';
import SuperAdminApiPage from './pages/superadmin/SuperAdminApiPage';
import SuperAdminUsersPage from './pages/superadmin/SuperAdminUsersPage';
import SuperAdminDataPage from './pages/superadmin/SuperAdminDataPage';
import SuperAdminAiLabPage from './pages/superadmin/SuperAdminAiLabPage';
import SuperAdminAheadLabPage from './pages/superadmin/SuperAdminAheadLabPage';
import SuperAdminGovernancePage from './pages/superadmin/SuperAdminGovernancePage';
import { apiRequest, getSavedDeviceId, getToken, saveDeviceId, setToken } from './lib/api';

export default function App() {
    const [user, setUser] = useState(null);
    const [authChecked, setAuthChecked] = useState(false);

    // Super Admin State
    const [saPage, setSaPage] = useState('sa-overview');
    const [saRefreshSignal, setSaRefreshSignal] = useState(0);

    // User Workspace State (Simple Gardening Assistant)
    const [activePage, setActivePage] = useState('home');
    const [selectedDeviceId, setSelectedDeviceId] = useState(getSavedDeviceId() || '');
    const [garden, setGarden] = useState(null);
    const [dashboard, setDashboard] = useState(null);
    const [uiPreferences, setUiPreferences] = useState({ text_size: 'normal', show_advanced_metrics: false });
    const [refreshing, setRefreshing] = useState(false);
    const [toast, setToast] = useState(null);

    const isSuperAdmin = user?.role === 'super_admin' || user?.role === 'admin';

    const showToast = (msg, type = 'info') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 4000);
    };

    const loadGarden = useCallback(
        async (deviceIdOverride = null, silent = false) => {
            if (!silent) setRefreshing(true);
            try {
                const targetId = deviceIdOverride !== null ? deviceIdOverride : selectedDeviceId;
                const res = await apiRequest('/garden/home', {
                    query: targetId ? { device_id: targetId } : null,
                });
                setGarden(res);
                if (res.ui_preferences) {
                    setUiPreferences(res.ui_preferences);
                }
                if (res.selected_device?.device_id) {
                    setSelectedDeviceId(res.selected_device.device_id);
                    saveDeviceId(res.selected_device.device_id);
                }
            } catch (err) {
                if (err.status !== 401) {
                    showToast('Data kebun belum dapat diperbarui. Silakan coba lagi sebentar lagi.', 'error');
                }
            } finally {
                if (!silent) setRefreshing(false);
            }
        },
        [selectedDeviceId]
    );

    const loadDashboard = useCallback(
        async (deviceIdOverride = null, silent = false) => {
            if (!silent) setRefreshing(true);
            try {
                const targetId = deviceIdOverride !== null ? deviceIdOverride : selectedDeviceId;
                const res = await apiRequest('/dashboard', {
                    query: targetId ? { device_id: targetId } : null,
                });
                setDashboard(res);
                if (res.selected_device?.device_id) {
                    setSelectedDeviceId(res.selected_device.device_id);
                    saveDeviceId(res.selected_device.device_id);
                }
            } catch (err) {
                if (err.status !== 401 && !silent) {
                    showToast('Detail perangkat belum dapat dimuat saat ini.', 'error');
                }
            } finally {
                if (!silent) setRefreshing(false);
            }
        },
        [selectedDeviceId]
    );

    useEffect(() => {
        const handleUnauthorized = () => {
            setUser(null);
            setGarden(null);
            setDashboard(null);
            setActivePage('home');
            setSaPage('sa-overview');
        };
        window.addEventListener('mivora:unauthorized', handleUnauthorized);

        if (!getToken()) {
            setAuthChecked(true);
        } else {
            apiRequest('/auth/me')
                .then((res) => {
                    setUser(res.user);
                    if (res.user?.ui_preferences) {
                        setUiPreferences(res.user.ui_preferences);
                    }
                })
                .catch(() => setToken(null))
                .finally(() => setAuthChecked(true));
        }

        return () => window.removeEventListener('mivora:unauthorized', handleUnauthorized);
    }, []);

    // Auto-sync for User Workspace vs Super Admin Live Inspection
    useEffect(() => {
        if (!user) return;
        if (isSuperAdmin) {
            if (saPage === 'sa-live') {
                loadDashboard();
                const interval = setInterval(() => loadDashboard(null, true), 10000);
                return () => clearInterval(interval);
            }
            return;
        }

        loadGarden();
        const interval = setInterval(() => loadGarden(null, true), 4000);
        return () => clearInterval(interval);
    }, [user, isSuperAdmin, saPage, selectedDeviceId]);

    // Load detailed dashboard lazily when User opens Monitoring or Settings
    useEffect(() => {
        if (!user || isSuperAdmin) return;
        if (activePage === 'settings' || activePage === 'monitoring') {
            loadDashboard(null, true);
        }
    }, [user, isSuperAdmin, activePage, selectedDeviceId]);

    const handleSelectDevice = (deviceId) => {
        setSelectedDeviceId(deviceId);
        saveDeviceId(deviceId);
        if (isSuperAdmin) {
            loadDashboard(deviceId);
        } else {
            loadGarden(deviceId);
            if (activePage === 'settings') {
                loadDashboard(deviceId, true);
            }
        }
    };

    const handleLogout = async () => {
        try {
            await apiRequest('/auth/logout', { method: 'POST' });
        } catch {
            // ignore
        }
        setToken(null);
        setUser(null);
        setGarden(null);
        setDashboard(null);
        setActivePage('home');
        setSaPage('sa-overview');
    };

    const handleEmergencyStop = async () => {
        const deviceId = garden?.selected_device?.device_id || dashboard?.selected_device?.device_id;
        if (!deviceId) return;
        if (
            !window.confirm(
                'Hentikan seluruh pompa dan lampu pada kebun ini sekarang? Anda dapat mengaktifkannya kembali kapan saja.'
            )
        ) {
            return;
        }
        try {
            await apiRequest(`/devices/${deviceId}/commands`, {
                method: 'POST',
                body: { command_type: 'emergency_stop', payload: {} },
            });
            showToast('Perintah penghentian telah dikirim. Sistem sedang mematikan seluruh pompa dan lampu dengan aman.', 'error');
            loadGarden(null, true);
            loadDashboard(null, true);
        } catch {
            showToast('Perintah penghentian belum dapat dikirim. Mohon periksa koneksi kebun Anda.', 'error');
        }
    };

    if (!authChecked) {
        return (
            <div className="min-h-screen bg-[#f8faf6] flex flex-col items-center justify-center gap-3">
                <img src="/logo.svg" alt="AGRONEX MIVORA" className="w-14 h-14 animate-pulse" />
                <div className="text-sm font-bold text-[#5c7335]">Menyiapkan kebun AGRONEX MIVORA...</div>
            </div>
        );
    }

    if (!user) {
        return (
            <LoginPage
                onSuccess={(loggedInUser) => {
                    setUser(loggedInUser);
                    if (loggedInUser?.ui_preferences) {
                        setUiPreferences(loggedInUser.ui_preferences);
                    }
                    setActivePage('home');
                    setSaPage('sa-overview');
                }}
            />
        );
    }

    // =========================================================================
    // 1. DEDICATED SUPER ADMIN DASHBOARD & CONSOLE (100% Isolated & Technical)
    // =========================================================================
    if (isSuperAdmin) {
        const renderSuperAdminContent = () => {
            switch (saPage) {
                case 'sa-devices':
                    return <SuperAdminDevicesPage refreshSignal={saRefreshSignal} />;
                case 'sa-api':
                    return <SuperAdminApiPage refreshSignal={saRefreshSignal} />;
                case 'sa-users':
                    return <SuperAdminUsersPage refreshSignal={saRefreshSignal} />;
                case 'sa-data':
                    return <SuperAdminDataPage refreshSignal={saRefreshSignal} />;
                case 'sa-ai-lab':
                    return <SuperAdminAiLabPage refreshSignal={saRefreshSignal} />;
                case 'sa-ahead':
                    return <SuperAdminAheadLabPage refreshSignal={saRefreshSignal} />;
                case 'sa-governance':
                    return <SuperAdminGovernancePage refreshSignal={saRefreshSignal} />;
                case 'sa-live':
                    return (
                        <div className="space-y-4">
                            <div className="bg-white rounded-2xl border border-[#e6ece0] p-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-xs font-bold text-[#3d4d23]">
                                    Mode Inspeksi Live Perangkat (Super Admin)
                                </div>
                                <select
                                    value={dashboard?.selected_device?.device_id || ''}
                                    onChange={(e) => handleSelectDevice(e.target.value)}
                                    className="px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs font-bold"
                                >
                                    {(dashboard?.devices || []).map((d) => (
                                        <option key={d.device_id} value={d.device_id}>
                                            {d.unit_code} — {d.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {dashboard?.selected_device && (
                                <DashboardPage data={dashboard} onNavigate={() => setSaPage('sa-data')} />
                            )}
                        </div>
                    );
                case 'sa-overview':
                default:
                    return <SuperAdminDashboardPage refreshSignal={saRefreshSignal} onNavigate={setSaPage} />;
            }
        };

        return (
            <SuperAdminLayout
                user={user}
                activePage={saPage}
                onNavigate={setSaPage}
                onRefresh={() => {
                    setSaRefreshSignal((n) => n + 1);
                    if (saPage === 'sa-live') loadDashboard();
                }}
                refreshing={refreshing}
                onLogout={handleLogout}
            >
                {renderSuperAdminContent()}
            </SuperAdminLayout>
        );
    }

    // =========================================================================
    // 2. SIMPLE, WARM USER GARDENING ASSISTANT (5 Core Menus + Settings)
    // =========================================================================
    const selectedDevice = garden?.selected_device || null;
    const devices = garden?.devices || [];
    const pendingRecs = (garden?.recommendations || []).filter((r) => r.has_action).length;

    const handleUserRefresh = () => {
        loadGarden();
        if (activePage === 'settings') {
            loadDashboard(null, true);
        }
    };

    const renderUserPage = () => {
        if (activePage === 'settings') {
            return (
                <UserSettingsPage
                    user={user}
                    garden={garden}
                    dashboard={dashboard}
                    uiPreferences={uiPreferences}
                    onPreferencesUpdated={(prefs, tz) => {
                        setUiPreferences(prefs);
                        setUser((prev) => (prev ? { ...prev, ui_preferences: prefs, timezone: tz || prev.timezone } : prev));
                    }}
                    onRefresh={handleUserRefresh}
                    onEmergencyStop={handleEmergencyStop}
                />
            );
        }

        if (activePage === 'help') {
            return <HelpPage device={selectedDevice} />;
        }

        if (!garden && refreshing) {
            return (
                <div className="bg-white rounded-3xl border border-[#e3eadc] p-10 text-center text-sm font-semibold text-[#596654]">
                    Sedang memeriksa kondisi kebun Anda...
                </div>
            );
        }

        if (!selectedDevice && activePage !== 'home') {
            return (
                <div className="bg-white rounded-3xl border border-[#e3eadc] p-10 text-center space-y-2">
                    <div className="text-lg font-extrabold text-[#1a2417]">Kebun Anda belum terhubung</div>
                    <p className="text-sm text-[#596654]">
                        Silakan hubungi pengelola AGRONEX untuk menghubungkan perangkat kebun MIVORA ke akun Anda.
                    </p>
                </div>
            );
        }

        switch (activePage) {
            case 'monitoring':
                return <MonitoringPage device={dashboard?.selected_device || selectedDevice} />;
            case 'garden':
                return <MyGardenPage device={selectedDevice} onRefreshHome={() => loadGarden()} />;
            case 'schedule':
                return <SchedulePage device={selectedDevice} />;
            case 'history':
                return <HistoryPage device={selectedDevice} />;
            case 'home':
            default:
                return <UserHomePage garden={garden} onRefresh={() => loadGarden()} onNavigate={setActivePage} />;
        }
    };

    return (
        <Layout
            user={user}
            devices={devices}
            selectedDevice={selectedDevice}
            onSelectDevice={handleSelectDevice}
            activePage={activePage}
            onNavigate={setActivePage}
            onRefresh={handleUserRefresh}
            refreshing={refreshing}
            onLogout={handleLogout}
            pendingRecommendationsCount={pendingRecs}
            textSize={uiPreferences?.text_size || 'normal'}
        >
            {toast && (
                <div
                    className={`mb-4 px-4 py-3.5 rounded-2xl text-sm font-bold border shadow-xs ${
                        toast.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-[#edf5e1] border-[#c8dca9] text-[#2f3d19]'
                    }`}
                >
                    {toast.msg}
                </div>
            )}
            {renderUserPage()}
        </Layout>
    );
}
