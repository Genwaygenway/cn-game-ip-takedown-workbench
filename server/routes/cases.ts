import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';
import { sanitizeFilename } from '../services/blobs.js';
import { createImmutableSnapshot } from '../services/snapshot.js';

const createCaseSchema = z.object({
  title: z.string().min(1),
  game_id: z.string().optional().nullable(),
  complainant_party_id: z.string().optional().nullable(),
  fact_type: z.enum([
    'UNAUTH_PACKAGE',
    'ART_ASSET_COPY',
    'NAME_ICON_TRADEMARK',
    'RESKIN_SUSPECTED',
    'AD_CREATIVE_COPY',
    'CHEAT_PRIVATE_SERVER',
  ]),
  summary: z.string().default(''),
  requested_measures: z.string().default('删除侵权内容、停止下载分发并断开侵权链接'),
  legal_clause_ids: z.array(z.string()).default(['lc-civil-1195']),
  whitelist_checked: z.boolean().default(false),
  whitelist_check_note: z.string().default(''),
});

const createTargetSchema = z.object({
  route_id: z.string().min(1),
  target_name: z.string().min(1),
  target_type: z.string().default('APP_PACKAGE'),
  raw_url: z.string().default(''),
  platform_identifier: z.string().default(''),
  publisher_displayed: z.string().default(''),
  discovered_at: z.string().optional(),
  comparison_note: z.string().default(''),
});

function normalizeTargetKey(routeId: string, identifier: string, rawUrl: string): string {
  const cleanId = identifier.trim().toLowerCase();
  if (cleanId) return `${routeId}::id::${cleanId}`;
  return `${routeId}::url::${rawUrl.trim().toLowerCase()}`;
}

