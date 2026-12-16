const TOKEN_KEY = 'mivora_auth_token';
const DEVICE_KEY = 'mivora_selected_device';

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    if (token) {
        localStorage.setItem(TOKEN_KEY, token);
    } else {
        localStorage.removeItem(TOKEN_KEY);
    }
}

export function getSavedDeviceId() {
    return localStorage.getItem(DEVICE_KEY);
}

export function saveDeviceId(id) {
    if (id) {
        localStorage.setItem(DEVICE_KEY, id);
    }
}

export async function apiRequest(path, { method = 'GET', body = null, query = null } = {}) {
    let url = `/api/v1${path}`;
    if (query) {
        const params = new URLSearchParams();
        Object.entries(query).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== '') {
                params.append(k, String(v));
            }
        });
        const qs = params.toString();
        if (qs) url += `?${qs}`;
    }

    const headers = {
        Accept: 'application/json',
    };

    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    let payload;
    if (body !== null) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }

    const res = await fetch(url, { method, headers, body: payload });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && path !== '/auth/login') {
        setToken(null);
        window.dispatchEvent(new CustomEvent('mivora:unauthorized'));
    }

    if (!res.ok) {
        const err = new Error(data.message || `Permintaan gagal (${res.status})`);
        err.status = res.status;
        err.data = data;
        throw err;
    }

    return data;
}

export async function downloadCsv(path, query = {}, fallbackFilename = 'mivora-export.csv') {
    let url = `/api/v1${path}`;
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
    });
    if (params.toString()) url += `?${params.toString()}`;

    const token = getToken();
    const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!res.ok) {
        throw new Error('Gagal mengunduh file CSV.');
    }

    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
}

export async function apiUpload(path, formData) {
    const token = getToken();
    const res = await fetch(`/api/v1${path}`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.message || `Upload gagal (${res.status})`);
        err.status = res.status;
        throw err;
    }
    return data;
}

export function formatTime(iso, withSeconds = false) {
    if (!iso) return '—';
    try {
        return (
            new Intl.DateTimeFormat('id-ID', {
                timeZone: 'Asia/Jakarta',
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                ...(withSeconds ? { second: '2-digit' } : {}),
            }).format(new Date(iso)) + ' WIB'
        );
    } catch {
        return iso;
    }
}

export function formatShortHour(iso) {
    if (!iso) return '';
    try {
        return new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            hour: '2-digit',
            minute: '2-digit',
        }).format(new Date(iso));
    } catch {
        return '';
    }
}

export function formatRelativeTime(iso) {
    if (!iso) return 'Belum pernah terhubung';
    const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 10) return 'Baru saja';
    if (diffSec < 60) return `${diffSec} dtk lalu`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} mnt lalu`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} jam lalu`;
    return `${Math.floor(diffHr / 24)} hari lalu`;
}

export const ACTUATOR_META = [
    { key: 'pump_a', relay: 1, name: 'Pompa A', role: 'Transfer Chamber A → B', pin: 'D22', group: 'water' },
    { key: 'pump_b', relay: 2, name: 'Pompa B', role: 'Irigasi Chamber B → Tray 1 & 2', pin: 'D24', group: 'water' },
    { key: 'pump_c', relay: 3, name: 'Pompa C', role: 'Return Tray → Chamber B', pin: 'D26', group: 'water' },
    { key: 'pump_d', relay: 4, name: 'Pompa D', role: 'Drain / Buang Chamber B', pin: 'D28', group: 'water', danger: true },
    { key: 'dose_a', relay: 5, name: 'Dosing A', role: 'Stok Nutrisi A ke Chamber B', pin: 'D30', group: 'nutrient' },
    { key: 'dose_b', relay: 6, name: 'Dosing B', role: 'Stok Nutrisi B ke Chamber B', pin: 'D32', group: 'nutrient' },
    { key: 'tray_1_light', relay: 7, name: 'Lampu Tray 1', role: 'Grow Light Level Atas', pin: 'D34', group: 'lighting' },
    { key: 'tray_2_light', relay: 8, name: 'Lampu Tray 2', role: 'Grow Light Level Bawah', pin: 'D36', group: 'lighting' },
];

export const STAGE_LABELS = {
    germination: 'Germinasi',
    blackout: 'Blackout',
    light_exposure: 'Pencahayaan',
    harvest: 'Siap Panen',
};

