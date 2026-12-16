import React, { useState } from 'react';
import { BookOpen, Bot, HelpCircle, PhoneCall, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const FAQS = [
    {
        q: 'Mengapa muncul bulu putih halus di dekat akar pada hari ke-2?',
        a: 'Itu biasanya adalah rambut akar halus yang sehat, terutama pada radish dan brokoli. Bedanya dengan jamur: rambut akar tumbuh rapi mengelilingi akar, tidak berbau apek, dan tidak seperti jaring laba-laba.',
    },
    {
        q: 'Apakah saya harus menyalakan lampu sejak hari pertama?',
        a: 'Tidak perlu. Di 2–4 hari pertama (masa perkecambahan), benih cukup berada di kondisi gelap/tertutup agar batang tumbuh seragam. Setelah kecambah muncul, AGRONEX membantu mengatur pencahayaan.',
    },
    {
        q: 'Apa yang harus dilakukan jika koneksi perangkat kebun terputus?',
        a: 'Tenang, perangkat tetap menjaga keamanan kebun secara otomatis di tempat. Periksa apakah Wi-Fi rumah menyala, lalu tunggu beberapa saat hingga perangkat terhubung kembali.',
    },
    {
        q: 'Kapan waktu terbaik memanen microgreen?',
        a: 'Biasanya antara hari ke-8 hingga hari ke-12 tergantung jenis tanaman, saat daun pertama terbuka segar dan batang berdiri tegak. Potong lembut menggunakan gunting bersih tepat di atas media.',
    },
];

export default function HelpPage({ device }) {
    const [question, setQuestion] = useState('');
    const [messages, setMessages] = useState([
        {
            from: 'bot',
            text: 'Halo! Saya Asisten AGRONEX. Ada yang bisa saya bantu seputar tanaman microgreen atau kebun Anda hari ini?',
        },
    ]);
    const [loading, setLoading] = useState(false);

    const ask = async (textOverride = null) => {
        const q = (textOverride ?? question).trim();
        if (!q) return;
        setQuestion('');
        setMessages((prev) => [...prev, { from: 'user', text: q }]);
        setLoading(true);
        try {
            const res = await apiRequest('/ai/assistant/ask', {
                method: 'POST',
                body: { question: q, device_id: device?.device_id },
            });
            setMessages((prev) => [...prev, { from: 'bot', text: res.answer }]);
        } catch {
            setMessages((prev) => [
                ...prev,
                {
                    from: 'bot',
                    text: 'Asisten pintar sedang sibuk sesaat. Jadwal dasar kebun Anda tetap berjalan dengan aman. Anda bisa membaca panduan di bawah atau coba tanya lagi sebentar lagi.',
                },
            ]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-[#e3eadc] p-6">
                <h2 className="text-2xl font-extrabold text-[#1a2417] flex items-center gap-2">
                    <HelpCircle className="w-6 h-6 text-[#5c7335]" /> Bantuan & Asisten AGRONEX
                </h2>
                <p className="text-sm text-[#596654] mt-1">
                    Tanyakan apa saja dengan bahasa sehari-hari, atau ikuti panduan singkat berkebun di bawah ini.
                </p>
            </div>

            {/* Friendly AGRONEX Assistant Chat */}
            <div className="bg-white rounded-3xl border border-[#e3eadc] overflow-hidden">
                <div className="px-5 py-4 bg-[#5c7335] text-white flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
                        <Bot className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="text-base font-extrabold">Tanya Asisten AGRONEX</div>
                        <div className="text-xs text-[#d7ebb3]">Siap membantu menjawab pertanyaan berkebun Anda</div>
                    </div>
                </div>

                <div className="p-5 space-y-3 bg-[#f8faf6] max-h-80 overflow-y-auto">
                    {messages.map((m, i) => (
                        <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div
                                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                                    m.from === 'user'
                                        ? 'bg-[#5c7335] text-white rounded-br-sm'
                                        : 'bg-white border border-[#e3eadc] text-[#1a2417] rounded-bl-sm'
                                }`}
                            >
                                {m.text}
                            </div>
                        </div>
                    ))}
                    {loading && <div className="text-xs text-[#6a7765] italic">Asisten AGRONEX sedang menyiapkan jawaban...</div>}
                </div>

                <div className="px-4 py-3 bg-white border-t border-[#eef2ea] flex flex-wrap gap-2">
                    {[
                        'Bagaimana cara mencegah jamur?',
                        'Kapan lampu perlu dinyalakan?',
                        'Kondisi air saya bagaimana?',
                    ].map((preset) => (
                        <button
                            key={preset}
                            type="button"
                            onClick={() => ask(preset)}
                            className="px-3 py-1.5 rounded-full bg-[#f4f7ef] hover:bg-[#5c7335] hover:text-white text-[#3d4d23] text-xs font-bold border border-[#dce6cd] transition-colors"
                        >
                            {preset}
                        </button>
                    ))}
                </div>

                <div className="p-4 bg-white border-t border-[#eef2ea] flex gap-2">
                    <input
                        type="text"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), ask())}
                        placeholder="Tulis pertanyaan Anda di sini..."
                        className="flex-1 px-4 py-3 rounded-2xl border border-[#dce4d3] bg-[#fbfcf9] text-sm focus:outline-none focus:border-[#5c7335]"
                    />
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => ask()}
                        className="px-5 py-3 rounded-2xl bg-[#5c7335] hover:bg-[#4c602b] text-white font-bold inline-flex items-center gap-1.5"
                    >
                        <Send className="w-4 h-4" /> Kirim
                    </button>
                </div>
            </div>

            {/* Guides & FAQ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 space-y-4">
                    <h3 className="text-base font-extrabold text-[#1a2417] flex items-center gap-2">
                        <BookOpen className="w-5 h-5 text-[#5c7335]" /> Pertanyaan Umum
                    </h3>
                    <div className="space-y-3">
                        {FAQS.map((f) => (
                            <div key={f.q} className="p-4 rounded-2xl bg-[#fbfcf9] border border-[#eaf0e3] space-y-1.5">
                                <div className="text-sm font-extrabold text-[#1a2417]">{f.q}</div>
                                <p className="text-xs sm:text-sm text-[#596654] leading-relaxed">{f.a}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="bg-white rounded-3xl border border-[#e3eadc] p-6 space-y-3">
                        <h3 className="text-base font-extrabold text-[#1a2417] flex items-center gap-2">
                            <ShieldCheck className="w-5 h-5 text-[#5c7335]" /> Langkah Cepat Mengatasi Masalah
                        </h3>
                        <ul className="space-y-2.5 text-sm text-[#42503e]">
                            <li className="p-3 rounded-xl bg-[#f8faf6] border border-[#eaf0e3]">
                                <strong>Air terlihat keruh atau berkurang:</strong> Periksa wadah air utama dan tambahkan air bersih bila diperlukan.
                            </li>
                            <li className="p-3 rounded-xl bg-[#f8faf6] border border-[#eaf0e3]">
                                <strong>Koneksi terputus:</strong> Pastikan Wi-Fi menyala dan listrik perangkat terpasang. Jadwal aman tetap bekerja otomatis.
                            </li>
                            <li className="p-3 rounded-xl bg-[#f8faf6] border border-[#eaf0e3]">
                                <strong>Lampu tidak menyala:</strong> Periksa apakah tanaman masih dalam masa istirahat gelap (hari ke-1 sampai ke-3).
                            </li>
                        </ul>
                    </div>

                    <div className="bg-[#f4f7ef] border border-[#d6e2c5] rounded-3xl p-6 flex items-center justify-between gap-4">
                        <div>
                            <div className="text-base font-extrabold text-[#1a2417]">Butuh Bantuan Pengelola?</div>
                            <p className="text-xs sm:text-sm text-[#42503e] mt-0.5">
                                Tim AGRONEX siap mendampingi jika perangkat Anda memerlukan pemeriksaan lebih lanjut.
                            </p>
                        </div>
                        <a
                            href="mailto:support@agronex.id?subject=Bantuan%20Kebun%20AGRONEX%20MIVORA"
                            className="px-4 py-3 rounded-2xl bg-[#5c7335] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                        >
                            <PhoneCall className="w-4 h-4" /> Hubungi Kami
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}

