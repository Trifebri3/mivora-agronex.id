import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity,
    BarChart3,
    Bot,
    BrainCircuit,
    CheckCircle2,
    Cpu,
    Database,
    Download,
    Eye,
    FlaskConical,
    Play,
    RotateCcw,
    Send,
    ShieldCheck,
    Sliders,
    Sparkles,
    Terminal,
    Zap,
} from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { apiRequest, downloadCsv, formatTime } from '../../lib/api';

const PRESET_SCENARIOS = [
    {
        label: 'Kondisi Optimal',
        values: { crop_type: 'broccoli', growth_day: 5, ph: 6.2, ec: 0.75, water_temperature: 22.0, air_temperature: 23.0, humidity: 68, light_intensity: 14500 },
    },
    {
        label: 'Stres pH & Lembap',
        values: { crop_type: 'radish', growth_day: 6, ph: 4.9, ec: 1.55, water_temperature: 27.5, air_temperature: 30.0, humidity: 89, light_intensity: 8200 },
    },
    {
        label: 'Anomali Kritis',
        values: { crop_type: 'sunflower', growth_day: 4, ph: 8.4, ec: 2.8, water_temperature: 33.0, air_temperature: 35.0, humidity: 93, light_intensity: 3200 },
    },
    {
        label: 'Siap Panen (H9)',
        values: { crop_type: 'radish', growth_day: 9, ph: 6.1, ec: 0.65, water_temperature: 21.5, air_temperature: 22.5, humidity: 65, light_intensity: 15500 },
    },
];

