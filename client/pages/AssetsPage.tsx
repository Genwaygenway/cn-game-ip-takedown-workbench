import React, { useEffect, useState } from 'react';
import { Award, Building2, Gamepad2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { RIGHT_TYPE_LABELS, type RightType } from '../../shared/types';
import { api } from '../api';

export function AssetsPage() {
  const [parties, setParties] = useState<any[]>([]);
  const [games, setGames] = useState<any[]>([]);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [partyForm, setPartyForm] = useState({
    name: '',
    party_type: 'COMPANY',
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
    right_type: 'SOFTWARE_COPYRIGHT',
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
      party_type: 'COMPANY',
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

  // 一键创建演示档案（便于首次体验完整流程，不混入真实个人身份证件）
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

  // 一键创建海外独立游戏示例档案（无国内软著/无版号，依据《伯尔尼公约》维权）
  const createOverseasDemoRecords = async () => {
    setSeedingDemo(true);
    try {
      const party = await api.post('/api/parties', {
        name: 'Aurora Pixel Studio LLC（海外独立游戏工作室示例）',
        party_type: 'OVERSEAS_COMPANY',
        unified_credit_code: 'DE-REG-8841209（海外公司注册号）',
        contact_name: 'Alex Chen',
        contact_phone: '+1-415-555-0199',
        contact_email: 'legal@aurorapixel.example.com',
        address: '100 Market St, San Francisco, CA, USA',
        is_agent: false,
        principal_name: '',
      });
      const game = await api.post('/api/games', {
        name: 'Neon Hollow（霓虹空洞）',
        owner_party_id: party.id,
        official_website: 'https://store.steampowered.com/app/9999990',
        authorized_channels: ['Aurora Pixel Studio LLC'],
        notes: '海外首发独立游戏（无中国国内软著/版号），依据《伯尔尼公约》与首发后台截图维权',
      });
      await api.post('/api/rights', {
        game_id: game.id,
        right_type: 'OVERSEAS_FIRST_PUBLICATION',
        title: 'Steam 全球首发记录 & 开发者后台权属证明（《Neon Hollow》）',
        registration_no: 'Steam AppID 9999990｜首发日期 2024-08-15',
        owner_name: 'Aurora Pixel Studio LLC',
        scope_note: '依据《伯尔尼公约》自动保护原则，无需中国国内软著/版号；随附 Steamworks 后台截图与 Git 源码首次提交时间线',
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
          <h1 className="text-xl font-bold text-slate-900">权利主体、游戏档案与权属证书</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            支持国内游戏（软著/美术/商标/版号）与<strong>海外首发无国内软著/版号游戏（伯尔尼公约自动保护）</strong>，并配置自家授权渠道白名单防误伤
          </p>
        </div>
        {parties.length === 0 && games.length === 0 && (
          <div className="flex flex-wrap gap-2">
            <button onClick={createDemoRecords} disabled={seedingDemo} className="btn-secondary text-xs">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              {seedingDemo ? '生成中...' : '一键填充国内游戏示例'}
            </button>
            <button onClick={createOverseasDemoRecords} disabled={seedingDemo} className="btn-secondary text-xs">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              {seedingDemo ? '生成中...' : '一键填充海外游戏示例（无软著版号）'}
            </button>
          </div>
        )}
      </div>

      {/* 主体管理 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={handleAddParty} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Building2 className="w-4 h-4 text-indigo-600" />
            新增权利人 / 投诉主体
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">主体类型</label>
              <select className="input" value={partyForm.party_type} onChange={(e) => setPartyForm({ ...partyForm, party_type: e.target.value })}>
                <option value="COMPANY">中国境内企业</option>
                <option value="INDIVIDUAL">中国境内个人</option>
                <option value="OVERSEAS_COMPANY">海外公司/工作室</option>
                <option value="OVERSEAS_INDIVIDUAL">海外个人开发者</option>
              </select>
            </div>
            <div>
              <label className="label">法定名称 / 姓名 *</label>
              <input required className="input" value={partyForm.name} onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">信用代码/海外注册号/护照号 *</label>
              <input required className="input" value={partyForm.unified_credit_code} onChange={(e) => setPartyForm({ ...partyForm, unified_credit_code: e.target.value })} />
            </div>
            <div>
              <label className="label">经办联系人 *</label>
              <input required className="input" value={partyForm.contact_name} onChange={(e) => setPartyForm({ ...partyForm, contact_name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">联系电话</label>
              <input className="input" value={partyForm.contact_phone} onChange={(e) => setPartyForm({ ...partyForm, contact_phone: e.target.value })} />
            </div>
            <div>
              <label className="label">联系邮箱</label>
              <input className="input" value={partyForm.contact_email} onChange={(e) => setPartyForm({ ...partyForm, contact_email: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">送达地址</label>
            <input className="input" value={partyForm.address} onChange={(e) => setPartyForm({ ...partyForm, address: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={partyForm.is_agent} onChange={(e) => setPartyForm({ ...partyForm, is_agent: e.target.checked })} />
            作为代理人代权利人发起投诉
          </label>
          {partyForm.is_agent && (
            <div>
              <label className="label">原始委托权利人名称 *</label>
              <input required className="input" value={partyForm.principal_name} onChange={(e) => setPartyForm({ ...partyForm, principal_name: e.target.value })} />
            </div>
          )}
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            保存主体
          </button>
        </form>

        <div className="card lg:col-span-2 p-5">
          <h2 className="font-semibold text-sm text-slate-900 mb-3">已登记维权主体（{parties.length}）</h2>
          {parties.length === 0 ? (
            <div className="text-sm text-slate-400 py-8 text-center">暂无主体档案</div>
          ) : (
            <div className="space-y-2.5">
              {parties.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-200 p-3 flex items-start justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {p.name}
                      {p.is_agent && (
                        <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                          代理：{p.principal_name}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 mt-1">
                      证件号：{p.unified_credit_code} · 联系人：{p.contact_name}（{p.contact_phone} / {p.contact_email}）
                    </div>
                    {p.address && <div className="text-slate-400 mt-0.5">地址：{p.address}</div>}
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

      {/* 游戏与权属证书 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleAddGame} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Gamepad2 className="w-4 h-4 text-indigo-600" />
            新增正版游戏档案（含授权渠道防误伤白名单）
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">正版游戏名称 *</label>
              <input required className="input" value={gameForm.name} onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })} />
            </div>
            <div>
              <label className="label">所属权利主体</label>
              <select className="input" value={gameForm.owner_party_id} onChange={(e) => setGameForm({ ...gameForm, owner_party_id: e.target.value })}>
                <option value="">（可选）选择权利主体</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">自家已授权渠道/发行商白名单（逗号分隔，命中时自动阻断误伤！）</label>
            <input
              className="input"
              placeholder="例如：星辰官方, 某合作联运公司"
              value={gameForm.authorized_channels}
              onChange={(e) => setGameForm({ ...gameForm, authorized_channels: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            保存游戏档案
          </button>
        </form>

        <form onSubmit={handleAddRight} className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
            <Award className="w-4 h-4 text-emerald-600" />
            登记具体权属证书（软著/美术/商标/版号分项登记）
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">关联游戏 *</label>
              <select required className="input" value={rightForm.game_id} onChange={(e) => setRightForm({ ...rightForm, game_id: e.target.value })}>
                <option value="">请选择游戏</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">权利类型 *</label>
              <select className="input" value={rightForm.right_type} onChange={(e) => setRightForm({ ...rightForm, right_type: e.target.value })}>
                {Object.entries(RIGHT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">作品/证书名称 *</label>
              <input required className="input" placeholder="如：XX游戏客户端软件V1.0" value={rightForm.title} onChange={(e) => setRightForm({ ...rightForm, title: e.target.value })} />
            </div>
            <div>
              <label className="label">登记号/注册号/版号</label>
              <input className="input" placeholder="如：软著登字第XXXX号" value={rightForm.registration_no} onChange={(e) => setRightForm({ ...rightForm, registration_no: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">证明范围说明（明确该证能证明哪项权利）</label>
            <input className="input" placeholder="例如：仅证明软件代码与安装包权属，美术另附作品登记证" value={rightForm.scope_note} onChange={(e) => setRightForm({ ...rightForm, scope_note: e.target.value })} />
          </div>
          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            添加权属证书
          </button>
        </form>
      </div>

      {/* 游戏及关联证书列表 */}
      <div className="space-y-4">
        {games.map((g) => (
          <div key={g.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">《{g.name}》</h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  已授权防误伤白名单：{g.authorized_channels?.length ? g.authorized_channels.join('、') : '未配置'}
                </div>
              </div>
              <button
                onClick={async () => {
                  await api.delete(`/api/games/${g.id}`);
                  await loadAll();
                }}
                className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                删除游戏
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {g.rights?.length === 0 && <div className="text-xs text-slate-400">尚未登记权属证书</div>}
              {g.rights?.map((r: any) => (
                <div key={r.id} className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs">
                  <div className="font-medium text-indigo-700">{RIGHT_TYPE_LABELS[r.right_type as RightType] || r.right_type}</div>
                  <div className="font-semibold text-slate-900 mt-1">{r.title}</div>
                  <div className="text-slate-600 mt-0.5 font-mono">{r.registration_no || '无证号'}</div>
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
