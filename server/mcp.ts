import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import type { AppContext } from './context.js';
import { sanitizeFilename } from './services/blobs.js';
import { buildPlatformSubmissionZip } from './services/packager.js';
import { hydrateAndEvaluateComplaint, renderSnapshotArtifacts } from './services/snapshot.js';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const MCP_TOOLS = [
  {
    name: 'shallow_scan_platforms',
    description:
      '执行合规浅层排查：调用内置公开接口（Apple App Store 中国区 & 全球/美区官方 API、Steam 公开检索）自动排查疑似同名/近似名游戏并比对自家授权白名单，同时返回 Google Play（GP）、App Store 多区及境内各大商店（TapTap/小米/应用宝/九游/4399/好游快爆/7723/华为/OV/小游戏等）公开检索直达链接。',
    inputSchema: {
      type: 'object',
      required: ['keyword'],
      properties: {
        keyword: { type: 'string', description: '待排查的正版游戏名或关键词' },
        game_id: { type: 'string', description: '可选：关联已有游戏 ID 以自动加载自家授权白名单防误伤' },
        limit: { type: 'number', description: '每个公开接口返回条数上限（默认 10，最大 25）' },
      },
    },
  },
  {
    name: 'search_china_game_platforms',
    description:
      '检索 64 条游戏平台/小游戏/广告/模拟器/云游戏以及 Google Play（GP）与 Apple App Store（iOS 全球/中国区/名称争议/DMCA/Search Ads）侵权投诉业务线，返回官方邮箱、在线工单链接、核验状态与提交指引。',
    inputSchema: {
      type: 'object',
      properties: {
        search: { type: 'string', description: '关键词（如 Google Play、GP、App Store、iOS、小米、华为、OPPO、vivo、TapTap、抖音、微信、九游）' },
        category: { type: 'string', description: '可选大类过滤（GOOGLE_PLAY / IOS_STORE / OEM_STORE / ANDROID_COMMUNITY / MINIGAME_HOST / AD_NETWORK 等）' },
        direct_email_only: { type: 'boolean', description: '是否仅返回支持 SMTP 邮件直发的渠道' },
      },
    },
  },
  {
    name: 'upsert_party_and_game',
    description:
      '登记维权主体（支持国内企业/个人及海外开发商/个人）、正版游戏档案（含自家授权白名单防误伤）以及权属证明（支持无国内软著/版号的海外首发自动著作权 OVERSEAS_FIRST_PUBLICATION）。',
    inputSchema: {
      type: 'object',
      required: ['party', 'game', 'rights'],
      properties: {
        party: {
          type: 'object',
          required: ['name', 'unified_credit_code', 'contact_name'],
          properties: {
            name: { type: 'string', description: '权利人/公司法定名称（海外开发商可填英文+中文译名）' },
            party_type: { type: 'string', enum: ['COMPANY', 'INDIVIDUAL', 'OVERSEAS_COMPANY', 'OVERSEAS_INDIVIDUAL'] },
            unified_credit_code: { type: 'string', description: '统一社会信用代码 / 海外公司注册号 / 护照号' },
            contact_name: { type: 'string' },
            contact_phone: { type: 'string' },
            contact_email: { type: 'string' },
            address: { type: 'string' },
            is_agent: { type: 'boolean' },
            principal_name: { type: 'string' },
          },
        },
        game: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string', description: '正版游戏名称' },
            official_website: { type: 'string' },
            authorized_channels: { type: 'array', items: { type: 'string' }, description: '自家已授权渠道/发行商名单（防误伤）' },
            notes: { type: 'string' },
          },
        },
        rights: {
          type: 'array',
          description: '至少提供 1 项权属证明；海外游戏无国内软著时使用 OVERSEAS_FIRST_PUBLICATION（填写 Steam/App Store/Google Play 首发链接与上线日期）',
          items: {
            type: 'object',
            required: ['right_type', 'title'],
            properties: {
              right_type: {
                type: 'string',
                enum: [
                  'SOFTWARE_COPYRIGHT',
                  'ART_AUDIO_COPYRIGHT',
                  'TRADEMARK',
                  'GAME_ISBN_APPROVAL',
                  'ANTI_UNFAIR_COMPETITION',
                  'OVERSEAS_FIRST_PUBLICATION',
                  'OVERSEAS_REGISTRATION',
                ],
              },
              title: { type: 'string' },
              registration_no: { type: 'string', description: '软著号/商标号，或海外商店 AppID/首发日期' },
              owner_name: { type: 'string' },
              scope_note: { type: 'string' },
            },
          },
        },
      },
    },
  },
  {
    name: 'create_case_with_targets',
    description:
      '一站式创建维权案件、自动匹配中国法/《伯尔尼公约》法条、录入多个平台的涉嫌侵权目标，并可选导入本机证据文件（截图/PDF/后台证明）至 SHA-256 证据库。',
    inputSchema: {
      type: 'object',
      required: ['title', 'game_id', 'complainant_party_id', 'fact_type', 'summary', 'targets'],
      properties: {
        title: { type: 'string' },
        game_id: { type: 'string' },
        complainant_party_id: { type: 'string' },
        is_overseas_game: { type: 'boolean', description: '是否为海外首发无国内软著/版号游戏（true 时自动附加《伯尔尼公约》法条）' },
        fact_type: {
          type: 'string',
          enum: [
            'UNAUTH_PACKAGE',
            'ART_ASSET_COPY',
            'NAME_ICON_TRADEMARK',
            'RESKIN_SUSPECTED',
            'AD_CREATIVE_COPY',
            'CHEAT_PRIVATE_SERVER',
          ],
        },
        summary: { type: 'string' },
        requested_measures: { type: 'string' },
        whitelist_checked: { type: 'boolean' },
        targets: {
          type: 'array',
          items: {
            type: 'object',
            required: ['route_id', 'target_name'],
            properties: {
              route_id: { type: 'string', description: '来自 search_china_game_platforms 的业务线 ID（如 rt-xiaomi-game、rt-taptap-game）' },
              target_name: { type: 'string' },
              raw_url: { type: 'string' },
              platform_identifier: { type: 'string', description: '包名 / AppID / 广告ID' },
              publisher_displayed: { type: 'string' },
              comparison_note: { type: 'string' },
            },
          },
        },
        evidence_files: {
          type: 'array',
          description: '可选：本机磁盘上的证据文件绝对路径（自动入库 SHA-256 证据库）',
          items: {
            type: 'object',
            required: ['file_path', 'kind', 'title'],
            properties: {
              file_path: { type: 'string' },
              kind: { type: 'string' },
              title: { type: 'string' },
              sensitivity: { type: 'string', enum: ['PUBLIC_SENDABLE', 'REDACTED_REQUIRED', 'INTERNAL_ONLY'] },
            },
          },
        },
      },
    },
  },
  {
    name: 'split_and_prepare_complaints',
    description:
      '一键按平台业务线拆组隔离投诉、执行离线 Dry-run 与 10 项合规风控检查，并直接将各平台的正式 PDF 通知函、.eml 邮件草稿、单平台提交材料包 .zip 导出到本机目录，返回文件路径、工单复制字段与 payload_hash。',
    inputSchema: {
      type: 'object',
      required: ['case_id'],
      properties: {
        case_id: { type: 'string' },
        export_dir: { type: 'string', description: '可选：自定义导出目录绝对路径（默认 data/exports/<case_no>）' },
        template_id: { type: 'string', description: '可选：强制指定模板（如 tpl-overseas-formal-notice）' },
      },
    },
  },
  {
    name: 'list_case_complaints',
    description: '查看案件下所有已拆组的平台业务线投诉单、风控检查结果、payload_hash、工单复制字段与当前三套状态。',
    inputSchema: {
      type: 'object',
      required: ['case_id'],
      properties: {
        case_id: { type: 'string' },
      },
    },
  },
  {
    name: 'record_portal_ticket_or_receipt',
    description: '回填人工在官方在线工单提交的工单号，或归档平台回函/补正要求/被投诉方反通知。',
    inputSchema: {
      type: 'object',
      required: ['complaint_id', 'action'],
      properties: {
        complaint_id: { type: 'string' },
        action: { type: 'string', enum: ['PORTAL_SUBMITTED', 'PLATFORM_REPLY', 'SUPPLEMENT_NOTICE', 'COUNTER_NOTICE', 'REMOVAL_CONFIRM'] },
        ticket_no: { type: 'string' },
        sender_info: { type: 'string' },
        content: { type: 'string' },
      },
    },
  },
  {
    name: 'generate_followup_letter',
    description: '一键生成引用原通知编号与平台工单号的补正函、催办函、撤回函或反通知异议回应函。',
    inputSchema: {
      type: 'object',
      required: ['complaint_id', 'kind'],
      properties: {
        complaint_id: { type: 'string' },
        kind: { type: 'string', enum: ['SUPPLEMENT', 'URGE', 'WITHDRAWAL', 'COUNTER_NOTICE_REPLY'] },
      },
    },
  },
  {
    name: 'send_approved_email',
    description:
      '【严格人工确认护栏】执行测试发信（强制白名单替换）或正式 SMTP 发信。正式发信时 AI 必须先向用户展示完整收件人/目标/附件摘要并取得用户明确同意，传入 human_approved=true、expected_payload_hash 及合规确认标志，否则自动拦截。',
    inputSchema: {
      type: 'object',
      required: ['complaint_id', 'mode'],
      properties: {
        complaint_id: { type: 'string' },
        mode: { type: 'string', enum: ['test', 'real'] },
        human_approved: { type: 'boolean', description: '用户本人是否已审阅摘要并明确授权发出（正式发送必填 true）' },
        expected_payload_hash: { type: 'string', description: '用户审阅确认时的快照 payload_hash，防止内容漂移' },
        sensitive_disclosure_confirmed: { type: 'boolean', description: '确认已脱敏且知悉材料可能转送给被投诉方' },
        custom_undertaking_confirmed: { type: 'boolean', description: '如该平台存在特别承诺条款，是否已单独确认' },
        reviewer: { type: 'string' },
      },
    },
  },
];