export default function SuperAdminAiLabPage({ refreshSignal }) {
    const [tab, setTab] = useState('overview'); // overview | datasets | training | evaluation | runner | assistant
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);

    // Datasets state
    const [dsForm, setDsForm] = useState({ version: 'v2', num_cycles: 36, samples_per_day: 4, seed: 42 });
    const [previewData, setPreviewData] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);

    // Training state
    const [trainForm, setTrainForm] = useState({
        experiment_name: '',
        algorithm: 'random_forest',
        dataset_version: 'v1',
        n_estimators: 80,
        max_depth: 10,
        test_ratio: 0.25,
        notes: '',
    });
    const [latestJob, setLatestJob] = useState(null);
    const [expandedJobId, setExpandedJobId] = useState(null);

    // Evaluation state
    const [selectedModelId, setSelectedModelId] = useState('');
    const [evalTaskFilter, setEvalTaskFilter] = useState('all'); // all | condition_classification | growth_regression | anomaly_detection

    // Runner state (Device + Sandbox What-If)
    const [analyzeDeviceId, setAnalyzeDeviceId] = useState('AGRONEX-MIVORA-A001');
    const [runnerClfId, setRunnerClfId] = useState('');
    const [runnerRegId, setRunnerRegId] = useState('');
    const [sandboxForm, setSandboxForm] = useState({
        crop_type: 'broccoli',
        growth_day: 5,
        ph: 6.2,
        ec: 0.75,
        water_temperature: 22.0,
        air_temperature: 23.0,
        humidity: 68,
        light_intensity: 14500,
        photoperiod_hours: 14,
        automation_mode: 'semi_automatic',
    });
    const [runResult, setRunResult] = useState(null);

    // Assistant state
    const [question, setQuestion] = useState('');
    const [assistantReply, setAssistantReply] = useState(null);

    const load = () => {
        setLoading(true);
        apiRequest('/super-admin/ai/overview')
            .then((res) => {
                setOverview(res);
                if (res.devices?.length && !res.devices.some((d) => d.device_id === analyzeDeviceId)) {
                    setAnalyzeDeviceId(res.devices[0].device_id);
                }
                if (res.python_models?.length && !selectedModelId) {
                    setSelectedModelId(res.python_models[0].model_id);
                }
                if (res.training_jobs?.length && !latestJob) {
                    setLatestJob(res.training_jobs[0]);
                }
            })
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
    }, [refreshSignal]);

    const pyModels = overview?.python_models || [];
    const datasets = overview?.datasets || [];
    const jobs = overview?.training_jobs || [];
    const devices = overview?.devices || [];
    const decisionLogs = overview?.decision_logs || [];

    const selectedModel = useMemo(
        () => pyModels.find((m) => m.model_id === selectedModelId) || pyModels[0] || null,
        [pyModels, selectedModelId]
    );

    const classifierModels = useMemo(
        () => pyModels.filter((m) => m.task === 'condition_classification'),
        [pyModels]
    );
    const regressorModels = useMemo(
        () => pyModels.filter((m) => m.task === 'growth_regression'),
        [pyModels]
    );

    const classifierComparisonData = useMemo(
        () =>
            classifierModels.slice(0, 8).map((m) => ({
                name: `${m.algorithm?.split(' ')[0] || 'ML'} ${m.version}`,
                model_id: m.model_id,
                Accuracy: Number(((m.metrics?.accuracy || 0) * 100).toFixed(1)),
                F1_Macro: Number(((m.metrics?.f1_macro || 0) * 100).toFixed(1)),
                Critical_Recall:
                    m.metrics?.critical_recall != null ? Number((m.metrics.critical_recall * 100).toFixed(1)) : 0,
            })),
        [classifierModels]
    );

    const regressorComparisonData = useMemo(
        () =>
            regressorModels.slice(0, 8).map((m) => ({
                name: `${m.algorithm?.split(' ')[0] || 'ML'} ${m.version}`,
                model_id: m.model_id,
                MAE_g: Number((m.metrics?.mae || 0).toFixed(2)),
                RMSE_g: Number((m.metrics?.rmse || 0).toFixed(2)),
                R2_pct: Number(((m.metrics?.r2 || 0) * 100).toFixed(1)),
            })),
        [regressorModels]
    );

    const handleGenerateDataset = async (e) => {
        e.preventDefault();
        setBusy(true);
        setNotice(null);
        try {
            const res = await apiRequest('/super-admin/ai/datasets/generate', {
                method: 'POST',
                body: {
                    version: dsForm.version,
                    num_cycles: Number(dsForm.num_cycles),
                    samples_per_day: Number(dsForm.samples_per_day),
                    seed: Number(dsForm.seed || 42),
                },
            });
            setNotice({ type: 'success', text: `${res.message} (via ${res.engine_source})` });
            setTrainForm((prev) => ({ ...prev, dataset_version: dsForm.version }));
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const handlePreviewDataset = async (version) => {
        setPreviewLoading(true);
        setNotice(null);
        try {
            const res = await apiRequest(`/super-admin/ai/datasets/${encodeURIComponent(version)}/preview`, {
                query: { limit: 15 },
            });
            setPreviewData(res);
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleStartTraining = async (e) => {
        e.preventDefault();
        setBusy(true);
        setNotice(null);
        try {
            const res = await apiRequest('/super-admin/ai/training/jobs', {
                method: 'POST',
                body: {
                    algorithm: trainForm.algorithm,
                    dataset_version: trainForm.dataset_version,
                    n_estimators: Number(trainForm.n_estimators),
                    max_depth: Number(trainForm.max_depth),
                    test_ratio: Number(trainForm.test_ratio),
                    experiment_name: trainForm.experiment_name || null,
                    notes: trainForm.notes || null,
                },
            });
            setLatestJob(res.job);
            setExpandedJobId(res.job?.job_id || null);
            if (res.job?.candidate_models?.[0]?.model_id) {
                setSelectedModelId(res.job.candidate_models[0].model_id);
            }
            setNotice({
                type: 'success',
                text: `${res.message} (Engine: ${res.engine_source})`,
            });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const handleModelAction = async (modelId, action) => {
        setBusy(true);
        setNotice(null);
        try {
            const res = await apiRequest(`/super-admin/ai/models/${modelId}/${action}`, { method: 'POST' });
            setNotice({ type: 'success', text: res.message || `Aksi ${action} pada ${modelId} berhasil.` });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const handleAnalyzeDevice = async () => {
        setBusy(true);
        setNotice(null);
        try {
            const body = {};
            if (runnerClfId) body.classifier_model_id = runnerClfId;
            if (runnerRegId) body.regressor_model_id = runnerRegId;
            const res = await apiRequest(`/ai/devices/${analyzeDeviceId}/analyze`, {
                method: 'POST',
                body,
            });
            setRunResult({ label: `Perangkat Nyata: ${analyzeDeviceId}`, ...res });
            setNotice({
                type: 'success',
                text: `Model berhasil dijalankan pada ${analyzeDeviceId} (${res.engine_source}) — Decision ${res.decision_code}`,
            });
            load();
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const handleRunSandbox = async (e) => {
        e.preventDefault();
        setBusy(true);
        setNotice(null);
        try {
            const body = {
                ...sandboxForm,
                growth_day: Number(sandboxForm.growth_day),
                ph: sandboxForm.ph === '' ? null : Number(sandboxForm.ph),
                ec: sandboxForm.ec === '' ? null : Number(sandboxForm.ec),
                water_temperature: sandboxForm.water_temperature === '' ? null : Number(sandboxForm.water_temperature),
                air_temperature: sandboxForm.air_temperature === '' ? null : Number(sandboxForm.air_temperature),
                humidity: sandboxForm.humidity === '' ? null : Number(sandboxForm.humidity),
                light_intensity: sandboxForm.light_intensity === '' ? null : Number(sandboxForm.light_intensity),
                photoperiod_hours: Number(sandboxForm.photoperiod_hours),
            };
            if (runnerClfId) body.classifier_model_id = runnerClfId;
            if (runnerRegId) body.regressor_model_id = runnerRegId;

            const res = await apiRequest('/super-admin/ai/run-sandbox', { method: 'POST', body });
            setRunResult({ label: `Simulator Uji Model (${sandboxForm.crop_type}, Hari ${sandboxForm.growth_day})`, ...res });
            setNotice({
                type: 'success',
                text: `Simulator inference selesai via ${res.engine_source} — Kondisi: ${res.analysis?.condition?.condition_class}`,
            });
        } catch (err) {
            setNotice({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    const handleAskAssistant = async (e) => {
        e.preventDefault();
        if (!question.trim()) return;
        setBusy(true);
        try {
            const res = await apiRequest('/ai/assistant/ask', {
                method: 'POST',
                body: { question, device_id: analyzeDeviceId },
            });
            setAssistantReply(res);
        } finally {
            setBusy(false);
        }
    };

    if (loading || !overview) {
        return (
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-12 text-center text-xs text-[#6a7765]">
                Memuat AGRONEX AI Training, Running & Evaluation Laboratory...
            </div>
        );
    }

    const engine = overview.ai_engine || {};
    const counts = overview.counts || {};
    const activeMeta = overview.active_python_models_meta || {};
    const filteredModels =
        evalTaskFilter === 'all' ? pyModels : pyModels.filter((m) => m.task === evalTaskFilter);

    return (
        <div className="space-y-6">
            {/* Header & Navigation Tabs */}
            <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-[#5c7335] uppercase flex items-center gap-1.5">
                        <BrainCircuit className="w-4 h-4" /> AI Training, Running & Model Evaluation Center
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1a2417] mt-0.5">
                        AGRONEX AI Laboratory — Super Admin
                    </h2>
                    <p className="text-xs text-[#6a7765] mt-0.5">
                        Latih model Machine Learning (Scikit-learn), jalankan uji inference pada perangkat/simulator, bandingkan metrik evaluasi, dan kelola deployment produksi.
                    </p>
                </div>
                <div className="flex flex-wrap gap-1.5 bg-[#f4f7ef] p-1 rounded-xl border border-[#dce4d3]">
                    {[
                        { id: 'overview', label: 'AI Overview', icon: Cpu },
                        { id: 'datasets', label: 'Datasets', icon: Database },
                        { id: 'training', label: 'Pelatihan (Train)', icon: FlaskConical },
                        { id: 'evaluation', label: 'Evaluasi & Model', icon: BarChart3 },
                        { id: 'runner', label: 'Running & Uji AI', icon: Zap },
                        { id: 'assistant', label: 'RAG Assistant', icon: Bot },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                                    tab === t.id ? 'bg-[#5c7335] text-white shadow-xs' : 'text-[#4c602b] hover:bg-white/70'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" /> {t.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {notice && (
                <div
                    className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                        notice.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-[#edf5e1] border-[#c8dca9] text-[#293419]'
                    }`}
                >
                    <span>{notice.text}</span>
                    <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline">
                        Tutup
                    </button>
                </div>
            )}

            {/* =================================================================
                TAB 1: AI OVERVIEW
            ================================================================= */}
            {tab === 'overview' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[#6a7765] font-semibold">Python ML Engine</div>
                            <div className="text-base font-extrabold mt-1 text-[#5c7335]">
                                {engine.transport_mode === 'fastapi_http'
                                    ? 'ONLINE (FastAPI HTTP)'
                                    : engine.engine_reachable
                                    ? 'ONLINE (Direct Python ML)'
                                    : 'Local Rule Fallback'}
                            </div>
                            <div className="text-[11px] text-[#6a7765] mt-0.5">
                                {engine.engine_reachable
                                    ? 'Siap Training, Running & Evaluasi'
                                    : 'Python binary tidak terdeteksi'}
                            </div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[#6a7765] font-semibold">Model Terdaftar / Jobs</div>
                            <div className="text-2xl font-extrabold mt-1 text-[#1a2417] tabular-nums">
                                {counts.python_models ?? 0}{' '}
                                <span className="text-xs font-semibold text-[#5c7335]">/ {counts.training_jobs ?? 0} jobs</span>
                            </div>
                            <div className="text-[11px] text-[#6a7765]">Candidate + Production</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[#6a7765] font-semibold">Dataset & Total Baris</div>
                            <div className="text-2xl font-extrabold mt-1 text-[#1a2417] tabular-nums">
                                {counts.datasets ?? 0}{' '}
                                <span className="text-xs font-semibold text-[#5c7335]">({counts.dataset_records ?? 0} rows)</span>
                            </div>
                            <div className="text-[11px] text-[#6a7765]">Terpisah Synthetic vs Real</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-4">
                            <div className="text-[#6a7765] font-semibold">Decision & Inference Logs</div>
                            <div className="text-2xl font-extrabold mt-1 text-[#1a2417] tabular-nums">
                                {counts.decision_logs ?? 0}
                            </div>
                            <div className="text-[11px] text-[#6a7765]">ATmega2560 Interlock Active</div>
                        </div>
                    </div>

                    {/* Quick Workflow Actions */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                        <button
                            type="button"
                            onClick={() => setTab('training')}
                            className="text-left bg-white hover:border-[#5c7335] rounded-2xl border border-[#e6ece0] p-4 transition-all"
                        >
                            <div className="font-extrabold text-sm text-[#1a2417] flex items-center gap-2">
                                <FlaskConical className="w-4 h-4 text-[#5c7335]" /> 1. Latih Model AI Baru
                            </div>
                            <p className="text-[#6a7765] mt-1">
                                Pilih algoritma (Random Forest, Gradient Boosting, Extra Trees), atur hyperparameter, dan jalankan training Cycle-Aware Split.
                            </p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('evaluation')}
                            className="text-left bg-white hover:border-[#5c7335] rounded-2xl border border-[#e6ece0] p-4 transition-all"
                        >
                            <div className="font-extrabold text-sm text-[#1a2417] flex items-center gap-2">
                                <BarChart3 className="w-4 h-4 text-[#5c7335]" /> 2. Evaluasi & Deploy Model
                            </div>
                            <p className="text-[#6a7765] mt-1">
                                Lihat Confusion Matrix, F1-Score, Critical Recall, Feature Importance, Actual vs Predicted, lalu Approve & Deploy.
                            </p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('runner')}
                            className="text-left bg-white hover:border-[#5c7335] rounded-2xl border border-[#e6ece0] p-4 transition-all"
                        >
                            <div className="font-extrabold text-sm text-[#1a2417] flex items-center gap-2">
                                <Zap className="w-4 h-4 text-[#5c7335]" /> 3. Running & Uji Inference
                            </div>
                            <p className="text-[#6a7765] mt-1">
                                Jalankan model aktif atau candidate langsung pada perangkat IoT nyata maupun Simulator What-If 7-Algoritma.
                            </p>
                        </button>
                    </div>

                    {/* Active Production Models + Priority Ladder */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <h3 className="text-sm font-bold text-[#1a2417] mb-3">Active Production Models</h3>
                            <div className="space-y-2.5 text-xs">
                                {Object.entries(overview.active_python_models || {}).map(([task, mid]) => {
                                    const meta = activeMeta[task];
                                    const met = meta?.metrics || {};
                                    return (
                                        <div
                                            key={task}
                                            className="p-3.5 rounded-xl bg-[#f4f7ef] border border-[#dce6cd] flex items-center justify-between gap-3"
                                        >
                                            <div>
                                                <div className="text-[10px] uppercase font-bold text-[#5c7335]">{task}</div>
                                                <div className="font-mono font-extrabold text-[#1a2417]">{mid}</div>
                                                {meta && (
                                                    <div className="text-[11px] text-[#596654] mt-0.5">
                                                        {meta.algorithm} •{' '}
                                                        {met.accuracy != null
                                                            ? `Acc ${(met.accuracy * 100).toFixed(1)}% / F1 ${met.f1_macro}`
                                                            : met.mae != null
                                                            ? `MAE ${met.mae}g / R² ${met.r2}`
                                                            : `Contam ${met.contamination ?? 0.06}`}
                                                    </div>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedModelId(mid);
                                                    setTab('evaluation');
                                                }}
                                                className="px-2.5 py-1 rounded-lg bg-[#5c7335] text-white text-[11px] font-bold shrink-0"
                                            >
                                                Evaluasi
                                            </button>
                                        </div>
                                    );
                                })}
                                {Object.keys(overview.active_python_models || {}).length === 0 && (
                                    <div className="text-[#7a8775] py-6 text-center">Belum ada model yang di-deploy ke produksi.</div>
                                )}
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <h3 className="text-sm font-bold text-[#1a2417] mb-3 flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-[#5c7335]" /> Urutan Prioritas Keputusan (Safety Governance)
                            </h3>
                            <div className="space-y-2 text-xs">
                                {(overview.decision_priority || []).map((step) => (
                                    <div key={step} className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] font-semibold text-[#293419]">
                                        {step}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
                TAB 2: DATASETS & PREVIEW
            ================================================================= */}
            {tab === 'datasets' && (
                <div className="space-y-5">
                    <form onSubmit={handleGenerateDataset} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                        <div>
                            <h3 className="text-sm font-bold text-[#1a2417]">Generate Controlled Synthetic Dataset</h3>
                            <p className="text-xs text-[#6a7765]">
                                Seluruh dataset sintetis ditandai eksplisit <code>SYNTHETIC_SIMULATION</code> dengan aturan agronomis terdokumentasi dan tidak dicampur dengan data operasional nyata.
                            </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Versi Dataset</label>
                                <input
                                    type="text"
                                    required
                                    value={dsForm.version}
                                    onChange={(e) => setDsForm({ ...dsForm, version: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-mono font-bold"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Jumlah Siklus</label>
                                <input
                                    type="number"
                                    min="8"
                                    max="200"
                                    value={dsForm.num_cycles}
                                    onChange={(e) => setDsForm({ ...dsForm, num_cycles: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Sampel / Hari</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="12"
                                    value={dsForm.samples_per_day}
                                    onChange={(e) => setDsForm({ ...dsForm, samples_per_day: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Random Seed</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="99999"
                                    value={dsForm.seed}
                                    onChange={(e) => setDsForm({ ...dsForm, seed: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold"
                                />
                            </div>
                            <div className="flex items-end">
                                <button
                                    type="submit"
                                    disabled={busy}
                                    className="w-full py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white font-bold disabled:opacity-50"
                                >
                                    {busy ? 'Membuat...' : 'Generate CSV'}
                                </button>
                            </div>
                        </div>
                    </form>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {datasets.map((ds) => (
                            <div key={ds.dataset_id} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-2.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono font-bold text-[#5c7335]">{ds.dataset_id}</span>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                            ds.is_synthetic
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-[#edf5e1] text-[#3d4d23] border-[#c8dca9]'
                                        }`}
                                    >
                                        {ds.is_synthetic ? 'SYNTHETIC_SIMULATION' : 'REAL_OPERATIONAL'}
                                    </span>
                                </div>
                                <div className="text-sm font-extrabold text-[#1a2417]">{ds.filename}</div>
                                <div className="text-[#596654]">
                                    <strong>{ds.num_records}</strong> baris • <strong>{ds.num_cycles}</strong> siklus • Varietas:{' '}
                                    {(ds.crop_types || []).join(', ')}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(ds.class_distribution || {}).map(([cls, cnt]) => (
                                        <span key={cls} className="px-2 py-0.5 rounded-lg bg-[#f4f7ef] border border-[#dce6cd] font-mono text-[11px]">
                                            {cls}: <strong>{cnt}</strong>
                                        </span>
                                    ))}
                                </div>
                                <div className="pt-2 flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={previewLoading}
                                        onClick={() => handlePreviewDataset(ds.version || ds.dataset_id)}
                                        className="px-3 py-1.5 rounded-lg bg-[#fbfcf9] border border-[#dce4d3] hover:bg-[#f4f7ef] text-[#3d4d23] font-bold inline-flex items-center gap-1"
                                    >
                                        <Eye className="w-3.5 h-3.5" /> Preview Sampel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTrainForm((prev) => ({ ...prev, dataset_version: ds.version || 'v1' }));
                                            setTab('training');
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-[#5c7335] text-white font-bold inline-flex items-center gap-1"
                                    >
                                        <Play className="w-3.5 h-3.5" /> Gunakan untuk Training
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Dataset Preview Table */}
                    {previewData && (
                        <div className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-3 text-xs">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-[#1a2417]">
                                        Preview Dataset: {previewData.metadata?.dataset_id || previewData.metadata?.filename}
                                    </h3>
                                    <p className="text-[11px] text-[#6a7765]">
                                        Menampilkan {previewData.rows?.length || 0} baris pertama dari {previewData.total_rows} total baris.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPreviewData(null)}
                                    className="px-3 py-1 rounded-lg border border-[#dce4d3] text-[#4c602b] font-bold"
                                >
                                    Tutup Preview
                                </button>
                            </div>
                            <div className="overflow-x-auto border border-[#e6ece0] rounded-xl">
                                <table className="min-w-full text-left text-[11px]">
                                    <thead className="bg-[#f4f7ef] text-[#3d4d23]">
                                        <tr>
                                            {(previewData.columns || []).slice(0, 12).map((col) => (
                                                <th key={col} className="px-2.5 py-2 font-bold whitespace-nowrap">
                                                    {col}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#eef2ea]">
                                        {(previewData.rows || []).map((row, idx) => (
                                            <tr key={idx} className="hover:bg-[#fbfcf9]">
                                                {(previewData.columns || []).slice(0, 12).map((col) => (
                                                    <td key={col} className="px-2.5 py-1.5 font-mono whitespace-nowrap">
                                                        {String(row[col] ?? '')}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* =================================================================
                TAB 3: PELATIHAN MODEL (TRAINING & LOGS)
            ================================================================= */}
            {tab === 'training' && (
                <div className="space-y-5">
                    <form onSubmit={handleStartTraining} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                        <div>
                            <h3 className="text-sm font-bold text-[#1a2417] flex items-center gap-2">
                                <FlaskConical className="w-4 h-4 text-[#5c7335]" /> Konfigurasi Pelatihan Model ML (Cycle-Aware Split)
                            </h3>
                            <p className="text-xs text-[#6a7765] mt-0.5">
                                Satu kali training melatih 3 model sekaligus: <strong>Condition Classifier</strong>, <strong>Biomass Growth Regressor</strong>, dan <strong>Isolation Forest Anomaly Detector</strong>. Hasil disimpan sebagai <em>candidate</em> dan tidak otomatis menimpa model produksi.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Nama Eksperimen</label>
                                <input
                                    type="text"
                                    placeholder="Misal: Eksperimen RF — 100 Trees"
                                    value={trainForm.experiment_name}
                                    onChange={(e) => setTrainForm({ ...trainForm, experiment_name: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3]"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Algoritma ML</label>
                                <select
                                    value={trainForm.algorithm}
                                    onChange={(e) => setTrainForm({ ...trainForm, algorithm: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-white font-semibold"
                                >
                                    <option value="random_forest">Random Forest (Baseline)</option>
                                    <option value="gradient_boosting">Gradient Boosting</option>
                                    <option value="extra_trees">Extra Trees (Ensemble)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Dataset Training</label>
                                <select
                                    value={trainForm.dataset_version}
                                    onChange={(e) => setTrainForm({ ...trainForm, dataset_version: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-white font-mono font-semibold"
                                >
                                    {datasets.map((d) => (
                                        <option key={d.dataset_id} value={d.version || 'v1'}>
                                            {d.dataset_id} ({d.num_records} baris • {d.is_synthetic ? 'SYNTHETIC' : 'REAL'})
                                        </option>
                                    ))}
                                    {datasets.length === 0 && <option value="v1">v1 (Auto-generate Synthetic)</option>}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">n_estimators (10–300)</label>
                                <input
                                    type="number"
                                    min="10"
                                    max="300"
                                    value={trainForm.n_estimators}
                                    onChange={(e) => setTrainForm({ ...trainForm, n_estimators: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">max_depth (3–25)</label>
                                <input
                                    type="number"
                                    min="3"
                                    max="25"
                                    value={trainForm.max_depth}
                                    onChange={(e) => setTrainForm({ ...trainForm, max_depth: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-bold"
                                />
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Rasio Test Split (Cycle-Held-Out)</label>
                                <select
                                    value={trainForm.test_ratio}
                                    onChange={(e) => setTrainForm({ ...trainForm, test_ratio: Number(e.target.value) })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-white font-bold"
                                >
                                    <option value={0.2}>80% Train / 20% Test</option>
                                    <option value={0.25}>75% Train / 25% Test (Disarankan)</option>
                                    <option value={0.3}>70% Train / 30% Test</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                            <input
                                type="text"
                                placeholder="Catatan eksperimen (opsional, untuk dokumentasi TA/penelitian)..."
                                value={trainForm.notes}
                                onChange={(e) => setTrainForm({ ...trainForm, notes: e.target.value })}
                                className="flex-1 px-3 py-2.5 rounded-xl border border-[#dce4d3] text-xs"
                            />
                            <button
                                type="submit"
                                disabled={busy}
                                className="px-6 py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                <Play className="w-4 h-4" /> {busy ? 'Sedang Melatih Model ML...' : 'Mulai Training Sekarang'}
                            </button>
                        </div>
                    </form>

                    {/* Latest / Active Training Execution Console */}
                    {latestJob && (
                        <div className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <div className="font-mono font-bold text-[#5c7335] flex items-center gap-1.5">
                                        <Terminal className="w-4 h-4" /> Log Pelatihan Terbaru — {latestJob.job_id}
                                    </div>
                                    <div className="text-sm font-extrabold text-[#1a2417] mt-0.5">
                                        {latestJob.experiment_name || `${latestJob.algorithm} (${latestJob.dataset_version})`}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-1 rounded-full bg-[#edf5e1] text-[#2f3d19] font-bold">
                                        Durasi: {latestJob.duration_sec ?? '—'}s
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (latestJob.candidate_models?.[0]?.model_id) {
                                                setSelectedModelId(latestJob.candidate_models[0].model_id);
                                            }
                                            setTab('evaluation');
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-[#5c7335] text-white font-bold"
                                    >
                                        Lihat Hasil Evaluasi →
                                    </button>
                                </div>
                            </div>

                            {latestJob.summary_metrics && (
                                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">Accuracy</div>
                                        <div className="text-sm font-extrabold text-[#5c7335]">
                                            {((latestJob.summary_metrics.classifier_accuracy || 0) * 100).toFixed(1)}%
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">F1-Macro</div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">
                                            {latestJob.summary_metrics.classifier_f1}
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">Critical Recall</div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">
                                            {latestJob.summary_metrics.classifier_critical_recall != null
                                                ? `${(latestJob.summary_metrics.classifier_critical_recall * 100).toFixed(1)}%`
                                                : 'N/A'}
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">MAE (Biomassa)</div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">
                                            {latestJob.summary_metrics.regressor_mae} g
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">RMSE</div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">
                                            {latestJob.summary_metrics.regressor_rmse} g
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">R² Score</div>
                                        <div className="text-sm font-extrabold text-[#5c7335]">
                                            {latestJob.summary_metrics.regressor_r2}
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                        <div className="text-[10px] text-[#6a7765]">Train / Test</div>
                                        <div className="text-sm font-extrabold text-[#1a2417]">
                                            {latestJob.train_rows}/{latestJob.test_rows}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {latestJob.training_logs?.length > 0 && (
                                <div className="bg-[#1b2218] text-[#e7f1dc] rounded-xl p-4 font-mono text-[11px] space-y-1.5 overflow-x-auto">
                                    {latestJob.training_logs.map((lg, idx) => (
                                        <div key={idx} className="flex gap-2">
                                            <span className="text-[#9bb772] shrink-0">[{lg.step}]</span>
                                            <span>{lg.message}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Training History Table */}
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3 text-xs">
                        <h3 className="text-sm font-bold text-[#1a2417]">Riwayat Training Jobs ({jobs.length})</h3>
                        <div className="space-y-2">
                            {jobs.map((j) => {
                                const open = expandedJobId === j.job_id;
                                return (
                                    <div key={j.job_id} className="rounded-xl border border-[#e6ece0] bg-[#fbfcf9] overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => setExpandedJobId(open ? null : j.job_id)}
                                            className="w-full p-3.5 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-[#f4f7ef]"
                                        >
                                            <div>
                                                <span className="font-mono font-bold text-[#5c7335]">{j.job_id}</span>
                                                <span className="font-bold text-[#1a2417] ml-2">
                                                    {j.experiment_name || j.algorithm}
                                                </span>
                                                <span className="text-[#6a7765] ml-2">
                                                    • Dataset {j.dataset_version} • {j.train_cycles} train / {j.test_cycles} test siklus
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {j.summary_metrics?.classifier_accuracy != null && (
                                                    <span className="px-2 py-0.5 rounded-full bg-[#edf5e1] text-[#2f3d19] font-bold">
                                                        Acc {(j.summary_metrics.classifier_accuracy * 100).toFixed(1)}%
                                                    </span>
                                                )}
                                                {j.summary_metrics?.regressor_r2 != null && (
                                                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#dce4d3] font-bold">
                                                        R² {j.summary_metrics.regressor_r2}
                                                    </span>
                                                )}
                                                <span className="text-[11px] text-[#7a8775]">{formatTime(j.created_at, true)}</span>
                                            </div>
                                        </button>
                                        {open && (
                                            <div className="p-4 border-t border-[#e6ece0] bg-white space-y-3">
                                                <div className="flex flex-wrap gap-2 text-[11px]">
                                                    <span className="px-2 py-1 rounded-lg bg-[#f4f7ef]">
                                                        Hyperparams: <code>{JSON.stringify(j.hyperparameters || { algorithm: j.algorithm })}</code>
                                                    </span>
                                                    <span className="px-2 py-1 rounded-lg bg-[#f4f7ef]">
                                                        Rows: {j.train_rows} train / {j.test_rows} test
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {(j.candidate_models || []).map((cm) => (
                                                        <button
                                                            key={cm.model_id}
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedModelId(cm.model_id);
                                                                setTab('evaluation');
                                                            }}
                                                            className="px-3 py-1.5 rounded-lg border border-[#c8dca9] bg-[#f4f7ef] text-[#2f3d19] font-mono font-bold hover:bg-[#5c7335] hover:text-white"
                                                        >
                                                            Inspect {cm.model_id} ({cm.task})
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
                TAB 4: EVALUASI, GRAFIK, CONFUSION MATRIX & DEPLOYMENT
            ================================================================= */}
            {tab === 'evaluation' && (
                <div className="space-y-5">
                    {/* Comparison Charts */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div>
                                    <h3 className="text-sm font-bold text-[#1a2417]">Perbandingan Classifier (%)</h3>
                                    <p className="text-[11px] text-[#6a7765]">Accuracy vs F1-Macro vs Critical Recall antarversi model</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        downloadCsv(
                                            '/super-admin/ai/evaluations/export',
                                            {},
                                            'mivora-ai-model-evaluations.csv'
                                        )
                                    }
                                    className="px-3 py-1.5 rounded-lg border border-[#dce4d3] bg-[#fbfcf9] hover:bg-[#f4f7ef] text-[11px] font-bold text-[#3d4d23] inline-flex items-center gap-1"
                                >
                                    <Download className="w-3.5 h-3.5 text-[#5c7335]" /> Export CSV
                                </button>
                            </div>
                            <div className="h-56 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={classifierComparisonData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                                        <Tooltip />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar dataKey="Accuracy" fill="#5c7335" radius={[6, 6, 0, 0]} />
                                        <Bar dataKey="F1_Macro" fill="#87a65e" radius={[6, 6, 0, 0]} />
                                        <Bar dataKey="Critical_Recall" fill="#d97706" radius={[6, 6, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                            <div className="mb-3">
                                <h3 className="text-sm font-bold text-[#1a2417]">Perbandingan Regressor Biomassa</h3>
                                <p className="text-[11px] text-[#6a7765]">MAE (gram — lebih kecil lebih baik) & R² (%) antarversi</p>
                            </div>
                            <div className="h-56 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={regressorComparisonData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} />
                                        <Tooltip />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar dataKey="R2_pct" name="R² (%)" fill="#5c7335" radius={[6, 6, 0, 0]} />
                                        <Bar dataKey="MAE_g" name="MAE (g)" fill="#64748b" radius={[6, 6, 0, 0]} />
                                        <Bar dataKey="RMSE_g" name="RMSE (g)" fill="#b45309" radius={[6, 6, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                    {/* Detailed Evaluation Inspector for Selected Model */}
                    {selectedModel && (
                        <div className="bg-white rounded-2xl border border-[#5c7335]/40 p-5 space-y-5 text-xs">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#eef2ea] pb-4">
                                <div>
                                    <div className="font-mono font-bold text-[#5c7335]">
                                        {selectedModel.model_id} • v{selectedModel.version} • {selectedModel.task}
                                    </div>
                                    <h3 className="text-lg font-extrabold text-[#1a2417] mt-0.5">{selectedModel.name}</h3>
                                    <div className="text-[#6a7765]">
                                        {selectedModel.algorithm} • {selectedModel.validation_method} • Dataset {selectedModel.dataset_version}{' '}
                                        ({selectedModel.is_synthetic_dataset ? 'SYNTHETIC' : 'REAL'})
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span
                                        className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
                                            selectedModel.deployment_status === 'production'
                                                ? 'bg-[#5c7335] text-white'
                                                : selectedModel.deployment_status === 'rolled_back'
                                                ? 'bg-rose-50 text-rose-700'
                                                : 'bg-[#f4f7ef] text-[#4c602b]'
                                        }`}
                                    >
                                        {selectedModel.deployment_status}
                                    </span>
                                    {selectedModel.approval_status !== 'approved' && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleModelAction(selectedModel.model_id, 'approve')}
                                            className="px-3 py-1.5 rounded-xl bg-[#f4f7ef] border border-[#c8dca9] text-[#2f3d19] font-bold inline-flex items-center gap-1"
                                        >
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                                        </button>
                                    )}
                                    {selectedModel.approval_status === 'approved' && selectedModel.deployment_status !== 'production' && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleModelAction(selectedModel.model_id, 'deploy')}
                                            className="px-3.5 py-1.5 rounded-xl bg-[#5c7335] text-white font-bold"
                                        >
                                            Deploy Production
                                        </button>
                                    )}
                                    {selectedModel.deployment_status === 'production' && selectedModel.rollback_reference && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleModelAction(selectedModel.model_id, 'rollback')}
                                            className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold inline-flex items-center gap-1"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5" /> Rollback
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (selectedModel.task === 'condition_classification') setRunnerClfId(selectedModel.model_id);
                                            if (selectedModel.task === 'growth_regression') setRunnerRegId(selectedModel.model_id);
                                            setTab('runner');
                                        }}
                                        className="px-3 py-1.5 rounded-xl border border-[#dce4d3] bg-white hover:bg-[#f4f7ef] font-bold text-[#3d4d23] inline-flex items-center gap-1"
                                    >
                                        <Zap className="w-3.5 h-3.5 text-[#5c7335]" /> Uji Model Ini
                                    </button>
                                </div>
                            </div>

                            {/* Classifier Detailed Metrics */}
                            {selectedModel.task === 'condition_classification' && (
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                                        {[
                                            ['Accuracy', `${((selectedModel.metrics?.accuracy || 0) * 100).toFixed(2)}%`],
                                            ['Precision Macro', selectedModel.metrics?.precision_macro ?? '—'],
                                            ['Recall Macro', selectedModel.metrics?.recall_macro ?? '—'],
                                            ['F1-Macro', selectedModel.metrics?.f1_macro ?? '—'],
                                            [
                                                'Critical Recall',
                                                selectedModel.metrics?.critical_recall != null
                                                    ? `${(selectedModel.metrics.critical_recall * 100).toFixed(1)}%`
                                                    : 'N/A',
                                            ],
                                            [
                                                'Critical FNR',
                                                selectedModel.metrics?.false_negative_rate_critical != null
                                                    ? `${(selectedModel.metrics.false_negative_rate_critical * 100).toFixed(1)}%`
                                                    : 'N/A',
                                            ],
                                        ].map(([k, v]) => (
                                            <div key={k} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                                <div className="text-[10px] text-[#6a7765] uppercase font-bold">{k}</div>
                                                <div className="text-base font-extrabold text-[#1a2417] mt-1 tabular-nums">{v}</div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                        {/* Confusion Matrix */}
                                        {selectedModel.metrics?.confusion_matrix?.labels?.length > 0 && (
                                            <div className="p-4 rounded-2xl bg-[#fbfcf9] border border-[#e6ece0] space-y-2">
                                                <div className="font-bold text-[#1a2417]">Confusion Matrix (Aktual vs Prediksi)</div>
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-[11px] text-center border-collapse">
                                                        <thead>
                                                            <tr>
                                                                <th className="p-1.5 text-left text-[#6a7765]">Aktual \ Pred</th>
                                                                {selectedModel.metrics.confusion_matrix.labels.map((lbl) => (
                                                                    <th key={lbl} className="p-1.5 font-mono font-bold text-[#3d4d23]">
                                                                        {lbl.slice(0, 8)}
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {selectedModel.metrics.confusion_matrix.matrix.map((row, ri) => (
                                                                <tr key={ri}>
                                                                    <td className="p-1.5 text-left font-mono font-bold text-[#3d4d23]">
                                                                        {selectedModel.metrics.confusion_matrix.labels[ri]}
                                                                    </td>
                                                                    {row.map((val, ci) => (
                                                                        <td
                                                                            key={ci}
                                                                            className={`p-2 border border-[#e6ece0] font-mono font-bold ${
                                                                                ri === ci
                                                                                    ? 'bg-[#5c7335] text-white'
                                                                                    : val > 0
                                                                                    ? 'bg-amber-50 text-amber-900'
                                                                                    : 'bg-white text-[#94a08e]'
                                                                            }`}
                                                                        >
                                                                            {val}
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )}

                                        {/* Feature Importance */}
                                        {selectedModel.metrics?.feature_importances?.length > 0 && (
                                            <div className="p-4 rounded-2xl bg-[#fbfcf9] border border-[#e6ece0] space-y-2">
                                                <div className="font-bold text-[#1a2417]">Feature Importance (%)</div>
                                                <div className="h-52 w-full">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <BarChart
                                                            data={selectedModel.metrics.feature_importances}
                                                            layout="vertical"
                                                            margin={{ top: 4, right: 16, left: 40, bottom: 4 }}
                                                        >
                                                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                                            <XAxis type="number" tick={{ fontSize: 10 }} />
                                                            <YAxis dataKey="feature" type="category" tick={{ fontSize: 10 }} width={95} />
                                                            <Tooltip />
                                                            <Bar dataKey="importance" name="Importance (%)" fill="#5c7335" radius={[0, 6, 6, 0]} />
                                                        </BarChart>
                                                    </ResponsiveContainer>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Per-Class Report */}
                                    {selectedModel.metrics?.per_class?.length > 0 && (
                                        <div className="overflow-x-auto border border-[#e6ece0] rounded-xl">
                                            <table className="w-full text-left text-xs">
                                                <thead className="bg-[#f4f7ef] text-[#3d4d23]">
                                                    <tr>
                                                        <th className="px-3 py-2 font-bold">Kelas Kondisi</th>
                                                        <th className="px-3 py-2 font-bold">Precision</th>
                                                        <th className="px-3 py-2 font-bold">Recall</th>
                                                        <th className="px-3 py-2 font-bold">F1-Score</th>
                                                        <th className="px-3 py-2 font-bold">Support</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[#eef2ea]">
                                                    {selectedModel.metrics.per_class.map((pc) => (
                                                        <tr key={pc.label}>
                                                            <td className="px-3 py-2 font-mono font-bold text-[#1a2417]">{pc.label}</td>
                                                            <td className="px-3 py-2 font-mono">{pc.precision}</td>
                                                            <td className="px-3 py-2 font-mono">{pc.recall}</td>
                                                            <td className="px-3 py-2 font-mono font-bold text-[#5c7335]">{pc.f1}</td>
                                                            <td className="px-3 py-2 font-mono">{pc.support}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Regressor Detailed Metrics */}
                            {selectedModel.task === 'growth_regression' && (
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                                        {[
                                            ['MAE', `${selectedModel.metrics?.mae ?? '—'} g`],
                                            ['RMSE', `${selectedModel.metrics?.rmse ?? '—'} g`],
                                            ['R² Score', selectedModel.metrics?.r2 ?? '—'],
                                            ['MAPE', selectedModel.metrics?.mape_pct != null ? `${selectedModel.metrics.mape_pct}%` : '—'],
                                            ['Mean Actual', `${selectedModel.metrics?.mean_actual ?? '—'} g`],
                                            ['Test Samples', selectedModel.metrics?.test_samples ?? '—'],
                                        ].map(([k, v]) => (
                                            <div key={k} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                                <div className="text-[10px] text-[#6a7765] uppercase font-bold">{k}</div>
                                                <div className="text-base font-extrabold text-[#1a2417] mt-1 tabular-nums">{v}</div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                        {selectedModel.metrics?.actual_vs_predicted?.length > 0 && (
                                            <div className="p-4 rounded-2xl bg-[#fbfcf9] border border-[#e6ece0] space-y-2">
                                                <div className="font-bold text-[#1a2417]">Actual vs Predicted Biomassa (gram)</div>
                                                <div className="h-56 w-full">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <LineChart data={selectedModel.metrics.actual_vs_predicted}>
                                                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                                            <XAxis dataKey="sample" tick={{ fontSize: 10 }} />
                                                            <YAxis tick={{ fontSize: 10 }} />
                                                            <Tooltip />
                                                            <Legend wrapperStyle={{ fontSize: 11 }} />
                                                            <Line type="monotone" dataKey="actual" name="Aktual (g)" stroke="#1a2417" strokeWidth={2} dot={{ r: 2 }} />
                                                            <Line type="monotone" dataKey="predicted" name="Prediksi AI (g)" stroke="#5c7335" strokeWidth={2} dot={{ r: 2 }} />
                                                        </LineChart>
                                                    </ResponsiveContainer>
                                                </div>
                                            </div>
                                        )}

                                        {selectedModel.metrics?.feature_importances?.length > 0 && (
                                            <div className="p-4 rounded-2xl bg-[#fbfcf9] border border-[#e6ece0] space-y-2">
                                                <div className="font-bold text-[#1a2417]">Feature Importance Regressor (%)</div>
                                                <div className="h-56 w-full">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <BarChart
                                                            data={selectedModel.metrics.feature_importances}
                                                            layout="vertical"
                                                            margin={{ top: 4, right: 16, left: 40, bottom: 4 }}
                                                        >
                                                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2ea" />
                                                            <XAxis type="number" tick={{ fontSize: 10 }} />
                                                            <YAxis dataKey="feature" type="category" tick={{ fontSize: 10 }} width={95} />
                                                            <Tooltip />
                                                            <Bar dataKey="importance" name="Importance (%)" fill="#5c7335" radius={[0, 6, 6, 0]} />
                                                        </BarChart>
                                                    </ResponsiveContainer>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Anomaly Detector Detailed Metrics */}
                            {selectedModel.task === 'anomaly_detection' && (
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                    {[
                                        ['Contamination', selectedModel.metrics?.contamination ?? 0.06],
                                        ['Train Samples', selectedModel.metrics?.train_samples ?? '—'],
                                        ['Test Samples', selectedModel.metrics?.test_samples ?? '—'],
                                        ['Flagged Anomalies', selectedModel.metrics?.flagged_test_anomalies ?? '—'],
                                        ['Anomaly Rate', selectedModel.metrics?.anomaly_rate_pct != null ? `${selectedModel.metrics.anomaly_rate_pct}%` : '—'],
                                    ].map(([k, v]) => (
                                        <div key={k} className="p-3 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                            <div className="text-[10px] text-[#6a7765] uppercase font-bold">{k}</div>
                                            <div className="text-base font-extrabold text-[#1a2417] mt-1 tabular-nums">{v}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* All Registered Models Selector Grid */}
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-[#1a2417]">Seluruh Model Registry ({filteredModels.length}) — Klik untuk Evaluasi Detail</h3>
                            <div className="flex flex-wrap gap-1.5 text-xs">
                                {[
                                    ['all', 'Semua'],
                                    ['condition_classification', 'Classifier'],
                                    ['growth_regression', 'Regressor'],
                                    ['anomaly_detection', 'Anomaly'],
                                ].map(([id, lbl]) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setEvalTaskFilter(id)}
                                        className={`px-3 py-1 rounded-lg font-bold ${
                                            evalTaskFilter === id ? 'bg-[#5c7335] text-white' : 'bg-[#f4f7ef] text-[#4c602b]'
                                        }`}
                                    >
                                        {lbl}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                            {filteredModels.map((m) => {
                                const isSel = selectedModel?.model_id === m.model_id;
                                return (
                                    <div
                                        key={m.model_id}
                                        onClick={() => setSelectedModelId(m.model_id)}
                                        className={`cursor-pointer rounded-2xl border p-4 space-y-2.5 transition-all ${
                                            isSel ? 'border-[#5c7335] bg-[#f8fbf3] ring-2 ring-[#5c7335]/15' : 'border-[#e6ece0] bg-white hover:border-[#b7ca9a]'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="font-mono font-bold text-[#5c7335]">{m.model_id} • v{m.version}</div>
                                                <div className="text-sm font-extrabold text-[#1a2417]">{m.name}</div>
                                                <div className="text-[11px] text-[#6a7765]">
                                                    {m.task} • {m.dataset_version} {m.is_synthetic_dataset ? '(SYNTHETIC)' : '(REAL)'}
                                                </div>
                                            </div>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                    m.deployment_status === 'production'
                                                        ? 'bg-[#5c7335] text-white'
                                                        : m.deployment_status === 'rolled_back'
                                                        ? 'bg-rose-50 text-rose-700'
                                                        : 'bg-[#f4f7ef] text-[#4c602b]'
                                                }`}
                                            >
                                                {m.deployment_status}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                                            {m.metrics?.accuracy != null && (
                                                <span className="px-2 py-0.5 rounded-lg bg-[#edf5e1] text-[#2f3d19] font-bold">
                                                    Acc {(m.metrics.accuracy * 100).toFixed(1)}%
                                                </span>
                                            )}
                                            {m.metrics?.f1_macro != null && (
                                                <span className="px-2 py-0.5 rounded-lg bg-[#f4f7ef]">F1 {m.metrics.f1_macro}</span>
                                            )}
                                            {m.metrics?.mae != null && (
                                                <span className="px-2 py-0.5 rounded-lg bg-[#edf5e1] text-[#2f3d19] font-bold">
                                                    MAE {m.metrics.mae}g
                                                </span>
                                            )}
                                            {m.metrics?.r2 != null && (
                                                <span className="px-2 py-0.5 rounded-lg bg-[#f4f7ef]">R² {m.metrics.r2}</span>
                                            )}
                                            {m.metrics?.anomaly_rate_pct != null && (
                                                <span className="px-2 py-0.5 rounded-lg bg-[#f4f7ef]">
                                                    Flagged {m.metrics.anomaly_rate_pct}%
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
                TAB 5: RUNNING & UJI INFERENCE (DEVICE + WHAT-IF SIMULATOR)
            ================================================================= */}
            {tab === 'runner' && (
                <div className="space-y-5">
                    {/* Optional Candidate Model Override Selector */}
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-3 text-xs">
                        <div className="font-bold text-[#1a2417] flex items-center gap-1.5">
                            <Sliders className="w-4 h-4 text-[#5c7335]" /> Pilih Model untuk Dijalankan (Production atau Uji Candidate)
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Model Condition Classifier</label>
                                <select
                                    value={runnerClfId}
                                    onChange={(e) => setRunnerClfId(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] font-mono"
                                >
                                    <option value="">Active Production ({overview.active_python_models?.condition_classification || 'Default'})</option>
                                    {classifierModels.map((m) => (
                                        <option key={m.model_id} value={m.model_id}>
                                            {m.model_id} — {m.algorithm} [{m.deployment_status}] (Acc {((m.metrics?.accuracy || 0) * 100).toFixed(1)}%)
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Model Growth Regressor</label>
                                <select
                                    value={runnerRegId}
                                    onChange={(e) => setRunnerRegId(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] font-mono"
                                >
                                    <option value="">Active Production ({overview.active_python_models?.growth_regression || 'Default'})</option>
                                    {regressorModels.map((m) => (
                                        <option key={m.model_id} value={m.model_id}>
                                            {m.model_id} — {m.algorithm} [{m.deployment_status}] (MAE {m.metrics?.mae}g)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* A. Run on Live IoT Device */}
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-bold text-[#1a2417]">A. Running Model pada Telemetry Perangkat Nyata</h3>
                            <p className="text-xs text-[#6a7765]">
                                Mengambil pembacaan sensor terakhir dari perangkat IoT dan menyimpan hasil keputusan ke <code>ai_decision_logs</code>.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={analyzeDeviceId}
                                onChange={(e) => setAnalyzeDeviceId(e.target.value)}
                                className="px-3 py-2 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] font-mono text-xs font-bold"
                            >
                                {devices.map((d) => (
                                    <option key={d.device_id} value={d.device_id}>
                                        {d.device_id} — {d.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handleAnalyzeDevice}
                                className="px-4 py-2 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                                <Sparkles className="w-3.5 h-3.5" /> Run pada Perangkat
                            </button>
                        </div>
                    </div>

                    {/* B. Interactive Simulator (What-If Model Runner) */}
                    <form onSubmit={handleRunSandbox} className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-[#1a2417]">B. Simulator Uji Inference Model (What-If Runner)</h3>
                                <p className="text-[#6a7765]">Uji respon model AI pada berbagai skenario lingkungan tanpa memengaruhi perangkat fisik.</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {PRESET_SCENARIOS.map((p) => (
                                    <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => setSandboxForm((prev) => ({ ...prev, ...p.values }))}
                                        className="px-2.5 py-1 rounded-full bg-[#f4f7ef] border border-[#dce6cd] text-[11px] font-bold text-[#3d4d23] hover:bg-[#5c7335] hover:text-white"
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            <div>
                                <label className="block font-bold text-[#3d4d23] mb-1">Varietas</label>
                                <select
                                    value={sandboxForm.crop_type}
                                    onChange={(e) => setSandboxForm({ ...sandboxForm, crop_type: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] bg-white font-semibold"
                                >
                                    <option value="broccoli">Brokoli</option>
                                    <option value="radish">Radish</option>
                                    <option value="sunflower">Bunga Matahari</option>
                                    <option value="pea">Kacang Polong</option>
                                    <option value="kangkung">Kangkung</option>
                                    <option value="bayam">Bayam</option>
                                </select>
                            </div>
                            {[
                                ['growth_day', 'Hari Tanam', '1', '18', '1'],
                                ['ph', 'pH Air', '3', '10', '0.1'],
                                ['ec', 'EC (mS/cm)', '0', '4', '0.05'],
                                ['water_temperature', 'Suhu Air (°C)', '10', '40', '0.5'],
                                ['air_temperature', 'Suhu Udara (°C)', '10', '45', '0.5'],
                                ['humidity', 'Kelembapan (%RH)', '20', '100', '1'],
                                ['light_intensity', 'Cahaya (Lux)', '0', '30000', '500'],
                                ['photoperiod_hours', 'Fotoperiode (Jam)', '0', '24', '1'],
                            ].map(([key, label, min, max, step]) => (
                                <div key={key}>
                                    <label className="block font-bold text-[#3d4d23] mb-1">{label}</label>
                                    <input
                                        type="number"
                                        min={min}
                                        max={max}
                                        step={step}
                                        value={sandboxForm[key]}
                                        onChange={(e) => setSandboxForm({ ...sandboxForm, [key]: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-[#dce4d3] font-mono font-bold"
                                    />
                                </div>
                            ))}
                            <div className="flex items-end">
                                <button
                                    type="submit"
                                    disabled={busy}
                                    className="w-full py-2.5 rounded-xl bg-[#5c7335] hover:bg-[#4c602b] text-white font-extrabold inline-flex items-center justify-center gap-1.5"
                                >
                                    <Zap className="w-4 h-4" /> {busy ? 'Menjalankan...' : 'Run Simulator'}
                                </button>
                            </div>
                        </div>
                    </form>

                    {/* Inference Result Output */}
                    {runResult?.analysis && (
                        <div className="bg-white rounded-2xl border border-[#5c7335]/50 p-5 space-y-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <div className="font-bold text-[#1a2417] text-sm">{runResult.label}</div>
                                    <div className="font-mono text-[11px] text-[#5c7335]">
                                        Engine: {runResult.engine_source} • Classifier: {runResult.analysis.models_used?.classifier || runResult.analysis.condition?.model_version} • Regressor: {runResult.analysis.models_used?.regressor || runResult.analysis.growth_prediction?.model_version}
                                    </div>
                                </div>
                                <span className="px-3 py-1 rounded-full bg-[#edf5e1] text-[#2f3d19] font-bold">
                                    Policy: {runResult.analysis.decision?.execution_policy}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                    <div className="text-[10px] text-[#7a8775] uppercase font-bold">Anomaly (Algo A)</div>
                                    <div className="text-base font-extrabold text-[#1a2417] mt-0.5">{runResult.analysis.anomaly?.status}</div>
                                    <div className="text-[11px] text-[#596654] mt-0.5">{runResult.analysis.anomaly?.reasons?.[0]}</div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                    <div className="text-[10px] text-[#7a8775] uppercase font-bold">Condition (Algo B)</div>
                                    <div className="text-base font-extrabold text-[#5c7335] mt-0.5">
                                        {runResult.analysis.condition?.condition_class} ({Math.round((runResult.analysis.condition?.confidence || 0) * 100)}%)
                                    </div>
                                    <div className="text-[11px] text-[#596654] mt-0.5">Rule check: {runResult.analysis.condition?.rule_class}</div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                    <div className="text-[10px] text-[#7a8775] uppercase font-bold">Growth Pred (Algo C)</div>
                                    <div className="text-base font-extrabold text-[#1a2417] mt-0.5">
                                        {runResult.analysis.growth_prediction?.predicted_harvest_biomass_g} g
                                    </div>
                                    <div className="text-[11px] text-[#596654] mt-0.5">
                                        Interval: {runResult.analysis.growth_prediction?.prediction_interval_g?.join('–')} g
                                    </div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0]">
                                    <div className="text-[10px] text-[#7a8775] uppercase font-bold">Harvest (Algo G)</div>
                                    <div className="text-base font-extrabold text-[#1a2417] mt-0.5">
                                        {runResult.analysis.harvest_readiness?.harvest_status}
                                    </div>
                                    <div className="text-[11px] text-[#596654] mt-0.5">
                                        Sisa {runResult.analysis.harvest_readiness?.remaining_days} hari
                                    </div>
                                </div>
                            </div>

                            {/* Class Probabilities Distribution */}
                            {runResult.analysis.condition?.class_probabilities &&
                                Object.keys(runResult.analysis.condition.class_probabilities).length > 0 && (
                                    <div className="p-3.5 rounded-xl bg-[#fbfcf9] border border-[#e6ece0] space-y-2">
                                        <div className="font-bold text-[#3d4d23]">Distribusi Probabilitas Kelas (ML Classifier)</div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                            {Object.entries(runResult.analysis.condition.class_probabilities).map(([cls, prob]) => (
                                                <div key={cls} className="space-y-1">
                                                    <div className="flex justify-between font-mono text-[11px]">
                                                        <span className="font-bold">{cls}</span>
                                                        <span>{(prob * 100).toFixed(1)}%</span>
                                                    </div>
                                                    <div className="h-2 rounded-full bg-[#e6ece0] overflow-hidden">
                                                        <div
                                                            className="h-full bg-[#5c7335] rounded-full"
                                                            style={{ width: `${Math.min(100, Math.round(prob * 100))}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="p-3 rounded-xl bg-[#f4f7ef] border border-[#dce6cd]">
                                    <div className="font-bold text-[#3d4d23]">Irigasi (Algo D)</div>
                                    <p className="mt-1 text-[#293419]">{runResult.analysis.irrigation?.rationale}</p>
                                </div>
                                <div className="p-3 rounded-xl bg-[#f4f7ef] border border-[#dce6cd]">
                                    <div className="font-bold text-[#3d4d23]">Nutrisi (Algo E)</div>
                                    <p className="mt-1 text-[#293419]">{runResult.analysis.nutrient?.rationale}</p>
                                </div>
                                <div className="p-3 rounded-xl bg-[#f4f7ef] border border-[#dce6cd]">
                                    <div className="font-bold text-[#3d4d23]">Pencahayaan (Algo F)</div>
                                    <p className="mt-1 text-[#293419]">{runResult.analysis.lighting?.recommended_schedule}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Decision Logs */}
                    <div className="bg-white rounded-2xl border border-[#e6ece0] p-5">
                        <h3 className="text-sm font-bold text-[#1a2417] mb-3">Riwayat Decision Logs ({decisionLogs.length})</h3>
                        <div className="space-y-2 text-xs">
                            {decisionLogs.map((d) => (
                                <div
                                    key={d.id}
                                    className="p-3 rounded-xl bg-[#fbfcf9] border border-[#eaf0e3] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                    <div>
                                        <span className="font-mono font-bold text-[#5c7335]">{d.decision_code}</span>
                                        <span className="text-[#6a7765]">
                                            {' '}
                                            • {d.device_code || 'Device'} • Cond: <strong>{d.condition_class}</strong> ({Math.round((d.confidence || 0) * 100)}%) • Anomaly:{' '}
                                            <strong>{d.anomaly_status}</strong> • Model: <code>{d.model_version}</code>
                                        </span>
                                    </div>
                                    <span className="text-[11px] text-[#7a8775]">{formatTime(d.created_at, true)}</span>
                                </div>
                            ))}
                            {decisionLogs.length === 0 && (
                                <div className="py-6 text-center text-[#7a8775]">
                                    Belum ada log keputusan AI. Klik <strong>Run pada Perangkat</strong> di atas.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* =================================================================
                TAB 6: RAG / LLM ASSISTANT
            ================================================================= */}
            {tab === 'assistant' && (
                <div className="bg-white rounded-2xl border border-[#e6ece0] p-5 space-y-4">
                    <div>
                        <h3 className="text-sm font-bold text-[#1a2417]">AGRONEX Knowledge & LLM Assistant (Advisory Only)</h3>
                        <p className="text-xs text-[#6a7765]">
                            Terhubung ke basis pengetahuan agronomi MIVORA & konteks telemetry perangkat. LLM tidak pernah mengendalikan pompa/dosing secara langsung.
                        </p>
                    </div>
                    <form onSubmit={handleAskAssistant} className="flex gap-2">
                        <input
                            type="text"
                            value={question}
                            onChange={(e) => setQuestion(e.target.value)}
                            placeholder="Tanyakan soal pH, EC vs NPK, fase blackout, pencegahan jamur, atau prioritas safety..."
                            className="flex-1 px-4 py-2.5 rounded-xl border border-[#dce4d3] bg-[#fbfcf9] text-xs"
                        />
                        <button
                            type="submit"
                            disabled={busy}
                            className="px-4 py-2.5 rounded-xl bg-[#5c7335] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                            <Send className="w-3.5 h-3.5" /> Tanya AI
                        </button>
                    </form>
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            'Apakah EC bisa mendeteksi kekurangan Nitrogen?',
                            'Bagaimana mencegah jamur pada kelembapan tinggi?',
                            'Jelaskan urutan prioritas keputusan keselamatan MIVORA',
                        ].map((q) => (
                            <button
                                key={q}
                                type="button"
                                onClick={() => setQuestion(q)}
                                className="px-2.5 py-1 rounded-full bg-[#f4f7ef] border border-[#dce6cd] text-[11px] font-semibold text-[#3d4d23]"
                            >
                                {q}
                            </button>
                        ))}
                    </div>

                    {assistantReply && (
                        <div className="p-4 rounded-2xl bg-[#f8faf6] border border-[#dce6cd] space-y-2 text-xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-[#5c7335]">Provider: {assistantReply.provider}</span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-[#d6e2c5] font-bold text-[#3d4d23]">
                                    ADVISORY ONLY
                                </span>
                            </div>
                            <div className="whitespace-pre-wrap text-[#1a2417] leading-relaxed">{assistantReply.answer}</div>
                            {assistantReply.sources?.length > 0 && (
                                <div className="pt-2 border-t border-[#e3eadc] text-[11px] text-[#6a7765]">
                                    Sumber Knowledge: {assistantReply.sources.map((s) => `${s.id} (${s.topic})`).join(' • ')}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
