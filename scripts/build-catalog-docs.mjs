import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(rootDir, 'catalog', 'cn-game-platforms.json');
const docsDir = path.join(rootDir, 'docs');
const catalogMdPath = path.join(docsDir, 'CATALOG.md');
const pagesHtmlPath = path.join(docsDir, 'index.html');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const groupsById = new Map(catalog.groups.map((g) => [g.id, g]));

const CATEGORY_META = {
  OEM_STORE: { en: 'Phone OEM Stores', zh: '手机厂商商店与游戏中心' },
  ANDROID_COMMUNITY: { en: 'Android Stores & Communities', zh: '综合安卓渠道与游戏社区' },
  MINIGAME_HOST: { en: 'Mini-Game & Quick-App Hosts', zh: '小游戏 / 快游戏宿主' },
  CONTENT_SOCIAL: { en: 'Content, Video & Social', zh: '内容 / 直播 / 社交平台' },
  EMULATOR: { en: 'Android Emulators', zh: '安卓模拟器' },
  AGGREGATOR_BOX: { en: 'Game Boxes & Aggregators', zh: '聚合游戏盒与折扣联运' },
  AD_NETWORK: { en: 'Ad Networks', zh: '广告买量平台' },
  CLOUD_GAMING: { en: 'Cloud Gaming', zh: '云游戏平台' },
  ECOMMERCE_CLOUDDISK: { en: 'E-Commerce & Cloud Drives', zh: '电商 / 网盘节点' },
  PC_STORE: { en: 'PC Stores', zh: 'PC 游戏平台' },
  IOS_STORE: { en: 'Apple App Store (iOS Global & CN)', zh: 'Apple App Store（iOS 全球与中国区）' },
  GOOGLE_PLAY: { en: 'Google Play Store (GP)', zh: 'Google Play（GP 全球商店）' },
  HISTORICAL: { en: 'Historical / Legacy Channels', zh: '历史归档渠道' },
};

const VERIFICATION_META = {
  VERIFIED_OFFICIAL: { en: 'Verified Official', zh: '官方已核验' },
  OFFICIAL_GENERAL_REVIEW_NEEDED: { en: 'Official General (Review Needed)', zh: '官方通用入口（需复核）' },
  PENDING_VERIFICATION: { en: 'Pending Verification', zh: '待核验' },
  CONFLICT_REVIEW: { en: 'Conflict Review', zh: '规则冲突待复核' },
};

const STRATEGY_META = {
  EMAIL_ONLY: { en: 'Direct Email', zh: '邮箱直发' },
  EMAIL_WITH_CC: { en: 'Email + Required CC', zh: '邮箱直发（必抄送）' },
  EMAIL_ALTERNATIVE: { en: 'Alternative Email (Pick One)', zh: '二选一邮箱（勿群发）' },
  DUAL_CHANNEL: { en: 'Portal + Email', zh: '工单 + 邮箱双通道' },
  PORTAL_ONLY: { en: 'Online Portal Only', zh: '仅在线工单' },
  PORTAL_PRIMARY_EMAIL_CONDITIONAL: { en: 'Portal Primary + Conditional Email', zh: '在线优先 + 条件备用邮箱' },
  UNAVAILABLE_PENDING: { en: 'Pending / Blocked', zh: '暂不可直发（待核验）' },
};

