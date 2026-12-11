import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  Globe,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import { PlatformStatusBadge, StrategyBadge, SubmissionStatusBadge } from '../components/Badges';
import { useI18n } from '../i18n';

interface WorkbenchPageProps {
  onNavigate: (tab: string, complaintId?: string) => void;
}

export function WorkbenchPage({ onNavigate }: WorkbenchPageProps) {
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">{t('workbench.loading')}</div>;
  }

  const s = data?.stats ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('workbench.title')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{t('workbench.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => onNavigate('catalog')} className="btn-secondary">
            <Globe className="w-4 h-4" />
            {t('workbench.btn.browseRoutes', { count: s.totalRoutes ?? 0 })}
          </button>
          <button onClick={() => onNavigate('cases')} className="btn-primary">
            {t('workbench.btn.goCases')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* High-risk alerts */}
      {(s.uncertainSubmissions > 0 || s.counterNotices > 0 || s.supplementRequired > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {s.uncertainSubmissions > 0 && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900">
                <div className="font-semibold">{t('workbench.alert.uncertain.title', { count: s.uncertainSubmissions })}</div>
                <div className="mt-0.5 text-red-700">{t('workbench.alert.uncertain.desc')}</div>
              </div>
            </div>
          )}
          {s.counterNotices > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-3">
              <FileWarning className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <div className="font-semibold">{t('workbench.alert.counter.title', { count: s.counterNotices })}</div>
                <div className="mt-0.5 text-rose-700">{t('workbench.alert.counter.desc')}</div>
              </div>
            </div>
          )}
          {s.supplementRequired > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <div className="font-semibold">{t('workbench.alert.supplement.title', { count: s.supplementRequired })}</div>
                <div className="mt-0.5 text-amber-800">{t('workbench.alert.supplement.desc')}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Core KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t('workbench.kpi.routes.label')}</span>
            <Globe className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{s.totalRoutes ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">
            {t('workbench.kpi.routes.verified')} <strong className="text-emerald-700">{s.verifiedRoutes ?? 0}</strong> ·{' '}
            {t('workbench.kpi.routes.direct')} <strong className="text-indigo-700">{s.directEmailRoutes ?? 0}</strong>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t('workbench.kpi.cases.label')}</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {s.totalCases ?? 0} <span className="text-base font-normal text-slate-400">/ {s.totalComplaints ?? 0}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {t('workbench.kpi.cases.pending')} <strong className="text-amber-700">{s.pendingReview ?? 0}</strong> ·{' '}
            {t('workbench.kpi.cases.approved')} <strong className="text-indigo-700">{s.approvedWaitingSend ?? 0}</strong>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t('workbench.kpi.submitted.label')}</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{s.submittedActive ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">
            {t('workbench.kpi.submitted.supplement')} {s.supplementRequired ?? 0} · {t('workbench.kpi.submitted.counter')}{' '}
            {s.counterNotices ?? 0}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t('workbench.kpi.smtp.label')}</span>
            <Mail className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2 text-base font-semibold">
            {s.smtpConfigured ? (
              <span className="text-emerald-700">{t('workbench.kpi.smtp.configured')}</span>
            ) : (
              <span className="text-amber-700">{t('workbench.kpi.smtp.notConfigured')}</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {s.smtpConfigured ? t('workbench.kpi.smtp.configuredSub') : t('workbench.kpi.smtp.offlineSub')}
          </div>
        </div>
      </div>

      {/* 4-step workflow */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">{t('workbench.flow.title')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          {[
            {
              step: t('workbench.flow.s1.step'),
              title: t('workbench.flow.s1.title'),
              desc: t('workbench.flow.s1.desc'),
              tab: 'assets',
            },
            {
              step: t('workbench.flow.s2.step'),
              title: t('workbench.flow.s2.title'),
              desc: t('workbench.flow.s2.desc'),
              tab: 'cases',
            },
            {
              step: t('workbench.flow.s3.step'),
              title: t('workbench.flow.s3.title'),
              desc: t('workbench.flow.s3.desc'),
              tab: 'cases',
            },
            {
              step: t('workbench.flow.s4.step'),
              title: t('workbench.flow.s4.title'),
              desc: t('workbench.flow.s4.desc'),
              tab: 'settings',
            },
          ].map((item) => (
            <button
              key={item.step}
              onClick={() => onNavigate(item.tab)}
              className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors cursor-pointer"
            >
              <div className="text-indigo-600 font-bold">{item.step}</div>
              <div className="font-semibold text-slate-900 mt-1">{item.title}</div>
              <div className="text-slate-500 mt-1 leading-relaxed">{item.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Recent complaints + audit log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card lg:col-span-2 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">{t('workbench.recent.title')}</h2>
            <span className="text-xs text-slate-400">{t('workbench.recent.hint')}</span>
          </div>
          {!data?.recentComplaints?.length ? (
            <div className="p-8 text-center text-sm text-slate-500">{t('workbench.recent.empty')}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentComplaints.map((c: any) => (
                <div
                  key={c.id}
                  onClick={() => onNavigate('complaint', c.id)}
                  className="px-5 py-3 hover:bg-slate-50 cursor-pointer flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {c.platform_group_name} · {c.service_name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {c.complaint_no} · {t('workbench.recent.casePrefix')} {c.case_no} ({c.case_title})
                      {c.platform_ticket_no ? ` · ${t('workbench.recent.ticketPrefix')}: ${c.platform_ticket_no}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StrategyBadge strategy={c.strategy} />
                    <SubmissionStatusBadge status={c.submission_status} />
                    <PlatformStatusBadge status={c.platform_status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">{t('workbench.audit.title')}</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {!data?.recentAudit?.length ? (
              <div className="p-6 text-center text-xs text-slate-400">{t('workbench.audit.empty')}</div>
            ) : (
              data.recentAudit.map((ev: any) => (
                <div key={ev.id} className="px-4 py-2.5 text-xs">
                  <div className="font-medium text-slate-800">{ev.summary}</div>
                  <div className="text-slate-400 mt-0.5 flex items-center justify-between">
                    <span>{ev.action}</span>
                    <span>{String(ev.created_at).slice(0, 16).replace('T', ' ')}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
