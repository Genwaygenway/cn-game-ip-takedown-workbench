import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';
import { CATALOG_VERSION } from '../db/seed.js';

const createRouteSchema = z.object({
  group_id: z.string().optional(),
  group_name: z.string().min(1).optional(),
  operator_name: z.string().optional(),
  service_name: z.string().min(1),
  category: z.string().min(1),
  procedure_type: z.string().default('RIGHTS_INFRINGEMENT'),
  strategy: z.string().min(1),
  verification_status: z.string().default('PENDING_VERIFICATION'),
  operation_status: z.string().default('ACTIVE'),
  primary_email: z.string().default(''),
  alternative_emails: z.array(z.string()).default([]),
  cc_emails: z.array(z.string()).default([]),
  conditional_email: z.string().default(''),
  conditional_email_rule: z.string().default(''),
  portal_url: z.string().default(''),
  portal_login_required: z.boolean().default(false),
  postal_address: z.string().default(''),
  official_source_url: z.string().default(''),
  verified_scope: z.string().default(''),
  subject_pattern: z.string().default(''),
  filing_guide: z.string().default(''),
  required_fields: z.array(z.string()).default([]),
  max_attachment_mb: z.number().int().min(1).max(100).default(15),
  allow_zip_upload: z.boolean().default(true),
  deadline_note: z.string().default(''),
  deadline_conflict: z.boolean().default(false),
  custom_undertaking_warning: z.string().default(''),
  can_direct_email: z.boolean().default(false),
  is_private_override: z.boolean().default(true),
});

function parseRouteRow(r: Record<string, unknown>) {
  return {
    ...r,
    alternative_emails: JSON.parse(String(r.alternative_emails || '[]')),
    cc_emails: JSON.parse(String(r.cc_emails || '[]')),
    required_fields: JSON.parse(String(r.required_fields || '[]')),
    portal_login_required: Boolean(r.portal_login_required),
    allow_zip_upload: Boolean(r.allow_zip_upload),
    deadline_conflict: Boolean(r.deadline_conflict),
    can_direct_email: Boolean(r.can_direct_email),
    is_private_override: Boolean(r.is_private_override),
  };
}