function escapeMd(val) {
  return String(val ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\n', ' ')
    .trim();
}

// 1. Generate docs/CATALOG.md
const totalRoutes = catalog.routes.length;
const totalGroups = catalog.groups.length;
const verifiedCount = catalog.routes.filter((r) => r.verification_status === 'VERIFIED_OFFICIAL').length;
const directEmailCount = catalog.routes.filter((r) => r.can_direct_email).length;

const mdLines = [
  '# China Game IP Takedown Platform Directory',
  '',
  `> **Catalog Version**: \`${catalog.catalogVersion}\` · **Updated**: \`${catalog.updatedAt}\` · **${totalGroups} platform groups / ${totalRoutes} service routes** (${verifiedCount} officially verified, ${directEmailCount} direct-email eligible)`,
  '>',
  '> **Interactive Browser Explorer**: [Open live searchable directory](https://genwaygenway.github.io/cn-game-ip-takedown-workbench/) · **Main Repo**: [CN Game IP Takedown Workbench](../README.md)',
  '>',
  '> **Disclaimer**: Platform names are listed strictly to document copyright complaint routing compatibility. Listing a platform implies no partnership, endorsement, wrongdoing, or verified email access. This directory is workflow reference data—not legal advice and no guarantee of removal.',
  '',
  '## Quick Jump by Category',
  '',
];

const byCategory = new Map();
for (const route of catalog.routes) {
  if (!byCategory.has(route.category)) byCategory.set(route.category, []);
  byCategory.get(route.category).push(route);
}

for (const [catKey, routes] of byCategory.entries()) {
  const meta = CATEGORY_META[catKey] ?? { en: catKey, zh: catKey };
  const anchor = `${meta.en} ${meta.zh}`
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  mdLines.push(`- [${meta.en} / ${meta.zh}](#${anchor}) (${routes.length})`);
}

mdLines.push('');

for (const [catKey, routes] of byCategory.entries()) {
  const meta = CATEGORY_META[catKey] ?? { en: catKey, zh: catKey };
  mdLines.push(`## ${meta.en} / ${meta.zh}`);
  mdLines.push('');
  mdLines.push('| Route ID | Service / Business Line | Strategy | Verification | Email / Portal | Source |');
  mdLines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');

  for (const r of routes) {
    const strat = STRATEGY_META[r.strategy]?.en ?? r.strategy;
    const ver = VERIFICATION_META[r.verification_status]?.en ?? r.verification_status;
    const contactParts = [];
    if (r.primary_email) contactParts.push(`\`${r.primary_email}\``);
    if (r.cc_emails?.length) contactParts.push(`CC: ${r.cc_emails.map((e) => `\`${e}\``).join(', ')}`);
    if (r.conditional_email) contactParts.push(`Cond: \`${r.conditional_email}\``);
    if (r.portal_url) contactParts.push(`[Portal](${r.portal_url})`);
    const contact = contactParts.length ? contactParts.join('<br>') : '—';
    const source = r.official_source_url ? `[Official Ref](${r.official_source_url})` : '—';
    mdLines.push(
      `| \`${escapeMd(r.id)}\` | **${escapeMd(r.service_name)}** | ${escapeMd(strat)} | ${escapeMd(ver)} | ${contact} | ${source} |`,
    );
  }
  mdLines.push('');
}

mdLines.push('---');
mdLines.push('');
mdLines.push(
  'Spot an outdated email or changed portal? [Submit a Channel Update Issue](https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/issues/new?template=catalog-update.yml) or open a PR editing `catalog/cn-game-platforms.json` with an official reference URL.',
);
mdLines.push('');

fs.writeFileSync(catalogMdPath, mdLines.join('\n'), 'utf8');

// 2. Generate docs/index.html (Static zero-dependency GitHub Pages Explorer)
const enrichedRoutes = catalog.routes.map((r) => {
  const g = groupsById.get(r.group_id);
  return {
    ...r,
    group_name: g?.name ?? r.group_id,
    group_aliases: g?.aliases ?? [],
    operator_name: g?.operator_name ?? '',
    group_notes: g?.notes ?? '',
  };
});

const payload = {
  catalogVersion: catalog.catalogVersion,
  updatedAt: catalog.updatedAt,
  totalGroups,
  totalRoutes,
  verifiedCount,
  directEmailCount,
  categories: CATEGORY_META,
  verifications: VERIFICATION_META,
  strategies: STRATEGY_META,
  routes: enrichedRoutes,
};

