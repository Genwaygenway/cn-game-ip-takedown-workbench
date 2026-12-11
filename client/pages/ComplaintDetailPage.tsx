import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  ExternalLink,
  FileCheck2,
  FileText,
  Info,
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
import { useI18n } from '../i18n';

const PLATFORM_STATUSES = Object.keys(PLATFORM_STATUS_LABELS) as PlatformStatus[];

interface Props {
  complaintId: string;
  onBack: () => void;
}

export function ComplaintDetailPage({ complaintId, onBack }: Props) {
  const { locale, t, enumLabel, policyLabel, policyMessage } = useI18n();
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
      notify('ok', t('complaint.toast.saved'));
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleApprove = async () => {
    try {
      await handleSave();
      const res = await api.post(`/api/complaints/${complaintId}/approve`, { reviewer: 'local-reviewer' });
      notify('ok', t('complaint.toast.approved', { version: res.version, hash: res.payloadHash.slice(0, 12) }));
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
        t('complaint.toast.dryRun', {
          pdfKb: (res.pdfBytes / 1024).toFixed(1),
          emlKb: (res.encodedEmlBytes / 1024).toFixed(1),
        })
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
        t('complaint.toast.testSend', {
          status: res.status,
          to: res.effectiveTo,
          err: res.errorMessage ? ` - ${res.errorMessage}` : '',
        })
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
      notify(res.status === 'SUCCEEDED' ? 'ok' : 'err', res.notice || `Status: ${res.status}`);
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
      notify('ok', t('complaint.toast.portalSaved', { ticket: portalTicketNo }));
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
      notify('ok', t('complaint.toast.receiptSaved'));
      setReceiptForm({ receipt_type: 'PLATFORM_REPLY', ticket_no: '', sender_info: '', subject: '', content: '' });
      await load();
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const handleSwitchFollowUp = async (kind: 'SUPPLEMENT' | 'URGE' | 'WITHDRAWAL' | 'COUNTER_NOTICE_REPLY') => {
    await api.post(`/api/complaints/${complaintId}/follow-up`, { kind });
    notify('ok', t('complaint.toast.followUp', { kind: enumLabel('template', kind) }));
    setActiveSubTab('compose');
    await load();
  };

  const copyField = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">{t('complaint.loading')}</div>;
  }

  const { complaint, caseRow, route, group, policy, rendered, targets, caseEvidence, portalCopyFields, attempts, receipts } = data;

  return (
    <div className="space-y-5">
      {/* Header & 3-axis status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={onBack} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 mb-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('complaint.back')}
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
            <span className="text-xs text-slate-500">{t('complaint.submissionAxis')}</span>
            <SubmissionStatusBadge status={complaint.submission_status} />
            <span className="text-xs text-slate-500">{t('complaint.platformAxis')}</span>
            <PlatformStatusBadge status={complaint.platform_status} />
          </div>
        </div>

        {/* Offline export actions */}
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/complaints/${complaintId}/export/pdf`} className="btn-secondary text-xs">
            <FileText className="w-4 h-4 text-rose-600" />
            {t('complaint.export.pdf')}
          </a>
          <a href={`/api/complaints/${complaintId}/export/eml`} className="btn-secondary text-xs">
            <Mail className="w-4 h-4 text-indigo-600" />
            {t('complaint.export.eml')}
          </a>
          <a href={`/api/complaints/${complaintId}/export/zip`} className="btn-primary text-xs">
            <Archive className="w-4 h-4" />
            {t('complaint.export.zip')}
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
            {t('common.close')}
          </button>
        </div>
      )}

      {complaint.submission_status === 'UNCERTAIN' && (
        <div className="rounded-xl bg-red-50 border border-red-300 p-4 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
            <div>
              <div className="font-bold">{t('complaint.uncertain.title')}</div>
              <div className="mt-0.5">{t('complaint.uncertain.desc')}</div>
            </div>
          </div>
          <button
            onClick={async () => {
              await api.patch(`/api/complaints/${complaintId}/status`, { submission_status: 'READY_FOR_REVIEW' });
              notify('ok', t('complaint.uncertain.unlocked'));
              await load();
            }}
            className="btn-secondary text-xs shrink-0"
          >
            {t('complaint.uncertain.unlock')}
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="border-b border-slate-200 flex gap-5 text-sm">
        {[
          { id: 'compose', label: t('complaint.tab.compose') },
          { id: 'portal', label: t('complaint.tab.portal') },
          { id: 'followup', label: t('complaint.tab.followup') },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`pb-2.5 font-medium border-b-2 transition-colors cursor-pointer ${
              activeSubTab === tab.id
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 space-y-5">
          {activeSubTab === 'compose' && (
            <>
              <div className="card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-sm text-slate-900">{t('complaint.channel.title')}</h2>
                  <span className="font-mono text-xs text-slate-400">
                    {t('complaint.channel.hash')}: {rendered.payloadHash.slice(0, 14)} · {t('complaint.channel.mime')}: {(rendered.encodedMimeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>

                {route.strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' && (
                  <div className="rounded-lg bg-teal-50 border border-teal-200 p-3 text-xs text-teal-900 space-y-2">
                    <div className="font-semibold">{t('complaint.channel.conditionalTitle')}</div>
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
                      {t('complaint.channel.conditionalConfirm', { email: route.conditional_email })}
                    </label>
                    {enableConditionalEmail && (
                      <input
                        className="input bg-white"
                        placeholder={t('complaint.channel.conditionalReasonPlaceholder')}
                        value={conditionalReason}
                        onChange={(e) => setConditionalReason(e.target.value)}
                      />
                    )}
                  </div>
                )}

                {route.strategy === 'EMAIL_ALTERNATIVE' && route.alternative_emails?.length > 1 && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                    <div className="font-semibold mb-1.5">{t('complaint.channel.altTitle')}</div>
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
                    <label className="label">{t('complaint.channel.to')}</label>
                    <input
                      className="input font-mono"
                      placeholder={route.strategy === 'PORTAL_ONLY' ? t('complaint.channel.toPortalPlaceholder') : t('complaint.channel.toDefaultPlaceholder')}
                      value={toEmail}
                      onChange={(e) => setToEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">{t('complaint.channel.cc')}</label>
                    <input
                      className="input font-mono"
                      value={ccText}
                      onChange={(e) => setCcText(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">{t('complaint.letter.title')}</h2>
                {locale !== 'zh-CN' && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 flex items-center gap-2">
                    <Info className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>{t('complaint.noticeLangHint')}</span>
                  </div>
                )}
                <div>
                  <label className="label">{t('complaint.letter.subject')}</label>
                  <input className="input font-medium" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
                <div>
                  <label className="label">{t('complaint.letter.body')}</label>
                  <textarea
                    className="input font-mono text-xs h-96 leading-relaxed"
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                  />
                </div>
              </div>

              <div className="card p-5 space-y-4">
                <h2 className="font-semibold text-sm text-slate-900">{t('complaint.attach.title')}</h2>
                <div className="space-y-2">
                  {caseEvidence.length === 0 && (
                    <div className="text-xs text-slate-400">{t('complaint.attach.empty')}</div>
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
                        {isInternal && <span className="font-semibold">{t('complaint.attach.internalBlocked')}</span>}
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
                      <strong>{t('complaint.confirm.sensitiveBold')}</strong>
                      {t('complaint.confirm.sensitiveBody')}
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
                        <strong>{t('complaint.confirm.undertakingBold')}</strong>
                        {route.custom_undertaking_warning}
                      </span>
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button onClick={handleSave} className="btn-secondary">
                    {t('complaint.btn.save')}
                  </button>
                  <button onClick={handleDryRun} className="btn-secondary">
                    <FileCheck2 className="w-4 h-4 text-indigo-600" />
                    {t('complaint.btn.dryRun')}
                  </button>
                  <button onClick={handleApprove} disabled={!policy.canApprove} className="btn-primary">
                    <Lock className="w-4 h-4" />
                    {t('complaint.btn.approve')}
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSubTab === 'portal' && (
            <div className="space-y-5">
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm text-slate-900">{t('complaint.portal.title')}</h2>
                  {route.portal_url && (
                    <a href={route.portal_url} target="_blank" rel="noreferrer" className="btn-primary text-xs">
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t('complaint.portal.openUrl')}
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
                              {t('common.copied')}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              {t('complaint.portal.copyField')}
                            </>
                          )}
                        </button>
                      </div>
                      <div className="font-mono text-slate-600 whitespace-pre-wrap max-h-32 overflow-y-auto bg-slate-50 rounded p-2">
                        {f.value || t('common.empty')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleMarkPortalSubmitted} className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">{t('complaint.portal.recordTitle')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('complaint.portal.ticketNo')}</label>
                    <input
                      required
                      className="input font-mono"
                      placeholder={t('complaint.portal.ticketPlaceholder')}
                      value={portalTicketNo}
                      onChange={(e) => setPortalTicketNo(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">{t('complaint.portal.note')}</label>
                    <input
                      className="input"
                      placeholder={t('complaint.portal.notePlaceholder')}
                      value={portalNote}
                      onChange={(e) => setPortalNote(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="btn-primary">
                  <ClipboardCopy className="w-4 h-4" />
                  {t('complaint.portal.submit')}
                </button>
              </form>
            </div>
          )}

          {activeSubTab === 'followup' && (
            <div className="space-y-5">
              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">{t('complaint.followup.actionsTitle')}</h2>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => handleSwitchFollowUp('SUPPLEMENT')} className="btn-secondary text-xs">
                    {t('complaint.followup.supplement')}
                  </button>
                  <button onClick={() => handleSwitchFollowUp('URGE')} className="btn-secondary text-xs">
                    {t('complaint.followup.urge')}
                  </button>
                  <button onClick={() => handleSwitchFollowUp('COUNTER_NOTICE_REPLY')} className="btn-secondary text-xs">
                    {t('complaint.followup.counter')}
                  </button>
                  <button onClick={() => handleSwitchFollowUp('WITHDRAWAL')} className="btn-secondary text-xs text-rose-700 border-rose-200">
                    {t('complaint.followup.withdrawal')}
                  </button>
                </div>
              </div>

              <form onSubmit={handleRecordReceipt} className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">{t('complaint.receipt.title')}</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="label">{t('complaint.receipt.type')}</label>
                    <select
                      className="input"
                      value={receiptForm.receipt_type}
                      onChange={(e) => setReceiptForm({ ...receiptForm, receipt_type: e.target.value })}
                    >
                      <option value="PLATFORM_REPLY">{enumLabel('receiptType', 'PLATFORM_REPLY')}</option>
                      <option value="SUPPLEMENT_NOTICE">{enumLabel('receiptType', 'SUPPLEMENT_NOTICE')}</option>
                      <option value="COUNTER_NOTICE">{enumLabel('receiptType', 'COUNTER_NOTICE')}</option>
                      <option value="REMOVAL_CONFIRM">{enumLabel('receiptType', 'REMOVAL_CONFIRM')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('complaint.receipt.ticketNo')}</label>
                    <input
                      className="input font-mono"
                      value={receiptForm.ticket_no}
                      onChange={(e) => setReceiptForm({ ...receiptForm, ticket_no: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">{t('complaint.receipt.sender')}</label>
                    <input
                      className="input"
                      placeholder="e.g. mi-gamebd@xiaomi.com"
                      value={receiptForm.sender_info}
                      onChange={(e) => setReceiptForm({ ...receiptForm, sender_info: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">{t('complaint.receipt.content')}</label>
                  <textarea
                    required
                    className="input h-20"
                    placeholder={t('complaint.receipt.contentPlaceholder')}
                    value={receiptForm.content}
                    onChange={(e) => setReceiptForm({ ...receiptForm, content: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-primary">
                  {t('complaint.receipt.submit')}
                </button>
              </form>

              <div className="card p-5 space-y-3">
                <h2 className="font-semibold text-sm text-slate-900">{t('complaint.verify.title')}</h2>
                <div className="divide-y divide-slate-100">
                  {targets.map((tg: any) => (
                    <div key={tg.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900">{tg.target_name}</span>
                        <span className="ml-2 font-mono text-slate-500">{tg.platform_identifier || tg.raw_url}</span>
                      </div>
                      <ObservationBadge status={tg.observation_status} />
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
                    {PLATFORM_STATUSES.map((k) => (
                      <option key={k} value={k}>
                        {t('complaint.verify.statusPrefix')}{enumLabel('platform', k)}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input text-xs md:col-span-2"
                    placeholder={t('complaint.verify.closePlaceholder')}
                    value={closeReason}
                    onChange={(e) => setCloseReason(e.target.value)}
                    onBlur={async () => {
                      await api.patch(`/api/complaints/${complaintId}/status`, { close_reason: closeReason });
                    }}
                  />
                </div>
              </div>

              <div className="card p-5 space-y-3">
                <h3 className="font-semibold text-sm text-slate-900">
                  {t('complaint.timeline.title', { count: attempts.length + receipts.length })}
                </h3>
                <div className="space-y-2 text-xs">
                  {attempts.map((a: any) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex justify-between font-medium">
                        <span>[{a.mode}] {t('complaint.timeline.target')} {a.effective_to}</span>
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
                        <span>[{t('complaint.timeline.receiptPrefix')} {r.receipt_type}] {r.sender_info}</span>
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

        {/* Right sidebar: SubmissionPolicy & Email Dispatch */}
        <div className="space-y-4 sticky top-4">
          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              {t('complaint.policy.title')}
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
                    <div className="font-semibold">{policyLabel(c)}</div>
                    <div className="mt-0.5 opacity-90">{policyMessage(c)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-semibold text-sm text-slate-900">{t('complaint.send.title')}</h3>
            <p className="text-xs text-slate-500 leading-relaxed">{t('complaint.send.desc')}</p>
            <button onClick={handleTestSend} disabled={sending} className="btn-secondary w-full">
              <TestTube2 className="w-4 h-4 text-indigo-600" />
              {t('complaint.send.testBtn')}
            </button>
            <button
              onClick={() => setShowSendConfirm(true)}
              disabled={!policy.canSendRealEmail || sending}
              className="btn-primary w-full"
            >
              <Send className="w-4 h-4" />
              {t('complaint.send.realBtn')}
            </button>
            {!policy.canSendRealEmail && (
              <div className="text-[11px] text-rose-600">{t('complaint.send.blockedHint')}</div>
            )}
          </div>
        </div>
      </div>

      {/* Final confirmation modal */}
      {showSendConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-700 font-bold text-base">
              <ShieldAlert className="w-5 h-5" />
              {t('complaint.modal.title')}
            </div>
            <div className="space-y-2.5 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div>
                <span className="text-slate-400">{t('complaint.modal.toWho')}</span>{' '}
                <strong className="text-slate-900">{group.name} · {route.service_name}</strong>
                <div className="font-mono text-indigo-700 mt-0.5">To: {toEmail} {ccText ? `| CC: ${ccText}` : ''}</div>
              </div>
              <div>
                <span className="text-slate-400">{t('complaint.modal.targets', { count: targets.length })}</span>
                <ul className="list-disc pl-4 mt-0.5 text-slate-800">
                  {targets.map((tg: any) => (
                    <li key={tg.id}>
                      {tg.target_name} ({tg.platform_identifier || tg.raw_url})
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <span className="text-slate-400">{t('complaint.modal.measures')}</span>{' '}
                <span className="text-slate-800">{caseRow.requested_measures}</span>
              </div>
              <div>
                <span className="text-slate-400">{t('complaint.modal.materials')}</span>{' '}
                <span className="text-slate-800">
                  {t('complaint.modal.materialsVal', {
                    count: data.attachments?.length ?? 0,
                    kb: (rendered.encodedMimeBytes / 1024).toFixed(1),
                  })}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-500">
                {t('complaint.modal.hash')} {rendered.payloadHash}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowSendConfirm(false)} className="btn-secondary">
                {t('complaint.modal.recheck')}
              </button>
              <button onClick={handleRealSend} disabled={sending} className="btn-danger">
                <Send className="w-4 h-4" />
                {sending ? t('complaint.modal.sending') : t('complaint.modal.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
