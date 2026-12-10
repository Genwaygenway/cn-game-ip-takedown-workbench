import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Mail,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  PLATFORM_CATEGORY_LABELS,
  PROCEDURE_TYPE_LABELS,
  ROUTE_STRATEGY_LABELS,
  VERIFICATION_STATUS_LABELS,
  type PlatformCategory,
  type ProcedureType,
  type RouteStrategy,
  type VerificationStatus,
} from '../../shared/types';
import { api } from '../api';
import { OperationBadge, StrategyBadge, VerificationBadge } from '../components/Badges';

export function CatalogPage() {
  const [routes, setRoutes] = useState<any[]>([]);
  const [catalogVersion, setCatalogVersion] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [verification, setVerification] = useState('ALL');
  const [directOnly, setDirectOnly] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [editingRoute, setEditingRoute] = useState(false);
  const [editForm, setEditForm] = useState<any>({});

  const [newForm, setNewForm] = useState({
    group_name: '',
    operator_name: '',
    service_name: '',
    category: 'AGGREGATOR_BOX',
    procedure_type: 'RIGHTS_INFRINGEMENT',
    strategy: 'EMAIL_ONLY',
    verification_status: 'VERIFIED_OFFICIAL',
    primary_email: '',
    portal_url: '',
    official_source_url: '',
    verified_scope: '',
    filing_guide: '',
    can_direct_email: true,
  });

  const loadRoutes = async () => {
    const params = new URLSearchParams();
    if (category !== 'ALL') params.set('category', category);
    if (verification !== 'ALL') params.set('verification_status', verification);
    if (directOnly) params.set('direct_email', 'true');
    if (search.trim()) params.set('search', search.trim());
    const res = await api.get(`/api/catalog/routes?${params.toString()}`);
    setRoutes(res.items || []);
    setCatalogVersion(res.catalogVersion || '');
  };

  useEffect(() => {
    void loadRoutes();
  }, [category, verification, directOnly, search]);

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/catalog/routes', newForm);
    setShowAddModal(false);
    setNewForm({
      group_name: '',
      operator_name: '',
      service_name: '',
      category: 'AGGREGATOR_BOX',
      procedure_type: 'RIGHTS_INFRINGEMENT',
      strategy: 'EMAIL_ONLY',
      verification_status: 'VERIFIED_OFFICIAL',
      primary_email: '',
      portal_url: '',
      official_source_url: '',
      verified_scope: '',
      filing_guide: '',
      can_direct_email: true,
    });
    await loadRoutes();
  };

  const handleSaveEdit = async () => {
    if (!selected) return;
    const updated = await api.patch(`/api/catalog/routes/${selected.id}`, editForm);
    setSelected({ ...selected, ...updated });
    setEditingRoute(false);
    await loadRoutes();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">中国境内游戏平台侵权渠道目录</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            目录版本 <span className="font-mono text-indigo-700">{catalogVersion}</span> · 按「服务形态 × 业务线 × 投诉程序」精细建库，区分直发邮箱、条件备用与仅在线工单
          </p>
        </div>
        <button onClick={() => setShowAddModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          新增自定义 / 私有覆盖渠道
        </button>
      </div>

      {/* 筛选栏 */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            className="input pl-9"
            placeholder="搜索平台、业务线、别名、邮箱（如：小米、华为、OPPO、vivo、九游、TapTap、腾讯、抖音）"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input w-48" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="ALL">全部 12 大类</option>
          {Object.entries(PLATFORM_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select className="input w-48" value={verification} onChange={(e) => setVerification(e.target.value)}>
          <option value="ALL">全部核验状态</option>
          {Object.entries(VERIFICATION_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={directOnly}
            onChange={(e) => setDirectOnly(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          仅看支持邮件直发
        </label>
        <div className="text-xs text-slate-500 ml-auto">共 {routes.length} 条业务线</div>
      </div>

      {/* 列表 + 右侧详情 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="card xl:col-span-2 overflow-hidden">
          <div className="divide-y divide-slate-100">
            {routes.map((r) => (
              <div
                key={r.id}
                onClick={() => {
                  setSelected(r);
                  setEditingRoute(false);
                  setEditForm({
                    primary_email: r.primary_email,
                    portal_url: r.portal_url,
                    verification_status: r.verification_status,
                    strategy: r.strategy,
                    verified_scope: r.verified_scope,
                    filing_guide: r.filing_guide,
                    can_direct_email: r.can_direct_email,
                  });
                }}
                className={`p-4 cursor-pointer transition-colors ${
                  selected?.id === r.id ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {PLATFORM_CATEGORY_LABELS[r.category as PlatformCategory] || r.category}
                      </span>
                      <span className="font-semibold text-sm text-slate-900">{r.service_name}</span>
                      {r.is_private_override && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                          私有覆盖
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      所属集团：{r.group_name} · 主体：{r.operator_name || '见官方公示'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <VerificationBadge status={r.verification_status} />
                    <StrategyBadge strategy={r.strategy} />
                    <OperationBadge status={r.operation_status} />
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs">
                  {r.primary_email ? (
                    <span className="inline-flex items-center gap-1 font-mono text-indigo-700 bg-indigo-50/70 px-2 py-0.5 rounded">
                      <Mail className="w-3.5 h-3.5" />
                      {r.primary_email}
                      {r.cc_emails?.length > 0 && ` (CC: ${r.cc_emails.join(', ')})`}
                    </span>
                  ) : r.conditional_email ? (
                    <span className="inline-flex items-center gap-1 font-mono text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                      <Mail className="w-3.5 h-3.5" />
                      条件备用: {r.conditional_email}
                    </span>
                  ) : (
                    <span className="text-slate-400">无直发邮箱（走在线工单或待核验）</span>
                  )}

                  {r.portal_url && (
                    <span className="inline-flex items-center gap-1 text-cyan-700 truncate max-w-xs">
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      {r.portal_url}
                    </span>
                  )}
                  <span className="text-slate-400 ml-auto">核验日期：{r.verified_at || '-'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 右侧详情抽屉 */}
        <div className="card p-5 sticky top-4 space-y-4">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-400">
              点击左侧任意平台业务线，查看完整联系方式、官方来源、填写指引与核验规则
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-base text-slate-900">{selected.service_name}</h2>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selected.group_name} · {PROCEDURE_TYPE_LABELS[selected.procedure_type as ProcedureType]}
                  </div>
                </div>
                <button
                  onClick={() => setEditingRoute(!editingRoute)}
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  {editingRoute ? '取消编辑' : '核验/覆写'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <VerificationBadge status={selected.verification_status} />
                <StrategyBadge strategy={selected.strategy} />
                <OperationBadge status={selected.operation_status} />
              </div>

              {selected.deadline_conflict && (
                <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 text-xs text-orange-900 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-orange-600 mt-0.5" />
                  <div>
                    <div className="font-semibold">官方期限表述存在冲突</div>
                    <div className="mt-0.5">{selected.deadline_note}</div>
                  </div>
                </div>
              )}

              {selected.custom_undertaking_warning && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <div className="font-semibold">平台特别保证 / 转送提示</div>
                    <div className="mt-0.5">{selected.custom_undertaking_warning}</div>
                  </div>
                </div>
              )}

              {editingRoute ? (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div>
                    <label className="label">主送邮箱</label>
                    <input
                      className="input font-mono"
                      value={editForm.primary_email || ''}
                      onChange={(e) => setEditForm({ ...editForm, primary_email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">官方在线入口 URL</label>
                    <input
                      className="input"
                      value={editForm.portal_url || ''}
                      onChange={(e) => setEditForm({ ...editForm, portal_url: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label">核验状态</label>
                      <select
                        className="input"
                        value={editForm.verification_status}
                        onChange={(e) => setEditForm({ ...editForm, verification_status: e.target.value })}
                      >
                        {Object.entries(VERIFICATION_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">通道策略</label>
                      <select
                        className="input"
                        value={editForm.strategy}
                        onChange={(e) => setEditForm({ ...editForm, strategy: e.target.value })}
                      >
                        {Object.entries(ROUTE_STRATEGY_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(editForm.can_direct_email)}
                      onChange={(e) => setEditForm({ ...editForm, can_direct_email: e.target.checked })}
                    />
                    允许作为私有核验入口通过 SMTP 直接发信
                  </label>
                  <div>
                    <label className="label">填写指引</label>
                    <textarea
                      className="input h-24"
                      value={editForm.filing_guide || ''}
                      onChange={(e) => setEditForm({ ...editForm, filing_guide: e.target.value })}
                    />
                  </div>
                  <button onClick={handleSaveEdit} className="btn-primary w-full">
                    保存核验覆写（自动同步失效未发旧审批）
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-xs border-t border-slate-100 pt-3">
                  <div>
                    <div className="text-slate-400 mb-1">受理联系方式</div>
                    {selected.primary_email && (
                      <div className="flex items-center justify-between bg-slate-50 rounded-lg px-2.5 py-1.5 mb-1.5">
                        <span className="font-mono text-indigo-700 font-medium">{selected.primary_email}</span>
                        <button
                          onClick={() => copyText(selected.primary_email, 'email')}
                          className="text-slate-500 hover:text-indigo-600 cursor-pointer"
                        >
                          {copiedKey === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                    {selected.alternative_emails?.length > 1 && (
                      <div className="text-slate-600 mb-1">
                        替代可选邮箱（二选一，禁群发）：<span className="font-mono">{selected.alternative_emails.join(' / ')}</span>
                      </div>
                    )}
                    {selected.cc_emails?.length > 0 && (
                      <div className="text-violet-700 mb-1">
                        必需抄送（CC）：<span className="font-mono">{selected.cc_emails.join(', ')}</span>
                      </div>
                    )}
                    {selected.conditional_email && (
                      <div className="bg-amber-50/70 border border-amber-200 rounded p-2 text-amber-900 mt-1">
                        <div className="font-medium">条件备用邮箱：{selected.conditional_email}</div>
                        <div className="mt-0.5 text-amber-800">{selected.conditional_email_rule}</div>
                      </div>
                    )}
                    {selected.portal_url && (
                      <a
                        href={selected.portal_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-indigo-600 hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        打开官方入口：{selected.portal_url}
                      </a>
                    )}
                    {selected.postal_address && (
                      <div className="mt-1.5 text-slate-600">纸质邮寄地址：{selected.postal_address}</div>
                    )}
                  </div>

                  <div>
                    <div className="text-slate-400 mb-1">核验适用范围（最近核验：{selected.verified_at}）</div>
                    <div className="text-slate-700 leading-relaxed">{selected.verified_scope || '-'}</div>
                  </div>

                  <div>
                    <div className="text-slate-400 mb-1">提交指引与注意事项</div>
                    <div className="text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50 rounded-lg p-2.5">
                      {selected.filing_guide || '-'}
                    </div>
                  </div>

                  {selected.required_fields?.length > 0 && (
                    <div>
                      <div className="text-slate-400 mb-1">必备材料清单</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                        {selected.required_fields.map((f: string) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="text-slate-400 pt-1 flex items-center justify-between">
                    <span>单封附件参考上限：{selected.max_attachment_mb} MB</span>
                    <span>{selected.allow_zip_upload ? '支持 ZIP 材料包' : '建议逐文件上传'}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 新增自定义渠道弹窗 */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900">新增自定义渠道 / 私有联系入口</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">平台/厂商名称 *</label>
                <input
                  required
                  className="input"
                  placeholder="例如：果盘游戏"
                  value={newForm.group_name}
                  onChange={(e) => setNewForm({ ...newForm, group_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">具体业务线名称 *</label>
                <input
                  required
                  className="input"
                  placeholder="例如：果盘手游联运版权投诉"
                  value={newForm.service_name}
                  onChange={(e) => setNewForm({ ...newForm, service_name: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">渠道大类</label>
                <select
                  className="input"
                  value={newForm.category}
                  onChange={(e) => setNewForm({ ...newForm, category: e.target.value })}
                >
                  {Object.entries(PLATFORM_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">通道策略</label>
                <select
                  className="input"
                  value={newForm.strategy}
                  onChange={(e) => setNewForm({ ...newForm, strategy: e.target.value })}
                >
                  {Object.entries(ROUTE_STRATEGY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">官方受理邮箱</label>
                <input
                  className="input font-mono"
                  placeholder="ipr@example.com"
                  value={newForm.primary_email}
                  onChange={(e) => setNewForm({ ...newForm, primary_email: e.target.value })}
                />
              </div>
              <div>
                <label className="label">在线工单/指引链接</label>
                <input
                  className="input"
                  placeholder="https://..."
                  value={newForm.portal_url}
                  onChange={(e) => setNewForm({ ...newForm, portal_url: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="label">适用范围与来源说明</label>
              <input
                className="input"
                placeholder="注明核验来源与适用业务范围"
                value={newForm.verified_scope}
                onChange={(e) => setNewForm({ ...newForm, verified_scope: e.target.value })}
              />
            </div>
            <div>
              <label className="label">填写与提交指引</label>
              <textarea
                className="input h-20"
                value={newForm.filing_guide}
                onChange={(e) => setNewForm({ ...newForm, filing_guide: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={newForm.can_direct_email}
                onChange={(e) => setNewForm({ ...newForm, can_direct_email: e.target.checked })}
              />
              已人工核验该收件地址有效，允许 SMTP 直接发信
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary">
                取消
              </button>
              <button type="submit" className="btn-primary">
                保存渠道
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
