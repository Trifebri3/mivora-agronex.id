# mivora-agronex.id

**AGRONEX MIVORA — Intelligent Microgreen Cultivation Platform**
*Grow More. Waste Less.*

Web Application (Laravel 13 + React/Vite + Tailwind CSS v4 SPA/PWA) untuk platform budidaya microgreen cerdas **AGRONEX MIVORA** (`https://mivora.agronex.id`).

## Fitur Utama
- **Simple User Workspace (Asisten Berkebun)**: Beranda ramah pengguna/lansia, Monitoring Sensor Live (pH, TDS, EC, Suhu Air, Suhu Udara, Kelembapan, Cahaya), Kebun Saya (katalog 8 varietas tervalidasi + *Cultivation Planner* otomatis), Jadwal, Riwayat, Bantuan (Asisten AGRONEX), Mode Operasi (Otomatis / Pendampingan / Manual 8 Relay: 4 Pompa Biasa, 2 Pompa Dosing, 2 Lampu), Pengaturan Laporan Email Harian, Bot WhatsApp AGRONEX, dan File Proyek Privat.
- **Super Admin Console**: Manajemen Multi-Device (`1 User → N Devices`), API Integration & Request Logs, Manajemen User, Advanced Data Explorer & Ekspor Dataset, serta **AI & ML Laboratory** (pelatihan model Scikit-learn, evaluasi visual Confusion Matrix/Feature Importance/Actual vs Predicted, uji inference simulator, approve/deploy/rollback terkontrol).
- **IoT Device API (`v1`)**: Telemetry ingestion dengan deduplikasi idempoten untuk antrean offline ESP32/ESP8266, heartbeat, konfigurasi, perintah aktuator dengan safety interlock, dan command acknowledgement.

## Instalasi Lokal / Produksi
```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
npm run build
```
