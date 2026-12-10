import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Lock,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
  TestTube2,
  XCircle,
} from 'lucide-react';
import {
  PLATFORM_STATUS_LABELS,
  type PlatformStatus,
} from '../../shared/types';
import { api } from '../api';
import {
  ObservationBadge,
  PlatformStatusBadge,
  StrategyBadge,
  SubmissionStatusBadge,
  VerificationBadge,
} from '../components/Badges';

interface Props {
  complaintId: string;
  onBack: () => void;
}

export function ComplaintDetailPage({ complaintId, onBack }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'compose' | 'portal' | 'followup'>('compose');

  // Editable fields
  const [toEmail, setToEmail] = useState('');
  const [ccText, setCcText] = useState('');
  const [conditionalReason, setConditionalReason] = useState('');
  const [enableConditionalEmail, setEnableConditionalEmail] = useState(false);
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [selectedEvidenceIds, setSelectedEvidenceIds] = useState<string[]>([]);
  const [sensitiveConfirmed, setSensitiveConfirmed] = useState(false);
  const [undertakingConfirmed, setUndertakingConfirmed] = useState(false);

  // Action feedback & modals
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [sending, setSending] = useState(false);

  // Portal ticket & Receipt forms
  const [portalTicketNo, setPortalTicketNo] = useState('');
  const [portalNote, setPortalNote] = useState('');
  const [receiptForm, setReceiptForm] = useState({
    receipt_type: 'PLATFORM_REPLY',
    ticket_no: '',
    sender_info: '',
    subject: '',
    content: '',
  });
  const [closeReason, setCloseReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/complaints/${complaintId}`);
      setData(res);
      setToEmail(res.rendered.toEmail || '');
      setCcText((res.rendered.ccEmails || []).join(', '));
      setConditionalReason(res.complaint.conditional_reason || '');
      setEnableConditionalEmail(
        res.route.strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' &&
          Boolean(res.rendered.toEmail)
      );
      setSubject(res.rendered.subject || '');
      setBodyText(res.rendered.bodyText || '');
      setSelectedEvidenceIds(
        res.complaint.selected_evidence_ids?.length
          ? res.complaint.selected_evidence_ids
          : (res.attachments || []).map((a: any) => a.id)
      );
      setSensitiveConfirmed(Boolean(res.complaint.sensitive_disclosure_confirmed));
      setUndertakingConfirmed(Boolean(res.complaint.custom_undertaking_confirmed));
      setPortalTicketNo(res.complaint.platform_ticket_no || '');
      setCloseReason(res.complaint.close_reason || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [complaintId]);

  const notify = (type: 'ok' | 'err', text: string) => setToast({ type, text });

  const handleSave = async () => {
    try {
      const ccList = ccText
        .split(/[,，;\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await api.patch(`/api/complaints/${complaintId}`, {
        selected_to_email: toEmail.trim(),
        selected_cc_emails: ccList,
        conditional_reason: conditionalReason.trim(),
        custom_subject: subject,
        custom_body: bodyText,
        selected_evidence_ids: selectedEvidenceIds,
        sensitive_disclosure_confirmed: sensitiveConfirmed,
        custom_undertaking_confirmed: undertakingConfirmed,
      });
      notify('ok', '已保存修改并重新计算快照哈希（若此前已审核锁定，变更内容后需重新审核锁定）。');
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleApprove = async () => {
    try {
      await handleSave();
      const res = await api.post(`/api/complaints/${complaintId}/approve`, { reviewer: 'local-reviewer' });
      notify('ok', `审核锁定成功！快照版本 v${res.version}，锁定哈希 ${res.payloadHash.slice(0, 12)}。`);
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleDryRun = async () => {
    try {
      await handleSave();
      const res = await api.post(`/api/complaints/${complaintId}/dry-run`);
      notify(
        'ok',
        `离线 Dry-run 通过！PDF ${(res.pdfBytes / 1024).toFixed(1)} KB，完整编码邮件 ${(res.encodedEmlBytes / 1024).toFixed(1)} KB（未连接 SMTP）。`
      );
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleTestSend = async () => {
    setSending(true);
    try {
      const res = await api.post(`/api/complaints/${complaintId}/test-send`);
      notify(
        res.status === 'SUCCEEDED' ? 'ok' : 'err',
        `测试发信结果：${res.status}（已强制替换收件人为白名单 ${res.effectiveTo}）${res.errorMessage ? ' - ' + res.errorMessage : ''}`
      );
      await load();
    } catch (err: any) {
      notify('err', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleRealSend = async () => {
    setSending(true);
    try {
      const res = await api.post(`/api/complaints/${complaintId}/send-smtp`, {
        confirmedFinalSummary: true,
      });
      setShowSendConfirm(false);
      notify(res.status === 'SUCCEEDED' ? 'ok' : 'err', res.notice || `发送结果：${res.status}`);
      await load();
    } catch (err: any) {
      notify('err', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleMarkPortalSubmitted = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/api/complaints/${complaintId}/mark-portal-submitted`, {
        ticket_no: portalTicketNo,
        note: portalNote,
      });
      notify('ok', `已登记官方在线工单凭证：${portalTicketNo}`);
      setPortalNote('');
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/api/complaints/${complaintId}/receipts`, receiptForm);
      notify('ok', '已归档平台回函并更新平台处理状态');
      setReceiptForm({ receipt_type: 'PLATFORM_REPLY', ticket_no: '', sender_info: '', subject: '', content: '' });
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleSwitchFollowUp = async (kind: 'SUPPLEMENT' | 'URGE' | 'WITHDRAWAL' | 'COUNTER_NOTICE_REPLY') => {
    const res = await api.post(`/api/complaints/${complaintId}/follow-up`, { kind });
    notify('ok', `已切换为「${kind}」跟进函模板，自动引用原通知编号与平台工单号。`);
    setActiveSubTab('compose');
    await load();
  };

  const copyField = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">正在加载投诉执行台...</div>;
  }

  const { complaint, caseRow, route, group, policy, rendered, targets, caseEvidence, portalCopyFields, attempts, receipts } = data;

  return (
    <div className="space-y-5">
      {/* 顶部返回与三套独立状态机 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={onBack} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 mb-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            返回案件工作区
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              {group.name} · {route.service_name}
            </h1>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">{complaint.complaint_no}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <VerificationBadge status={route.verification_status} />
            <StrategyBadge strategy={route.strategy} />
            <span className="text-slate-300">|</span>
            <span className="text-xs text-slate-500">提交态:</span>
            <SubmissionStatusBadge status={complaint.submission_status} />
            <span className="text-xs text-slate-500">平台态:</span>
            <PlatformStatusBadge status={complaint.platform_status} />
          </div>
        </div>

        {/* 快捷导出工具栏（无 SMTP 也全量可用！） */}
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/complaints/${complaintId}/export/pdf`} className="btn-secondary text-xs">
            <FileText className="w-4 h-4 text-rose-600" />
            导出正式 PDF 函
          </a>
          <a href={`/api/complaints/${complaintId}/export/eml`} className="btn-secondary text-xs">
            <Mail className="w-4 h-4 text-indigo-600" />
            导出 .eml 草稿
          </a>
          <a href={`/api/complaints/${complaintId}/export/zip`} className="btn-primary text-xs">
            <Archive className="w-4 h-4" />
            导出单平台完整材料包 (.zip)
          </a>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs flex items-center justify-between border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="underline ml-3 cursor-pointer">
            关闭
          </button>
        </div>
      )}

      {/* 特殊状态强制提示条 */}
      {complaint.submission_status === 'UNCERTAIN' && (
        <div className="rounded-xl bg-red-50 border border-red-300 p-4 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <div>
              <div className="font-bold">上次 SMTP 提交连接中断，结果不确定（UNCERTAIN）</div>
              <div className="mt-0.5">系统已自动锁定防重复发信！请先登录您的发件箱「已发送」目录人工核对是否已发出，确认未发出后再点击右侧解锁。</div>
            </div>
          </div>
          <button
            onClick={async () => {
              await api.patch(`/api/complaints/${complaintId}/status`, { submission_status: 'READY_FOR_REVIEW' });
              notify('ok', '已解除不确定发送锁，请重新审核后操作。');
              await load();
            }}
            className="btn-secondary text-xs shrink-0"
          >
            我已人工核查未发出，解锁状态
          </button>
        </div>
      )}

      {/* 子标签页 */}
      <div className="border-b border-slate-200 flex gap-5 text-sm">
        {[
          { id: 'compose', label: '1. 文书编辑、附件与发信' },
          { id: 'portal', label: '2. 官方在线工单辅助（一键复制 & 回填凭证）' },
          { id: 'followup', label: '3. 回函归档、催办/补正/反通知与目标复核' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id as any)}
            className={`pb-2.5 font-medium border-b-2 transition-colors cursor-pointer ${
              activeSubTab === t.id
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        {/* 左侧主操作区 */}
        <div className="xl:col-span-2 space-y-5">
          {activeSubTab === 'compose' && (
            <>
              {/* 渠道与收件人配置（体现华为条件备用、4399二选一、抖音必需抄送） */}
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm text-slate-900">收件通道与地址规则</h2>
                  <span className="font-mono text-xs text-slate-400">
                    当前快照哈希：{rendered.payloadHash.slice(0, 14)} · 估算 MIME：{(rendered.encodedMimeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>

                {route.strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' && (
                  <div className="rounded-lg bg-teal-50 border border-teal-200 p-3 text-xs text-teal-900 space-y-2">
                    <div className="font-semibold">在线入口优先（有条件邮件备用）</div>
                    <div>{route.conditional_email_rule}</div>
                    <label className="flex items-center gap-2 font-medium cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={enableConditionalEmail}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEnableConditionalEmail(checked);
                          setToEmail(checked ? route.conditional_email : '');
                        }}
                      />
                      确认已满足上述特殊条件（例如开发者账号被冻结），申请启用备用邮箱（{route.conditional_email}）
                    </label>
                    {enableConditionalEmail && (
                      <input
                        className="input bg-white"
                        placeholder="请写明触发条件说明（如：华为开发者账号因审核冻结无法登录）"
                        value={conditionalReason}
                        onChange={(e) => setConditionalReason(e.target.value)}
                      />
                    )}
                  </div>
                )}

                {route.strategy === 'EMAIL_ALTERNATIVE' && route.alternative_emails?.length > 1 && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                    <div className="font-semibold mb-1.5">官方替代邮箱（严格二选一，禁止同时群发两封）：</div>
                    <div className="flex flex-wrap gap-3">
                      {route.alternative_emails.map((em: string) => (
                        <label key={em} className="inline-flex items-center gap-1.5 font-mono cursor-pointer">
                          <input
                            type="radio"
                            name="alt_email"
                            checked={toEmail === em}
                            onChange={() => setToEmail(em)}
                          />
                          {em}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="label">主送邮箱（To）</label>
                    <input
                      className="input font-mono"
                      placeholder={route.strategy === 'PORTAL_ONLY' ? '仅在线工单通道（无需填写邮箱）' : '官方核验受理邮箱'}
                      value={toEmail}
                      onChange={(e) => setToEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">抄送邮箱（CC，逗号分隔，如法务归档或抖音抢注必抄送）</label>
                    <input
                      className="input font-mono"
                      value={ccText}
                      onChange={(e) => setCcText(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* 标题与正文 */}
              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">定制化侵权下架通知函正文（已严格隔离本平台目标）</h2>
                <div>
                  <label className="label">邮件 / 通知函标题</label>
                  <input className="input font-medium" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
                <div>
                  <label className="label">通知函完整正文（纯文本与 PDF 共用此锁定内容）</label>
                  <textarea
                    className="input font-mono text-xs h-96 leading-relaxed"
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                  />
                </div>
              </div>

              {/* 附件勾选与合规确认 */}
              <div className="card p-5 space-y-4">
                <h2 className="font-semibold text-sm text-slate-900">随函附件与敏感信息转送确认</h2>
                <div className="space-y-2">
                  {caseEvidence.length === 0 && (
                    <div className="text-xs text-slate-400">本案暂无上传证据文件（仍会自动随信附带本工作台生成的正式 PDF 通知函）</div>
                  )}
                  {caseEvidence.map((e: any) => {
                    const isInternal = e.sensitivity === 'INTERNAL_ONLY' || !e.allow_external_send;
                    const checked = selectedEvidenceIds.includes(e.id);
                    return (
                      <label
                        key={e.id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-xs ${
                          isInternal ? 'bg-rose-50/60 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={isInternal}
                            checked={checked && !isInternal}
                            onChange={() =>
                              setSelectedEvidenceIds((prev) =>
                                prev.includes(e.id) ? prev.filter((x) => x !== e.id) : [...prev, e.id]
                              )
                            }
                          />
                          <span className="font-medium">{e.title}</span>
                          <span className="text-slate-500">({e.original_filename}, {(e.size_bytes / 1024).toFixed(1)} KB)</span>
                        </div>
                        {isInternal && <span className="font-semibold">内部机密（自动拦截外发）</span>}
                      </label>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-950">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={sensitiveConfirmed}
                      onChange={(e) => setSensitiveConfirmed(e.target.checked)}
                    />
                    <span>
                      <strong>【必选确认】敏感信息外发脱敏确认：</strong>
                      我已知悉平台依法可能将本通知及附件<strong>转送给被投诉方</strong>，已确认随附材料不含无关个人身份证隐私或商业合同价格机密。
                    </span>
                  </label>

                  {route.custom_undertaking_warning && (
                    <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-rose-950">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={undertakingConfirmed}
                        onChange={(e) => setUndertakingConfirmed(e.target.checked)}
                      />
                      <span>
                        <strong>【平台特别条款确认】</strong>
                        {route.custom_undertaking_warning}
                      </span>
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button onClick={handleSave} className="btn-secondary">
                    保存草稿并刷新风控检查
                  </button>
                  <button onClick={handleDryRun} className="btn-secondary">
                    <FileCheck2 className="w-4 h-4 text-indigo-600" />
                    执行离线 Dry-run（不连网）
                  </button>
                  <button onClick={handleApprove} disabled={!policy.canApprove} className="btn-primary">
                    <Lock className="w-4 h-4" />
                    审核并锁定当前快照哈希
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSubTab === 'portal' && (
            <div className="space-y-5">
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm text-slate-900">官方在线工单填报指引与一键复制面板</h2>
                  {route.portal_url && (
                    <a href={route.portal_url} target="_blank" rel="noreferrer" className="btn-primary text-xs">
                      <ExternalLink className="w-3.5 h-3.5" />
                      打开官方申诉网页
                    </a>
                  )}
                </div>
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-line text-slate-700">
                  {route.filing_guide}
                </div>

                <div className="space-y-2.5 pt-2">
                  {portalCopyFields.map((f: { label: string; value: string }, idx: number) => (
                    <div key={idx} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-slate-700">{f.label}</span>
                        <button
                          onClick={() => copyField(f.value, `pf-${idx}`)}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          {copiedKey === `pf-${idx}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              复制字段
                            </>
                          )}
                        </button>
                      </div>
                      <div className="font-mono text-slate-600 whitespace-pre-wrap max-h-32 overflow-y-auto bg-slate-50 rounded p-2">
                        {f.value || '（空）'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleMarkPortalSubmitted} className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">人工提交后回填官方工单号</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="label">官方平台受理/工单编号 *</label>
                    <input
                      required
                      className="input font-mono"
                      placeholder="例如：HW-20261210-88421 / Apple Case ID"
                      value={portalTicketNo}
                      onChange={(e) => setPortalTicketNo(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">提交备注</label>
                    <input
                      className="input"
                      placeholder="如：已上传盖章通知函与软著，等待平台初审"
                      value={portalNote}
                      onChange={(e) => setPortalNote(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="btn-primary">
                  <ClipboardCopy className="w-4 h-4" />
                  登记工单提交凭证（更新提交状态为已提交）
                </button>
              </form>
            </div>
          )}

          {activeSubTab === 'followup' && (
            <div className="space-y-5">
              {/* 快捷生成跟进函 */}
              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">发起后续程序函件（自动引用原通知编号与工单号）</h2>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => handleSwitchFollowUp('SUPPLEMENT')} className="btn-secondary text-xs">
                    生成「补正材料说明函」
                  </button>
                  <button onClick={() => handleSwitchFollowUp('URGE')} className="btn-secondary text-xs">
                    生成「进度催办函」
                  </button>
                  <button onClick={() => handleSwitchFollowUp('COUNTER_NOTICE_REPLY')} className="btn-secondary text-xs">
                    生成「反通知异议回应函」
                  </button>
                  <button onClick={() => handleSwitchFollowUp('WITHDRAWAL')} className="btn-secondary text-xs text-rose-700 border-rose-200">
                    生成「撤回投诉通知函」
                  </button>
                </div>
              </div>

              {/* 登记平台回函 */}
              <form onSubmit={handleRecordReceipt} className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">归档平台回函 / 补正通知 / 被投诉方反通知</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="label">回函类型</label>
                    <select
                      className="input"
                      value={receiptForm.receipt_type}
                      onChange={(e) => setReceiptForm({ ...receiptForm, receipt_type: e.target.value })}
                    >
                      <option value="PLATFORM_REPLY">平台受理/一般回复</option>
                      <option value="SUPPLEMENT_NOTICE">平台要求补正材料</option>
                      <option value="COUNTER_NOTICE">收到被投诉方反通知（自动锁定重发）</option>
                      <option value="REMOVAL_CONFIRM">平台称已采取下架措施</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">平台工单号/回执号</label>
                    <input
                      className="input font-mono"
                      value={receiptForm.ticket_no}
                      onChange={(e) => setReceiptForm({ ...receiptForm, ticket_no: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">发件方/来源</label>
                    <input
                      className="input"
                      placeholder="例如：mi-gamebd@xiaomi.com"
                      value={receiptForm.sender_info}
                      onChange={(e) => setReceiptForm({ ...receiptForm, sender_info: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">回函正文/关键摘要 *</label>
                  <textarea
                    required
                    className="input h-20"
                    placeholder="粘贴平台回函内容或工单进度反馈"
                    value={receiptForm.content}
                    onChange={(e) => setReceiptForm({ ...receiptForm, content: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-primary">
                  归档回函记录
                </button>
              </form>

              {/* 目标复核与结案 */}
              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">目标线上复核与规范结案（404 ≠ 维权成功）</h2>
                <div className="divide-y divide-slate-100">
                  {targets.map((t: any) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900">{t.target_name}</span>
                        <span className="ml-2 font-mono text-slate-500">{t.platform_identifier || t.raw_url}</span>
                      </div>
                      <ObservationBadge status={t.observation_status} />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                  <select
                    className="input text-xs"
                    value={complaint.platform_status}
                    onChange={async (e) => {
                      await api.patch(`/api/complaints/${complaintId}/status`, {
                        platform_status: e.target.value as PlatformStatus,
                        close_reason: closeReason,
                      });
                      await load();
                    }}
                  >
                    {Object.entries(PLATFORM_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        平台状态：{v}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input text-xs md:col-span-2"
                    placeholder="结案原因说明（如：平台确认删除且人工复核下架 / 授权核实后主动撤回 / 转诉讼）"
                    value={closeReason}
                    onChange={(e) => setCloseReason(e.target.value)}
                    onBlur={async () => {
                      await api.patch(`/api/complaints/${complaintId}/status`, { close_reason: closeReason });
                    }}
                  />
                </div>
              </div>

              {/* 历史回函与尝试时间线 */}
              <div className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">提交尝试与回函留痕（共 {attempts.length + receipts.length} 条）</h3>
                <div className="space-y-2 text-xs">
                  {attempts.map((a: any) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex justify-between font-medium">
                        <span>[{a.mode}] 目标：{a.effective_to}</span>
                        <span className={a.status === 'UNCERTAIN' ? 'text-red-700 font-bold' : 'text-indigo-700'}>{a.status}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5 font-mono">
                        Message-ID: {a.smtp_message_id || '-'} · EML SHA-256: {a.eml_sha256 ? a.eml_sha256.slice(0, 14) : '-'}
                      </div>
                      {a.error_message && <div className="text-rose-600 mt-0.5">{a.error_message}</div>}
                    </div>
                  ))}
                  {receipts.map((r: any) => (
                    <div key={r.id} className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200">
                      <div className="flex justify-between font-medium text-emerald-900">
                        <span>[回函：{r.receipt_type}] {r.sender_info}</span>
                        <span className="font-mono">{r.ticket_no}</span>
                      </div>
                      <div className="text-slate-700 mt-1 whitespace-pre-line">{r.content}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 右侧风控检查面板与发送控制台 */}
        <div className="space-y-4 sticky top-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              提交前硬性风控检查（SubmissionPolicy）
            </div>
            <div className="space-y-2 text-xs">
              {policy.checks.map((c: any) => (
                <div
                  key={c.code}
                  className={`p-2.5 rounded-lg border flex items-start gap-2 ${
                    c.passed
                      ? 'bg-emerald-50/50 border-emerald-200/80 text-emerald-900'
                      : c.severity === 'BLOCKER'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : c.severity === 'BLOCKER' ? (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold">{c.label}</div>
                    <div className="mt-0.5 opacity-90">{c.message}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-semibold text-sm text-slate-900">邮件发送控制台</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              发件服务器接收 ≠ 平台受理 ≠ 下架成功。测试发信将强制替换全部收件人为白名单地址；正式发信必须先通过审核锁定。
            </p>
            <button onClick={handleTestSend} disabled={sending} className="btn-secondary w-full">
              <TestTube2 className="w-4 h-4 text-indigo-600" />
              白名单测试发信（安全拦截真实收件人）
            </button>
            <button
              onClick={() => setShowSendConfirm(true)}
              disabled={!policy.canSendRealEmail || sending}
              className="btn-primary w-full"
            >
              <Send className="w-4 h-4" />
              正式通过 SMTP 发送侵权下架信
            </button>
            {!policy.canSendRealEmail && (
              <div className="text-[11px] text-rose-600">
                当前尚不满足正式 SMTP 发信条件（请完成上方红色阻塞项与审核锁定；纯工单平台请使用左侧导出材料包与工单复制功能）。
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 正式发信最终核对确认弹窗（清晰展示向谁、投谁、主张何权、请求何措施、发哪些材料） */}
      {showSendConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-700 font-bold text-base">
              <ShieldAlert className="w-5 h-5" />
              正式发函前最终合规核对确认
            </div>
            <div className="space-y-2.5 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div>
                <span className="text-slate-400">向谁提交：</span>
                <strong className="text-slate-900">{group.name} · {route.service_name}</strong>
                <div className="font-mono text-indigo-700 mt-0.5">To: {toEmail} {ccText ? `| CC: ${ccText}` : ''}</div>
              </div>
              <div>
                <span className="text-slate-400">投诉哪个对象（共 {targets.length} 项）：</span>
                <ul className="list-disc pl-4 mt-0.5 text-slate-800">
                  {targets.map((t: any) => (
                    <li key={t.id}>
                      {t.target_name}（{t.platform_identifier || t.raw_url}）
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <span className="text-slate-400">请求采取措施：</span>
                <span className="text-slate-800">{caseRow.requested_measures}</span>
              </div>
              <div>
                <span className="text-slate-400">将随函发送材料：</span>
                <span className="text-slate-800">
                  正式通知函 PDF + {data.attachments?.length ?? 0} 份已勾选脱敏附件（编码后总计 {(rendered.encodedMimeBytes / 1024).toFixed(1)} KB）
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-500">
                锁定快照哈希：{rendered.payloadHash}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowSendConfirm(false)} className="btn-secondary">
                再核对一下
              </button>
              <button onClick={handleRealSend} disabled={sending} className="btn-danger">
                <Send className="w-4 h-4" />
                {sending ? '正在提交 SMTP...' : '确认无误，正式发送'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