export function registerCaseRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/cases', async () => {
    const cases = ctx.db.all<Record<string, unknown>>(
      `SELECT c.*, g.name as game_name, p.name as complainant_name,
        (SELECT COUNT(*) FROM targets t WHERE t.case_id = c.id) as target_count,
        (SELECT COUNT(*) FROM complaints cp WHERE cp.case_id = c.id) as complaint_count,
        (SELECT COUNT(*) FROM evidence_files ef WHERE ef.case_id = c.id) as evidence_count
       FROM cases c
       LEFT JOIN games g ON g.id = c.game_id
       LEFT JOIN parties p ON p.id = c.complainant_party_id
       ORDER BY c.updated_at DESC`
    );
    return cases.map((c) => ({
      ...c,
      legal_clause_ids: JSON.parse(String(c.legal_clause_ids || '[]')),
      whitelist_checked: Boolean(c.whitelist_checked),
    }));
  });

  app.get('/api/cases/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const caseRow = ctx.db.get<Record<string, unknown>>('SELECT * FROM cases WHERE id = ?', id);
    if (!caseRow) return reply.code(404).send({ error: '案件不存在' });

    const targets = ctx.db.all<Record<string, unknown>>(
      `SELECT t.*, r.service_name, r.category, r.strategy, r.verification_status, g.name as platform_group_name
       FROM targets t
       JOIN platform_routes r ON r.id = t.route_id
       JOIN platform_groups g ON g.id = r.group_id
       WHERE t.case_id = ?
       ORDER BY t.created_at ASC`,
      id
    );

    const evidence = ctx.db.all<Record<string, unknown>>(
      'SELECT * FROM evidence_files WHERE case_id = ? ORDER BY created_at DESC',
      id
    );

    const complaints = ctx.db.all<Record<string, unknown>>(
      `SELECT cp.*, r.service_name, r.category, r.strategy, r.verification_status, r.portal_url,
              g.name as platform_group_name,
              (SELECT COUNT(*) FROM complaint_targets ct WHERE ct.complaint_id = cp.id) as target_count
       FROM complaints cp
       JOIN platform_routes r ON r.id = cp.route_id
       JOIN platform_groups g ON g.id = r.group_id
       WHERE cp.case_id = ?
       ORDER BY cp.created_at DESC`,
      id
    );

    return {
      ...caseRow,
      legal_clause_ids: JSON.parse(String(caseRow.legal_clause_ids || '[]')),
      whitelist_checked: Boolean(caseRow.whitelist_checked),
      targets,
      evidence: evidence.map((e) => ({ ...e, allow_external_send: Boolean(e.allow_external_send) })),
      complaints,
    };
  });

  app.post('/api/cases', async (req, reply) => {
    const parsed = createCaseSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '案件参数错误', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('cas');
    const now = new Date().toISOString();
    const caseNo = `IP-${now.slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    ctx.db.run(
      `INSERT INTO cases (id, case_no, title, game_id, complainant_party_id, fact_type, summary, requested_measures, legal_clause_ids, whitelist_checked, whitelist_check_note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
      id,
      caseNo,
      d.title,
      d.game_id ?? null,
      d.complainant_party_id ?? null,
      d.fact_type,
      d.summary,
      d.requested_measures,
      JSON.stringify(d.legal_clause_ids),
      d.whitelist_checked ? 1 : 0,
      d.whitelist_check_note,
      now,
      now
    );

    logAudit(ctx.db, { action: 'CREATE_CASE', entityType: 'case', entityId: id, summary: `创建维权案件 ${caseNo}：${d.title}` });
    return reply.code(201).send(ctx.db.get('SELECT * FROM cases WHERE id = ?', id));
  });

  app.patch('/api/cases/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM cases WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '案件不存在' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    ctx.db.run(
      `UPDATE cases
       SET title = ?, game_id = ?, complainant_party_id = ?, fact_type = ?, summary = ?,
           requested_measures = ?, legal_clause_ids = ?, whitelist_checked = ?,
           whitelist_check_note = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      typeof body.title === 'string' ? body.title : existing.title,
      body.game_id !== undefined ? body.game_id : existing.game_id,
      body.complainant_party_id !== undefined ? body.complainant_party_id : existing.complainant_party_id,
      typeof body.fact_type === 'string' ? body.fact_type : existing.fact_type,
      typeof body.summary === 'string' ? body.summary : existing.summary,
      typeof body.requested_measures === 'string' ? body.requested_measures : existing.requested_measures,
      Array.isArray(body.legal_clause_ids) ? JSON.stringify(body.legal_clause_ids) : existing.legal_clause_ids,
      typeof body.whitelist_checked === 'boolean' ? (body.whitelist_checked ? 1 : 0) : existing.whitelist_checked,
      typeof body.whitelist_check_note === 'string' ? body.whitelist_check_note : existing.whitelist_check_note,
      typeof body.status === 'string' ? body.status : existing.status,
      now,
      id
    );
    return ctx.db.get('SELECT * FROM cases WHERE id = ?', id);
  });

  // === Targets (raw_url preserved + normalized dedup key) ===
  app.post('/api/cases/:id/targets', async (req, reply) => {
    const { id: caseId } = req.params as { id: string };
    const parsed = createTargetSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '侵权目标参数错误', details: parsed.error.flatten() });
    const d = parsed.data;

    const route = ctx.db.get('SELECT id FROM platform_routes WHERE id = ?', d.route_id);
    if (!route) return reply.code(400).send({ error: '所选平台业务线不存在' });

    const normKey = normalizeTargetKey(d.route_id, d.platform_identifier, d.raw_url);
    const dup = ctx.db.get<{ id: string }>(
      'SELECT id FROM targets WHERE case_id = ? AND normalized_key = ? AND normalized_key != ?',
      caseId,
      normKey,
      `${d.route_id}::url::`
    );
    if (dup) {
      return reply.code(409).send({ error: '本案在该业务线下已存在相同标识符/链接的侵权目标（已防重）' });
    }

    const targetId = shortId('tgt');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO targets (id, case_id, route_id, target_name, target_type, raw_url, normalized_key, platform_identifier, publisher_displayed, discovered_at, comparison_note, observation_status, last_observed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ONLINE_CONFIRMED', ?, ?)`,
      targetId,
      caseId,
      d.route_id,
      d.target_name,
      d.target_type,
      d.raw_url,
      normKey,
      d.platform_identifier,
      d.publisher_displayed,
      d.discovered_at || now,
      d.comparison_note,
      now,
      now
    );

    ctx.db.run(
      `INSERT INTO target_observations (id, target_id, status, note, observer, observed_at)
       VALUES (?, ?, 'ONLINE_CONFIRMED', '初次取证发现', 'local-user', ?)`,
      shortId('obs'),
      targetId,
      now
    );

    return reply.code(201).send(ctx.db.get('SELECT * FROM targets WHERE id = ?', targetId));
  });

  app.delete('/api/targets/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM targets WHERE id = ?', id);
    return { ok: true };
  });

  // 记录目标线上真实复核状态（严防把一次 404 直接认定为维权成功！）
  app.post('/api/targets/:id/observations', async (req, reply) => {
    const { id: targetId } = req.params as { id: string };
    const target = ctx.db.get('SELECT * FROM targets WHERE id = ?', targetId);
    if (!target) return reply.code(404).send({ error: '侵权目标不存在' });

    const body = z
      .object({
        status: z.enum([
          'ONLINE_CONFIRMED',
          'TEMPORARILY_UNAVAILABLE_404',
          'REMOVED_VERIFIED',
          'RECTIFIED_VERIFIED',
          'STILL_ONLINE',
        ]),
        note: z.string().default(''),
      })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '复核状态参数无效' });

    const now = new Date().toISOString();
    const obsId = shortId('obs');
    ctx.db.run(
      `INSERT INTO target_observations (id, target_id, status, note, observer, observed_at)
       VALUES (?, ?, ?, ?, 'local-user', ?)`,
      obsId,
      targetId,
      body.data.status,
      body.data.note,
      now
    );
    ctx.db.run(
      'UPDATE targets SET observation_status = ?, last_observed_at = ? WHERE id = ?',
      body.data.status,
      now,
      targetId
    );

    logAudit(ctx.db, {
      action: 'OBSERVE_TARGET',
      entityType: 'target',
      entityId: targetId,
      summary: `目标复核更新为 ${body.data.status}（${body.data.note || '无备注'}）`,
    });

    return {
      ok: true,
      observation: ctx.db.get('SELECT * FROM target_observations WHERE id = ?', obsId),
      warning:
        body.data.status === 'TEMPORARILY_UNAVAILABLE_404'
          ? '注意：页面暂时 404 不代表维权成功，系统不会自动结案，请结合平台回函与二次人工复核确认下架。'
          : undefined,
    };
  });

  // === Evidence Upload (Content-addressed SHA-256 original vault) ===
  app.post('/api/cases/:id/evidence', async (req, reply) => {
    const { id: caseId } = req.params as { id: string };
    const caseRow = ctx.db.get('SELECT id FROM cases WHERE id = ?', caseId);
    if (!caseRow) return reply.code(404).send({ error: '案件不存在' });

    let filename = 'evidence.bin';
    let mimeType = 'application/octet-stream';
    let buffer: Buffer | null = null;
    const fields: Record<string, string> = {};

    if (req.isMultipart()) {
      const parts = req.parts();
      for await (const part of parts) {
        if (part.type === 'file') {
          filename = sanitizeFilename(part.filename || 'evidence.bin');
          mimeType = part.mimetype || 'application/octet-stream';
          buffer = await part.toBuffer();
        } else {
          fields[part.fieldname] = String(part.value ?? '');
        }
      }
    } else {
      const body = (req.body ?? {}) as Record<string, unknown>;
      filename = sanitizeFilename(String(body.original_filename || 'evidence.txt'));
      mimeType = String(body.mime_type || 'text/plain');
      const contentBase64 = typeof body.content_base64 === 'string' ? body.content_base64 : '';
      const contentText = typeof body.content_text === 'string' ? body.content_text : '';
      buffer = contentBase64 ? Buffer.from(contentBase64, 'base64') : Buffer.from(contentText, 'utf8');
      for (const k of ['kind', 'title', 'sensitivity', 'allow_external_send', 'proves_right_id', 'capture_note']) {
        if (body[k] !== undefined) fields[k] = String(body[k]);
      }
    }

    if (!buffer || buffer.length === 0) {
      return reply.code(400).send({ error: '请上传非空证据文件' });
    }
    if (buffer.length > 50 * 1024 * 1024) {
      return reply.code(400).send({ error: '单文件大小超过 50MB 安全上限' });
    }

    const stored = ctx.blobs.put(buffer);
    const id = shortId('evd');
    const now = new Date().toISOString();
    const sensitivity = fields.sensitivity || 'PUBLIC_SENDABLE';
    const allowSend = sensitivity === 'INTERNAL_ONLY' ? 0 : fields.allow_external_send === 'false' ? 0 : 1;

    ctx.db.run(
      `INSERT INTO evidence_files (id, case_id, kind, title, original_filename, mime_type, size_bytes, sha256, sensitivity, allow_external_send, proves_right_id, capture_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      caseId,
      fields.kind || 'OTHER',
      fields.title || filename,
      filename,
      mimeType,
      stored.sizeBytes,
      stored.sha256,
      sensitivity,
      allowSend,
      fields.proves_right_id || null,
      fields.capture_note || '',
      now
    );

    logAudit(ctx.db, {
      action: 'UPLOAD_EVIDENCE',
      entityType: 'evidence',
      entityId: id,
      summary: `入库证据原件 ${filename}（${stored.sizeBytes} bytes, SHA-256: ${stored.sha256.slice(0, 12)}）`,
      payloadHash: stored.sha256,
    });

    return reply.code(201).send(ctx.db.get('SELECT * FROM evidence_files WHERE id = ?', id));
  });

  app.get('/api/evidence/:id/download', async (req, reply) => {
    const { id } = req.params as { id: string };
    const evd = ctx.db.get<Record<string, unknown>>('SELECT * FROM evidence_files WHERE id = ?', id);
    if (!evd) return reply.code(404).send({ error: '证据不存在' });
    const buf = ctx.blobs.get(String(evd.sha256));
    const safeName = encodeURIComponent(sanitizeFilename(String(evd.original_filename)));
    return reply
      .header('Content-Type', 'application/octet-stream')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${safeName}`)
      .send(buf);
  });

  app.delete('/api/evidence/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM evidence_files WHERE id = ?', id);
    return { ok: true };
  });

  // === 核心功能：一键按平台业务线拆组生成各自隔离的独立投诉 ===
  app.post('/api/cases/:id/split-complaints', async (req, reply) => {
    const { id: caseId } = req.params as { id: string };
    const caseRow = ctx.db.get<Record<string, unknown>>('SELECT * FROM cases WHERE id = ?', caseId);
    if (!caseRow) return reply.code(404).send({ error: '案件不存在' });

    const targets = ctx.db.all<Record<string, unknown>>(
      'SELECT * FROM targets WHERE case_id = ? ORDER BY created_at ASC',
      caseId
    );
    if (targets.length === 0) {
      return reply.code(400).send({ error: '请先在案件中添加至少 1 个涉嫌侵权目标' });
    }

    // 按 route_id 分组，实现跨平台业务线严格材料隔离
    const byRoute = new Map<string, Array<Record<string, unknown>>>();
    for (const t of targets) {
      const rid = String(t.route_id);
      const list = byRoute.get(rid) ?? [];
      list.push(t);
      byRoute.set(rid, list);
    }

    const sendableEvidence = ctx.db
      .all<{ id: string }>(
        "SELECT id FROM evidence_files WHERE case_id = ? AND allow_external_send = 1 AND sensitivity != 'INTERNAL_ONLY'",
        caseId
      )
      .map((e) => e.id);

    const createdOrUpdated: string[] = [];
    const now = new Date().toISOString();
    const reqBody = (req.body ?? {}) as { template_id?: string };

    // 按平台业务线自动选择最合适的通知函模板（用户未手动强制指定 template_id 时）：
    // - Google Play (GP) 与 Apple App Store (iOS 全球区 / DMCA / 名称争议 / Search Ads)：自动选用英文 DMCA 或 Trademark 模板
    // - 国内渠道且仅登记海外首发权属（无国内软著）：自动选用《伯尔尼公约》中文海外首发模板
    const forcedTemplateId = reqBody.template_id?.trim() || '';
    let cnDefaultTemplateId = forcedTemplateId || 'tpl-formal-notice';
    if (!forcedTemplateId && caseRow.game_id) {
      const gameRights = ctx.db.all<{ right_type: string }>(
        'SELECT right_type FROM rights WHERE game_id = ?',
        caseRow.game_id
      );
      const hasOverseas = gameRights.some(
        (r) => r.right_type === 'OVERSEAS_FIRST_PUBLICATION' || r.right_type === 'OVERSEAS_REGISTRATION'
      );
      const hasDomesticSoft = gameRights.some((r) => r.right_type === 'SOFTWARE_COPYRIGHT');
      if (hasOverseas && !hasDomesticSoft) {
        cnDefaultTemplateId = 'tpl-overseas-formal-notice';
      }
    }

    const resolveRouteTemplateId = (route: Record<string, unknown>): string => {
      if (forcedTemplateId) return forcedTemplateId;
      const category = String(route.category || '');
      const routeIdStr = String(route.id || '');
      const procedureType = String(route.procedure_type || '');
      const isGlobalGpOrIos =
        category === 'GOOGLE_PLAY' ||
        (category === 'IOS_STORE' && routeIdStr !== 'rt-apple-appstore-cn');
      if (isGlobalGpOrIos) {
        if (procedureType === 'NAME_TRADEMARK_CLAIM') {
          return 'tpl-gp-ios-trademark-notice';
        }
        return 'tpl-gp-ios-dmca-notice';
      }
      return cnDefaultTemplateId;
    };

    for (const [routeId, routeTargets] of byRoute.entries()) {
      const route = ctx.db.get<Record<string, unknown>>('SELECT * FROM platform_routes WHERE id = ?', routeId);
      if (!route) continue;

      const routeTemplateId = resolveRouteTemplateId(route);

      let existing = ctx.db.get<{ id: string }>(
        'SELECT id FROM complaints WHERE case_id = ? AND route_id = ?',
        caseId,
        routeId
      );

      let complaintId: string;
      if (!existing) {
        complaintId = shortId('cmp');
        const complaintNo = `CMP-${now.slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
        const strategy = String(route.strategy);
        // 关键风控（华为/Google Play/Apple 等条件备用渠道）：普通场景默认不自动填充 conditional_email！
        const defaultTo =
          strategy === 'PORTAL_ONLY' || strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' || strategy === 'UNAVAILABLE_PENDING'
            ? ''
            : String(route.primary_email || '');
        const defaultCc = JSON.parse(String(route.cc_emails || '[]'));

        ctx.db.run(
          `INSERT INTO complaints (
            id, case_id, route_id, complaint_no, template_id, selected_channel_mode,
            selected_to_email, selected_cc_emails, selected_evidence_ids,
            submission_status, platform_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'AUTO', ?, ?, ?, 'DRAFT', 'NOT_SUBMITTED', ?, ?)`,
          complaintId,
          caseId,
          routeId,
          complaintNo,
          routeTemplateId,
          defaultTo,
          JSON.stringify(defaultCc),
          JSON.stringify(sendableEvidence),
          now,
          now
        );
      } else {
        complaintId = existing.id;
      }

      for (const t of routeTargets) {
        ctx.db.run(
          'INSERT OR IGNORE INTO complaint_targets (complaint_id, target_id) VALUES (?, ?)',
          complaintId,
          String(t.id)
        );
      }

      await createImmutableSnapshot(ctx.db, ctx.blobs, complaintId, 'FORMAL_NOTICE');
      createdOrUpdated.push(complaintId);
    }

    logAudit(ctx.db, {
      action: 'SPLIT_COMPLAINTS',
      entityType: 'case',
      entityId: caseId,
      summary: `按业务线拆组生成 ${createdOrUpdated.length} 份隔离投诉单`,
    });

    return {
      ok: true,
      count: createdOrUpdated.length,
      complaintIds: createdOrUpdated,
    };
  });
}
