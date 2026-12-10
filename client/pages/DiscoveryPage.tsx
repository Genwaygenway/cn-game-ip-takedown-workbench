import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  PlusCircle,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';

interface DiscoveryPageProps {
  onGoToCases: () => void;
}

export function DiscoveryPage({ onGoToCases }: DiscoveryPageProps) {
  const [games, setGames] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);

  const [selectedGameId, setSelectedGameId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [targetCaseId, setTargetCaseId] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [selectedLeadIdx, setSelectedLeadIdx] = useState<number[]>([]);
  const [msg, setMsg] = useState('');

  // 手动粘贴发现链接快速归集
  const [quickUrl, setQuickUrl] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickRouteId, setQuickRouteId] = useState('rt-taptap-game');
  const [quickIdentifier, setQuickIdentifier] = useState('');
  const [quickPublisher, setQuickPublisher] = useState('');
  const [inferHint, setInferHint] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/api/games'),
      api.get('/api/cases'),
      api.get('/api/catalog/routes'),
      api.get('/api/discovery/providers'),
    ]).then(([g, c, r, p]) => {
      setGames(g || []);
      setCases(c || []);
      setRoutes(r.items || []);
      setProviders(p.providers || []);
      if (g?.[0]) {
        setSelectedGameId(g[0].id);
        setKeyword(g[0].name);
      }
      if (c?.[0]) {
        setTargetCaseId(c[0].id);
      }
    });
  }, []);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyword.trim()) return;
    setScanning(true);
    setMsg('');
    setSelectedLeadIdx([]);
    try {
      const res = await api.post('/api/discovery/scan', {
        keyword: keyword.trim(),
        game_id: selectedGameId || undefined,
        limit: 12,
      });
      setScanResult(res);
    } catch (err: any) {
      setMsg(`排查失败：${err.message}`);
    } finally {
      setScanning(false);
    }
  };

  const handlePromoteSelected = async () => {
    if (!targetCaseId) {
      setMsg('请先在右侧选择一个目标案件（或先去「案件与取证拆组」新建一个案件）。');
      return;
    }
    if (!scanResult?.leads?.length || selectedLeadIdx.length === 0) return;

    const chosen = selectedLeadIdx.map((i) => scanResult.leads[i]).filter(Boolean);
    const res = await api.post('/api/discovery/promote-to-case', {
      case_id: targetCaseId,
      leads: chosen.map((l: any) => ({
        route_id: l.routeId,
        target_name: l.targetName,
        target_type: l.targetType,
        raw_url: l.rawUrl,
        platform_identifier: l.platformIdentifier,
        publisher_displayed: l.publisherDisplayed,
        comparison_note: `浅层排查命中（来源：${l.providerName}，上线日期：${l.releaseDate || '-'}）`,
      })),
    });
    setMsg(`已成功将 ${res.inserted} 条线索转入案件目标（自动跳过重复 ${res.skippedDup} 条）！可前往「案件与取证拆组」一键拆组出函。`);
    setSelectedLeadIdx([]);
  };

  const handleInferUrl = async (urlVal: string) => {
    setQuickUrl(urlVal);
    if (!urlVal.trim().startsWith('http')) {
      setInferHint('');
      return;
    }
    try {
      const res = await api.post('/api/discovery/infer-route', { url: urlVal.trim() });
      setQuickRouteId(res.routeId);
      if (res.extractedIdentifier) setQuickIdentifier(res.extractedIdentifier);
      setInferHint(`已自动识别：${res.platformHint}${res.extractedIdentifier ? `（提取标识：${res.extractedIdentifier}）` : ''}`);
    } catch {
      // ignore
    }
  };

  const handleQuickAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCaseId) {
      setMsg('请先选择一个目标案件。');
      return;
    }
    const res = await api.post('/api/discovery/promote-to-case', {
      case_id: targetCaseId,
      leads: [
        {
          route_id: quickRouteId,
          target_name: quickName.trim() || `${keyword} 疑似侵权目标`,
          raw_url: quickUrl.trim(),
          platform_identifier: quickIdentifier.trim(),
          publisher_displayed: quickPublisher.trim(),
          comparison_note: '通过公开渠道检索直达发现并人工归集',
        },
      ],
    });
    setMsg(`已归集 ${res.inserted} 条链接至案件（跳过重复 ${res.skippedDup} 条）。`);
    setQuickUrl('');
    setQuickName('');
    setQuickIdentifier('');
    setQuickPublisher('');
    setInferHint('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Radar className="w-5 h-5 text-indigo-600" />
            浅层合规排查与线索归集
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            内置仅调用合法公开接口（Apple App Store 中国区 API / Steam 公开检索）与各平台公开搜索直达，不绕过登录或反爬；深层监测开放 <code className="font-mono text-xs bg-slate-100 px-1 rounded">DiscoveryProvider</code> 插件接口供开发者自行扩展
          </p>
        </div>
        <button onClick={onGoToCases} className="btn-secondary text-xs">
          前往案件工作区拆组出函
        </button>
      </div>

      {/* 排查触发栏 */}
      <form onSubmit={handleScan} className="card p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="label">关联正版游戏（自动加载授权白名单）</label>
            <select
              className="input"
              value={selectedGameId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedGameId(id);
                const g = games.find((x) => x.id === id);
                if (g) setKeyword(g.name);
              }}
            >
              <option value="">不关联（仅按关键词查）</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  《{g.name}》
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">排查关键词（游戏名 / 别名 / 核心词）*</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                required
                className="input pl-9"
                placeholder="输入正版游戏名称，如：星穹纪元 / Neon Hollow"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">转入目标案件</label>
            <select className="input" value={targetCaseId} onChange={(e) => setTargetCaseId(e.target.value)}>
              <option value="">请选择接收线索的案件</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.case_no} · {c.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>已注册排查插件（{providers.length}）：</span>
            {providers.map((p) => (
              <span key={p.id} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                {p.id}
              </span>
            ))}
          </div>
          <button type="submit" disabled={scanning} className="btn-primary">
            <Sparkles className="w-4 h-4" />
            {scanning ? '正在执行公开接口浅层排查...' : '开始浅层排查'}
          </button>
        </div>
      </form>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="underline cursor-pointer">
            关闭
          </button>
        </div>
      )}

      {/* 公开 API 实时返回线索 */}
      {scanResult && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-sm text-slate-900">
                1. 官方公开接口实时检索结果（共命中 {scanResult.leads.length} 条）
              </h2>
              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                {scanResult.providerReports.map((pr: any) => (
                  <span key={pr.id} className={pr.ok ? 'text-emerald-700' : 'text-rose-600'}>
                    {pr.name}: {pr.ok ? `${pr.count} 条` : `异常 (${pr.error})`}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={handlePromoteSelected}
              disabled={selectedLeadIdx.length === 0 || !targetCaseId}
              className="btn-primary text-xs"
            >
              <PlusCircle className="w-4 h-4" />
              将已勾选 {selectedLeadIdx.length} 条转入所选案件
            </button>
          </div>

          {scanResult.leads.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              公开 API 暂未命中该关键词结果；请使用下方「各平台公开排查直达矩阵」继续排查安卓渠道与小游戏。
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {scanResult.leads.map((lead: any, idx: number) => {
                const checked = selectedLeadIdx.includes(idx);
                return (
                  <div
                    key={`${lead.providerId}-${lead.platformIdentifier}-${idx}`}
                    className={`py-3 flex items-start justify-between gap-3 text-xs ${
                      lead.matchedWhitelist ? 'bg-emerald-50/40 px-2 rounded-lg' : ''
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedLeadIdx((prev) =>
                            prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                          )
                        }
                        className="mt-1"
                      />
                      {lead.iconUrl && (
                        <img
                          src={lead.iconUrl}
                          alt=""
                          className="w-10 h-10 rounded-lg border border-slate-200 object-cover shrink-0 bg-slate-100"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900">{lead.targetName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">{lead.platformName}</span>
                          {lead.matchedWhitelist && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              命中自家白名单（{lead.matchedWhitelistRule}）
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 mt-1 font-mono">
                          标识：{lead.platformIdentifier || '-'} ｜ 发布者：{lead.publisherDisplayed || '未公开'} ｜ 上线：{lead.releaseDate || '-'}
                        </div>
                        {lead.rawUrl && (
                          <a
                            href={lead.rawUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline mt-0.5 break-all"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            {lead.rawUrl}
                          </a>
                        )}
                      </div>
                    </label>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 境内主流渠道公开排查直达 + 发现链接快速归集 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="card xl:col-span-2 p-5 space-y-3">
          <h2 className="font-semibold text-sm text-slate-900">
            2. 中国境内主流渠道公开排查直达矩阵（点击直达商店搜索或 site: 检索）
          </h2>
          {!scanResult?.shortcuts?.length ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              在上方输入游戏关键词并点击「开始浅层排查」，自动生成 TapTap、小米、应用宝、九游、4399、好游快爆、7723、华为、OV、小游戏与网盘的一键检索直达入口
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {scanResult.shortcuts.map((s: any) => (
                <div key={s.routeId + s.platformName} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{s.platformName}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{s.category}</span>
                  </div>
                  <div className="text-slate-500 leading-relaxed">{s.note}</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a href={s.directSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2">
                      <ExternalLink className="w-3 h-3 text-indigo-600" />
                      直接检索
                    </a>
                    <a href={s.bingSiteSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2">
                      Bing site:
                    </a>
                    <a href={s.baiduSiteSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2">
                      百度 site:
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 右侧：粘贴链接自动识别平台路由并一键归集 */}
        <form onSubmit={handleQuickAddLead} className="card p-5 space-y-3 sticky top-4">
          <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
            <Link2 className="w-4 h-4 text-indigo-600" />
            3. 发现疑似链接快速归集
          </div>
          <p className="text-xs text-slate-500">
            在左侧点开各平台找到疑似盗版页面后，直接把 URL 粘贴到下面，系统自动识别对应平台业务线和包名/AppID 并一键转入案件。
          </p>
          <div>
            <label className="label">疑似侵权页面 URL *</label>
            <input
              required
              className="input font-mono text-xs"
              placeholder="粘贴 taptap.cn / app.mi.com / 4399.cn / appgallery.huawei.com 等链接"
              value={quickUrl}
              onChange={(e) => void handleInferUrl(e.target.value)}
            />
            {inferHint && (
              <div className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {inferHint}
              </div>
            )}
          </div>
          <div>
            <label className="label">自动匹配的平台业务线</label>
            <select className="input text-xs" value={quickRouteId} onChange={(e) => setQuickRouteId(e.target.value)}>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.group_name} - {r.service_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">疑似侵权游戏名称 *</label>
            <input
              required
              className="input"
              placeholder="例如：山寨星穹纪元破解版"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">包名 / AppID</label>
              <input
                className="input font-mono text-xs"
                value={quickIdentifier}
                onChange={(e) => setQuickIdentifier(e.target.value)}
              />
            </div>
            <div>
              <label className="label">页面显示发布者</label>
              <input
                className="input text-xs"
                value={quickPublisher}
                onChange={(e) => setQuickPublisher(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" disabled={!targetCaseId} className="btn-primary w-full">
            <PlusCircle className="w-4 h-4" />
            一键转入所选案件目标
          </button>
        </form>
      </div>
    </div>
  );
}
