---
name: game-ip-takedown
description: >-
  通过内置 MCP Server 自动化执行中国境内渠道以及 Google Play（GP）与 Apple App Store（iOS）游戏侵权维权工作流（支持国内软著/商标/版号游戏与海外首发无国内软著/版号游戏）：
  自动检索 64 条平台业务线、建档、建案、录入跨平台侵权目标与证据文件、按业务线拆组隔离并导出全套中文/英文 DMCA PDF/EML/ZIP 提交材料包；
  在严格获得用户人工审阅确认后，执行白名单测试发信或正式 SMTP 发函与回函跟进。
---

# 中国游戏维权与侵权下架 AI 自动化技能（game-ip-takedown）

本 Skill 配合项目内置的 MCP Server（`npm run mcp`）使用，将中国境内游戏侵权下架流程中重复的**排查、建档、建案、按业务线拆组、撰写通知函与打包导出**交由 AI 辅助完成，并把**最终法律审阅、盖章确认或在线工单登录**严格留给权利人本人拍板。

## 1. 接入 MCP 配置示例（Claude Code / Codex / Antigravity / Cursor）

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
（开发态也可用 `"command": "npm", "args": ["--prefix", "<项目绝对路径>", "run", "mcp"]`。）

## 2. 标准 AI 自动化执行流（用户只需一句话发起）

当用户说类似：
> 「我的游戏《XXX》（Steam 链接 / 软著号）被小米、TapTap、抖音小游戏盗版了，侵权链接是……截图在 ~/Desktop/evd1.png，帮我准备全部维权下架材料」

AI 按以下 5 步依次调用 MCP 工具：

0. **（可选）浅层合规排查**：如用户尚未集齐侵权链接，先调用 `shallow_scan_platforms` 通过 Apple App Store 中国区 & 全球/美区官方 API、Steam 公开检索与 Google Play / 境内渠道公开直达链接排查候选线索，交由用户确认后再入案。
1. **检索目标平台业务线**：调用 `search_china_game_platforms` 精准匹配各平台对应的业务线 `route_id`（含 Google Play 版权 DMCA / 商标 / 仿冒、Apple App Store 中国区 / 全球区 / 名称争议 / DMCA / Search Ads 及中国境内各渠道，严禁把广告素材、应用商店、小游戏、名称抢注混投）。
2. **建主体与游戏档案**：调用 `upsert_party_and_game`。
   - **国内游戏**：登记 `SOFTWARE_COPYRIGHT` / `ART_AUDIO_COPYRIGHT` / `TRADEMARK` / `GAME_ISBN_APPROVAL`。
   - **海外首发无国内软著/版号游戏**：使用 `OVERSEAS_FIRST_PUBLICATION`（在 `registration_no` 中写明 Steam/App Store/Google Play AppID 与早于盗版方的首发日期，并在 `scope_note` 说明已附海外商店后台截图与创作底稿）。
3. **建案与录入证据**：调用 `create_case_with_targets`（海外游戏设置 `is_overseas_game: true`，自动挂入《伯尔尼公约》+ 中国《著作权法》第2条/第12条），并自动将用户提供的本机截图/PDF 路径入库 SHA-256 证据库。
4. **一键拆组并导出全部材料包**：调用 `split_and_prepare_complaints`，自动生成每个平台隔离的：
   - 正式排版中文 PDF 通知函（留出盖章/签字栏，绝不伪造公章）
   - 标准 `.eml` 邮件草稿
   - 单平台完整 `.zip` 提交材料包（含逐项上传目录与 `manifest.json`）
   - 官方在线工单链接与逐字段复制清单
5. **汇报摘要并等待人工拍板（红线！）**：
   - 将每个平台的**收件人/工单入口、投诉目标、导出文件路径、风控阻塞项与 `payload_hash`** 清晰汇总给用户。
   - **绝对禁止**在未获得用户明确回复「确认发送」前调用 `send_approved_email(mode="real", human_approved=true)`。
   - 用户确认后，可先调 `send_approved_email(mode="test")` 走白名单自测，或带用户确认过的 `expected_payload_hash` 执行正式发信。
   - 收到平台工单号、补正要求或反通知时，调用 `record_portal_ticket_or_receipt` 和 `generate_followup_letter` 完成闭环跟进。
