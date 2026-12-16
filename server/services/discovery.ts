/**
 * 浅层合规排查引擎与可扩展 Provider 插件接口
 *
 * 设计原则：
 * 1. 内置仅使用合法公开官方接口（Apple iTunes Search API、Steam Store Search API）与公开检索直达链接；
 *    绝不绕过登录、验证码或反爬限制。
 * 2. 预留标准 DiscoveryProvider 插件接口，供开发者自行扩展深层排查（如第三方商业买量情报 API、图像相似度服务等）。
 */

export interface DiscoveryLead {
  providerId: string;
  providerName: string;
  routeId: string;
  platformName: string;
  targetName: string;
  targetType: 'APP_PACKAGE' | 'STORE_PAGE' | 'WEB_LINK';
  rawUrl: string;
  platformIdentifier: string;
  publisherDisplayed: string;
  releaseDate: string;
  iconUrl: string;
  summary: string;
  matchedWhitelist: boolean;
  matchedWhitelistRule: string;
}

export interface DiscoveryScanContext {
  keyword: string;
  limit: number;
  fetchFn: typeof fetch;
}

export interface DiscoveryProvider {
  id: string;
  name: string;
  description: string;
  kind: 'PUBLIC_API' | 'CUSTOM_PLUGIN';
  defaultEnabled: boolean;
  scan(ctx: DiscoveryScanContext): Promise<Omit<DiscoveryLead, 'matchedWhitelist' | 'matchedWhitelistRule'>[]>;
}

export interface ChannelSearchShortcut {
  routeId: string;
  platformName: string;
  category: string;
  directSearchUrl: string;
  bingSiteSearchUrl: string;
  baiduSiteSearchUrl: string;
  note: string;
}

/**
 * 1. 内置浅层适配器：Apple App Store 中国区官方公开搜索 API
 */
export const appleAppStoreCnProvider: DiscoveryProvider = {
  id: 'apple_appstore_cn',
  name: 'Apple App Store（中国区官方公开 API）',
  description: '调用苹果官方公开 iTunes Search API（country=cn）按游戏名称/关键词浅层检索中国区 iOS 应用。',
  kind: 'PUBLIC_API',
  defaultEnabled: true,
  async scan({ keyword, limit, fetchFn }) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(keyword)}&country=cn&lang=zh_cn&entity=software&limit=${Math.min(limit, 25)}`;
    const res = await fetchFn(url, {
      headers: { 'User-Agent': 'CN-Game-IP-Takedown-Workbench/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Apple iTunes API HTTP ${res.status}`);
    }
    const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
    return (json.results || []).map((item) => ({
      providerId: 'apple_appstore_cn',
      providerName: 'Apple App Store（中国区官方 API）',
      routeId: 'rt-apple-appstore-cn',
      platformName: 'Apple App Store（中国区）',
      targetName: String(item.trackName || ''),
      targetType: 'APP_PACKAGE',
      rawUrl: String(item.trackViewUrl || ''),
      platformIdentifier: String(item.bundleId || item.trackId || ''),
      publisherDisplayed: String(item.sellerName || item.artistName || ''),
      releaseDate: String(item.releaseDate || '').slice(0, 10),
      iconUrl: String(item.artworkUrl100 || item.artworkUrl60 || ''),
      summary: String(item.description || '').slice(0, 120),
    }));
  },
};

/**
 * 2. 内置浅层适配器：Apple App Store 全球/美国区官方公开搜索 API
 */
