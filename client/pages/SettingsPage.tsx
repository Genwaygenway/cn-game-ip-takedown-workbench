import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, Mail, Shield, Wifi } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

const SMTP_PRESETS = [
  { label: 'Gmail (App Password)', host: 'smtp.gmail.com', port: 465, secure: true },
  { label: 'Microsoft 365 / Outlook', host: 'smtp.office365.com', port: 587, secure: false },
  { label: 'Tencent Exmail', host: 'smtp.exmail.qq.com', port: 465, secure: true },
  { label: 'QQ Mail', host: 'smtp.qq.com', port: 465, secure: true },
  { label: 'NetEase Exmail', host: 'smtphz.qiye.163.com', port: 465, secure: true },
  { label: 'Alibaba Exmail', host: 'smtp.qiye.aliyun.com', port: 465, secure: true },
];

export function SettingsPage() {
  const { t } = useI18n();
  const [smtp, setSmtp] = useState({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    user: '',
    pass: '',
    fromName: '',
    fromEmail: '',
    replyTo: '',
    hasPassword: false,
  });

  const [policy, setPolicy] = useState({
    maxBatchSize: 10,
    delaySecondsBetweenEmails: 60,
    maxEncodedEmailMb: 18,
    testWhitelistText: '',
  });

  const [backups, setBackups] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');

  const load = async () => {
    const [s, a] = await Promise.all([api.get('/api/settings'), api.get('/api/audit')]);
    if (s.smtp) {
      setSmtp({
        host: s.smtp.host,
        port: s.smtp.port,
        secure: s.smtp.secure,
        user: s.smtp.user,
        pass: '',
        fromName: s.smtp.fromName,
        fromEmail: s.smtp.fromEmail,
        replyTo: s.smtp.replyTo || '',
        hasPassword: s.smtp.hasPassword,
      });
    }
    if (s.sendPolicy) {
      setPolicy({
        maxBatchSize: s.sendPolicy.maxBatchSize,
        delaySecondsBetweenEmails: s.sendPolicy.delaySecondsBetweenEmails,
        maxEncodedEmailMb: s.sendPolicy.maxEncodedEmailMb,
        testWhitelistText: (s.sendPolicy.testWhitelistEmails || []).join(', '),
      });
    }
    setBackups(s.backups || []);
    setAudit(a || []);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      await api.put('/api/settings/smtp', {
        host: smtp.host,
        port: Number(smtp.port),
        secure: smtp.secure,
        user: smtp.user,
        pass: smtp.pass || undefined,
        fromName: smtp.fromName,
        fromEmail: smtp.fromEmail,
        replyTo: smtp.replyTo,
      });
      setMsg(t('settings.smtp.savedMsg'));
      await load();
    } catch (err: any) {
      setMsg(t('settings.smtp.saveErr', { err: err.message }));
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyMsg(t('settings.smtp.verifying'));
    try {
      const res = await api.post('/api/settings/smtp/verify');
      setVerifyMsg(res.ok ? `✅ ${res.message}` : `❌ ${t('settings.smtp.verifyFail', { err: res.message })}`);
    } catch (err: any) {
      setVerifyMsg(`❌ ${err.message}`);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const emails = policy.testWhitelistText
      .split(/[,，;\n\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await api.put('/api/settings/send-policy', {
      maxBatchSize: Number(policy.maxBatchSize),
      delaySecondsBetweenEmails: Number(policy.delaySecondsBetweenEmails),
      maxEncodedEmailMb: Number(policy.maxEncodedEmailMb),
      testWhitelistEmails: emails,
    });
    setMsg(t('settings.policy.savedMsg'));
    await load();
  };

  const handleCreateBackup = async () => {
    const res = await api.post('/api/settings/backup');
    setMsg(t('settings.backup.done', { count: res.manifest.blobs.length, dir: res.backupDir }));
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{t('settings.title')}</h1>
        <p className="text-sm text-slate-500 mt-0.5">{t('settings.subtitle')}</p>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="underline cursor-pointer">
            {t('common.close')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleSaveSmtp} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Mail className="w-4 h-4 text-indigo-600" />
            {t('settings.smtp.title')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SMTP_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setSmtp((prev) => ({ ...prev, host: p.host, port: p.port, secure: p.secure }))}
                className="text-[11px] px-2 py-1 rounded bg-slate-100 hover:bg-indigo-100 text-slate-700 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="label">{t('settings.smtp.host')}</label>
              <input required className="input font-mono" value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('settings.smtp.port')}</label>
              <input required type="number" className="input font-mono" value={smtp.port} onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('settings.smtp.user')}</label>
              <input required className="input font-mono" value={smtp.user} onChange={(e) => setSmtp({ ...smtp, user: e.target.value })} />
            </div>
            <div>
              <label className="label">
                {t('settings.smtp.pass')}
                {smtp.hasPassword ? t('settings.smtp.passSaved') : ' *'}
              </label>
              <input
                type="password"
                className="input font-mono"
                placeholder={smtp.hasPassword ? '••••••••••••' : t('settings.smtp.passPlaceholder')}
                value={smtp.pass}
                onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('settings.smtp.fromName')}</label>
              <input className="input" placeholder={t('settings.smtp.fromNamePlaceholder')} value={smtp.fromName} onChange={(e) => setSmtp({ ...smtp, fromName: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('settings.smtp.fromEmail')}</label>
              <input required type="email" className="input font-mono" value={smtp.fromEmail} onChange={(e) => setSmtp({ ...smtp, fromEmail: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={smtp.secure} onChange={(e) => setSmtp({ ...smtp, secure: e.target.checked })} />
            {t('settings.smtp.secure')}
          </label>
          {verifyMsg && <div className="text-xs bg-slate-50 border border-slate-200 rounded p-2.5">{verifyMsg}</div>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              <KeyRound className="w-4 h-4" />
              {t('settings.smtp.save')}
            </button>
            <button type="button" onClick={handleVerifySmtp} className="btn-secondary">
              <Wifi className="w-4 h-4" />
              {t('settings.smtp.verify')}
            </button>
          </div>
        </form>

        <form onSubmit={handleSavePolicy} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Shield className="w-4 h-4 text-emerald-600" />
            {t('settings.policy.title')}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label">{t('settings.policy.maxBatch')}</label>
              <input type="number" className="input" value={policy.maxBatchSize} onChange={(e) => setPolicy({ ...policy, maxBatchSize: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">{t('settings.policy.delay')}</label>
              <input type="number" className="input" value={policy.delaySecondsBetweenEmails} onChange={(e) => setPolicy({ ...policy, delaySecondsBetweenEmails: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">{t('settings.policy.maxMb')}</label>
              <input type="number" className="input" value={policy.maxEncodedEmailMb} onChange={(e) => setPolicy({ ...policy, maxEncodedEmailMb: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">{t('settings.policy.whitelist')}</label>
            <textarea
              className="input font-mono text-xs h-24"
              placeholder="test-legal@yourcompany.com, qa@yourcompany.com"
              value={policy.testWhitelistText}
              onChange={(e) => setPolicy({ ...policy, testWhitelistText: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-primary">
            <CheckCircle2 className="w-4 h-4" />
            {t('settings.policy.save')}
          </button>
        </form>
      </div>

      {/* Consistent backups */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Database className="w-4 h-4 text-indigo-600" />
            {t('settings.backup.title')}
          </div>
          <button onClick={handleCreateBackup} className="btn-primary text-xs">
            {t('settings.backup.btn')}
          </button>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {backups.length === 0 && <div className="text-slate-400 py-4 text-center">{t('settings.backup.empty')}</div>}
          {backups.map((b) => (
            <div key={b.name} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold text-slate-800">{b.name}</div>
                <div className="text-slate-500 mt-0.5">
                  {t('settings.backup.meta', {
                    kb: (b.dbSizeBytes / 1024).toFixed(1),
                    count: b.blobs?.length ?? 0,
                    hash: String(b.dbSha256).slice(0, 16),
                  })}
                </div>
              </div>
              <div className="font-mono text-[11px] text-slate-400">{b.path}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit log */}
      <div className="card p-5 space-y-3">
        <h2 className="font-semibold text-sm text-slate-900">{t('settings.audit.title')}</h2>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
          {audit.map((ev) => (
            <div key={ev.id} className="py-2 flex items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mr-2">{ev.action}</span>
                <span className="text-slate-800">{ev.summary}</span>
              </div>
              <span className="text-slate-400 font-mono shrink-0">{String(ev.created_at).slice(0, 19).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
