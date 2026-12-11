import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  FileUp,
  FolderKanban,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  EVIDENCE_KIND_LABELS,
  FACT_TYPE_LABELS,
  SENSITIVITY_LABELS,
  TARGET_OBSERVATION_LABELS,
  type EvidenceKind,
  type InfringementFactType,
  type SensitivityLevel,
  type TargetObservationStatus,
} from '../../shared/types';
import { api } from '../api';
import { ObservationBadge, PlatformStatusBadge, StrategyBadge, SubmissionStatusBadge } from '../components/Badges';
import { useI18n } from '../i18n';

const FACT_TYPES = Object.keys(FACT_TYPE_LABELS) as InfringementFactType[];
const OBSERVATION_TYPES = Object.keys(TARGET_OBSERVATION_LABELS) as TargetObservationStatus[];
const EVIDENCE_KINDS = Object.keys(EVIDENCE_KIND_LABELS) as EvidenceKind[];
const SENSITIVITY_TYPES = Object.keys(SENSITIVITY_LABELS) as SensitivityLevel[];

interface CasesPageProps {
  onOpenComplaint: (complaintId: string) => void;
}

export function CasesPage({ onOpenComplaint }: CasesPageProps) {
  const { t, enumLabel } = useI18n();
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [caseDetail, setCaseDetail] = useState<any>(null);
  const [games, setGames] = useState<any[]>([]);
  const [parties, setParties] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [legalClauses, setLegalClauses] = useState<any[]>([]);
  const [showNewCase, setShowNewCase] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [message, setMessage] = useState('');

  const [newCase, setNewCase] = useState({
    title: '',
    game_id: '',
    complainant_party_id: '',
    fact_type: 'UNAUTH_PACKAGE' as InfringementFactType,
    summary: '',
    requested_measures: '立即删除涉嫌侵权游戏/内容、停止下载分发并断开侵权链接',
    legal_clause_ids: ['lc-civil-1195', 'lc-copyright-info-net'],
    whitelist_checked: false,
  });

  const [targetForm, setTargetForm] = useState({
    route_id: 'rt-xiaomi-game',
    target_name: '',
    target_type: 'APP_PACKAGE',
    raw_url: '',
    platform_identifier: '',
    publisher_displayed: '',
    comparison_note: '',
  });

  const [evdKind, setEvdKind] = useState<EvidenceKind>('RIGHT_CERTIFICATE');
  const [evdTitle, setEvdTitle] = useState('');
  const [evdSensitivity, setEvdSensitivity] = useState<SensitivityLevel>('PUBLIC_SENDABLE');
  const [evdFile, setEvdFile] = useState<File | null>(null);

  const loadBase = async () => {
    const [cs, gs, ps, rts, lcs] = await Promise.all([
      api.get('/api/cases'),
      api.get('/api/games'),
      api.get('/api/parties'),
      api.get('/api/catalog/routes'),
      api.get('/api/legal-clauses'),
    ]);
    setCases(cs);
    setGames(gs);
    setParties(ps);
    setRoutes(rts.items || []);
    setLegalClauses(lcs);
    if (!selectedCaseId && cs[0]?.id) {
      setSelectedCaseId(cs[0].id);
    }
    if (gs[0]?.id && !newCase.game_id) {
      setNewCase((prev) => ({ ...prev, game_id: gs[0].id }));
    }
    if (ps[0]?.id && !newCase.complainant_party_id) {
      setNewCase((prev) => ({ ...prev, complainant_party_id: ps[0].id }));
    }
  };

  const loadCaseDetail = async (id: string) => {
    if (!id) return;
    const detail = await api.get(`/api/cases/${id}`);
    setCaseDetail(detail);
  };

  useEffect(() => {
    void loadBase();
  }, []);

  useEffect(() => {
    if (selectedCaseId) void loadCaseDetail(selectedCaseId);
  }, [selectedCaseId]);

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.post('/api/cases', {
      ...newCase,
      game_id: newCase.game_id || null,
      complainant_party_id: newCase.complainant_party_id || null,
    });
    setShowNewCase(false);
    setNewCase((prev) => ({ ...prev, title: '', summary: '' }));
    await loadBase();
    setSelectedCaseId(created.id);
  };

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCaseId) return;
    setMessage('');
    try {
      await api.post(`/api/cases/${selectedCaseId}/targets`, targetForm);
      setTargetForm((prev) => ({
        ...prev,
        target_name: '',
        raw_url: '',
        platform_identifier: '',
        publisher_displayed: '',
        comparison_note: '',
      }));
      await loadCaseDetail(selectedCaseId);
    } catch (err: any) {
      setMessage(err.message);
    }
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCaseId || !evdFile) return;
    const fd = new FormData();
    fd.append('kind', evdKind);
    fd.append('title', evdTitle || evdFile.name);
    fd.append('sensitivity', evdSensitivity);
    fd.append('allow_external_send', evdSensitivity === 'INTERNAL_ONLY' ? 'false' : 'true');
    fd.append('file', evdFile);
    await api.post(`/api/cases/${selectedCaseId}/evidence`, fd);
    setEvdTitle('');
    setEvdFile(null);
    await loadCaseDetail(selectedCaseId);
  };

  const handleToggleWhitelist = async () => {
    if (!caseDetail) return;
    await api.patch(`/api/cases/${caseDetail.id}`, {
      whitelist_checked: !caseDetail.whitelist_checked,
    });
    await loadCaseDetail(caseDetail.id);
  };

  const handleSplitComplaints = async () => {
    if (!caseDetail) return;
    setSplitting(true);
    setMessage('');
    try {
      const res = await api.post(`/api/cases/${caseDetail.id}/split-complaints`);
      setMessage(t('cases.splitSuccess', { count: res.count }));
      await loadCaseDetail(caseDetail.id);
      await loadBase();
    } catch (err: any) {
      setMessage(err.message);
    } finally {
      setSplitting(false);
    }
  };

  const handleObserveTarget = async (targetId: string, status: TargetObservationStatus) => {
    const res = await api.post(`/api/targets/${targetId}/observations`, { status, note: 'Manual verification update' });
    if (res.warning) setMessage(res.warning);
    await loadCaseDetail(selectedCaseId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('cases.title')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{t('cases.subtitle')}</p>
        </div>
        <button onClick={() => setShowNewCase(!showNewCase)} className="btn-primary">
          <Plus className="w-4 h-4" />
          {t('cases.btn.new')}
        </button>
      </div>

      {showNewCase && (
        <form onSubmit={handleCreateCase} className="card p-5 space-y-4 border-indigo-200 bg-indigo-50/20">
          <div className="font-semibold text-sm text-slate-900">{t('cases.form.title')}</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="label">{t('cases.form.caseName')}</label>
              <input
                required
                className="input"
                placeholder={t('cases.form.caseNamePlaceholder')}
                value={newCase.title}
                onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
              />
            </div>
            <div>
              <label className="label">{t('cases.form.game')}</label>
              <select className="input" value={newCase.game_id} onChange={(e) => setNewCase({ ...newCase, game_id: e.target.value })}>
                <option value="">{t('cases.form.gamePlaceholder')}</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('cases.form.party')}</label>
              <select
                className="input"
                value={newCase.complainant_party_id}
                onChange={(e) => setNewCase({ ...newCase, complainant_party_id: e.target.value })}
              >
                <option value="">{t('cases.form.partyPlaceholder')}</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="label">{t('cases.form.factType')}</label>
              <select
                className="input"
                value={newCase.fact_type}
                onChange={(e) => setNewCase({ ...newCase, fact_type: e.target.value as InfringementFactType })}
              >
                {FACT_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {enumLabel('fact', k)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('cases.form.measures')}</label>
              <input
                className="input"
                value={newCase.requested_measures}
                onChange={(e) => setNewCase({ ...newCase, requested_measures: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">{t('cases.form.summary')}</label>
            <textarea
              className="input h-20"
              placeholder={t('cases.form.summaryPlaceholder')}
              value={newCase.summary}
              onChange={(e) => setNewCase({ ...newCase, summary: e.target.value })}
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">{t('cases.form.clauses')}</label>
              <button
                type="button"
                onClick={() =>
                  setNewCase((prev) => ({
                    ...prev,
                    legal_clause_ids: Array.from(new Set([...prev.legal_clause_ids, 'lc-civil-1195', 'lc-berne-auto-copyright'])),
                  }))
                }
                className="text-xs text-emerald-700 hover:underline cursor-pointer"
              >
                {t('cases.form.addBerne')}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {legalClauses.map((lc) => {
                const checked = newCase.legal_clause_ids.includes(lc.id);
                return (
                  <label key={lc.id} className="flex items-start gap-2 text-xs p-2 rounded border border-slate-200 bg-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewCase((prev) => ({
                          ...prev,
                          legal_clause_ids: checked
                            ? prev.legal_clause_ids.filter((x) => x !== lc.id)
                            : [...prev.legal_clause_ids, lc.id],
                        }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-medium text-slate-800">{lc.title}</div>
                      <div className="text-slate-400">{lc.caution_note}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewCase(false)} className="btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {t('cases.form.create')}
            </button>
          </div>
        </form>
      )}

      {message && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage('')} className="text-indigo-500 hover:text-indigo-800 cursor-pointer">
            {t('common.close')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        {/* Case list */}
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <FolderKanban className="w-4 h-4 text-indigo-600" />
            {t('cases.list.title', { count: cases.length })}
          </div>
          <div className="divide-y divide-slate-100">
            {cases.length === 0 && <div className="p-6 text-center text-xs text-slate-400">{t('cases.list.empty')}</div>}
            {cases.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedCaseId(c.id)}
                className={`p-3.5 cursor-pointer transition-colors ${
                  selectedCaseId === c.id ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold text-sm text-slate-900">{c.title}</div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono">{c.case_no}</div>
                <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-2">
                  <span>{t('cases.list.targets')} {c.target_count}</span>
                  <span>· {t('cases.list.evidence')} {c.evidence_count}</span>
                  <span>· {t('cases.list.complaints')} {c.complaint_count}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Case detail */}
        <div className="xl:col-span-3 space-y-5">
          {!caseDetail ? (
            <div className="card p-12 text-center text-sm text-slate-400">{t('cases.emptySelect')}</div>
          ) : (
            <>
              <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{caseDetail.case_no}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                      {enumLabel('fact', caseDetail.fact_type)}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">{caseDetail.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">{caseDetail.summary || t('cases.noSummary')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleToggleWhitelist}
                    className={`btn-secondary text-xs ${
                      caseDetail.whitelist_checked ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : ''
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {caseDetail.whitelist_checked ? t('cases.whitelist.checked') : t('cases.whitelist.unchecked')}
                  </button>
                  <button
                    onClick={handleSplitComplaints}
                    disabled={splitting || !caseDetail.targets?.length}
                    className="btn-primary"
                  >
                    <Layers className="w-4 h-4" />
                    {splitting ? t('cases.btn.splitting') : t('cases.btn.split')}
                  </button>
                </div>
              </div>

              {/* 1. Targets */}
              <div className="card p-5 space-y-4">
                <h3 className="font-semibold text-sm text-slate-900">{t('cases.sec1.title')}</h3>
                <form onSubmit={handleAddTarget} className="grid grid-cols-1 md:grid-cols-3 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="label">{t('cases.target.route')}</label>
                    <select
                      className="input"
                      value={targetForm.route_id}
                      onChange={(e) => setTargetForm({ ...targetForm, route_id: e.target.value })}
                    >
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.group_name} - {r.service_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('cases.target.name')}</label>
                    <input
                      required
                      className="input"
                      placeholder={t('cases.target.namePlaceholder')}
                      value={targetForm.target_name}
                      onChange={(e) => setTargetForm({ ...targetForm, target_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">{t('cases.target.id')}</label>
                    <input
                      className="input font-mono"
                      placeholder={t('cases.target.idPlaceholder')}
                      value={targetForm.platform_identifier}
                      onChange={(e) => setTargetForm({ ...targetForm, platform_identifier: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">{t('cases.target.url')}</label>
                    <input
                      className="input"
                      placeholder={t('cases.target.urlPlaceholder')}
                      value={targetForm.raw_url}
                      onChange={(e) => setTargetForm({ ...targetForm, raw_url: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">{t('cases.target.publisher')}</label>
                    <input
                      className="input"
                      placeholder={t('cases.target.publisherPlaceholder')}
                      value={targetForm.publisher_displayed}
                      onChange={(e) => setTargetForm({ ...targetForm, publisher_displayed: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">{t('cases.target.note')}</label>
                    <div className="flex gap-2">
                      <input
                        className="input"
                        placeholder={t('cases.target.notePlaceholder')}
                        value={targetForm.comparison_note}
                        onChange={(e) => setTargetForm({ ...targetForm, comparison_note: e.target.value })}
                      />
                      <button type="submit" className="btn-primary shrink-0">
                        {t('cases.target.add')}
                      </button>
                    </div>
                  </div>
                </form>

                {caseDetail.targets?.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-4">{t('cases.target.empty')}</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {caseDetail.targets.map((tg: any) => (
                      <div key={tg.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">{tg.target_name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              {tg.platform_group_name} · {tg.service_name}
                            </span>
                            <ObservationBadge status={tg.observation_status} />
                          </div>
                          <div className="text-slate-500 mt-1 font-mono">
                            {t('cases.target.idLabel')}: {tg.platform_identifier || '-'} | {t('cases.target.urlLabel')}: {tg.raw_url || '-'} | {t('cases.target.pubLabel')}: {tg.publisher_displayed || '-'}
                          </div>
                          {tg.comparison_note && (
                            <div className="text-slate-600 mt-0.5">
                              {t('cases.target.noteLabel')}: {tg.comparison_note}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            className="input py-1 text-xs w-48"
                            value={tg.observation_status}
                            onChange={(e) => handleObserveTarget(tg.id, e.target.value as TargetObservationStatus)}
                          >
                            {OBSERVATION_TYPES.map((k) => (
                              <option key={k} value={k}>
                                {enumLabel('observation', k)}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={async () => {
                              await api.delete(`/api/targets/${tg.id}`);
                              await loadCaseDetail(selectedCaseId);
                            }}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Evidence vault */}
              <div className="card p-5 space-y-4">
                <h3 className="font-semibold text-sm text-slate-900">{t('cases.sec2.title')}</h3>
                <form onSubmit={handleUploadEvidence} className="grid grid-cols-1 md:grid-cols-4 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="label">{t('cases.evd.kind')}</label>
                    <select className="input" value={evdKind} onChange={(e) => setEvdKind(e.target.value as EvidenceKind)}>
                      {EVIDENCE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {enumLabel('evidence', k)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('cases.evd.title')}</label>
                    <input className="input" placeholder={t('cases.evd.titlePlaceholder')} value={evdTitle} onChange={(e) => setEvdTitle(e.target.value)} />
                  </div>
                  <div>
                    <label className="label">{t('cases.evd.sensitivity')}</label>
                    <select className="input" value={evdSensitivity} onChange={(e) => setEvdSensitivity(e.target.value as SensitivityLevel)}>
                      {SENSITIVITY_TYPES.map((k) => (
                        <option key={k} value={k}>
                          {enumLabel('sensitivity', k)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('cases.evd.file')}</label>
                    <div className="flex gap-2">
                      <input type="file" required onChange={(e) => setEvdFile(e.target.files?.[0] || null)} className="text-xs w-full pt-1.5" />
                      <button type="submit" className="btn-primary shrink-0">
                        <FileUp className="w-4 h-4" />
                        {t('cases.evd.upload')}
                      </button>
                    </div>
                  </div>
                </form>

                <div className="divide-y divide-slate-100">
                  {caseDetail.evidence?.length === 0 && <div className="text-xs text-slate-400 text-center py-3">{t('cases.evd.empty')}</div>}
                  {caseDetail.evidence?.map((e: any) => (
                    <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-medium text-slate-900">{e.title}</span>
                        <span className="ml-2 text-slate-500">({e.original_filename}, {(e.size_bytes / 1024).toFixed(1)} KB)</span>
                        <span className={`ml-2 px-1.5 py-0.5 rounded ${e.sensitivity === 'INTERNAL_ONLY' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {enumLabel('sensitivity', e.sensitivity)}
                        </span>
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">SHA-256: {e.sha256}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a href={`/api/evidence/${e.id}/download`} className="text-indigo-600 hover:underline">
                          {t('cases.evd.download')}
                        </a>
                        <button
                          onClick={async () => {
                            await api.delete(`/api/evidence/${e.id}`);
                            await loadCaseDetail(selectedCaseId);
                          }}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Isolated per-route complaints */}
              <div className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">
                  {t('cases.sec3.title', { count: caseDetail.complaints?.length ?? 0 })}
                </h3>
                {caseDetail.complaints?.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">{t('cases.sec3.empty')}</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {caseDetail.complaints.map((cp: any) => (
                      <div
                        key={cp.id}
                        onClick={() => onOpenComplaint(cp.id)}
                        className="rounded-xl border border-slate-200 p-4 hover:border-indigo-400 hover:bg-indigo-50/30 cursor-pointer transition-all"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-slate-900">{cp.platform_group_name}</span>
                          <span className="font-mono text-xs text-slate-400">{cp.complaint_no}</span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {cp.service_name} ({t('cases.sec3.targetCount', { count: cp.target_count })})
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <StrategyBadge strategy={cp.strategy} />
                          <SubmissionStatusBadge status={cp.submission_status} />
                          <PlatformStatusBadge status={cp.platform_status} />
                        </div>
                        <div className="mt-3 text-xs text-indigo-600 font-medium inline-flex items-center gap-1">
                          {t('cases.sec3.openCard')}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
