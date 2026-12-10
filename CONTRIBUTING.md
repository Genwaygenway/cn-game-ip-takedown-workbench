# 贡献指南（CONTRIBUTING）

欢迎游戏开发者、发行运营、知产法务与开源社区开发者共同维护 **中国境内游戏平台侵权渠道目录** 与 **维权工作台代码**！

---

## 一、如何贡献 / 更新「中国境内游戏平台渠道目录」

渠道目录独立存放在 [catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json)，无需修改任何 TypeScript 代码即可通过 PR 维护。

### 渠道数据提交硬性规则（CI 自动校验）
1. **必须按「业务线 + 投诉程序」拆分**：同一大厂的不同业务（如应用商店、游戏联运、小游戏、广告买量、社区视频）必须分开建条，禁止用通用客服/商务邮箱冒充侵权专用通道。
2. **核验可追溯**：标注为 `VERIFIED_OFFICIAL` 的条目，必须填写：
   - `official_source_url`：平台公开公示该联系方式/入口的官方网页链接
   - `verified_at`：核验日期（`YYYY-MM-DD`）
   - `verified_scope`：明确适用范围与限制说明（例如是否区分游戏与应用、是否仅账号冻结时备用）
3. **未核验与历史品牌禁发**：`PENDING_VERIFICATION` 或 `HISTORICAL` 条目必须设置 `"can_direct_email": false`。
4. **隐私红线**：**禁止**提交个人微信、个人手机号、非公开内部员工邮箱或任何真实案件截图/证件。

### 本地校验命令
编辑 [catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json) 后，运行：
```bash
npm run catalog:validate
```
校验通过后即可提交 PR（或在 GitHub 使用「渠道入口新增/纠错」Issue 模板反馈）。

---

## 二、如何贡献代码

### 开发环境
- Node.js `>= 22.13`（推荐 Node 24 LTS）

```bash
npm install
npm run dev
```

### 提交 PR 前必跑检查
```bash
npm run catalog:validate
npm run typecheck
npm test
npm run build
```

### 许可说明
本项目采用 [Apache License 2.0](./LICENSE)。提交至本仓库的公开代码与公共渠道数据默认以 Apache-2.0 授权并入项目；请确保您对提交内容拥有合法贡献权利。