export const appleAppStoreGlobalProvider: DiscoveryProvider = {
  id: 'apple_appstore_global',
  name: 'Apple App Store（全球/美区官方公开 API）',
  description: '调用苹果官方公开 iTunes Search API（country=us）按游戏名称/关键词浅层检索海外 iOS App Store 应用。',
  kind: 'PUBLIC_API',
  defaultEnabled: true,
  async scan({ keyword, limit, fetchFn }) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(keyword)}&country=us&lang=en_us&entity=software&limit=${Math.min(limit, 25)}`;
    const res = await fetchFn(url, {
      headers: { 'User-Agent': 'CN-Game-IP-Takedown-Workbench/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Apple iTunes Global API HTTP ${res.status}`);
    }
    const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
    return (json.results || []).map((item) => ({
      providerId: 'apple_appstore_global',
      providerName: 'Apple App Store（全球/美区官方 API）',
      routeId: 'rt-apple-appstore-global',
      platformName: 'Apple App Store（全球/海外区）',
      targetName: String(item.trackName || ''),
      targetType: 'APP_PACKAGE',
      rawUrl: String(item.trackViewUrl || ''),
      platformIdentifier: String(item.bundleId || item.trackId || ''),
      publisherDisplayed: String(item.sellerName || item.artistName || ''),
      releaseDate: String(item.releaseDate || '').slice(0, 10),
      iconUrl: String(item.artworkUrl100 || item.artworkUrl60 || ''),
      summary: String(item.description || '').slice(0, 120),
    }));
  },
};

/**
 * 2. 内置浅层适配器：Steam 商店官方公开检索接口（用于核对正版首发或发现 PC 端同名搬运）
 */
export const steamStoreProvider: DiscoveryProvider = {
  id: 'steam_store',
  name: 'Steam / 蒸汽商店（官方公开检索）',
  description: '调用 Steam 商店公开检索接口按关键词排查 PC 端同名或近似名游戏。',
  kind: 'PUBLIC_API',
  defaultEnabled: true,
  async scan({ keyword, limit, fetchFn }) {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(keyword)}&l=schinese&cc=CN`;
    const res = await fetchFn(url, {
      headers: { 'User-Agent': 'CN-Game-IP-Takedown-Workbench/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Steam Store API HTTP ${res.status}`);
    }
    const json = (await res.json()) as { items?: Array<Record<string, unknown>> };
    return (json.items || []).slice(0, limit).map((item) => ({
      providerId: 'steam_store',
      providerName: 'Steam / 蒸汽商店',
      routeId: 'rt-steam-china',
      platformName: 'Steam / 蒸汽平台',
      targetName: String(item.name || ''),
      targetType: 'STORE_PAGE',
      rawUrl: `https://store.steampowered.com/app/${String(item.id || '')}`,
      platformIdentifier: `steam_app_${String(item.id || '')}`,
      publisherDisplayed: '',
      releaseDate: '',
      iconUrl: String(item.tiny_image || ''),
      summary: 'Steam 商店公开搜索结果（如需区分国区蒸汽平台与国际区，请人工核对链接）',
    }));
  },
};

/**
 * 可扩展 Provider 注册表 —— 开发者可注册自定义深层排查插件
 */
export class DiscoveryRegistry {
  private readonly providers = new Map<string, DiscoveryProvider>();

  constructor() {
    this.register(appleAppStoreCnProvider);
    this.register(appleAppStoreGlobalProvider);
    this.register(steamStoreProvider);
  }

  public register(provider: DiscoveryProvider): void {
    this.providers.set(provider.id, provider);
  }

  public list(): DiscoveryProvider[] {
    return [...this.providers.values()];
  }

  public get(id: string): DiscoveryProvider | undefined {
    return this.providers.get(id);
  }
}

export function applyWhitelistFlag(
  rawLeads: Array<Omit<DiscoveryLead, 'matchedWhitelist' | 'matchedWhitelistRule'>>,
  authorizedChannels: string[]
): DiscoveryLead[] {
  const cleanAuth = authorizedChannels.map((s) => s.trim()).filter(Boolean);
  return rawLeads.map((lead) => {
    const pub = lead.publisherDisplayed.toLowerCase();
    const matched = pub
      ? cleanAuth.find((ac) => {
          const low = ac.toLowerCase();
          return pub.includes(low) || low.includes(pub);
        })
      : undefined;
    return {
      ...lead,
      matchedWhitelist: Boolean(matched),
      matchedWhitelistRule: matched || '',
    };
  });
}

/**
 * 为无公开搜索 API 的中国境内主流渠道生成合规「一键公开排查直达链接」
 */
