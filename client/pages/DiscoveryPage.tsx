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
import { useI18n } from '../i18n';

interface DiscoveryPageProps {
  onGoToCases: () => void;
}

export function DiscoveryPage({ onGoToCases }: DiscoveryPageProps) {
  const { t } = useI18n();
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

  // Quick URL capture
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
      setMsg(t('discovery.scanFailed', { err: err.message }));
    } finally {
      setScanning(false);
    }
  };

  const handlePromoteSelected = async () => {
    if (!targetCaseId) {
      setMsg(t('discovery.needCase'));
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
        comparison_note: `Shallow discovery hit (source: ${l.providerName}, release: ${l.releaseDate || '-'})`,
      })),
    });
    setMsg(t('discovery.promoted', { inserted: res.inserted, skipped: res.skippedDup }));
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
      setInferHint(
        t('discovery.inferred', {
          hint: res.platformHint,
          id: res.extractedIdentifier ? t('discovery.inferredId', { id: res.extractedIdentifier }) : '',
        })
      );
    } catch {
      // ignore
    }
  };

  const handleQuickAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCaseId) {
      setMsg(t('discovery.needCase'));
      return;
    }
    const res = await api.post('/api/discovery/promote-to-case', {
      case_id: targetCaseId,
      leads: [
        {
          route_id: quickRouteId,
          target_name: quickName.trim() || `${keyword} suspected copy`,
          raw_url: quickUrl.trim(),
          platform_identifier: quickIdentifier.trim(),
          publisher_displayed: quickPublisher.trim(),
          comparison_note: 'Manually captured via public store search shortcuts',
        },
      ],
    });
    setMsg(t('discovery.quickAdded', { inserted: res.inserted, skipped: res.skippedDup }));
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
            {t('discovery.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t('discovery.subtitlePrefix')}
            <code className="font-mono text-xs bg-slate-100 px-1 rounded">DiscoveryProvider</code>
            {t('discovery.subtitleSuffix')}
          </p>
        </div>
        <button onClick={onGoToCases} className="btn-secondary text-xs">
          {t('discovery.btn.goCases')}
        </button>
      </div>

      {/* Discovery form */}
      <form onSubmit={handleScan} className="card p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="label">{t('discovery.game')}</label>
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
              <option value="">{t('discovery.gameNone')}</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">{t('discovery.keyword')}</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                required
                className="input pl-9"
                placeholder={t('discovery.keywordPlaceholder')}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">{t('discovery.targetCase')}</label>
            <select className="input" value={targetCaseId} onChange={(e) => setTargetCaseId(e.target.value)}>
              <option value="">{t('discovery.targetCasePlaceholder')}</option>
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
            <span>{t('discovery.providers', { count: providers.length })}</span>
            {providers.map((p) => (
              <span key={p.id} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                {p.id}
              </span>
            ))}
          </div>
          <button type="submit" disabled={scanning} className="btn-primary">
            <Sparkles className="w-4 h-4" />
            {scanning ? t('discovery.btn.scanning') : t('discovery.btn.scan')}
          </button>
        </div>
      </form>

      {msg && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-900 flex items-center justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="underline cursor-pointer">
            {t('common.close')}
          </button>
        </div>
      )}

      {/* Public API results */}
      {scanResult && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-sm text-slate-900">
                {t('discovery.sec1.title', { count: scanResult.leads.length })}
              </h2>
              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                {scanResult.providerReports.map((pr: any) => (
                  <span key={pr.id} className={pr.ok ? 'text-emerald-700' : 'text-rose-600'}>
                    {pr.name}: {pr.ok ? t('discovery.sec1.count', { count: pr.count }) : t('discovery.sec1.error', { err: pr.error })}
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
              {t('discovery.sec1.promoteBtn', { count: selectedLeadIdx.length })}
            </button>
          </div>

          {scanResult.leads.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">{t('discovery.sec1.empty')}</div>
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
                              {t('discovery.sec1.whitelistHit', { rule: lead.matchedWhitelistRule })}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 mt-1 font-mono">
                          {t('discovery.sec1.id')}: {lead.platformIdentifier || '-'} | {t('discovery.sec1.publisher')}:{' '}
                          {lead.publisherDisplayed || t('discovery.sec1.unknown')} | {t('discovery.sec1.released')}:{' '}
                          {lead.releaseDate || '-'}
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

      {/* Shortcut matrix & quick URL capture */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="card xl:col-span-2 p-5 space-y-3">
          <h2 className="font-semibold text-sm text-slate-900">{t('discovery.sec2.title')}</h2>
          {!scanResult?.shortcuts?.length ? (
            <div className="text-xs text-slate-400 py-8 text-center">{t('discovery.sec2.empty')}</div>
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
                      {t('discovery.sec2.directSearch')}
                    </a>
                    <a href={s.bingSiteSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2">
                      Bing site:
                    </a>
                    <a href={s.baiduSiteSearchUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2">
                      Baidu site:
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleQuickAddLead} className="card p-5 space-y-3 sticky top-4">
          <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
            <Link2 className="w-4 h-4 text-indigo-600" />
            {t('discovery.sec3.title')}
          </div>
          <p className="text-xs text-slate-500">{t('discovery.sec3.desc')}</p>
          <div>
            <label className="label">{t('discovery.sec3.url')}</label>
            <input
              required
              className="input font-mono text-xs"
              placeholder={t('discovery.sec3.urlPlaceholder')}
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
            <label className="label">{t('discovery.sec3.route')}</label>
            <select className="input text-xs" value={quickRouteId} onChange={(e) => setQuickRouteId(e.target.value)}>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.group_name} - {r.service_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t('discovery.sec3.name')}</label>
            <input
              required
              className="input"
              placeholder={t('discovery.sec3.namePlaceholder')}
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('discovery.sec3.id')}</label>
              <input
                className="input font-mono text-xs"
                value={quickIdentifier}
                onChange={(e) => setQuickIdentifier(e.target.value)}
              />
            </div>
            <div>
              <label className="label">{t('discovery.sec3.publisher')}</label>
              <input
                className="input text-xs"
                value={quickPublisher}
                onChange={(e) => setQuickPublisher(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" disabled={!targetCaseId} className="btn-primary w-full">
            <PlusCircle className="w-4 h-4" />
            {t('discovery.sec3.submit')}
          </button>
        </form>
      </div>
    </div>
  );
}
