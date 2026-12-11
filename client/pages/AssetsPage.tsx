import React, { useEffect, useState } from 'react';
import { Award, Building2, Gamepad2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { RIGHT_TYPE_LABELS, type RightType } from '../../shared/types';
import { api } from '../api';
import { useI18n } from '../i18n';

const RIGHT_TYPES = Object.keys(RIGHT_TYPE_LABELS) as RightType[];

export function AssetsPage() {
  const { locale, t, enumLabel } = useI18n();
  const [parties, setParties] = useState<any[]>([]);
  const [games, setGames] = useState<any[]>([]);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [partyForm, setPartyForm] = useState({
    name: '',
    party_type: 'OVERSEAS_COMPANY',
    unified_credit_code: '',
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    address: '',
    is_agent: false,
    principal_name: '',
  });

  const [gameForm, setGameForm] = useState({
    name: '',
    owner_party_id: '',
    official_website: '',
    authorized_channels: '',
    notes: '',
  });

  const [rightForm, setRightForm] = useState({
    game_id: '',
    right_type: 'OVERSEAS_FIRST_PUBLICATION',
    title: '',
    registration_no: '',
    owner_name: '',
    valid_until: '',
    scope_note: '',
  });

  const loadAll = async () => {
    const [p, g] = await Promise.all([api.get('/api/parties'), api.get('/api/games')]);
    setParties(p);
    setGames(g);
    if (!rightForm.game_id && g[0]?.id) {
      setRightForm((prev) => ({ ...prev, game_id: g[0].id }));
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/parties', partyForm);
    setPartyForm({
      name: '',
      party_type: locale.startsWith('zh') ? 'COMPANY' : 'OVERSEAS_COMPANY',
      unified_credit_code: '',
      contact_name: '',
      contact_phone: '',
      contact_email: '',
      address: '',
      is_agent: false,
      principal_name: '',
    });
    await loadAll();
  };

  const handleAddGame = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/games', {
      ...gameForm,
      owner_party_id: gameForm.owner_party_id || null,
      authorized_channels: gameForm.authorized_channels
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setGameForm({ name: '', owner_party_id: '', official_website: '', authorized_channels: '', notes: '' });
    await loadAll();
  };

  const handleAddRight = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/rights', rightForm);
    setRightForm((prev) => ({ ...prev, title: '', registration_no: '', scope_note: '' }));
    await loadAll();
  };

  // Fictional China demo records
  const createDemoRecords = async () => {
    setSeedingDemo(true);
    try {
      const party = await api.post('/api/parties', {
        name: '星辰互动娱乐有限公司（示例）',
        party_type: 'COMPANY',
        unified_credit_code: '91440300MA5DEMO001X',
        contact_name: '林法务',
        contact_phone: '13800138000',
        contact_email: 'ipr-legal@example.com',
        address: '深圳市南山区科技园示例大厦18层',
        is_agent: false,
        principal_name: '',
      });
      const game = await api.post('/api/games', {
        name: '星穹纪元',
        owner_party_id: party.id,
        official_website: 'https://star.example.com',
        authorized_channels: ['星辰互动官方', '星辰联运合作方A'],
        notes: '示例正版游戏档案（含自家授权渠道白名单防误伤）',
      });
      await api.post('/api/rights', {
        game_id: game.id,
        right_type: 'SOFTWARE_COPYRIGHT',
        title: '星穹纪元移动游戏客户端软件 V1.0',
        registration_no: '软著登字第10982345号',
        owner_name: '星辰互动娱乐有限公司（示例）',
        scope_note: '覆盖客户端源代码与安装包本体',
      });
      await api.post('/api/rights', {
        game_id: game.id,
        right_type: 'ART_AUDIO_COPYRIGHT',
        title: '《星穹纪元》主角立绘与UI界面美术作品集',
        registration_no: '国作登字-2025-F-00881234',
        owner_name: '星辰互动娱乐有限公司（示例）',
        scope_note: '覆盖角色立绘、图标、宣传片与UI美术表达',
      });
      await api.post('/api/rights', {
        game_id: game.id,
        right_type: 'TRADEMARK',
        title: '“星穹纪元”第9类/第41类注册商标',
        registration_no: '第68234512号',
        owner_name: '星辰互动娱乐有限公司（示例）',
        valid_until: '2034-06-30',
        scope_note: '核定商品：可下载的计算机游戏软件、在线游戏服务',
      });
      await loadAll();
    } finally {
      setSeedingDemo(false);
    }
  };

  // Fictional overseas indie demo records (no CN software copyright / ISBN)
  const createOverseasDemoRecords = async () => {
    setSeedingDemo(true);
    try {
      const isZh = locale === 'zh-CN' || locale === 'zh-TW';
      const party = await api.post('/api/parties', {
        name: isZh ? 'Aurora Pixel Studio LLC（海外独立游戏工作室示例）' : 'Aurora Pixel Studio LLC (Fictional Indie Demo)',
        party_type: 'OVERSEAS_COMPANY',
        unified_credit_code: isZh ? 'DE-REG-8841209（海外公司注册号）' : 'DE-REG-8841209 (Delaware LLC Reg)',
        contact_name: 'Alex Chen',
        contact_phone: '+1-415-555-0199',
        contact_email: 'legal@aurorapixel.example.com',
        address: '100 Market St, San Francisco, CA, USA',
        is_agent: false,
        principal_name: '',
      });
      const game = await api.post('/api/games', {
        name: isZh ? 'Neon Hollow（霓虹空洞）' : 'Neon Hollow',
        owner_party_id: party.id,
        official_website: 'https://store.steampowered.com/app/9999990',
        authorized_channels: ['Aurora Pixel Studio LLC'],
        notes: isZh
          ? '海外首发独立游戏（无中国国内软著/版号），依据《伯尔尼公约》与首发后台截图维权'
          : 'Overseas-first indie title without China software copyright or ISBN; relies on Berne Convention automatic protection & Steamworks release proof.',
      });
      await api.post('/api/rights', {
        game_id: game.id,
        right_type: 'OVERSEAS_FIRST_PUBLICATION',
        title: isZh
          ? 'Steam 全球首发记录 & 开发者后台权属证明（《Neon Hollow》）'
          : 'Steam Global First Release & Steamworks Ownership Proof (Neon Hollow)',
        registration_no: isZh
          ? 'Steam AppID 9999990｜首发日期 2024-08-15'
          : 'Steam AppID 9999990 | First Released 2024-08-15',
        owner_name: 'Aurora Pixel Studio LLC',
        scope_note: isZh
          ? '依据《伯尔尼公约》自动保护原则，无需中国国内软著/版号；随附 Steamworks 后台截图与 Git 源码首次提交时间线'
          : 'Protected under Berne Convention automatic copyright principles without China 软著/ISBN; backed by Steamworks dashboard proof and Git commit history.',
      });
      await loadAll();
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('assets.title')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t('assets.subtitlePrefix')}
            <strong>{t('assets.subtitleStrong')}</strong>
            {t('assets.subtitleSuffix')}
          </p>
        </div>
        {parties.length === 0 && games.length === 0 && (
          <div className="flex flex-wrap gap-2">
            <button onClick={createOverseasDemoRecords} disabled={seedingDemo} className="btn-secondary text-xs">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              {seedingDemo ? t('assets.btn.seeding') : t('assets.btn.seedOverseas')}
            </button>
            <button onClick={createDemoRecords} disabled={seedingDemo} className="btn-secondary text-xs">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              {seedingDemo ? t('assets.btn.seeding') : t('assets.btn.seedCn')}
            </button>
          </div>
        )}
      </div>

      {/* Party management */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={handleAddParty} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Building2 className="w-4 h-4 text-indigo-600" />
            {t('assets.party.formTitle')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.party.type')}</label>
              <select className="input" value={partyForm.party_type} onChange={(e) => setPartyForm({ ...partyForm, party_type: e.target.value })}>
                <option value="OVERSEAS_COMPANY">{enumLabel('partyType', 'OVERSEAS_COMPANY')}</option>
                <option value="OVERSEAS_INDIVIDUAL">{enumLabel('partyType', 'OVERSEAS_INDIVIDUAL')}</option>
                <option value="COMPANY">{enumLabel('partyType', 'COMPANY')}</option>
                <option value="INDIVIDUAL">{enumLabel('partyType', 'INDIVIDUAL')}</option>
              </select>
            </div>
            <div>
              <label className="label">{t('assets.party.name')}</label>
              <input required className="input" value={partyForm.name} onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.party.idNo')}</label>
              <input required className="input" value={partyForm.unified_credit_code} onChange={(e) => setPartyForm({ ...partyForm, unified_credit_code: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('assets.party.contactName')}</label>
              <input required className="input" value={partyForm.contact_name} onChange={(e) => setPartyForm({ ...partyForm, contact_name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.party.phone')}</label>
              <input className="input" value={partyForm.contact_phone} onChange={(e) => setPartyForm({ ...partyForm, contact_phone: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('assets.party.email')}</label>
              <input className="input" value={partyForm.contact_email} onChange={(e) => setPartyForm({ ...partyForm, contact_email: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">{t('assets.party.address')}</label>
            <input className="input" value={partyForm.address} onChange={(e) => setPartyForm({ ...partyForm, address: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={partyForm.is_agent} onChange={(e) => setPartyForm({ ...partyForm, is_agent: e.target.checked })} />
            {t('assets.party.isAgent')}
          </label>
          {partyForm.is_agent && (
            <div>
              <label className="label">{t('assets.party.principal')}</label>
              <input required className="input" value={partyForm.principal_name} onChange={(e) => setPartyForm({ ...partyForm, principal_name: e.target.value })} />
            </div>
          )}
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            {t('assets.party.save')}
          </button>
        </form>

        <div className="card lg:col-span-2 p-5">
          <h2 className="font-semibold text-sm text-slate-900 mb-3">{t('assets.party.listTitle', { count: parties.length })}</h2>
          {parties.length === 0 ? (
            <div className="text-sm text-slate-400 py-8 text-center">{t('assets.party.empty')}</div>
          ) : (
            <div className="space-y-2.5">
              {parties.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-200 p-3 flex items-start justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {p.name}
                      {p.is_agent && (
                        <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                          {t('assets.party.agentBadge', { name: p.principal_name })}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 mt-1">
                      {t('assets.party.idLabel')}: {p.unified_credit_code} · {t('assets.party.contactLabel')}: {p.contact_name} ({p.contact_phone} / {p.contact_email})
                    </div>
                    {p.address && (
                      <div className="text-slate-400 mt-0.5">
                        {t('assets.party.addressLabel')}: {p.address}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={async () => {
                      await api.delete(`/api/parties/${p.id}`);
                      await loadAll();
                    }}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Games & ownership certificates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleAddGame} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Gamepad2 className="w-4 h-4 text-indigo-600" />
            {t('assets.game.formTitle')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.game.name')}</label>
              <input required className="input" value={gameForm.name} onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('assets.game.owner')}</label>
              <select className="input" value={gameForm.owner_party_id} onChange={(e) => setGameForm({ ...gameForm, owner_party_id: e.target.value })}>
                <option value="">{t('assets.game.ownerPlaceholder')}</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">{t('assets.game.whitelist')}</label>
            <input
              className="input"
              placeholder={t('assets.game.whitelistPlaceholder')}
              value={gameForm.authorized_channels}
              onChange={(e) => setGameForm({ ...gameForm, authorized_channels: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            {t('assets.game.save')}
          </button>
        </form>

        <form onSubmit={handleAddRight} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Award className="w-4 h-4 text-emerald-600" />
            {t('assets.right.formTitle')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.right.game')}</label>
              <select required className="input" value={rightForm.game_id} onChange={(e) => setRightForm({ ...rightForm, game_id: e.target.value })}>
                <option value="">{t('assets.right.gamePlaceholder')}</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('assets.right.type')}</label>
              <select className="input" value={rightForm.right_type} onChange={(e) => setRightForm({ ...rightForm, right_type: e.target.value })}>
                {RIGHT_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {enumLabel('right', k)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{t('assets.right.title')}</label>
              <input required className="input" placeholder={t('assets.right.titlePlaceholder')} value={rightForm.title} onChange={(e) => setRightForm({ ...rightForm, title: e.target.value })} />
            </div>
            <div>
              <label className="label">{t('assets.right.regNo')}</label>
              <input className="input" placeholder={t('assets.right.regNoPlaceholder')} value={rightForm.registration_no} onChange={(e) => setRightForm({ ...rightForm, registration_no: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">{t('assets.right.scope')}</label>
            <input className="input" placeholder={t('assets.right.scopePlaceholder')} value={rightForm.scope_note} onChange={(e) => setRightForm({ ...rightForm, scope_note: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            {t('assets.right.save')}
          </button>
        </form>
      </div>

      {/* Games & rights list */}
      <div className="space-y-4">
        {games.map((g) => (
          <div key={g.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">{g.name}</h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  {t('assets.game.whitelistLabel')}: {g.authorized_channels?.length ? g.authorized_channels.join(', ') : t('common.none')}
                </div>
              </div>
              <button
                onClick={async () => {
                  await api.delete(`/api/games/${g.id}`);
                  await loadAll();
                }}
                className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                {t('assets.game.delete')}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {g.rights?.length === 0 && <div className="text-xs text-slate-400">{t('assets.game.noRights')}</div>}
              {g.rights?.map((r: any) => (
                <div key={r.id} className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs">
                  <div className="font-medium text-indigo-700">{enumLabel('right', r.right_type)}</div>
                  <div className="font-semibold text-slate-900 mt-1">{r.title}</div>
                  <div className="text-slate-600 mt-0.5 font-mono">{r.registration_no || t('assets.game.noRegNo')}</div>
                  {r.scope_note && <div className="text-slate-500 mt-1">{r.scope_note}</div>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