export function buildChannelSearchMatrix(keyword: string): ChannelSearchShortcut[] {
  const q = encodeURIComponent(keyword.trim());
  const defs: Array<{ routeId: string; platformName: string; category: string; direct: string; domain: string; note: string }> = [
    {
      routeId: 'rt-google-play-copyright-dmca',
      platformName: 'Google Play（GP 全球应用商店）',
      category: 'Google Play（GP）',
      direct: `https://play.google.com/store/search?q=${q}&c=apps`,
      domain: 'play.google.com',
      note: 'Google Play 公开检索，发现疑似应用后复制 play.google.com/store/apps/details?id=com.xxx 链接，支持自动识别包名',
    },
    {
      routeId: 'rt-apple-appstore-global',
      platformName: 'Apple App Store（iOS 全球与多区网页查）',
      category: 'Apple App Store（iOS）',
      direct: `https://www.apple.com/us/search/${q}?src=serp`,
      domain: 'apps.apple.com',
      note: '除上方官方 iTunes API 自动排查中国区/美区外，亦可通过站内检索核查日/韩/欧等多区 App Store 链接（含 /id 数字编号）',
    },
    {
      routeId: 'rt-taptap-game',
      platformName: 'TapTap 游戏',
      category: '综合安卓与游戏社区',
      direct: `https://www.taptap.cn/search/${q}`,
      domain: 'taptap.cn',
      note: '公开网页直搜，发现疑似页面后复制 taptap.cn/app/xxx 链接即可归集',
    },
    {
      routeId: 'rt-xiaomi-game',
      platformName: '小米应用商店 / 小米游戏',
      category: '手机厂商商店',
      direct: `https://app.mi.com/search?keywords=${q}`,
      domain: 'app.mi.com',
      note: '小米商店公开网页检索，注意记录 URL 中的包名 id=com.xxx',
    },
    {
      routeId: 'rt-tencent-myapp',
      platformName: '腾讯应用宝',
      category: '综合安卓与游戏社区',
      direct: `https://sj.qq.com/search?q=${q}`,
      domain: 'sj.qq.com',
      note: '应用宝网页检索，注意区分游戏包体与微信小游戏',
    },
    {
      routeId: 'rt-9game',
      platformName: '九游（阿里游戏）',
      category: '综合安卓与游戏社区',
      direct: `https://www.9game.cn/search/?keyword=${q}`,
      domain: '9game.cn',
      note: '九游官网检索，记录详情页 URL 与包名',
    },
    {
      routeId: 'rt-4399-mobile',
      platformName: '4399 手机游戏网',
      category: '综合安卓与游戏社区',
      direct: `https://so2.4399.com/search/search.php?k=${q}`,
      domain: '4399.cn',
      note: '排查 4399 手游与游戏盒页面，H5 另行核对',
    },
    {
      routeId: 'rt-3839',
      platformName: '好游快爆',
      category: '综合安卓与游戏社区',
      direct: `https://www.3839.com/so.html?key=${q}`,
      domain: '3839.com',
      note: '好游快爆官网检索，记录游戏 ID 与详情页',
    },
    {
      routeId: 'rt-7723',
      platformName: '7723 游戏盒',
      category: '聚合商店/游戏盒',
      direct: `https://www.7723.com/search/${q}/`,
      domain: '7723.com',
      note: '高发破解/搬运聚合盒，重点核查是否托管修改版包体',
    },
    {
      routeId: 'rt-bilibili-game',
      platformName: '哔哩哔哩游戏中心',
      category: '综合安卓与游戏社区',
      direct: `https://www.biligame.com/search/?keyword=${q}`,
      domain: 'biligame.com',
      note: '游戏中心与 B 站视频素材搬运（search.bilibili.com）分开排查',
    },
    {
      routeId: 'rt-huawei-appgallery-game',
      platformName: '华为应用市场（AppGallery）',
      category: '手机厂商商店',
      direct: `https://appgallery.huawei.com/search/${q}`,
      domain: 'appgallery.huawei.com',
      note: '记录详情页链接与 C 开头 AppID，建议同时在华为手机端复核',
    },
    {
      routeId: 'rt-oppo-store',
      platformName: 'OPPO / vivo / 荣耀商店（搜索引擎站内查）',
      category: '手机厂商商店',
      direct: `https://cn.bing.com/search?q=${encodeURIComponent(`${keyword} (site:oppomobile.com OR site:vivo.com.cn OR site:honor.com)`)}`,
      domain: 'oppomobile.com',
      note: 'OV/荣耀多以手机端内置商店为主，网页端仅作浅层线索参考，完整核验需真机商店搜索',
    },
    {
      routeId: 'rt-wechat-minigame',
      platformName: '微信小游戏 / 抖音小游戏（需手机端内排查）',
      category: '小游戏宿主',
      direct: `https://cn.bing.com/search?q=${encodeURIComponent(`${keyword} (微信小游戏 OR 抖音小游戏)`)}`,
      domain: 'qq.com',
      note: '小游戏无公开 Web 商店，须在微信/抖音 App 内搜索并记录 AppID（wx/tt 开头）与进入路径截图',
    },
    {
      routeId: 'rt-baidu-pan',
      platformName: '百度网盘 / 第三方破解下载站',
      category: '电商/网盘/搜索节点',
      direct: `https://cn.bing.com/search?q=${encodeURIComponent(`"${keyword}" (破解版 OR 免费下载 OR pan.baidu.com)`)}`,
      domain: 'pan.baidu.com',
      note: '排查私服、破解包体与网盘分享链接',
    },
  ];

  return defs.map((d) => ({
    routeId: d.routeId,
    platformName: d.platformName,
    category: d.category,
    directSearchUrl: d.direct,
    bingSiteSearchUrl: `https://cn.bing.com/search?q=${encodeURIComponent(`site:${d.domain} ${keyword}`)}`,
    baiduSiteSearchUrl: `https://www.baidu.com/s?wd=${encodeURIComponent(`site:${d.domain} ${keyword}`)}`,
    note: d.note,
  }));
}