async function executeTool(
  app: FastifyInstance,
  ctx: AppContext,
  name: string,
  args: Record<string, unknown>
): Promise<{ isError?: boolean; data: unknown }> {
  if (name === 'shallow_scan_platforms') {
    const res = await app.inject({
      method: 'POST',
      url: '/api/discovery/scan',
      payload: {
        keyword: args.keyword,
        game_id: args.game_id,
        limit: typeof args.limit === 'number' ? args.limit : 10,
      },
    });
    return { isError: res.statusCode >= 400, data: res.json() };
  }

  if (name === 'search_china_game_platforms') {
    const params = new URLSearchParams();
    if (typeof args.search === 'string' && args.search.trim()) params.set('search', args.search.trim());
    if (typeof args.category === 'string' && args.category.trim()) params.set('category', args.category.trim());
    if (args.direct_email_only === true) params.set('direct_email', 'true');
    const res = await app.inject({ method: 'GET', url: `/api/catalog/routes?${params.toString()}` });
    const body = res.json();
    return {
      data: {
        catalogVersion: body.catalogVersion,
        total: body.total,
        routes: (body.items || []).map((r: any) => ({
          id: r.id,
          group_name: r.group_name,
          service_name: r.service_name,
          category: r.category,
          strategy: r.strategy,
          verification_status: r.verification_status,
          primary_email: r.primary_email,
          cc_emails: r.cc_emails,
          conditional_email: r.conditional_email,
          portal_url: r.portal_url,
          can_direct_email: r.can_direct_email,
          filing_guide: r.filing_guide,
        })),
      },
    };
  }

  if (name === 'upsert_party_and_game') {
    const pRes = await app.inject({ method: 'POST', url: '/api/parties', payload: args.party as Record<string, unknown> });
    if (pRes.statusCode >= 400) return { isError: true, data: pRes.json() };
    const party = pRes.json();

    const gInput = (args.game ?? {}) as Record<string, unknown>;
    const gRes = await app.inject({
      method: 'POST',
      url: '/api/games',
      payload: { ...gInput, owner_party_id: party.id },
    });
    if (gRes.statusCode >= 400) return { isError: true, data: gRes.json() };
    const game = gRes.json();

    const createdRights = [];
    for (const r of (args.rights as Array<Record<string, unknown>>) || []) {
      const rRes = await app.inject({
        method: 'POST',
        url: '/api/rights',
        payload: { ...r, game_id: game.id, owner_name: r.owner_name || party.name },
      });
      if (rRes.statusCode >= 400) return { isError: true, data: rRes.json() };
      createdRights.push(rRes.json());
    }

    return { data: { party, game, rights: createdRights } };
  }

  if (name === 'create_case_with_targets') {
    const isOverseas = Boolean(args.is_overseas_game);
    const clauses = isOverseas
      ? ['lc-civil-1195', 'lc-berne-auto-copyright', 'lc-copyright-info-net']
      : ['lc-civil-1195', 'lc-copyright-info-net'];

    const cRes = await app.inject({
      method: 'POST',
      url: '/api/cases',
      payload: {
        title: args.title,
        game_id: args.game_id,
        complainant_party_id: args.complainant_party_id,
        fact_type: args.fact_type,
        summary: args.summary,
        requested_measures: args.requested_measures || '立即删除涉嫌侵权内容、停止下载分发并断开侵权链接',
        legal_clause_ids: clauses,
        whitelist_checked: Boolean(args.whitelist_checked),
      },
    });
    if (cRes.statusCode >= 400) return { isError: true, data: cRes.json() };
    const caseObj = cRes.json();

    const targets = [];
    for (const t of (args.targets as Array<Record<string, unknown>>) || []) {
      const tRes = await app.inject({
        method: 'POST',
        url: `/api/cases/${caseObj.id}/targets`,
        payload: t,
      });
      if (tRes.statusCode >= 400) return { isError: true, data: { error: '添加目标失败', target: t, detail: tRes.json() } };
      targets.push(tRes.json());
    }

    const uploadedEvidence = [];
    for (const ef of (args.evidence_files as Array<Record<string, unknown>>) || []) {
      const fp = String(ef.file_path || '');
      if (!fp || !fs.existsSync(fp)) {
        return { isError: true, data: { error: `本地证据文件不存在: ${fp}` } };
      }
      const buf = fs.readFileSync(fp);
      const eRes = await app.inject({
        method: 'POST',
        url: `/api/cases/${caseObj.id}/evidence`,
        payload: {
          kind: ef.kind || 'OTHER',
          title: ef.title || path.basename(fp),
          original_filename: path.basename(fp),
          content_base64: buf.toString('base64'),
          sensitivity: ef.sensitivity || 'PUBLIC_SENDABLE',
          allow_external_send: ef.sensitivity !== 'INTERNAL_ONLY',
        },
      });
      if (eRes.statusCode >= 400) return { isError: true, data: eRes.json() };
      uploadedEvidence.push(eRes.json());
    }

    return { data: { case: caseObj, targets, evidence: uploadedEvidence } };
  }

  if (name === 'split_and_prepare_complaints') {
    const caseId = String(args.case_id);
    const splitRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseId}/split-complaints`,
      payload: args.template_id ? { template_id: args.template_id } : {},
    });
    if (splitRes.statusCode >= 400) return { isError: true, data: splitRes.json() };
    const { complaintIds } = splitRes.json() as { complaintIds: string[] };

    const caseRow = ctx.db.get<Record<string, unknown>>('SELECT * FROM cases WHERE id = ?', caseId);
    const outRoot =
      typeof args.export_dir === 'string' && args.export_dir.trim()
        ? args.export_dir.trim()
        : path.join(ctx.dataDir, 'exports', sanitizeFilename(String(caseRow?.case_no || caseId)));
    fs.mkdirSync(outRoot, { recursive: true });

    const prepared = [];
    for (const cid of complaintIds) {
      await app.inject({ method: 'POST', url: `/api/complaints/${cid}/dry-run` });
      const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, cid, { measureMime: true });
      const artifacts = await renderSnapshotArtifacts(hydrated, ctx.blobs);

      const zipBuf = await buildPlatformSubmissionZip({
        complaintNo: String(hydrated.complaint.complaint_no),
        caseNo: String(hydrated.caseRow.case_no),
        platformGroupName: String(hydrated.group.name),
        routeServiceName: String(hydrated.route.service_name),
        portalUrl: String(hydrated.route.portal_url || ''),
        filingGuide: String(hydrated.route.filing_guide || ''),
        toEmail: hydrated.toEmail,
        ccEmails: hydrated.ccEmails,
        subject: hydrated.subject,
        bodyText: hydrated.bodyText,
        payloadHash: hydrated.payloadHash,
        pdfBuffer: artifacts.pdfBuffer,
        emlBuffer: artifacts.emlBuffer,
        targets: hydrated.targets.map((t) => ({
          target_name: String(t.target_name || ''),
          platform_identifier: String(t.platform_identifier || ''),
          raw_url: String(t.raw_url || ''),
          publisher_displayed: String(t.publisher_displayed || ''),
          discovered_at: String(t.discovered_at || ''),
          comparison_note: String(t.comparison_note || ''),
        })),
        attachments: hydrated.attachments
          .filter((a) => ctx.blobs.exists(String(a.sha256)))
          .map((a) => ({
            id: String(a.id),
            title: String(a.title || ''),
            kind: String(a.kind || ''),
            original_filename: sanitizeFilename(String(a.original_filename || 'file.bin')),
            sha256: String(a.sha256),
            buffer: ctx.blobs.get(String(a.sha256)),
          })),
      });

      const slug = sanitizeFilename(`${String(hydrated.route.id)}_${String(hydrated.complaint.complaint_no)}`);
      const pdfPath = path.join(outRoot, `${slug}.pdf`);
      const emlPath = path.join(outRoot, `${slug}.eml`);
      const zipPath = path.join(outRoot, `${slug}.zip`);
      fs.writeFileSync(pdfPath, artifacts.pdfBuffer);
      fs.writeFileSync(emlPath, artifacts.emlBuffer);
      fs.writeFileSync(zipPath, zipBuf);

      prepared.push({
        complaint_id: cid,
        complaint_no: hydrated.complaint.complaint_no,
        platform: `${hydrated.group.name} · ${hydrated.route.service_name}`,
        strategy: hydrated.route.strategy,
        to_email: hydrated.toEmail,
        cc_emails: hydrated.ccEmails,
        portal_url: hydrated.route.portal_url,
        subject: hydrated.subject,
        payload_hash: hydrated.payloadHash,
        files: { pdfPath, emlPath, zipPath },
        policy_blockers: hydrated.policy.blockers,
        policy_warnings: hydrated.policy.warnings,
        next_human_action: hydrated.toEmail
          ? '请人工审阅上述摘要与 PDF 后，确认无误再授权调用 send_approved_email（或直接用本机邮件客户端打开 .eml 发送）'
          : `该平台须走官方在线工单（${String(hydrated.route.portal_url || '')}），请上传 .zip 解压后的文件并回填工单号`,
      });
    }

    return { data: { export_dir: outRoot, count: prepared.length, complaints: prepared } };
  }

  if (name === 'list_case_complaints') {
    const res = await app.inject({ method: 'GET', url: `/api/cases/${String(args.case_id)}` });
    if (res.statusCode >= 400) return { isError: true, data: res.json() };
    const caseData = res.json();
    const details = [];
    for (const c of caseData.complaints || []) {
      const d = (await app.inject({ method: 'GET', url: `/api/complaints/${c.id}` })).json();
      details.push({
        complaint_id: c.id,
        complaint_no: c.complaint_no,
        platform: `${d.group.name} · ${d.route.service_name}`,
        submission_status: d.complaint.submission_status,
        platform_status: d.complaint.platform_status,
        platform_ticket_no: d.complaint.platform_ticket_no,
        to_email: d.rendered.toEmail,
        portal_url: d.route.portal_url,
        payload_hash: d.rendered.payloadHash,
        policy: d.policy,
        portal_copy_fields: d.portalCopyFields,
      });
    }
    return { data: { case_no: caseData.case_no, title: caseData.title, complaints: details } };
  }

  if (name === 'record_portal_ticket_or_receipt') {
    const cid = String(args.complaint_id);
    if (args.action === 'PORTAL_SUBMITTED') {
      const res = await app.inject({
        method: 'POST',
        url: `/api/complaints/${cid}/mark-portal-submitted`,
        payload: { ticket_no: args.ticket_no || '', note: args.content || '' },
      });
      return { isError: res.statusCode >= 400, data: res.json() };
    }
    const res = await app.inject({
      method: 'POST',
      url: `/api/complaints/${cid}/receipts`,
      payload: {
        receipt_type: args.action,
        ticket_no: args.ticket_no || '',
        sender_info: args.sender_info || '',
        content: args.content || '',
      },
    });
    return { isError: res.statusCode >= 400, data: res.json() };
  }

  if (name === 'generate_followup_letter') {
    const res = await app.inject({
      method: 'POST',
      url: `/api/complaints/${String(args.complaint_id)}/follow-up`,
      payload: { kind: args.kind },
    });
    return { isError: res.statusCode >= 400, data: res.json() };
  }

  if (name === 'send_approved_email') {
    const cid = String(args.complaint_id);
    if (args.mode === 'test') {
      const res = await app.inject({ method: 'POST', url: `/api/complaints/${cid}/test-send` });
      return { isError: res.statusCode >= 400, data: res.json() };
    }

    // 正式发信硬性人工确认护栏：禁止 AI 未经用户审阅确认私自发函！
    if (args.human_approved !== true) {
      return {
        isError: true,
        data: {
          error:
            '安全护栏拦截：禁止 AI 在未获用户本人明确审阅批准前正式发送侵权下架函！请先向用户完整展示收件人、涉侵权目标、诉求与附件清单，获得明确同意后再传入 human_approved: true 与 expected_payload_hash。',
        },
      };
    }

    const patchPayload: Record<string, unknown> = {};
    if (typeof args.sensitive_disclosure_confirmed === 'boolean') {
      patchPayload.sensitive_disclosure_confirmed = args.sensitive_disclosure_confirmed;
    }
    if (typeof args.custom_undertaking_confirmed === 'boolean') {
      patchPayload.custom_undertaking_confirmed = args.custom_undertaking_confirmed;
    }
    if (Object.keys(patchPayload).length > 0) {
      await app.inject({ method: 'PATCH', url: `/api/complaints/${cid}`, payload: patchPayload });
    }

    const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, cid, { measureMime: true });
    if (!args.expected_payload_hash || String(args.expected_payload_hash) !== hydrated.payloadHash) {
      return {
        isError: true,
        data: {
          error: '快照哈希不一致：待发送内容已发生变化或未提供正确的 expected_payload_hash，请重新向用户确认最新摘要！',
          current_payload_hash: hydrated.payloadHash,
        },
      };
    }

    const appRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${cid}/approve`,
      payload: { reviewer: typeof args.reviewer === 'string' ? args.reviewer : 'human-via-mcp' },
    });
    if (appRes.statusCode >= 400) return { isError: true, data: appRes.json() };

    const sendRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${cid}/send-smtp`,
      payload: { confirmedFinalSummary: true },
    });
    return { isError: sendRes.statusCode >= 400, data: sendRes.json() };
  }

  return { isError: true, data: { error: `Unknown MCP tool: ${name}` } };
}

export async function handleMcpRequest(
  app: FastifyInstance,
  ctx: AppContext,
  msg: JsonRpcRequest
): Promise<JsonRpcResponse | null> {
  if (msg.method === 'notifications/initialized') {
    return null;
  }
  const id = msg.id ?? null;

  if (msg.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'cn-game-ip-takedown-workbench', version: '0.1.0' },
      },
    };
  }

  if (msg.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (msg.method === 'tools/call') {
    const params = (msg.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const toolName = String(params.name || '');
    const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;
    try {
      const out = await executeTool(app, ctx, toolName, toolArgs);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: Boolean(out.isError),
          content: [{ type: 'text', text: JSON.stringify(out.data, null, 2) }],
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }) }],
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${msg.method}` },
  };
}

// 仅作为独立进程启动时监听 stdio JSON-RPC
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = __dirname.includes(`${path.sep}dist${path.sep}`)
    ? path.resolve(__dirname, '../../..')
    : path.resolve(__dirname, '..');
  const dataDir = process.env.WORKBENCH_DATA_DIR || path.join(rootDir, 'data');

  const { app, ctx } = await buildApp({ dataDir, logger: false });

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed) as JsonRpcRequest;
      const resp = await handleMcpRequest(app, ctx, msg);
      if (resp) {
        process.stdout.write(JSON.stringify(resp) + '\n');
      }
    } catch (err) {
      const errResp: JsonRpcResponse = {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
      };
      process.stdout.write(JSON.stringify(errResp) + '\n');
    }
  });
  rl.on('close', async () => {
    await app.close();
    process.exit(0);
  });
}
