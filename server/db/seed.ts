import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SqliteAdapter } from './database.js';
import type {
  OperationStatus,
  PlatformCategory,
  ProcedureType,
  RouteStrategy,
  VerificationStatus,
} from '../../shared/types.js';

interface SeedGroup {
  id: string;
  name: string;
  aliases: string[];
  operator_name: string;
  website: string;
  notes: string;
}

interface SeedRoute {
  id: string;
  group_id: string;
  service_name: string;
  category: PlatformCategory;
  procedure_type: ProcedureType;
  strategy: RouteStrategy;
  verification_status: VerificationStatus;
  operation_status?: OperationStatus;
  primary_email?: string;
  alternative_emails?: string[];
  cc_emails?: string[];
  conditional_email?: string;
  conditional_email_rule?: string;
  portal_url?: string;
  portal_login_required?: boolean;
  postal_address?: string;
  official_source_url?: string;
  verified_at?: string;
  verified_scope?: string;
  subject_pattern?: string;
  filing_guide: string;
  required_fields: string[];
  max_attachment_mb?: number;
  allow_zip_upload?: boolean;
  deadline_note?: string;
  deadline_conflict?: boolean;
  custom_undertaking_warning?: string;
  can_direct_email: boolean;
}

interface CatalogPackage {
  catalogVersion: string;
  updatedAt: string;
  groups: SeedGroup[];
  routes: SeedRoute[];
}

