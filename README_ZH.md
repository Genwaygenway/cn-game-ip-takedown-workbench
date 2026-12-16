# 中国游戏维权与侵权下架工作台（CN Game IP Takedown Workbench）

**简体中文** | [English](./README.md) | [**在线渠道速查表（免安装）**](https://genwaygenway.github.io/cn-game-ip-takedown-workbench/) | [**64 条业务线总表**](./docs/CATALOG.md)

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D22.13%20%7C%2024%20LTS-339933.svg)](https://nodejs.org/)
[![Local First](https://img.shields.io/badge/Architecture-Local--First%20SQLite-4f46e5.svg)](#技术架构)
[![Live Catalog](https://img.shields.io/badge/在线速查-64条游戏维权渠道(含GP与iOS)-0ea5e9.svg)](https://genwaygenway.github.io/cn-game-ip-takedown-workbench/)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-genwaygenway-cn-game-ip-takedown-workbench-c2f22a6d/badge.svg)](https://www.tensorblock.co/mcp/servers/github-genwaygenway-cn-game-ip-takedown-workbench-c2f22a6d)

一套面向中国境内游戏研发、独立游戏工作室、海外出海/独立开发者、发行商与法务运营的**开源、本地优先**维权材料与侵权投诉工作台。

> **一句话定位**：发现游戏疑似被侵权后，帮你把**证据原件、对应平台业务线、定制通知材料、人工审核与提交跟进**串成一条可追溯的本地工作流。
>
> **明确边界**：本工具不自动判定侵权是否成立，不提供「一键包下架」承诺，也不构成个案法律意见。平台名称仅用于说明投诉入口适配范围，不代表合作、背书，也不表示该平台或其全部内容存在侵权。

---

## 30 秒英文演示视频（虚构示例）

> 以内置虚构海外独立游戏案例（*Neon Hollow*）演示：归档首发权属证明、按中国境内不同业务线拆组投诉并离线导出中文通知函与材料包（合成英文旁白，全程使用虚构示例数据）。

https://github.com/user-attachments/assets/8254cf68-2e4e-452e-9cce-51a4587d695c

---

## 界面预览（虚构示例数据）

> 以下演示画面均来自内置「一键填充海外游戏示例（无软著版号）」虚构案例，不含任何真实主体证件或个案信息。

### 1. 权利主体与海外无软著/版号建档（《伯尔尼公约》支持）
![海外主体与无软著权属建档页](./docs/screenshots/01-overseas-assets.png)

### 2. 一案跨多平台取证与按业务线自动拆组隔离
![一案拆成多平台隔离业务线](./docs/screenshots/02-split-complaints.png)

### 3. 11 项硬性风控检查（`SubmissionPolicy`）、快照哈希锁定与离线导出
![审核风控清单与离线导出](./docs/screenshots/03-review-and-export.png)

---

## 核心特性

### 1. 中国境内 + Google Play（GP）+ Apple App Store（iOS）全渠道目录（独立数据包 · 社区共建）
独立维护在 [catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json)，当前版本收录 **13 大类、32 个平台集团、64 条细分业务线记录**（每条均独立标注核验状态、适用范围与提交方式；其中包含官方已核验直发邮箱、在线优先+条件备用邮箱、仅在线工单，以及仍待核验/历史归档条目——**并非 64 条全部可直接发信**）：
- **Google Play（GP 全球应用商店）**：版权侵权与 DMCA 下架（Google Legal Help 在线优先 + `dmca-agent@google.com` 法定备用）、注册商标侵权投诉、仿冒/山寨与政策违规举报（Impersonation / Copycat）
- **Apple App Store（iOS 全球与中国区）**：中国区内容与版权争议（`ipCN@apple.com` 条件备用）、全球/海外区内容与知识产权争议（`AppStoreNotices@apple.com` 条件跟进）、独立应用名称/商标占用争议（App Name Dispute）、Apple Legal 正式 DMCA 版权通知（`copyrightnotices@apple.com`）、Apple Search Ads 搜索广告侵权争议（含品牌关键词竞价红线提示）
- **手机厂商商店与游戏中心**：小米游戏 / 小米应用商店、华为应用市场（在线优先 + 账号冻结条件备用）、OPPO / 欢太（含一加/真我）、vivo（含 iQOO）、荣耀、三星 Galaxy Store、魅族、联想乐商店、努比亚/红魔
- **综合安卓渠道与游戏社区**：腾讯应用宝、九游（阿里游戏）、TapTap、好游快爆、4399（二选一替代邮箱禁群发）、哔哩哔哩游戏、233乐园、360 手机助手、百度手机助手、豌豆荚
- **聚合游戏盒与折扣联运**：7723 游戏盒、虫虫助手、酷安、光环助手/悟饭/葫芦侠等建档线索
- **小游戏 / 快游戏宿主**：微信小游戏、QQ 小游戏、抖音小游戏（原创保护 / 商标抢注必抄送分线）、抖音游戏合作平台、快手小游戏、支付宝小程序、百度智能小程序
- **广告买量平台**：抖音/巨量引擎广告、腾讯广告/广点通、快手磁力引擎、百度营销
- **安卓模拟器、云游戏与 PC 平台**：蓝叠、雷电、网易 MuMu、夜神、逍遥、咪咕快游、网易云游戏、腾讯先锋/START、WeGame、蒸汽平台
- **内容/直播/社交与交易网盘节点**：QQ群/频道、B站社区、小红书、微博、斗鱼、虎牙、淘宝/天猫/闲鱼 阿里 IPP、拼多多 IPP、百度网盘
- **三维度独立标记**：通道策略 × 核验状态 × 运营状态，支持本地新增私有覆盖入口。

> **不写代码也能参与渠道共建**：发现某条业务线邮箱变更或改为仅在线工单，直接提交 [渠道更新 Issue](./.github/ISSUE_TEMPLATE/catalog-update.yml) 或修改 `catalog/cn-game-platforms.json` 发起 PR（附官方公示来源 URL 即可）。

### 2. 案件取证与一键按业务线拆组隔离
- 权利主体、正版游戏、具体权属证书（软著、美术著作权、注册商标、游戏版号独立建档）与授权链清晰管理。
- 内置**自家已授权渠道白名单**，发现目标发布者命中己方联运时自动提示并阻断，降低误伤合作渠道的操作风险。
- 证据原件采用本地内容寻址存储（`data/blobs/<sha256>`），严格区分「可对外提交」与「仅内部留存机密文件」。
- 一个案件可汇总跨平台疑似侵权目标，一键按业务线拆组为彼此隔离的独立投诉单。

### 3. 硬性合规风控引擎（`SubmissionPolicy`）与离线材料导出
- **安装后可离线整理与导出（无需配置 SMTP）**：支持一键导出正式排版**中文 PDF 通知函**（留出盖章签字栏，绝不伪造公章）、标准 **`.eml` 邮件草稿**、**单平台完整提交材料包 `.zip`**（含 PDF、EML、工单字段表、逐项上传证据目录与 SHA-256 `manifest.json`）以及**工单字段一键复制面板**。
- **不可变快照与 `payload_hash` 审批锁定**：审核批准绑定具体内容哈希；审核后只要改动正文、收件人或任一附件，原审批自动失效，须重新审阅。*(注：SHA-256 哈希用于校验本地文件与审批版本一致性，不替代真实性审查、公证或司法认定。)*
- **内置版本化法条库与多语言模板**：国内渠道按需选用《民法典》第 1195/1196 条、《信息网络传播权保护条例》第 14–17 条、《商标法》第 57 条及 **2025 年 10 月 15 日施行的《反不正当竞争法》第 7 条**；**Google Play 与 Apple App Store 全球/DMCA 渠道**自动匹配 **英文 DMCA（17 U.S.C. § 512(c)(3)）下架通知函** 或 **英文商标/名称争议陈述模板**，并附带英文表单一键复制字段。
- **安全发信保护**：离线 Dry-run、强制替换所有 To/CC/BCC 的白名单测试发信、本机 AES-256-GCM 加密 SMTP 凭证、发信前最终摘要核对弹窗、SMTP 中断自动标记 `UNCERTAIN` 锁定防重复发函。

### 4. 海外首发无国内软著/版号游戏专项支持 & 10 语种界面
- **内置 10 种全球主流语言 UI**：左侧栏一键切换（支持 `?lang=en` / 浏览器语言自动识别）**English、简体中文、繁體中文、日本語、한국어、Español、Deutsch、Français、Português (BR)、Русский**，方便海外独立开发者与多语种法务团队协作；生成的正式中国平台通知函 PDF / `.eml` 仍保持符合境内审核要求的规范简体中文。
- 未在中国办理软著或取得国内版号，**不当然意味着丧失著作权保护**。依据适用中国法律与国际条约（包括《伯尔尼公约》及《著作权法》第 2 条、第 12 条），本工具为符合条件的海外权利人提供专项材料整理流程：
  - 支持海外公司/个人主体建档、`OVERSEAS_FIRST_PUBLICATION`（海外首发/自动著作权）及海外版权/商标登记证；
  - 支持归档 Steamworks / App Store Connect / Google Play 后台首发截图、创作底稿与源码 Git 时间线；
  - 案件拆组时自动匹配《伯尔尼公约》条款与**海外首发游戏专用中文通知函模板**。*(注：具体受理与处置结果取决于事实、证据与各平台审核规则。)*

### 5. AI Agent / MCP 自动化辅助（辅助备料 + 强制人工审核）
内置零额外依赖的标准 Stdio **MCP Server**（[server/mcp.ts](./server/mcp.ts)）与即插即用 Agent Skill（[skills/game-ip-takedown/SKILL.md](./skills/game-ip-takedown/SKILL.md)）：
- AI 可辅助完成：**浅层公开排查 → 检索业务线 → 建档建案 → 导入本地截图证据 → 按平台拆组隔离 → 离线导出全套 PDF / `.eml` / `.zip` 材料包**。
- **硬性安全护栏**：正式发信工具 `send_approved_email(mode="real")` 强制校验 `human_approved: true` 与 `expected_payload_hash`，禁止 AI 在未获权利人审阅确认前擅自发出正式法律通知函。*(注：接入第三方云端 AI 时，传入对话上下文的信息会经由对应 AI 服务商处理，请自行评估敏感材料边界。)*

MCP 配置示例（Claude Code / Codex / Antigravity / Cursor）：
```json
{
  "mcpServers": {
    "cn-game-ip-takedown": {
      "command": "node",
      "args": ["<项目绝对路径>/dist/server/server/mcp.js"]
    }
  }
}
```

### 6. 浅层合规排查与可扩展 Provider 插件接口
- **内置浅层排查**（仅调用合法公开接口与公开检索直达，不绕过登录、验证码或反爬限制）：
  - 调用 **Apple App Store 中国区 & 全球/美区官方公开 iTunes Search API** 与 **Steam 公开检索接口**按关键词浅层检索，并自动比对自家授权白名单标记；
  - 自动生成 **Google Play（GP）**、Apple App Store 多区及 TapTap、小米、应用宝、九游、4399、好游快爆、7723、B站、华为、OPPO/vivo/荣耀、小游戏与百度网盘的**公开检索直达矩阵**；
  - 支持粘贴发现的疑似侵权链接（含 `play.google.com` 与 `apps.apple.com`），自动推断所属业务线 `route_id` 及包名/AppID 并一键转入案件。
- **深层排查留给开发者扩展**：[server/services/discovery.ts](./server/services/discovery.ts) 暴露标准 `DiscoveryProvider` 接口与 `DiscoveryRegistry` 注册表（支持 `buildApp({ extraDiscoveryProviders })` 注入），开发者可自行对接合规商业情报 API 或图像相似度服务。

### 7. 三套独立状态机与跟进闭环
- 严格区分：**提交状态**（SMTP 已接收 ≠ 平台受理）、**平台处理状态**、**目标线上复核状态**（单次 404 ≠ 维权成功）。
- 一键切换引用原工单号的**补正函 / 催办函 / 撤回函 / 反通知异议回应函**；收到反通知自动阻断盲目重发。
- 支持 SQLite `VACUUM INTO` + 全量证据文件 SHA-256 一致性备份与校验恢复。

---

## 快速开始

环境要求：Node.js `>= 22.13`（推荐 **Node 24 LTS**，内置 `node:sqlite`，零外部数据库、零 Docker、零 C++ 编译依赖）。

```bash
git clone https://github.com/Genwaygenway/cn-game-ip-takedown-workbench.git
cd cn-game-ip-takedown-workbench
npm install
npm run dev
```

启动后打开浏览器访问：
- **Web 工作台**：`http://127.0.0.1:5173`
- **本地 API 服务**：`http://127.0.0.1:3789`

> **零风险试用**：打开「权利与游戏档案」页，点击**「一键填充国内游戏示例」**或**「一键填充海外游戏示例（无软著版号）」**，无需配置 SMTP、无需真实案件材料，即可体验完整建案、拆组与 PDF/EML/ZIP 离线导出流程。
> *联网说明：安装依赖后，案件整理、证据入库与材料包导出可完全离线运行；浅层在线排查、SMTP 实际发信及第三方云端 AI 另有联网要求。*

### 构建与校验
```bash
npm run catalog:validate   # 校验渠道目录 JSON 完整性与合规规则
npm run typecheck          # 前后端 TypeScript 严格类型检查
npm test                   # 运行自动化验收测试套件
npm run build              # 构建生产前端与服务端
npm start                  # 单进程启动生产服务（默认 http://127.0.0.1:3789）
```

---

## 技术架构

| 模块 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS v4 | 纯静态构建，轻量响应 |
| 后端 | Node.js 24 LTS + Fastify 5 + Zod | 默认仅绑定 `127.0.0.1` + Host/Origin 防 CSRF |
| 数据库 | Node 原生 `node:sqlite`（WAL + 外键） | 零外部数据库，支持 `VACUUM INTO` 一致性备份 |
| 文件与导出 | 内容寻址 SHA-256 Blobs + PDFKit + Nodemailer + Archiver | 离线生成中文 PDF、`.eml` 与流式 `.zip` |
| 凭证加密 | 本地 AES-256-GCM 密钥保险库 | SMTP 授权码绝不明文落库或回传前端 |

目录结构：
- [catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json) — 社区可独立 PR 维护的中国境内游戏平台渠道数据包
- [server/](./server/) — Fastify API、合规策略引擎、浅层排查、PDF/EML/ZIP/备份与 MCP Server
- [client/](./client/) — React 工作台界面
- [skills/game-ip-takedown/SKILL.md](./skills/game-ip-takedown/SKILL.md) — AI Agent 即插即用技能说明
- [tests/](./tests/) — 自动化验收测试套件

---

## 贡献、安全、免责与反馈

- 渠道核验更新与代码贡献规范见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
- 本地安全边界与私密漏洞反馈见 [SECURITY.md](./SECURITY.md)。
- 使用前请阅读 [DISCLAIMER.md](./DISCLAIMER.md)；**严禁**在任何公开 Issue、PR 或评论中上传身份证件、营业执照原件、商业合同或真实案件证据。
- **直接使用，不需要登记或加群**。发现渠道信息变动或使用卡点欢迎直接提交 Issue；觉得项目有帮助，欢迎 Star 以便后续查找。

## License 与开源承诺

本项目基于 [Apache License 2.0](./LICENSE) 开源。**公共核心承诺**：不购买任何商业服务，也可在本地免费、完整地完成维权案件整理、材料导出、提交辅助与进度跟踪；绝不设置导出次数、案件数量、水印或基础安全功能的付费墙。