const safeJson = JSON.stringify(payload).replaceAll('</script>', '<\\/script>');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>China Game IP Takedown Directory — CN Game IP Takedown Workbench</title>
  <meta name="description" content="Searchable directory of ${totalRoutes} mainland China game copyright complaint routes across ${totalGroups} platform groups. Open-source (Apache-2.0) local-first workbench." />
  <style>
    :root {
      --bg: #0b1020;
      --surface: #121931;
      --surface-2: #182242;
      --border: #26335c;
      --text: #eef2ff;
      --muted: #9aa7c7;
      --accent: #6366f1;
      --accent-soft: rgba(99, 102, 241, 0.16);
      --ok: #10b981;
      --ok-soft: rgba(16, 185, 129, 0.16);
      --warn: #f59e0b;
      --warn-soft: rgba(245, 158, 11, 0.16);
      --danger: #f43f5e;
      --danger-soft: rgba(244, 63, 94, 0.16);
      --radius: 12px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Noto Sans SC", sans-serif;
      background: radial-gradient(circle at top right, #172042 0%, var(--bg) 52%);
      color: var(--text);
      line-height: 1.55;
      min-height: 100vh;
    }
    a { color: #93c5fd; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1180px; margin: 0 auto; padding: 24px 18px 64px; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; flex-wrap: wrap; margin-bottom: 24px;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }
    .brand-badge {
      background: var(--accent-soft); color: #c7d2fe; border: 1px solid rgba(99,102,241,.4);
      padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600;
    }
    .top-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 8px 14px; border-radius: 9px; font-size: 13px; font-weight: 600;
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      cursor: pointer; transition: border-color .15s, background .15s;
    }
    .btn:hover { border-color: #4f5e95; background: var(--surface-2); text-decoration: none; }
    .btn-primary {
      background: var(--accent); border-color: var(--accent); color: #fff;
    }
    .btn-primary:hover { background: #4f46e5; border-color: #4f46e5; }
    .hero {
      background: linear-gradient(135deg, rgba(24,34,66,.92), rgba(18,25,49,.92));
      border: 1px solid var(--border); border-radius: 16px;
      padding: 26px 24px; margin-bottom: 18px;
    }
    .hero h1 { margin: 0 0 10px; font-size: clamp(22px, 3.2vw, 31px); line-height: 1.2; }
    .hero p { margin: 0 0 16px; color: var(--muted); max-width: 820px; font-size: 15px; }
    .stats {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px; margin: 18px 0 16px;
    }
    .stat {
      background: rgba(11, 16, 32, 0.55); border: 1px solid var(--border);
      border-radius: 10px; padding: 12px 14px;
    }
    .stat strong { display: block; font-size: 22px; color: #fff; }
    .stat span { font-size: 12px; color: var(--muted); }
    .disclaimer {
      font-size: 12.5px; color: #cbd5e1;
      background: rgba(245, 158, 11, 0.09); border: 1px solid rgba(245, 158, 11, 0.3);
      border-radius: 10px; padding: 10px 14px;
    }
    .controls {
      display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 10px;
      margin: 18px 0 14px;
    }
    @media (max-width: 860px) { .controls { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 540px) { .controls { grid-template-columns: 1fr; } }
    input[type="search"], select {
      width: 100%; padding: 10px 12px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      font-size: 14px; outline: none;
    }
    input[type="search"]:focus, select:focus { border-color: var(--accent); }
    .meta-row {
      display: flex; justify-content: space-between; align-items: center;
      flex-wrap: wrap; gap: 8px; margin-bottom: 12px; font-size: 13px; color: var(--muted);
    }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 14px;
    }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius); padding: 16px; display: flex; flex-direction: column; gap: 10px;
    }
    .card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .card h3 { margin: 0; font-size: 15.5px; line-height: 1.35; }
    .route-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--muted); }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; }
    .pill {
      display: inline-flex; align-items: center; font-size: 11.5px; font-weight: 600;
      padding: 2px 8px; border-radius: 999px; border: 1px solid transparent;
    }
    .pill-ok { background: var(--ok-soft); color: #6ee7b7; border-color: rgba(16,185,129,.35); }
    .pill-warn { background: var(--warn-soft); color: #fcd34d; border-color: rgba(245,158,11,.35); }
    .pill-danger { background: var(--danger-soft); color: #fda4af; border-color: rgba(244,63,94,.35); }
    .pill-info { background: var(--accent-soft); color: #c7d2fe; border-color: rgba(99,102,241,.35); }
    .contact-box {
      background: rgba(11, 16, 32, 0.55); border: 1px solid var(--border);
      border-radius: 9px; padding: 10px 12px; font-size: 13px; display: flex; flex-direction: column; gap: 6px;
    }
    .contact-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; word-break: break-all; }
    .copy-btn {
      font-size: 11.5px; padding: 3px 8px; border-radius: 6px;
      border: 1px solid var(--border); background: var(--surface-2); color: var(--text); cursor: pointer;
    }
    .copy-btn:hover { border-color: var(--accent); }
    .scope { font-size: 13px; color: #cbd5e1; margin: 0; }
    details {
      border-top: 1px solid rgba(38, 51, 92, 0.7); padding-top: 8px; font-size: 12.5px; color: var(--muted);
    }
    details summary { cursor: pointer; color: #c7d2fe; font-weight: 600; }
    .guide-text { white-space: pre-line; margin: 8px 0; color: #dbe4ff; }
    .req-list { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .req-tag {
      background: rgba(148,163,184,.12); border: 1px solid rgba(148,163,184,.25);
      border-radius: 6px; padding: 2px 7px; font-size: 11.5px; color: #cbd5e1;
    }
    .empty {
      grid-column: 1 / -1; text-align: center; padding: 48px 16px;
      background: var(--surface); border: 1px dashed var(--border); border-radius: var(--radius); color: var(--muted);
    }
    footer {
      margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--border);
      display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px;
      font-size: 13px; color: var(--muted);
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div class="brand">
        <span>CN Game IP Takedown Directory</span>
        <span class="brand-badge">Apache-2.0 · ${catalog.catalogVersion}</span>
      </div>
      <div class="top-actions">
        <button id="langToggle" class="btn" type="button">简体中文</button>
        <a class="btn" href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/discussions/17" target="_blank" rel="noopener" data-i18n="watchDemo">30s Video Demo</a>
        <a class="btn" href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/issues/new?template=catalog-update.yml" target="_blank" rel="noopener" data-i18n="reportUpdate">Report Outdated Route</a>
        <a class="btn btn-primary" href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench" target="_blank" rel="noopener" data-i18n="githubCta">★ Star &amp; Offline Workbench</a>
      </div>
    </header>

    <section class="hero">
      <h1 data-i18n="heroTitle">Mainland China Game Copyright Takedown Route Explorer</h1>
      <p data-i18n="heroSubtitle">Browse ${totalRoutes} business-line complaint routes across ${totalGroups} Chinese game stores, mini-game hosts, emulators, and ad networks without installing anything. Run the local-first open-source workbench offline to organize Berne Convention release proof and export compliant Simplified Chinese PDF/.eml/.zip notices.</p>
      <div class="stats">
        <div class="stat"><strong>${totalRoutes}</strong><span data-i18n="statRoutes">Service-Specific Routes</span></div>
        <div class="stat"><strong>${totalGroups}</strong><span data-i18n="statGroups">Platform Groups</span></div>
        <div class="stat"><strong>${verifiedCount}</strong><span data-i18n="statVerified">Officially Verified</span></div>
        <div class="stat"><strong>${directEmailCount}</strong><span data-i18n="statEmail">Direct-Email Eligible</span></div>
      </div>
      <div class="disclaimer" data-i18n="disclaimer">
        Disclaimer: Platform names are listed strictly to document copyright complaint routing compatibility. Listing a platform implies no partnership, endorsement, wrongdoing, or guaranteed email access. Workflow reference only—not legal advice and no guarantee of removal.
      </div>
    </section>

    <section class="controls" aria-label="Filter routes">
      <input id="searchInput" type="search" placeholder="Search platform, alias, email, or route ID (e.g. xiaomi, taptap, wechat, huawei)..." />
      <select id="categoryFilter"></select>
      <select id="verificationFilter"></select>
      <select id="strategyFilter"></select>
    </section>

    <div class="meta-row">
      <span id="resultCount"></span>
      <span><a href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/blob/main/catalog/cn-game-platforms.json" target="_blank" rel="noopener" data-i18n="rawJson">View raw JSON</a> · <a href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/blob/main/docs/CATALOG.md" target="_blank" rel="noopener" data-i18n="mdTable">Markdown Table</a></span>
    </div>

    <main id="cards" class="grid"></main>

    <footer>
      <span>CN Game IP Takedown Workbench · Apache-2.0 · Updated ${catalog.updatedAt}</span>
      <span><a href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench" target="_blank" rel="noopener">GitHub</a> · <a href="https://genwaygenway.itch.io/cn-game-ip-takedown-workbench" target="_blank" rel="noopener">itch.io</a> · <a href="https://github.com/Genwaygenway/cn-game-ip-takedown-workbench/blob/main/DISCLAIMER.md" target="_blank" rel="noopener">Disclaimer</a></span>
    </footer>
  </div>

  <script id="catalog-data" type="application/json">${safeJson}</script>
  <script>
    const DATA = JSON.parse(document.getElementById('catalog-data').textContent);
    const I18N = {
      en: {
        toggle: '简体中文',
        watchDemo: '30s Video Demo',
        reportUpdate: 'Report Outdated Route',
        githubCta: '★ Star & Offline Workbench',
        heroTitle: 'Mainland China Game Copyright Takedown Route Explorer',
        heroSubtitle: \`Browse \${DATA.totalRoutes} business-line complaint routes across \${DATA.totalGroups} Chinese game stores, mini-game hosts, emulators, and ad networks without installing anything. Run the local-first open-source workbench offline to organize Berne Convention release proof and export compliant Simplified Chinese PDF/.eml/.zip notices.\`,
        statRoutes: 'Service-Specific Routes',
        statGroups: 'Platform Groups',
        statVerified: 'Officially Verified',
        statEmail: 'Direct-Email Eligible',
        disclaimer: 'Disclaimer: Platform names are listed strictly to document copyright complaint routing compatibility. Listing a platform implies no partnership, endorsement, wrongdoing, or guaranteed email access. Workflow reference only — not legal advice and no guarantee of removal.',
        searchPlaceholder: 'Search platform, alias, email, or route ID (e.g. google play, app store, xiaomi, taptap, wechat)...',
        allCategories: 'All Categories',
        allVerifications: 'All Verification Statuses',
        allStrategies: 'All Submission Strategies',
        rawJson: 'View raw JSON',
        mdTable: 'Markdown Table',
        showing: (n, total) => \`Showing \${n} of \${total} routes\`,
        copy: 'Copy',
        copied: 'Copied',
        portal: 'Open Portal',
        source: 'Official Reference',
        guideSummary: 'Filing Guide, Required Fields & Operator Info',
        operator: 'Operator',
        verifiedAt: 'Verified',
        maxAttach: 'Max Attachment',
        noMatches: 'No routes match your current filter. Try clearing search terms or switching filters.',
        pendingContact: 'No verified direct contact yet (blocked from direct sending)',
        ccLabel: 'Required CC',
        condLabel: 'Conditional Email',
        altLabel: 'Alternatives (pick one)',
      },
      zh: {
        toggle: 'English',
        watchDemo: '30 秒演示视频',
        reportUpdate: '提交渠道更新',
        githubCta: '★ Star 并下载离线工作台',
        heroTitle: '中国境内游戏维权与侵权下架渠道在线速查表',
        heroSubtitle: \`无需安装即可按业务线检索中国境内 \${DATA.totalGroups} 个平台集团、\${DATA.totalRoutes} 条游戏版权投诉入口（手机厂商商店、综合安卓渠道、小游戏、模拟器与广告平台）。如需归档海外《伯尔尼公约》首发证据并离线导出中文 PDF/.eml/.zip 通知材料包，请克隆本地开源工作台。\`,
        statRoutes: '细分业务线路由',
        statGroups: '平台集团',
        statVerified: '官方已核验',
        statEmail: '支持邮箱直发',
        disclaimer: '免责声明：平台名称仅用于说明版权投诉入口适配范围，不代表任何合作、背书、指控或邮箱必然可达。本目录仅为工作流参考，不构成个案法律意见，也不保证下架结果。',
        searchPlaceholder: '搜索平台名、别名、邮箱或路由 ID（如 Google Play、App Store、iOS、小米、TapTap、微信）...',
        allCategories: '全部分类',
        allVerifications: '全部核验状态',
        allStrategies: '全部提交方式',
        rawJson: '查看原始 JSON',
        mdTable: 'Markdown 表格版',
        showing: (n, total) => \`当前展示 \${n} / \${total} 条业务线\`,
        copy: '复制',
        copied: '已复制',
        portal: '打开官方入口',
        source: '官方依据',
        guideSummary: '查看提交指引、必备材料与运营主体',
        operator: '运营主体',
        verifiedAt: '核验日期',
        maxAttach: '附件上限',
        noMatches: '没有匹配的渠道记录，请尝试清空关键词或调整筛选条件。',
        pendingContact: '暂无已核验直发入口（本地工作台自动阻断直发）',
        ccLabel: '必抄送',
        condLabel: '条件备用邮箱',
        altLabel: '二选一邮箱（勿群发）',
      },
    };

    let lang = (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';

    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const verificationFilter = document.getElementById('verificationFilter');
    const strategyFilter = document.getElementById('strategyFilter');
    const cardsEl = document.getElementById('cards');
    const resultCountEl = document.getElementById('resultCount');
    const langToggle = document.getElementById('langToggle');

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function verClass(v) {
      if (v === 'VERIFIED_OFFICIAL') return 'pill-ok';
      if (v === 'CONFLICT_REVIEW') return 'pill-danger';
      return 'pill-warn';
    }

    function populateSelects() {
      const t = I18N[lang];
      const prevCat = categoryFilter.value;
      const prevVer = verificationFilter.value;
      const prevStrat = strategyFilter.value;

      categoryFilter.innerHTML = \`<option value="">\${t.allCategories}</option>\` +
        Object.entries(DATA.categories).map(([k, m]) => \`<option value="\${k}">\${esc(m[lang])}</option>\`).join('');
      verificationFilter.innerHTML = \`<option value="">\${t.allVerifications}</option>\` +
        Object.entries(DATA.verifications).map(([k, m]) => \`<option value="\${k}">\${esc(m[lang])}</option>\`).join('');
      strategyFilter.innerHTML = \`<option value="">\${t.allStrategies}</option>\` +
        Object.entries(DATA.strategies).map(([k, m]) => \`<option value="\${k}">\${esc(m[lang])}</option>\`).join('');

      categoryFilter.value = prevCat;
      verificationFilter.value = prevVer;
      strategyFilter.value = prevStrat;
    }

    function applyI18n() {
      const t = I18N[lang];
      document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
      langToggle.textContent = t.toggle;
      searchInput.placeholder = t.searchPlaceholder;
      document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (typeof t[key] === 'string') el.textContent = t[key];
      });
      populateSelects();
      render();
    }

    function render() {
      const t = I18N[lang];
      const q = searchInput.value.trim().toLowerCase();
      const cat = categoryFilter.value;
      const ver = verificationFilter.value;
      const strat = strategyFilter.value;

      const list = DATA.routes.filter((r) => {
        if (cat && r.category !== cat) return false;
        if (ver && r.verification_status !== ver) return false;
        if (strat && r.strategy !== strat) return false;
        if (!q) return true;
        const haystack = [
          r.id, r.service_name, r.group_name, r.operator_name, r.verified_scope,
          r.primary_email, r.conditional_email, ...(r.group_aliases || []), ...(r.alternative_emails || []), ...(r.cc_emails || []),
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      });

      resultCountEl.textContent = t.showing(list.length, DATA.totalRoutes);

      if (!list.length) {
        cardsEl.innerHTML = \`<div class="empty">\${esc(t.noMatches)}</div>\`;
        return;
      }

      cardsEl.innerHTML = list.map((r) => {
        const catLabel = DATA.categories[r.category]?.[lang] ?? r.category;
        const verLabel = DATA.verifications[r.verification_status]?.[lang] ?? r.verification_status;
        const stratLabel = DATA.strategies[r.strategy]?.[lang] ?? r.strategy;

        const contactRows = [];
        if (r.primary_email) {
          contactRows.push(\`<div class="contact-line"><span class="mono">\${esc(r.primary_email)}</span><button class="copy-btn" type="button" data-copy="\${esc(r.primary_email)}">\${t.copy}</button></div>\`);
        }
        if (r.cc_emails?.length) {
          const cc = r.cc_emails.join(', ');
          contactRows.push(\`<div class="contact-line"><span class="mono">\${t.ccLabel}: \${esc(cc)}</span><button class="copy-btn" type="button" data-copy="\${esc(cc)}">\${t.copy}</button></div>\`);
        }
        if (r.alternative_emails?.length > 1) {
          contactRows.push(\`<div class="contact-line"><span class="mono">\${t.altLabel}: \${esc(r.alternative_emails.join(' / '))}</span></div>\`);
        }
        if (r.conditional_email) {
          contactRows.push(\`<div class="contact-line"><span class="mono">\${t.condLabel}: \${esc(r.conditional_email)}</span><button class="copy-btn" type="button" data-copy="\${esc(r.conditional_email)}">\${t.copy}</button></div>\`);
        }
        const links = [];
        if (r.portal_url) links.push(\`<a href="\${esc(r.portal_url)}" target="_blank" rel="noopener">\${t.portal} ↗</a>\`);
        if (r.official_source_url) links.push(\`<a href="\${esc(r.official_source_url)}" target="_blank" rel="noopener">\${t.source} ↗</a>\`);
        if (links.length) contactRows.push(\`<div class="contact-line">\${links.join(' · ')}</div>\`);
        if (!contactRows.length) contactRows.push(\`<div class="contact-line" style="color:var(--muted)">\${t.pendingContact}</div>\`);

        const reqTags = (r.required_fields || []).map((f) => \`<span class="req-tag">\${esc(f)}</span>\`).join('');

        return \`<article class="card">
          <div class="card-head">
            <div>
              <h3>\${esc(r.service_name)}</h3>
              <div class="route-id">\${esc(r.id)} · \${esc(r.group_name)}</div>
            </div>
          </div>
          <div class="badges">
            <span class="pill \${verClass(r.verification_status)}">\${esc(verLabel)}</span>
            <span class="pill pill-info">\${esc(stratLabel)}</span>
            <span class="pill" style="background:rgba(148,163,184,.12);color:#cbd5e1">\${esc(catLabel)}</span>
          </div>
          <div class="contact-box">\${contactRows.join('')}</div>
          \${r.verified_scope ? \`<p class="scope">\${esc(r.verified_scope)}</p>\` : ''}
          <details>
            <summary>\${t.guideSummary}</summary>
            \${r.operator_name ? \`<div style="margin-top:6px"><strong>\${t.operator}:</strong> \${esc(r.operator_name)}</div>\` : ''}
            \${r.verified_at ? \`<div><strong>\${t.verifiedAt}:</strong> \${esc(r.verified_at)}\${r.max_attachment_mb ? \` · <strong>\${t.maxAttach}:</strong> \${r.max_attachment_mb} MB\` : ''}</div>\` : ''}
            \${r.conditional_email_rule ? \`<div class="guide-text" style="color:#fcd34d">\${esc(r.conditional_email_rule)}</div>\` : ''}
            \${r.filing_guide ? \`<div class="guide-text">\${esc(r.filing_guide)}</div>\` : ''}
            \${reqTags ? \`<div class="req-list">\${reqTags}</div>\` : ''}
          </details>
        </article>\`;
      }).join('');
    }

    cardsEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-copy]');
      if (!btn) return;
      try {
        await navigator.clipboard.writeText(btn.getAttribute('data-copy'));
        const orig = btn.textContent;
        btn.textContent = I18N[lang].copied;
        setTimeout(() => { btn.textContent = orig; }, 1200);
      } catch {}
    });

    langToggle.addEventListener('click', () => {
      lang = lang === 'en' ? 'zh' : 'en';
      applyI18n();
    });
    [searchInput, categoryFilter, verificationFilter, strategyFilter].forEach((el) => {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    applyI18n();
  </script>
</body>
</html>
`;

fs.writeFileSync(pagesHtmlPath, html, 'utf8');
console.log(`Generated ${path.relative(rootDir, catalogMdPath)} and ${path.relative(rootDir, pagesHtmlPath)} (${totalRoutes} routes across ${totalGroups} groups).`);
