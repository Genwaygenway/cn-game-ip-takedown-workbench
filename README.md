# CN Game IP Takedown Workbench

**English** | [**简体中文**](./README_ZH.md) | [**Live Route Explorer (No Install)**](https://genwaygenway.github.io/cn-game-ip-takedown-workbench/) | [**64-Route Table**](./docs/CATALOG.md)

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D22.13%20%7C%2024%20LTS-339933.svg)](https://nodejs.org/)
[![Local First](https://img.shields.io/badge/Architecture-Local--First%20SQLite-4f46e5.svg)](#quick-start)
[![Live Catalog](https://img.shields.io/badge/Live_Directory-64_CN%2BGP%2BiOS_Routes-0ea5e9.svg)](https://genwaygenway.github.io/cn-game-ip-takedown-workbench/)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-genwaygenway-cn-game-ip-takedown-workbench-c2f22a6d/badge.svg)](https://www.tensorblock.co/mcp/servers/github-genwaygenway-cn-game-ip-takedown-workbench-c2f22a6d)

> **Prepare evidence and platform-specific complaint packages locally.**
> Open source (Apache-2.0). Human-reviewed submissions. No removal guarantee.

A local-first workbench for game developers, indie studios, publishers, and legal ops who found a suspected unauthorized copy of their game on platforms in mainland China and need to identify the right service route, organize ownership & infringement evidence, and export compliant Chinese-language takedown notices.

---

## 30-Second Walkthrough (Fictional Demo)

> Watch how a fictional overseas indie game (*Neon Hollow*) pairs earliest-release proof with separate mainland China complaint routes and exports a Simplified Chinese notice offline (synthetic English narration, fictional sample data only).

https://github.com/user-attachments/assets/8254cf68-2e4e-452e-9cce-51a4587d695c

---

## Screenshots (Fictional Demo Data)

> All screenshots below use the built-in fictional overseas indie game demo (`Aurora Pixel Studio LLC` / `Neon Hollow`) with zero real credentials or private case files.

### 1. Overseas Rights Holder & Berne Convention Ownership Setup (No Domestic 软著/ISBN Required)
![Overseas rights holder and ownership setup](./docs/screenshots/en-01-overseas-assets.png)

### 2. Multi-Platform Evidence Vault & Per-Service Isolated Complaint Splitting
![Multi-platform isolated complaint splitting](./docs/screenshots/en-02-split-complaints.png)

### 3. 11-Point `SubmissionPolicy` Guardrails, Snapshot Hash Lock & Offline Dry-Run / Export
![SubmissionPolicy checks and offline export](./docs/screenshots/en-03-review-and-export.png)

---

## Who Is This For (and What It Does Not Do)

**Useful when:**
- You discovered a suspected unauthorized copy, asset theft, trademark/name clash, or pirated build of your game on a Chinese Android store, game box, mini-game host, emulator, PC store, **Google Play (GP)**, or **Apple App Store (iOS Global & CN)**.
- You do not know which specific business unit handles copyright notices (e.g., Xiaomi Game vs. Xiaomi App Store, Huawei online portal vs. conditional frozen-account email, Douyin Mini-Game copyright vs. trademark CC rules).
- You are an **overseas indie developer** without a Chinese software copyright registration (软著) or ISBN (版号) and want to organize overseas release proof into a structured Chinese-language notice.

**What it explicitly does NOT do:**
- It does **not** automatically judge whether infringement legally occurred, and does **not** guarantee platform acceptance or removal.
- It is **not** legal advice and does **not** generate lawyer's letters (律师函).
- Platform names are listed solely to describe complaint-routing compatibility; listing a platform implies no partnership, endorsement, or allegation against that platform.

---

## Important Note for Overseas Developers

### 1. No Chinese Copyright Registration / ISBN?
Not having a Chinese software copyright registration (软著) or publishing license (版号) **does not automatically mean you lack copyright protection in China**. Under applicable PRC Copyright Law (Articles 2 & 12) and international treaties including the **Berne Convention**, eligible foreign works are protected without mandatory domestic registration formalities.

However, **copyright protection, China publishing permission, and individual platform review standards are separate questions**. Platforms still evaluate identity, ownership, and infringement evidence, and stricter portals may request translations or notarized/apostilled documents if a dispute or counter-notice arises.

This workbench includes:
- Overseas entity types (`OVERSEAS_COMPANY` / `OVERSEAS_INDIVIDUAL`),
- `OVERSEAS_FIRST_PUBLICATION` rights records (e.g., Steamworks / App Store Connect / Google Play Console earliest release proof & Git/source history),
- A dedicated **Berne Convention Chinese-language takedown letter template** automatically selected when no domestic 软著 is registered.

### 2. Multilingual Web UI (10 Languages) + Compliant Chinese Notice Export
- **10-Language Web UI**: Built-in instant language switcher (and `?lang=en` URL support) covering **English, 简体中文, 繁體中文, 日本語, 한국어, Español, Deutsch, Français, Português (BR), and Русский** — auto-detecting your browser locale and defaulting to English for international developers.
- **Compliant Chinese Output**: The generated formal PDF / `.eml` takedown letters remain in **Simplified Chinese**, which mainland China platform review teams expect.
- You can inspect the structured catalog JSON ([catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json)), run the built-in **fictional overseas indie demo**, or drive the workflow via the built-in **MCP Server** (`server/mcp.ts`).

---

## Key Capabilities

1. **Community-Maintained Platform Directory ([catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json))**
   - **32 platform groups, 64 service-specific business-line records** covering mainland China stores (Xiaomi, Huawei, OPPO/HeyTap, vivo, Honor, TapTap, 9Game, Tencent MyApp / WeChat Mini-Game / QQ Mini-Game / WeGame / Tencent Ads, Douyin Mini-Game / Ocean Engine, 4399, Hykb/3839, Bilibili, 7723, Kuaishou, Alipay) plus **Google Play (Copyright/DMCA, Registered Trademark, Impersonation/Copycat)** and **Apple App Store (iOS CN, Global Content Dispute, App Name Dispute, Legal DMCA `copyrightnotices@apple.com`, Search Ads)**.
   - Separately tracks **routing strategy** (direct email, required CC, single-select alternative, portal-only, portal-primary with conditional email fallback), **verification status**, and **operational status**. Not every record is verified or directly emailable—unverified and historical routes are blocked from direct SMTP sending.
2. **Evidence Vault, Isolation & Compliance Guardrails**
   - Content-addressed local storage (`data/blobs/<sha256>`) with sensitivity tags (`INTERNAL_ONLY` files are blocked from external export).
   - Authorized-channel whitelist check to help prevent accidental takedowns of legitimate publishing partners.
   - Splits one multi-platform case into strictly isolated per-service complaints — automatically selecting **Simplified Chinese notices** for mainland China platforms and **English DMCA (17 U.S.C. § 512(c)(3)) / Trademark Dispute templates** for Google Play and global iOS App Store routes.
   - Immutable submission snapshots bound to `payload_hash`—editing recipients, text, or attachments automatically invalidates prior approval.
   - Offline export of **formal PDF letters** (leaving a clean signature/seal box; never forging stamps), **RFC-5322 `.eml` drafts**, **per-platform `.zip` submission kits** (with `manifest.json`), and **one-click portal field copy**.
3. **Compliant Shallow Discovery + Extensible `DiscoveryProvider` Plugin API**
   - Uses official public Apple iTunes Search API (`country=cn` & `country=us`) and Steam Store search API with automatic whitelist flagging, plus public search shortcuts for Google Play, Apple App Store, and major Chinese channels, with URL-to-route auto-inference (including `play.google.com` package IDs and `apps.apple.com` region/App ID detection).
   - Does **not** bypass logins, CAPTCHAs, or anti-bot protections. Deeper monitoring can be added via the `DiscoveryProvider` interface in [server/services/discovery.ts](./server/services/discovery.ts).
4. **Built-in Stdio MCP Server & AI Skill**
   - Exposes 9 structured MCP tools in [server/mcp.ts](./server/mcp.ts) (see [skills/game-ip-takedown/SKILL.md](./skills/game-ip-takedown/SKILL.md)).
   - AI can assist with shallow scanning, case setup, business-line splitting, and offline PDF/EML/ZIP export; formal SMTP sending (`send_approved_email`) enforces `human_approved: true` and an exact `expected_payload_hash` match.
5. **Three-Axis Status Tracking & Consistent Backup**
   - Separates **Submission Status** (`SMTP accepted ≠ platform accepted`), **Platform Processing Status** (supports supplement, urge, withdrawal, and counter-notice replies), and **Target Live Observation** (a single 404 is never auto-marked as takedown success).

---

## Quick Start

Requires **Node.js `>= 22.13`** (**Node 24 LTS** recommended—uses built-in `node:sqlite` with zero external database, Docker, or native C++ build requirements).

```bash
git clone https://github.com/Genwaygenway/cn-game-ip-takedown-workbench.git
cd cn-game-ip-takedown-workbench
npm install
npm run dev
```

Open **`http://127.0.0.1:5173`** in your browser (local API runs on `http://127.0.0.1:3789`, bound to loopback with Host/Origin CSRF checks).

- **Try safely with fictional data**: Open the **Rights & Game Assets** tab and click **"Load Overseas Indie Demo (No CN Reg/ISBN)"** to walk through case creation, splitting, and offline PDF/EML/ZIP export without configuring SMTP or uploading any real documents.
- **Offline vs. Network**: After `npm install`, case management and PDF/EML/ZIP exports run completely offline without SMTP. Shallow API discovery, real SMTP sending, and third-party cloud AI assistants require network access.

### Production Build & Verification
```bash
npm run catalog:validate   # Validate platform catalog JSON schema & governance rules
npm run typecheck          # Strict TypeScript check (server & client)
npm test                   # Run automated acceptance test suite
npm run build              # Build client bundle and server JS
npm start                  # Serve API + built UI on http://127.0.0.1:3789
```

### Optional MCP Server Configuration
```json
{
  "mcpServers": {
    "cn-game-ip-takedown": {
      "command": "node",
      "args": ["/abs/path/to/cn-game-ip-takedown-workbench/dist/server/server/mcp.js"]
    }
  }
}
```

---

## Privacy, Contributing & License

- **Never upload real identity documents, passports, corporate certificates, contracts, or private case evidence to GitHub Issues, PRs, or comments.**
- Found an outdated Chinese platform contact or workflow change? Open a [Catalog Update Issue](./.github/ISSUE_TEMPLATE/catalog-update.yml) or submit a PR to [catalog/cn-game-platforms.json](./catalog/cn-game-platforms.json) with an official public source URL (no TypeScript changes required). See [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), and [DISCLAIMER.md](./DISCLAIMER.md).
- **Apache License 2.0** ([LICENSE](./LICENSE)): All local case management, catalog browsing, compliance checks, and PDF/EML/ZIP export workflows remain free and open source without export limits, watermarks, or paywalls.
