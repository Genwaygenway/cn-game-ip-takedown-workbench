import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, Mail, Shield, Wifi } from 'lucide-react';
import { api } from '../api';

const SMTP_PRESETS = [
  { label: '腾讯企业邮', host: 'smtp.exmail.qq.com', port: 465, secure: true },
  { label: 'QQ 邮箱（需授权码）', host: 'smtp.qq.com', port: 465, secure: true },
  { label: '网易企业邮', host: 'smtphz.qiye.163.com', port: 465, secure: true },
  { label: '网易 163 邮箱', host: 'smtp.163.com', port: 465, secure: true },
  { label: '阿里企业邮', host: 'smtp.qiye.aliyun.com', port: 465, secure: true },
];

export function SettingsPage() {
  const [smtp, setSmtp] = useState({
    host: 'smtp.exmail.qq.com',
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
      setMsg('SMTP 配置已通过本地 AES-256-GCM 加密保存（密码不会回显至前端或日志）。');
      await load();
    } catch (err: any) {
      setMsg(`保存失败：${err.message}`);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyMsg('正在测试 SMTP 握手与认证...');
    try {
      const res = await api.post('/api/settings/smtp/verify');
      setVerifyMsg(res.ok ? `✅ ${res.message}` : `❌ 连接失败：${res.message}`);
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
    setMsg('发送保护策略与测试白名单已保存。');
    await load();
  };

  const handleCreateBackup = async () => {
    const res = await api.post('/api/settings/backup');
    setMsg(`一致性全量备份完成！包含 SQLite 快照与 ${res.manifest.blobs.length} 份证据文件（路径：${res.backupDir}）`);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">安全设置、加密 SMTP 与一致性备份</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          默认仅监听 127.0.0.1 并校验 Host/Origin 防跨站诱导发信；SMTP 凭证本地 AES-256-GCM 加密存储
        </p>
      </div>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="underline cursor-pointer">
            关闭
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 加密 SMTP 配置 */}
        <form onSubmit={handleSaveSmtp} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Mail className="w-4 h-4 text-indigo-600" />
            发信邮箱 SMTP 配置（可选，不配置也可离线导出材料包）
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
              <label className="label">SMTP 主机 *</label>
              <input required className="input font-mono" value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} />
            </div>
            <div>
              <label className="label">端口 *</label>
              <input required type="number" className="input font-mono" value={smtp.port} onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">登录账号（邮箱）*</label>
              <input required className="input font-mono" value={smtp.user} onChange={(e) => setSmtp({ ...smtp, user: e.target.value })} />
            </div>
            <div>
              <label className="label">密码 / 授权码 {smtp.hasPassword ? '（已加密保存，留空不修改）' : '*'}</label>
              <input
                type="password"
                className="input font-mono"
                placeholder={smtp.hasPassword ? '••••••••••••' : '输入邮箱 SMTP 授权码'}
                value={smtp.pass}
                onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">发件显示名称</label>
              <input className="input" placeholder="如：XX公司法务维权部" value={smtp.fromName} onChange={(e) => setSmtp({ ...smtp, fromName: e.target.value })} />
            </div>
            <div>
              <label className="label">发件邮箱地址 *</label>
              <input required type="email" className="input font-mono" value={smtp.fromEmail} onChange={(e) => setSmtp({ ...smtp, fromEmail: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={smtp.secure} onChange={(e) => setSmtp({ ...smtp, secure: e.target.checked })} />
            使用 SSL/TLS 加密连接（端口 465 勾选，587 取消）
          </label>
          {verifyMsg && <div className="text-xs bg-slate-50 border border-slate-200 rounded p-2.5">{verifyMsg}</div>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              <KeyRound className="w-4 h-4" />
              加密保存 SMTP
            </button>
            <button type="button" onClick={handleVerifySmtp} className="btn-secondary">
              <Wifi className="w-4 h-4" />
              测试连接与认证
            </button>
          </div>
        </form>

        {/* 限流与测试白名单 */}
        <form onSubmit={handleSavePolicy} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Shield className="w-4 h-4 text-emerald-600" />
            防滥用保护策略与测试发信白名单
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label">单批平台数上限</label>
              <input type="number" className="input" value={policy.maxBatchSize} onChange={(e) => setPolicy({ ...policy, maxBatchSize: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">发信间隔（秒）</label>
              <input type="number" className="input" value={policy.delaySecondsBetweenEmails} onChange={(e) => setPolicy({ ...policy, delaySecondsBetweenEmails: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">编码邮件上限(MB)</label>
              <input type="number" className="input" value={policy.maxEncodedEmailMb} onChange={(e) => setPolicy({ ...policy, maxEncodedEmailMb: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">测试发信白名单邮箱（逗号分隔；执行「测试发信」时将强制拦截真实平台收件人并投递到此名单）</label>
            <textarea
              className="input font-mono text-xs h-24"
              placeholder="test-legal@yourcompany.com, qa@yourcompany.com"
              value={policy.testWhitelistText}
              onChange={(e) => setPolicy({ ...policy, testWhitelistText: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-primary">
            <CheckCircle2 className="w-4 h-4" />
            保存发送保护策略
          </button>
        </form>
      </div>

      {/* 一致性备份 */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Database className="w-4 h-4 text-indigo-600" />
            一致性全量备份（SQLite VACUUM INTO + 全部证据 Blob + SHA-256 清单）
          </div>
          <button onClick={handleCreateBackup} className="btn-primary text-xs">
            立即创建一致性备份
          </button>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {backups.length === 0 && <div className="text-slate-400 py-4 text-center">暂无本地备份记录</div>}
          {backups.map((b) => (
            <div key={b.name} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold text-slate-800">{b.name}</div>
                <div className="text-slate-500 mt-0.5">
                  数据库 {(b.dbSizeBytes / 1024).toFixed(1)} KB · 证据文件 {b.blobs?.length ?? 0} 份 · DB SHA-256: {String(b.dbSha256).slice(0, 16)}...
                </div>
              </div>
              <div className="font-mono text-[11px] text-slate-400">{b.path}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 只追加审计日志 */}
      <div className="card p-5 space-y-3">
        <h2 className="font-semibold text-sm text-slate-900">本地操作审计留痕（最近 100 条）</h2>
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
