import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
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

interface CasesPageProps {
  onOpenComplaint: (complaintId: string) => void;
}

export function CasesPage({ onOpenComplaint }: CasesPageProps) {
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
      setMessage(`已按平台业务线拆组生成/更新 ${res.count} 份独立隔离的投诉单！点击下方投诉单进入审核与发送。`);
      await loadCaseDetail(caseDetail.id);
      await loadBase();
    } catch (err: any) {
      setMessage(err.message);
    } finally {
      setSplitting(false);
    }
  };

  const handleObserveTarget = async (targetId: string, status: TargetObservationStatus) => {
    const res = await api.post(`/api/targets/${targetId}/observations`, { status, note: '工作台人工复核更新' });
    if (res.warning) setMessage(res.warning);
    await loadCaseDetail(selectedCaseId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">案件工作区与多平台取证拆组</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            在一个案件内收集跨平台侵权目标与证据原件，一键按业务线拆组为彼此隔离的独立投诉单
          </p>
        </div>
        <button onClick={() => setShowNewCase(!showNewCase)} className="btn-primary">
          <Plus className="w-4 h-4" />
          新建维权案件
        </button>
      </div>

      {showNewCase && (
        <form onSubmit={handleCreateCase} className="card p-5 space-y-4 border-indigo-200 bg-indigo-50/20">
          <div className="font-semibold text-sm text-slate-900">创建新维权案件</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="label">案件名称 *</label>
              <input
                required
                className="input"
                placeholder="如：《星穹纪元》12月全渠道盗版清理"
                value={newCase.title}
                onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
              />
            </div>
            <div>
              <label className="label">涉案正版游戏</label>
              <select className="input" value={newCase.game_id} onChange={(e) => setNewCase({ ...newCase, game_id: e.target.value })}>
                <option value="">选择正版游戏</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    《{g.name}》
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">投诉主体</label>
              <select
                className="input"
                value={newCase.complainant_party_id}
                onChange={(e) => setNewCase({ ...newCase, complainant_party_id: e.target.value })}
              >
                <option value="">选择权利人/代理主体</option>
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
              <label className="label">侵权事实分类（与主张法律权利独立）</label>
              <select
                className="input"
                value={newCase.fact_type}
                onChange={(e) => setNewCase({ ...newCase, fact_type: e.target.value as InfringementFactType })}
              >
                {Object.entries(FACT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">请求平台采取的必要措施</label>
              <input
                className="input"
                value={newCase.requested_measures}
                onChange={(e) => setNewCase({ ...newCase, requested_measures: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">侵权事实摘要</label>
            <textarea
              className="input h-20"
              placeholder="简述侵权包体/素材/广告/商标混淆的核心事实，将在通知函正文中自动填充"
              value={newCase.summary}
              onChange={(e) => setNewCase({ ...newCase, summary: e.target.value })}
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">选择本案适用的法律条款（按需勾选，切勿无差别堆砌法条）</label>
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
                + 一键勾选海外首发《伯尔尼公约》条款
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
              取消
            </button>
            <button type="submit" className="btn-primary">
              创建案件
            </button>
          </div>
        </form>
      )}

      {message && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage('')} className="text-indigo-500 hover:text-indigo-800 cursor-pointer">
            关闭
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        {/* 左侧案件列表 */}
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <FolderKanban className="w-4 h-4 text-indigo-600" />
            案件列表（{cases.length}）
          </div>
          <div className="divide-y divide-slate-100">
            {cases.length === 0 && <div className="p-6 text-center text-xs text-slate-400">暂无案件，点击右上角新建</div>}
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
                  <span>目标 {c.target_count}</span>
                  <span>· 证据 {c.evidence_count}</span>
                  <span>· 投诉单 {c.complaint_count}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 右侧案件详情 */}
        <div className="xl:col-span-3 space-y-5">
          {!caseDetail ? (
            <div className="card p-12 text-center text-sm text-slate-400">请选择或新建一个维权案件</div>
          ) : (
            <>
              {/* 顶部摘要 + 一键拆组按钮 */}
              <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{caseDetail.case_no}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                      {FACT_TYPE_LABELS[caseDetail.fact_type as InfringementFactType]}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">{caseDetail.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">{caseDetail.summary || '（无摘要）'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleToggleWhitelist}
                    className={`btn-secondary text-xs ${
                      caseDetail.whitelist_checked ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : ''
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {caseDetail.whitelist_checked ? '已核对自家授权白名单' : '勾选：确认未误伤自家授权渠道'}
                  </button>
                  <button
                    onClick={handleSplitComplaints}
                    disabled={splitting || !caseDetail.targets?.length}
                    className="btn-primary"
                  >
                    <Layers className="w-4 h-4" />
                    {splitting ? '正在按业务线拆组...' : '一键按平台业务线拆组生成隔离投诉'}
                  </button>
                </div>
              </div>

              {/* 1. 侵权目标清单 + 添加表单 */}
              <div className="card p-5 space-y-4">
                <h3 className="font-semibold text-sm text-slate-900">
                  1. 涉嫌侵权目标清单（保留 raw_url 与平台标识符，支持跨业务线一次收集）
                </h3>
                <form onSubmit={handleAddTarget} className="grid grid-cols-1 md:grid-cols-3 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="label">所属平台业务线 *</label>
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
                    <label className="label">侵权游戏/内容名称 *</label>
                    <input
                      required
                      className="input"
                      placeholder="例如：山寨星穹纪元破解版"
                      value={targetForm.target_name}
                      onChange={(e) => setTargetForm({ ...targetForm, target_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">包名 / AppID / 广告ID *</label>
                    <input
                      className="input font-mono"
                      placeholder="com.fake.game / wx12345 / tt98765"
                      value={targetForm.platform_identifier}
                      onChange={(e) => setTargetForm({ ...targetForm, platform_identifier: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">准确详情页 / 下载链接（raw_url）</label>
                    <input
                      className="input"
                      placeholder="https://app.mi.com/details?id=..."
                      value={targetForm.raw_url}
                      onChange={(e) => setTargetForm({ ...targetForm, raw_url: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">页面显示发布者（自动校验防误伤白名单）</label>
                    <input
                      className="input"
                      placeholder="页面显示的开发者/主体名"
                      value={targetForm.publisher_displayed}
                      onChange={(e) => setTargetForm({ ...targetForm, publisher_displayed: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">逐项侵权比对说明</label>
                    <div className="flex gap-2">
                      <input
                        className="input"
                        placeholder="如：盗用角色立绘与游戏图标"
                        value={targetForm.comparison_note}
                        onChange={(e) => setTargetForm({ ...targetForm, comparison_note: e.target.value })}
                      />
                      <button type="submit" className="btn-primary shrink-0">
                        添加目标
                      </button>
                    </div>
                  </div>
                </form>

                {caseDetail.targets?.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-4">请添加至少 1 个侵权目标（可来自小米、华为、抖音、TapTap 等不同业务线）</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {caseDetail.targets.map((t: any) => (
                      <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{t.target_name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              {t.platform_group_name} · {t.service_name}
                            </span>
                            <ObservationBadge status={t.observation_status} />
                          </div>
                          <div className="text-slate-500 mt-1 font-mono">
                            标识：{t.platform_identifier || '-'} ｜ 链接：{t.raw_url || '-'} ｜ 发布者：{t.publisher_displayed || '-'}
                          </div>
                          {t.comparison_note && <div className="text-slate-600 mt-0.5">比对：{t.comparison_note}</div>}
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            className="input py-1 text-xs w-44"
                            value={t.observation_status}
                            onChange={(e) => handleObserveTarget(t.id, e.target.value as TargetObservationStatus)}
                          >
                            {Object.entries(TARGET_OBSERVATION_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={async () => {
                              await api.delete(`/api/targets/${t.id}`);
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

              {/* 2. 原始证据库 */}
              <div className="card p-5 space-y-4">
                <h3 className="font-semibold text-sm text-slate-900">
                  2. 案件原始证据库（内容寻址 SHA-256 不可覆盖，标记「仅内部留存」的文件自动拦截禁止外发）
                </h3>
                <form onSubmit={handleUploadEvidence} className="grid grid-cols-1 md:grid-cols-4 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="label">材料类型</label>
                    <select className="input" value={evdKind} onChange={(e) => setEvdKind(e.target.value as EvidenceKind)}>
                      {Object.entries(EVIDENCE_KIND_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">材料名称</label>
                    <input className="input" placeholder="如：营业执照盖章扫描件" value={evdTitle} onChange={(e) => setEvdTitle(e.target.value)} />
                  </div>
                  <div>
                    <label className="label">敏感等级与外发权限</label>
                    <select className="input" value={evdSensitivity} onChange={(e) => setEvdSensitivity(e.target.value as SensitivityLevel)}>
                      {Object.entries(SENSITIVITY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">选择文件 *</label>
                    <div className="flex gap-2">
                      <input type="file" required onChange={(e) => setEvdFile(e.target.files?.[0] || null)} className="text-xs w-full pt-1.5" />
                      <button type="submit" className="btn-primary shrink-0">
                        <FileUp className="w-4 h-4" />
                        入库
                      </button>
                    </div>
                  </div>
                </form>

                <div className="divide-y divide-slate-100">
                  {caseDetail.evidence?.length === 0 && <div className="text-xs text-slate-400 text-center py-3">尚未上传证据文件</div>}
                  {caseDetail.evidence?.map((e: any) => (
                    <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-medium text-slate-900">{e.title}</span>
                        <span className="ml-2 text-slate-500">({e.original_filename}, {(e.size_bytes / 1024).toFixed(1)} KB)</span>
                        <span className={`ml-2 px-1.5 py-0.5 rounded ${e.sensitivity === 'INTERNAL_ONLY' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {SENSITIVITY_LABELS[e.sensitivity as SensitivityLevel]}
                        </span>
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">SHA-256: {e.sha256}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a href={`/api/evidence/${e.id}/download`} className="text-indigo-600 hover:underline">
                          下载原件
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

              {/* 3. 已拆组生成的独立平台投诉单 */}
              <div className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">
                  3. 本案已拆组的平台业务线投诉单（{caseDetail.complaints?.length ?? 0}）
                </h3>
                {caseDetail.complaints?.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    点击右上角「一键按平台业务线拆组生成隔离投诉」，系统将为每个涉及的平台业务线生成独立通知函与材料包
                  </div>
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
                        <div className="text-xs text-slate-600 mt-0.5">{cp.service_name}（含 {cp.target_count} 个本平台目标）</div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <StrategyBadge strategy={cp.strategy} />
                          <SubmissionStatusBadge status={cp.submission_status} />
                          <PlatformStatusBadge status={cp.platform_status} />
                        </div>
                        <div className="mt-3 text-xs text-indigo-600 font-medium inline-flex items-center gap-1">
                          进入审核、导出 PDF/ZIP 或发送下架信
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