/**
 * 根据用户粘贴的侵权页面 URL，自动推断所属平台业务线 route_id 与包名/AppID 标识符
 */
export function inferRouteFromUrl(rawUrl: string): {
  routeId: string;
  platformHint: string;
  extractedIdentifier: string;
} {
  const url = rawUrl.trim();
  const low = url.toLowerCase();

  const matchId = (re: RegExp) => url.match(re)?.[1] || '';

  if (low.includes('app.mi.com') || low.includes('game.xiaomi.com')) {
    return { routeId: 'rt-xiaomi-game', platformHint: '小米游戏 / 小米应用商店', extractedIdentifier: matchId(/[?&]id=([a-zA-Z0-9._-]+)/) };
  }
  if (low.includes('appgallery.huawei.com') || low.includes('huawei.com')) {
    return { routeId: 'rt-huawei-appgallery-game', platformHint: '华为应用市场', extractedIdentifier: matchId(/\/app\/(C\d+)/i) };
  }
  if (low.includes('heytap.com') || low.includes('oppomobile.com') || low.includes('oppo.com')) {
    return { routeId: 'rt-oppo-store', platformHint: 'OPPO / 欢太商店', extractedIdentifier: matchId(/[?&](?:pkg|id)=([a-zA-Z0-9._-]+)/) };
  }
  if (low.includes('vivo.com')) {
    return { routeId: 'rt-vivo-store', platformHint: 'vivo 应用商店', extractedIdentifier: matchId(/[?&](?:pkg|id)=([a-zA-Z0-9._-]+)/) };
  }
  if (low.includes('honor.com')) {
    return { routeId: 'rt-honor-appmarket', platformHint: '荣耀应用市场', extractedIdentifier: matchId(/\/app\/([a-zA-Z0-9._-]+)/) };
  }
  if (low.includes('taptap.cn') || low.includes('taptap.io')) {
    return { routeId: 'rt-taptap-game', platformHint: 'TapTap 游戏', extractedIdentifier: matchId(/\/app\/(\d+)/) };
  }
  if (low.includes('9game.cn')) {
    return { routeId: 'rt-9game', platformHint: '九游（阿里游戏）', extractedIdentifier: matchId(/9game\.cn\/([a-zA-Z0-9_-]+)/) };
  }
  if (low.includes('3839.com')) {
    return { routeId: 'rt-3839', platformHint: '好游快爆', extractedIdentifier: matchId(/\/a\/(\d+)\.htm/i) };
  }
  if (low.includes('4399.cn') || low.includes('4399.com')) {
    return { routeId: 'rt-4399-mobile', platformHint: '4399 手机游戏网', extractedIdentifier: matchId(/app-(\d+)/i) };
  }
  if (low.includes('7723.com')) {
    return { routeId: 'rt-7723', platformHint: '7723 游戏盒', extractedIdentifier: matchId(/\/(\d+)\.htm/i) };
  }
  if (low.includes('sj.qq.com') || low.includes('myapp.com')) {
    return { routeId: 'rt-tencent-myapp', platformHint: '腾讯应用宝', extractedIdentifier: matchId(/[?&](?:apkName|id)=([a-zA-Z0-9._-]+)/) || matchId(/\/appdetail\/([a-zA-Z0-9._-]+)/) };
  }
  if (low.includes('biligame.com')) {
    return { routeId: 'rt-bilibili-game', platformHint: '哔哩哔哩游戏中心', extractedIdentifier: matchId(/id=(\d+)/) };
  }
  if (low.includes('bilibili.com/video')) {
    return { routeId: 'rt-bilibili-community', platformHint: 'B站社区视频', extractedIdentifier: matchId(/\/video\/(BV[a-zA-Z0-9]+)/i) };
  }
  if (low.includes('play.google.com')) {
    return {
      routeId: 'rt-google-play-copyright-dmca',
      platformHint: 'Google Play（GP 版权/DMCA，商标争议可切换至 rt-google-play-trademark）',
      extractedIdentifier: matchId(/[?&]id=([a-zA-Z0-9._-]+)/),
    };
  }
  if (low.includes('apps.apple.com') || low.includes('itunes.apple.com')) {
    const isCnStore = /apple\.com\/cn\//i.test(url);
    return {
      routeId: isCnStore ? 'rt-apple-appstore-cn' : 'rt-apple-appstore-global',
      platformHint: isCnStore
        ? 'Apple App Store（iOS 中国区）'
        : 'Apple App Store（iOS 全球/海外区，名称争议可切换至 rt-apple-appstore-name-dispute）',
      extractedIdentifier: matchId(/\/id(\d+)/i),
    };
  }
  if (low.includes('steampowered.com') || low.includes('steamchina.com')) {
    return { routeId: 'rt-steam-china', platformHint: '蒸汽平台 / Steam', extractedIdentifier: matchId(/\/app\/(\d+)/) };
  }
  if (low.includes('pan.baidu.com')) {
    return { routeId: 'rt-baidu-pan', platformHint: '百度网盘', extractedIdentifier: matchId(/\/s\/([a-zA-Z0-9_-]+)/) };
  }
  if (low.includes('douyin.com') || low.includes('bytedance.com')) {
    return { routeId: 'rt-douyin-minigame-ip', platformHint: '抖音小游戏 / 字节系', extractedIdentifier: matchId(/(tt[a-z0-9]{12,})/i) };
  }
  if (low.includes('xiaohongshu.com')) {
    return { routeId: 'rt-xiaohongshu', platformHint: '小红书', extractedIdentifier: matchId(/\/explore\/([a-zA-Z0-9]+)/) };
  }
  if (low.includes('weibo.com')) {
    return { routeId: 'rt-weibo', platformHint: '微博', extractedIdentifier: '' };
  }
  if (low.includes('douyu.com')) {
    return { routeId: 'rt-douyu', platformHint: '斗鱼直播', extractedIdentifier: matchId(/douyu\.com\/(\d+)/) };
  }

  return { routeId: 'rt-xiaomi-game', platformHint: '未自动匹配域名（请手动选择业务线）', extractedIdentifier: '' };
}
