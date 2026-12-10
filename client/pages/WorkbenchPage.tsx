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

interface WorkbenchPageProps {
  onNavigate: (tab: string, complaintId?: string) => void;
}

export function WorkbenchPage({ onNavigate }: WorkbenchPageProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">正在加载工作台数据...</div>;
  }

  const s = data?.stats ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">维权工作台总览</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            以案件与证据为核心、平台业务线为执行单元；严控发错对象、漏交材料、重复通知与证据断链
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => onNavigate('catalog')} className="btn-secondary">
            <Globe className="w-4 h-4" />
            浏览 {s.totalRoutes ?? 0} 条境内渠道
          </button>
          <button onClick={() => onNavigate('cases')} className="btn-primary">
            进入案件与发起投诉
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 高风险告警条 */}
      {(s.uncertainSubmissions > 0 || s.counterNotices > 0 || s.supplementRequired > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {s.uncertainSubmissions > 0 && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900">
                <div className="font-semibold">存在 {s.uncertainSubmissions} 份「结果不确定」投诉</div>
                <div className="mt-0.5 text-red-700">SMTP 中断已自动锁定防重发，请先人工核对发件箱后再处理。</div>
              </div>
            </div>
          )}
          {s.counterNotices > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-3">
              <FileWarning className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <div className="font-semibold">收到 {s.counterNotices} 份被投诉方「反通知」</div>
                <div className="mt-0.5 text-rose-700">请转法务核查对方授权与证据，并使用反通知异议回应函。</div>
              </div>
            </div>
          )}
          {s.supplementRequired > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <div className="font-semibold">{s.supplementRequired} 份投诉待补正材料</div>
                <div className="mt-0.5 text-amber-800">请尽快补充对应权属/比对文件并发送补正说明函。</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 核心指标卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>境内游戏平台业务线</span>
            <Globe className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{s.totalRoutes ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">
            官方已核验 <strong className="text-emerald-700">{s.verifiedRoutes ?? 0}</strong> · 可直发邮箱{' '}
            <strong className="text-indigo-700">{s.directEmailRoutes ?? 0}</strong>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>维权案件 / 平台投诉单</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {s.totalCases ?? 0} <span className="text-base font-normal text-slate-400">/ {s.totalComplaints ?? 0}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            待审核 <strong className="text-amber-700">{s.pendingReview ?? 0}</strong> · 已锁定待发{' '}
            <strong className="text-indigo-700">{s.approvedWaitingSend ?? 0}</strong>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>跟进中的已提交投诉</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{s.submittedActive ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">
            待补正 {s.supplementRequired ?? 0} · 反通知 {s.counterNotices ?? 0}
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>SMTP 发信通道状态</span>
            <Mail className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2 text-base font-semibold">
            {s.smtpConfigured ? (
              <span className="text-emerald-700">已加密配置本地 SMTP</span>
            ) : (
              <span className="text-amber-700">未配置（离线可用）</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {s.smtpConfigured ? '支持测试白名单与正式发信' : '无 SMTP 亦可生成 PDF/.eml/ZIP 材料包'}
          </div>
        </div>
      </div>

      {/* 四步标准化维权流程 */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">标准合规维权闭环（四步落地）</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          {[
            {
              step: '01 建档',
              title: '主体、游戏与权属证书',
              desc: '区分软著、美术著作权、商标证与版号，维护自家授权渠道白名单防误伤。',
              tab: 'assets',
            },
            {
              step: '02 取证拆组',
              title: '登记目标与原始证据库',
              desc: '录入各渠道侵权链接/包名/AppID，上传原件自动算 SHA-256，一键按业务线拆组隔离。',
              tab: 'cases',
            },
            {
              step: '03 审核提交',
              title: '风控锁定与多通道提交',
              desc: '10项硬性策略检查 + 快照哈希锁定；支持正式 SMTP 发信或导出 PDF/.eml/ZIP 及工单复制。',
              tab: 'cases',
            },
            {
              step: '04 复核闭环',
              title: '回函归档与人工下架复核',
              desc: '区分「已发送≠已受理≠已下架」，支持补正/催办/撤回/反通知回应与全量一致性备份。',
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

      {/* 最近投诉单 + 审计日志 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card lg:col-span-2 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">近期平台业务线投诉单</h2>
            <span className="text-xs text-slate-400">点击进入执行台</span>
          </div>
          {!data?.recentComplaints?.length ? (
            <div className="p-8 text-center text-sm text-slate-500">
              尚未创建投诉单。请先在「权利与游戏档案」建档，并在「案件与侵权取证」中拆组生成。
            </div>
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
                      {c.complaint_no} · 案件 {c.case_no}（{c.case_title}）
                      {c.platform_ticket_no ? ` · 工单号：${c.platform_ticket_no}` : ''}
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
            <h2 className="text-sm font-semibold text-slate-900">近期审计操作留痕</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {!data?.recentAudit?.length ? (
              <div className="p-6 text-center text-xs text-slate-400">暂无审计记录</div>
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