function resolveCatalogPath(): string {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../catalog/cn-game-platforms.json'),       // dev: server/db/seed.ts
    path.resolve(__dirname, '../../../../catalog/cn-game-platforms.json'), // build: dist/server/server/db/seed.js
    path.resolve(process.cwd(), 'catalog/cn-game-platforms.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Unable to locate catalog/cn-game-platforms.json (searched: ${candidates.join(', ')})`);
}

function loadCatalogPackage(): CatalogPackage {
  const raw = fs.readFileSync(resolveCatalogPath(), 'utf8');
  return JSON.parse(raw) as CatalogPackage;
}

const CATALOG_PKG = loadCatalogPackage();
export const CATALOG_VERSION = CATALOG_PKG.catalogVersion;

const SEED_LEGAL_CLAUSES = [
  {
    id: 'lc-civil-1195',
    code: 'CIVIL_CODE_1195',
    title: '《民法典》第1195条（通知—必要措施规则）',
    law_name: '中华人民共和国民法典',
    article_ref: '第1195条',
    effective_date: '2021-01-01',
    applicable_facts: ['UNAUTH_PACKAGE', 'ART_ASSET_COPY', 'NAME_ICON_TRADEMARK', 'RESKIN_SUSPECTED', 'AD_CREATIVE_COPY', 'CHEAT_PRIVATE_SERVER'],
    clause_text: '根据《中华人民共和国民法典》第1195条规定，网络用户利用网络服务实施侵权行为的，权利人有权通知网络服务提供者采取删除、屏蔽、断开链接等必要措施。通知应当包括构成侵权的初步证据及权利人的真实身份信息。网络服务提供者接到通知后，应当及时将该通知转送相关网络用户，并根据构成侵权的初步证据和服务类型采取必要措施。',
    caution_note: '错误通知造成网络用户或网络服务提供者损害的，通知人应当依法承担侵权责任。',
  },
  {
    id: 'lc-civil-1196',
    code: 'CIVIL_CODE_1196',
    title: '《民法典》第1196条（不侵权声明与合理期限）',
    law_name: '中华人民共和国民法典',
    article_ref: '第1196条',
    effective_date: '2021-01-01',
    applicable_facts: ['UNAUTH_PACKAGE', 'ART_ASSET_COPY', 'NAME_ICON_TRADEMARK', 'RESKIN_SUSPECTED', 'AD_CREATIVE_COPY', 'CHEAT_PRIVATE_SERVER'],
    clause_text: '根据《中华人民共和国民法典》第1196条，网络用户接到转送的通知后，可以向网络服务提供者提交不存在侵权行为的声明。网络服务提供者接到声明后，应当将该声明转送发出通知的权利人，并告知其可以向有关部门投诉或者向人民法院提起诉讼。',
    caution_note: '本条适用“合理期限”，切勿将电商法15日规则无差别套用于所有游戏平台。',
  },
  {
    id: 'lc-copyright-info-net',
    code: 'INFO_NET_COPYRIGHT_14_17',
    title: '《信息网络传播权保护条例》第14—17条',
    law_name: '信息网络传播权保护条例',
    article_ref: '第14条至第17条',
    effective_date: '2013-03-01',
    applicable_facts: ['UNAUTH_PACKAGE', 'ART_ASSET_COPY', 'AD_CREATIVE_COPY'],
    clause_text: '根据《中华人民共和国著作权法》及《信息网络传播权保护条例》第14条至第17条规定，未经权利人许可通过信息网络向公众提供受著作权保护的软件、美术、音乐、视听或文字作品的，网络服务提供者接到权利人符合法定要件的书面通知后，应当立即删除涉嫌侵权的作品或者断开链接。',
    caution_note: '仅适用于著作权及信息网络传播权争议，勿套用于纯商标权或专利权投诉。',
  },
  {
    id: 'lc-trademark-57',
    code: 'TRADEMARK_LAW_57',
    title: '《商标法》第57条（侵害注册商标专用权）',
    law_name: '中华人民共和国商标法',
    article_ref: '第57条',
    effective_date: '2019-11-01',
    applicable_facts: ['NAME_ICON_TRADEMARK', 'AD_CREATIVE_COPY'],
    clause_text: '根据《中华人民共和国商标法》第57条规定，未经商标注册人的许可，在同一种商品或类似商品/服务上使用与其注册商标相同或者近似的商标，容易导致混淆的，构成侵害注册商标专用权。',
    caution_note: '使用本条款须确保核定商品/服务类别（如第9类游戏软件、第41类在线游戏服务）与投诉对象匹配。',
  },
  {
    id: 'lc-aucl-2025-art7',
    code: 'AUCL_2025_ART7',
    title: '《反不正当竞争法》（2025年修订）第7条（混淆行为）',
    law_name: '中华人民共和国反不正当竞争法（2025年修订）',
    article_ref: '第7条',
    effective_date: '2025-10-15',
    applicable_facts: ['NAME_ICON_TRADEMARK', 'RESKIN_SUSPECTED', 'AD_CREATIVE_COPY'],
    clause_text: '根据2025年修订、自2025年10月15日起施行的《中华人民共和国反不正当竞争法》第7条规定，经营者不得擅自使用与他人有一定影响的商品名称、包装、装潢等相同或者近似的标识，引人误认为是他人商品或者与他人存在特定联系。',
    caution_note: '已更新至 2025 年新修订条号（原旧法第6条已调整为第7条），须附“有一定影响”与市场混淆证据。',
  },
  {
    id: 'lc-aucl-2025-art2',
    code: 'AUCL_2025_ART2',
    title: '《反不正当竞争法》第2条（商业道德原则）',
    law_name: '中华人民共和国反不正当竞争法（2025年修订）',
    article_ref: '第2条',
    effective_date: '2025-10-15',
    applicable_facts: ['RESKIN_SUSPECTED', 'CHEAT_PRIVATE_SERVER'],
    clause_text: '根据《中华人民共和国反不正当竞争法》第2条规定，经营者在生产经营活动中，应当遵循自愿、平等、公平、诚信的原则，遵守法律和商业道德，不得通过不正当手段搭便车、破坏他人合法游戏产品的正常运行与商业秩序。',
    caution_note: '玩法规则本身通常不受著作权法保护；涉及换皮或外挂主张反不正当竞争，须经法务人工复核后使用。',
  },
  {
    id: 'lc-berne-auto-copyright',
    code: 'BERNE_CONVENTION_COPYRIGHT_ART2_12',
    title: '《伯尔尼公约》及《著作权法》第2条、第12条（海外首发作品自动保护）',
    law_name: '伯尔尼保护文学和艺术作品公约 / 中华人民共和国著作权法',
    article_ref: '公约第5条 / 著作权法第2条、第12条',
    effective_date: '2021-06-01',
    applicable_facts: ['UNAUTH_PACKAGE', 'ART_ASSET_COPY', 'AD_CREATIVE_COPY', 'CHEAT_PRIVATE_SERVER'],
    clause_text: '中华人民共和国系《伯尔尼保护文学和艺术作品公约》缔约国。根据该公约自动保护原则及《中华人民共和国著作权法》第2条、第12条规定，境外主体及在海外平台首发的游戏软件、美术、音视频及文字作品，自创作完成之日起即依法受中国著作权法保护，无需以在中国境内办理软件著作权登记或取得国内游戏版号为前提；在作品及官方发行商店（如 Steam、App Store、Google Play 等）上署名的自然人、法人或非法人组织，在无相反证明时依法推定为著作权人。',
    caution_note: '适用于海外上架、未办理中国国内软著/版号的游戏维权；请随函附海外商店开发者后台截图、早于被投诉方的首次上架时间证明及创作底稿。如对方提出反通知，部分严格渠道可能进一步要求补充中文译文或公证/海牙认证（Apostille）。',
  },
  {
    id: 'lc-dmca-512c3',
    code: 'US_DMCA_512_C_3',
    title: 'DMCA 17 U.S.C. § 512(c)(3)（Google Play / Apple App Store 版权下架要件）',
    law_name: 'Digital Millennium Copyright Act (17 U.S.C. § 512)',
    article_ref: '17 U.S.C. § 512(c)(3) & § 512(f)',
    effective_date: '1998-10-28',
    applicable_facts: ['UNAUTH_PACKAGE', 'ART_ASSET_COPY', 'AD_CREATIVE_COPY', 'CHEAT_PRIVATE_SERVER'],
    clause_text: 'Pursuant to the Digital Millennium Copyright Act (17 U.S.C. § 512(c)(3)), this notice identifies the copyrighted game work, the exact infringing Google Play / Apple App Store URL(s) and package/App IDs, and includes the complainant’s contact information, good-faith belief statement, statement of accuracy under penalty of perjury, and authorized signature. Under 17 U.S.C. § 512(f), any person who knowingly materially misrepresents that material is infringing may be subject to liability.',
    caution_note: '适用于向 Google Play（Google Legal / dmca-agent@google.com）及 Apple App Store（App Store Content Dispute / copyrightnotices@apple.com）提交版权侵权下架通知；注意 Google 可能向 Lumen Database 公开通知，且双方将收到对方的联系方式。',
  },
  {
    id: 'lc-gp-ios-trademark',
    code: 'GP_IOS_TRADEMARK_IMPERSONATION',
    title: 'Google Play / Apple App Store 注册商标侵权与仿冒应用政策依据',
    law_name: 'Lanham Act / 全球注册商标法与 Google Play / App Store 知识产权政策',
    article_ref: '15 U.S.C. § 1114 / Platform IP & Impersonation Policies',
    effective_date: '2024-01-01',
    applicable_facts: ['NAME_ICON_TRADEMARK', 'RESKIN_SUSPECTED', 'AD_CREATIVE_COPY'],
    clause_text: 'Unauthorized use of an identical or confusingly similar registered trademark in an app title, icon, developer name, or store listing on Google Play or the Apple App Store infringes trademark rights and violates Google Play Intellectual Property / Impersonation Policies and Apple App Store Review Guidelines (Section 5.2). Rights holders should provide trademark registration numbers, jurisdictions, classes, and concrete likelihood-of-confusion evidence.',
    caution_note: '适用于 Google Play Trademark / Impersonation 及 Apple App Store Content Dispute / App Name Dispute；纯品牌词作为 Apple Search Ads 竞价关键词通常不被 Apple 受理。',
  },
];

const SEED_TEMPLATES = [
  {
    id: 'tpl-formal-notice',
    name: '标准游戏侵权投诉及采取必要措施通知函（正式版）',
    category: 'FORMAL_NOTICE',
    version: 1,
    subject_template: '【侵权投诉及下架通知】{{game_name}} - {{route_service_name}}（{{complaint_no}}）',
    body_template: `关于《{{game_name}}》相关内容涉嫌侵权的投诉及采取必要措施通知函

致：{{platform_group_name}}（{{route_service_name}}）侵权投诉处理团队 / 法务部

文书编号：{{complaint_no}}（案件号：{{case_no}}）
发函日期：{{date_cn}}

一、投诉主体信息
- 投诉方名称：{{complainant_name}}
- 主体证件号/统一社会信用代码：{{complainant_id_no}}
- 经办联系人：{{contact_name}}
- 联系电话：{{contact_phone}}
- 联系邮箱：{{contact_email}}
- 联系地址：{{complainant_address}}
{{agent_section}}

二、权利基础及权属说明
投诉方系正版游戏《{{game_name}}》的合法权利人（或经合法授权享有维权权限的主体）。现将与本次投诉直接相关的核心权属登记及授权信息列明如下：
{{rights_list}}

三、涉嫌侵权对象及定位信息（仅限贵平台本业务线）
经我方核查取证，发现贵平台「{{route_service_name}}」存在以下涉嫌侵犯我方合法权益的目标对象：
{{targets_list}}

四、侵权事实及比对说明
- 侵权事实类别：{{fact_type_label}}
- 具体事实摘要：{{case_summary}}
- 逐项比对与取证说明：
{{targets_comparison}}

五、请求采取的必要措施
基于上述权利与侵权事实，恳请贵方核实后及时依法采取以下必要措施：
{{requested_measures}}

六、法律与程序依据
{{legal_clauses_text}}

七、真实性声明与责任承诺
本人/本单位系相关权利人或已取得有效维权授权的主体。经合理核查，本通知所述事实及提交材料真实、准确，相关权利及授权在所主张范围内有效。本人/本单位知悉错误通知可能产生法律责任，并依法承担相应责任。

八、随函附件清单（含文件 SHA-256 校验值）
{{attachments_list}}

此致
敬礼！

投诉方（签字/盖章）：{{complainant_name}}
日期：{{date_cn}}`,
  },
  {
    id: 'tpl-overseas-formal-notice',
    name: '海外首发游戏（无国内软著/版号）侵权投诉下架通知函（伯尔尼公约版）',
    category: 'FORMAL_NOTICE',
    version: 1,
    subject_template: '【海外版权侵权下架通知】《{{game_name}}》- {{route_service_name}}（{{complaint_no}}）',
    body_template: `关于海外首发游戏《{{game_name}}》涉嫌著作权侵权的投诉及采取必要措施通知函

致：{{platform_group_name}}（{{route_service_name}}）侵权投诉处理团队 / 法务部

文书编号：{{complaint_no}}（案件号：{{case_no}}）
发函日期：{{date_cn}}

一、投诉主体信息
- 权利人/投诉方名称：{{complainant_name}}
- 主体注册号/证件号：{{complainant_id_no}}
- 经办联系人：{{contact_name}}
- 联系电话：{{contact_phone}}
- 联系邮箱：{{contact_email}}
- 联系地址：{{complainant_address}}
{{agent_section}}

二、作品权属与自动著作权保护说明（无国内软著/版号专项说明）
正版游戏《{{game_name}}》系投诉方独立研发并已在海外正规游戏平台公开发行的原创作品。依据《伯尔尼公约》自动保护原则及《中华人民共和国著作权法》第2条、第12条，本作品自创作完成即依法享有受中国法律保护的著作权，不以取得中国境内软著登记证或游戏版号为前置条件。
现将可证明首发时间、署名权属及创作底稿的核心证明列明如下（详见证据附件）：
{{rights_list}}

三、涉嫌侵权对象及定位信息（仅限贵平台本业务线）
经我方核查取证，发现贵平台「{{route_service_name}}」存在未经我方任何授权即擅自搬运/上架/抄袭《{{game_name}}》的涉嫌侵权内容：
{{targets_list}}

四、侵权事实及逐项比对说明
- 侵权事实类别：{{fact_type_label}}
- 事实摘要：{{case_summary}}
- 逐项比对与时间线对比：
{{targets_comparison}}

五、请求采取的必要措施
{{requested_measures}}

六、法律与公约依据
{{legal_clauses_text}}

七、真实性声明与责任承诺
本人/本单位系《{{game_name}}》合法著作权人或经有效授权的维权主体。经合理核查，本通知所述事实、海外首发记录及随附材料真实、准确，且从未向被投诉方授予任何中国境内分发或素材使用许可。本人/本单位知悉错误通知可能产生法律责任，并依法承担相应责任。

八、随函附件清单（含海外开发者后台首发截图、创作底稿与比对表 SHA-256 校验值）
{{attachments_list}}

此致
敬礼！

投诉方（签字/盖章）：{{complainant_name}}
日期：{{date_cn}}`,
  },
  {
    id: 'tpl-gp-ios-dmca-notice',
    name: 'Google Play / Apple App Store（GP / iOS）英文 DMCA 与知识产权下架通知函',
    category: 'FORMAL_NOTICE',
    version: 1,
    subject_template: '[IP / DMCA Copyright Infringement Notice] {{game_name}} vs {{target_name}} ({{complaint_no}})',
    body_template: `FORMAL COPYRIGHT / IP INFRINGEMENT TAKEDOWN NOTICE (DMCA 17 U.S.C. § 512(c)(3))

To: {{platform_group_name}} — {{route_service_name}} Legal / Intellectual Property Team
Reference No.: {{complaint_no}} (Case No.: {{case_no}})
Date: {{date_iso}}

1. Rights Holder / Complainant Information
- Rights Holder / Legal Entity: {{complainant_name}}
- Registration / ID No.: {{complainant_id_no}}
- Contact Person: {{contact_name}}
- Email: {{contact_email}}
- Telephone: {{contact_phone}}
- Mailing Address: {{complainant_address}}
{{agent_section_en}}

2. Identification of the Copyrighted / Protected Original Work
- Official Game Title: {{game_name}}
- Official Store / Website URL: {{game_official_website}}
- Ownership Registrations / Earliest Publication Proof:
{{rights_list_en}}

3. Identification of the Infringing App(s) on {{route_service_name}}
The following app listing(s) distribute unauthorized copies of our game build, artwork, UI, audio, icons, or store assets without any license or authorization:
{{targets_list_en}}

4. Infringement Summary & Side-by-Side Comparison
- Category: {{fact_type_label}}
- Summary: {{case_summary}}
- Itemized Comparison:
{{targets_comparison_en}}

5. Requested Action
We respectfully request that {{platform_group_name}} promptly review this notice and remove or disable access to the infringing app(s)/content listed above:
{{requested_measures}}

6. Mandatory Statutory Statements (17 U.S.C. § 512(c)(3))
- Good-Faith Belief Statement: I have a good-faith belief that use of the copyrighted material described above on the allegedly infringing app(s)/listing(s) is not authorized by the copyright owner, its agent, or the law.
- Accuracy & Perjury Statement: I swear, under penalty of perjury, that the information in this notification is accurate and that I am the copyright owner, or am authorized to act on behalf of the owner, of an exclusive right that is allegedly infringed.

7. Supporting Evidence Attached (with SHA-256 Checksums)
{{attachments_list_en}}

Respectfully submitted,

Electronic / Physical Signature: /s/ {{contact_name}}
Organization: {{complainant_name}}
Date: {{date_iso}}`,
  },
  {
    id: 'tpl-gp-ios-trademark-notice',
    name: 'Google Play / Apple App Store（GP / iOS）英文商标与名称/仿冒争议陈述',
    category: 'FORMAL_NOTICE',
    version: 1,
    subject_template: '[Trademark / App Name Dispute] {{game_name}} vs {{target_name}} ({{complaint_no}})',
    body_template: `TRADEMARK INFRINGEMENT / APP NAME & IMPERSONATION DISPUTE STATEMENT

To: {{platform_group_name}} — {{route_service_name}} Legal Team
Reference No.: {{complaint_no}} (Case No.: {{case_no}})
Date: {{date_iso}}

1. Trademark Owner / Complainant Details
- Legal Owner Name: {{complainant_name}}
- Business / ID Registration No.: {{complainant_id_no}}
- Contact Person: {{contact_name}}
- Contact Email (may be shared with app developer): {{contact_email}}
- Telephone: {{contact_phone}}
- Address: {{complainant_address}}
{{agent_section_en}}

2. Registered Trademark & Official Game Rights
- Official Game / Brand Name: {{game_name}}
- Official Store / Website URL: {{game_official_website}}
- Trademark Registrations & Proof of Rights:
{{rights_list_en}}

3. Disputed App(s) / Listing(s) on {{route_service_name}}
{{targets_list_en}}

4. Nature of Trademark Infringement / Likelihood of Confusion
- Dispute Category: {{fact_type_label}}
- Factual Basis: {{case_summary}}
- Specific Confusion & Impersonation Comparison:
{{targets_comparison_en}}

5. Requested Remedy
We request that {{platform_group_name}} remove the infringing app(s) or require immediate removal of our protected trademark/name/icon from the app title, package metadata, icon, and store listing:
{{requested_measures}}

6. Good-Faith & Perjury Declaration
I declare, under penalty of perjury, that the trademark owner holds valid rights in the mark(s) identified above, that the disputed use is unauthorized and likely to cause consumer confusion, and that the information provided in this dispute is true and accurate to the best of my knowledge.

7. Supporting Documentation Attached (with SHA-256 Checksums)
{{attachments_list_en}}

Signature: /s/ {{contact_name}}
On behalf of: {{complainant_name}}
Date: {{date_iso}}`,
  },
  {
    id: 'tpl-supplement',
    name: '侵权投诉补正材料说明函',
    category: 'SUPPLEMENT',
    version: 1,
    subject_template: '【补充材料】关于《{{game_name}}》侵权投诉（原工单/编号：{{ticket_or_complaint_no}}）',
    body_template: `关于《{{game_name}}》侵权投诉的补正材料说明函

致：{{platform_group_name}}（{{route_service_name}}）处理团队

原通知编号：{{complaint_no}}
平台受理/工单号：{{platform_ticket_no}}
案件编号：{{case_no}}
补正日期：{{date_cn}}

贵方此前就我方提交的《{{game_name}}》侵权投诉提出材料补正要求。现我方针对所涉目标对象补充提交以下证明文件与说明，烦请合并归入原工单继续审核处理：

一、对应侵权目标
{{targets_list}}

二、本次补充说明
{{case_summary}}

三、本次补充附件清单
{{attachments_list}}

联系人：{{contact_name}}（{{contact_phone}} / {{contact_email}}）
投诉方：{{complainant_name}}
日期：{{date_cn}}`,
  },
  {
    id: 'tpl-urge',
    name: '侵权投诉处理进度催办函（引用原通知与工单号）',
    category: 'URGE',
    version: 1,
    subject_template: '【进度催办】关于《{{game_name}}》侵权投诉（原编号：{{ticket_or_complaint_no}}）',
    body_template: `关于《{{game_name}}》侵权投诉的处理进度催办函

致：{{platform_group_name}}（{{route_service_name}}）处理团队

原通知编号：{{complaint_no}}
平台受理/工单号：{{platform_ticket_no}}
案件编号：{{case_no}}
催办日期：{{date_cn}}

我方已就《{{game_name}}》在贵平台「{{route_service_name}}」涉嫌侵权一事提交正式投诉通知及完整权属、侵权证明材料。经我方最新人工复核，以下被投诉目标目前仍处于在线状态，尚未见有效处置结果：

{{targets_list}}

鉴于持续传播将进一步扩大我方合法权益损失，现诚恳商请贵方尽快核查该案进展，并反馈当前受理状态及处置结果。如需补充任何特定材料，请随时回复本邮件或致电经办人。

联系人：{{contact_name}}（{{contact_phone}} / {{contact_email}}）
投诉方：{{complainant_name}}
日期：{{date_cn}}`,
  },
  {
    id: 'tpl-withdrawal',
    name: '侵权投诉撤回通知函',
    category: 'WITHDRAWAL',
    version: 1,
    subject_template: '【撤回投诉通知】关于《{{game_name}}》原侵权投诉（编号：{{ticket_or_complaint_no}}）',
    body_template: `关于撤回《{{game_name}}》侵权投诉的通知函

致：{{platform_group_name}}（{{route_service_name}}）处理团队

原通知编号：{{complaint_no}}
平台受理/工单号：{{platform_ticket_no}}
撤回日期：{{date_cn}}

我方此前就以下目标提交了侵权投诉：
{{targets_list}}

经进一步核实/沟通确认，现我方正式申请撤回针对上述目标的侵权投诉（撤回原因：{{case_summary}}）。请贵方知悉并按平台规则予以相应处理，由此给贵方带来的审核工作敬请谅解。

联系人：{{contact_name}}（{{contact_phone}} / {{contact_email}}）
投诉方：{{complainant_name}}
日期：{{date_cn}}`,
  },
  {
    id: 'tpl-counter-reply',
    name: '关于被投诉方反通知的异议与回应函',
    category: 'COUNTER_NOTICE_REPLY',
    version: 1,
    subject_template: '【反通知异议回应】关于《{{game_name}}》侵权案（编号：{{ticket_or_complaint_no}}）',
    body_template: `关于《{{game_name}}》被投诉方不侵权声明（反通知）的回应与异议函

致：{{platform_group_name}}（{{route_service_name}}）处理团队

原通知编号：{{complaint_no}}
平台受理/工单号：{{platform_ticket_no}}
回应日期：{{date_cn}}

我方已收悉贵方转送的被投诉方不侵权声明（反通知）。经我方法务团队核查，我方认为被投诉方所提交的理由/材料不足以推翻侵权事实，现就核心异议与后续维权安排正式回复如下：

一、涉案目标
{{targets_list}}

二、对反通知的核心异议及权利证明补充
{{case_summary}}

三、随附补充证据及行政/司法投诉进展证明
{{attachments_list}}

恳请贵方依法维持必要措施并妥善保存相关证据记录。

联系人：{{contact_name}}（{{contact_phone}} / {{contact_email}}）
投诉方：{{complainant_name}}
日期：{{date_cn}}`,
  },
];

export function seedInitialData(db: SqliteAdapter): void {
  const now = new Date().toISOString();

  db.transaction(() => {
    for (const g of CATALOG_PKG.groups) {
      const region = g.id === 'grp-google-play' || g.id === 'grp-apple' ? 'GLOBAL' : 'CN_MAINLAND';
      db.run(
        `INSERT OR IGNORE INTO platform_groups
          (id, name, aliases, region, operator_name, website, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        g.id,
        g.name,
        JSON.stringify(g.aliases),
        region,
        g.operator_name,
        g.website,
        g.notes,
        now,
        now
      );
      if (g.id === 'grp-apple') {
        db.run(
          `UPDATE platform_groups
           SET name = ?, aliases = ?, region = ?, notes = ?, updated_at = ?
           WHERE id = ? AND notes LIKE '%中国大陆知识产权邮箱%'`,
          g.name,
          JSON.stringify(g.aliases),
          region,
          g.notes,
          now,
          g.id
        );
      }
    }

    for (const r of CATALOG_PKG.routes) {
      db.run(
        `INSERT OR IGNORE INTO platform_routes (
          id, group_id, service_name, category, procedure_type, strategy,
          verification_status, operation_status, primary_email, alternative_emails,
          cc_emails, conditional_email, conditional_email_rule, portal_url,
          portal_login_required, postal_address, official_source_url, verified_at,
          verified_scope, subject_pattern, filing_guide, required_fields,
          max_attachment_mb, allow_zip_upload, deadline_note, deadline_conflict,
          custom_undertaking_warning, can_direct_email, is_private_override,
          catalog_version, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, 0,
          ?, ?, ?
        )`,
        r.id,
        r.group_id,
        r.service_name,
        r.category,
        r.procedure_type,
        r.strategy,
        r.verification_status,
        r.operation_status ?? 'ACTIVE',
        r.primary_email ?? '',
        JSON.stringify(r.alternative_emails ?? []),
        JSON.stringify(r.cc_emails ?? []),
        r.conditional_email ?? '',
        r.conditional_email_rule ?? '',
        r.portal_url ?? '',
        r.portal_login_required ? 1 : 0,
        r.postal_address ?? '',
        r.official_source_url ?? '',
        r.verified_at ?? CATALOG_PKG.updatedAt,
        r.verified_scope ?? '',
        r.subject_pattern ?? '',
        r.filing_guide,
        JSON.stringify(r.required_fields),
        r.max_attachment_mb ?? 15,
        r.allow_zip_upload === false ? 0 : 1,
        r.deadline_note ?? '',
        r.deadline_conflict ? 1 : 0,
        r.custom_undertaking_warning ?? '',
        r.can_direct_email ? 1 : 0,
        CATALOG_PKG.catalogVersion,
        now,
        now
      );
    }

    for (const lc of SEED_LEGAL_CLAUSES) {
      db.run(
        `INSERT OR IGNORE INTO legal_clauses
          (id, code, title, law_name, article_ref, effective_date, applicable_facts, clause_text, caution_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        lc.id,
        lc.code,
        lc.title,
        lc.law_name,
        lc.article_ref,
        lc.effective_date,
        JSON.stringify(lc.applicable_facts),
        lc.clause_text,
        lc.caution_note
      );
    }

    for (const tpl of SEED_TEMPLATES) {
      db.run(
        `INSERT OR IGNORE INTO templates
          (id, name, category, version, subject_template, body_template, is_builtin, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        tpl.id,
        tpl.name,
        tpl.category,
        tpl.version,
        tpl.subject_template,
        tpl.body_template,
        now
      );
    }

    db.run(
      `INSERT OR IGNORE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)`,
      'send_policy',
      JSON.stringify({
        maxBatchSize: 10,
        delaySecondsBetweenEmails: 60,
        maxEncodedEmailMb: 18,
        testWhitelistEmails: [],
      }),
      now
    );
  });
}