export function registerCatalogRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/catalog/groups', async () => {
    const groups = ctx.db.all('SELECT * FROM platform_groups ORDER BY name ASC');
    return groups.map((g) => ({
      ...g,
      aliases: JSON.parse(String(g.aliases || '[]')),
    }));
  });

  app.get('/api/catalog/routes', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (q.category && q.category !== 'ALL') {
      conditions.push('r.category = ?');
      params.push(q.category);
    }
    if (q.verification_status && q.verification_status !== 'ALL') {
      conditions.push('r.verification_status = ?');
      params.push(q.verification_status);
    }
    if (q.strategy && q.strategy !== 'ALL') {
      conditions.push('r.strategy = ?');
      params.push(q.strategy);
    }
    if (q.direct_email === 'true') {
      conditions.push('r.can_direct_email = 1');
    }
    if (q.search && q.search.trim()) {
      const like = `%${q.search.trim()}%`;
      conditions.push(
        '(r.service_name LIKE ? OR g.name LIKE ? OR g.aliases LIKE ? OR r.primary_email LIKE ? OR r.portal_url LIKE ? OR r.verified_scope LIKE ?)'
      );
      params.push(like, like, like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = ctx.db.all<Record<string, unknown>>(
      `SELECT r.*, g.name as group_name, g.aliases as group_aliases, g.operator_name, g.website as group_website
       FROM platform_routes r
       JOIN platform_groups g ON g.id = r.group_id
       ${where}
       ORDER BY r.category ASC, r.can_direct_email DESC, r.service_name ASC`,
      ...params
    );

    return {
      catalogVersion: CATALOG_VERSION,
      total: rows.length,
      items: rows.map((row) => ({
        ...parseRouteRow(row),
        group_aliases: JSON.parse(String(row.group_aliases || '[]')),
      })),
    };
  });

  app.get('/api/catalog/routes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = ctx.db.get<Record<string, unknown>>(
      `SELECT r.*, g.name as group_name, g.aliases as group_aliases, g.operator_name, g.website as group_website
       FROM platform_routes r
       JOIN platform_groups g ON g.id = r.group_id
       WHERE r.id = ?`,
      id
    );
    if (!row) return reply.code(404).send({ error: '渠道路由不存在' });
    return {
      ...parseRouteRow(row),
      group_aliases: JSON.parse(String(row.group_aliases || '[]')),
    };
  });

  app.post('/api/catalog/routes', async (req, reply) => {
    const parsed = createRouteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: '参数校验失败', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const now = new Date().toISOString();

    let groupId = data.group_id;
    if (!groupId) {
      if (!data.group_name) {
        return reply.code(400).send({ error: '请选择已有平台集团或填写新平台集团名称' });
      }
      groupId = shortId('grp');
      ctx.db.run(
        `INSERT INTO platform_groups (id, name, aliases, region, operator_name, website, notes, created_at, updated_at)
         VALUES (?, ?, '[]', 'CN_MAINLAND', ?, '', '用户自定义私有平台', ?, ?)`,
        groupId,
        data.group_name,
        data.operator_name ?? '',
        now,
        now
      );
    }

    const id = shortId('rt');
    ctx.db.run(
      `INSERT INTO platform_routes (
        id, group_id, service_name, category, procedure_type, strategy,
        verification_status, operation_status, primary_email, alternative_emails,
        cc_emails, conditional_email, conditional_email_rule, portal_url,
        portal_login_required, postal_address, official_source_url, verified_at,
        verified_scope, subject_pattern, filing_guide, required_fields,
        max_attachment_mb, allow_zip_upload, deadline_note, deadline_conflict,
        custom_undertaking_warning, can_direct_email, is_private_override,
        catalog_version, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      groupId,
      data.service_name,
      data.category,
      data.procedure_type,
      data.strategy,
      data.verification_status,
      data.operation_status,
      data.primary_email,
      JSON.stringify(data.alternative_emails),
      JSON.stringify(data.cc_emails),
      data.conditional_email,
      data.conditional_email_rule,
      data.portal_url,
      data.portal_login_required ? 1 : 0,
      data.postal_address,
      data.official_source_url,
      now.slice(0, 10),
      data.verified_scope,
      data.subject_pattern,
      data.filing_guide,
      JSON.stringify(data.required_fields),
      data.max_attachment_mb,
      data.allow_zip_upload ? 1 : 0,
      data.deadline_note,
      data.deadline_conflict ? 1 : 0,
      data.custom_undertaking_warning,
      data.can_direct_email ? 1 : 0,
      data.is_private_override ? 1 : 0,
      CATALOG_VERSION,
      now,
      now
    );

    logAudit(ctx.db, {
      action: 'CREATE_ROUTE',
      entityType: 'platform_route',
      entityId: id,
      summary: `新增渠道业务线：${data.service_name}（${data.primary_email || data.portal_url || '待核验'}）`,
    });

    const created = ctx.db.get<Record<string, unknown>>('SELECT * FROM platform_routes WHERE id = ?', id);
    return reply.code(201).send(parseRouteRow(created!));
  });

  app.patch('/api/catalog/routes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM platform_routes WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '渠道路由不存在' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    const primaryEmail = typeof body.primary_email === 'string' ? body.primary_email : String(existing.primary_email);
    const portalUrl = typeof body.portal_url === 'string' ? body.portal_url : String(existing.portal_url);
    const verificationStatus =
      typeof body.verification_status === 'string' ? body.verification_status : String(existing.verification_status);
    const operationStatus =
      typeof body.operation_status === 'string' ? body.operation_status : String(existing.operation_status);
    const strategy = typeof body.strategy === 'string' ? body.strategy : String(existing.strategy);
    const verifiedScope =
      typeof body.verified_scope === 'string' ? body.verified_scope : String(existing.verified_scope);
    const officialSourceUrl =
      typeof body.official_source_url === 'string' ? body.official_source_url : String(existing.official_source_url);
    const filingGuide = typeof body.filing_guide === 'string' ? body.filing_guide : String(existing.filing_guide);
    const canDirectEmail =
      typeof body.can_direct_email === 'boolean'
        ? body.can_direct_email
          ? 1
          : 0
        : Number(existing.can_direct_email);

    ctx.db.run(
      `UPDATE platform_routes
       SET primary_email = ?, portal_url = ?, verification_status = ?, operation_status = ?,
           strategy = ?, verified_scope = ?, official_source_url = ?, filing_guide = ?,
           can_direct_email = ?, verified_at = ?, is_private_override = 1, updated_at = ?
       WHERE id = ?`,
      primaryEmail,
      portalUrl,
      verificationStatus,
      operationStatus,
      strategy,
      verifiedScope,
      officialSourceUrl,
      filingGuide,
      canDirectEmail,
      now.slice(0, 10),
      now,
      id
    );

    // 关键风控：如果更新了渠道收件人或状态，将关联尚未发送的 APPROVED 投诉审批失效，强制重新审阅！
    if (primaryEmail !== String(existing.primary_email) || operationStatus !== 'ACTIVE') {
      ctx.db.run(
        `UPDATE complaints
         SET approved_snapshot_hash = '', submission_status = 'READY_FOR_REVIEW', updated_at = ?
         WHERE route_id = ? AND submission_status = 'APPROVED'`,
        now,
        id
      );
    }

    logAudit(ctx.db, {
      action: 'UPDATE_ROUTE',
      entityType: 'platform_route',
      entityId: id,
      summary: `更新渠道核验信息：${String(existing.service_name)}（核验状态：${verificationStatus}）`,
    });

    const updated = ctx.db.get<Record<string, unknown>>('SELECT * FROM platform_routes WHERE id = ?', id);
    return parseRouteRow(updated!);
  });
}
