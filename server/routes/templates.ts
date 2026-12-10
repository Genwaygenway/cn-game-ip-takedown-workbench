import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';

const templateSchema = z.object({
  name: z.string().min(1),
  category: z.enum(['FORMAL_NOTICE', 'SUPPLEMENT', 'URGE', 'WITHDRAWAL', 'COUNTER_NOTICE_REPLY']),
  subject_template: z.string().min(1),
  body_template: z.string().min(1),
});

export function registerTemplateRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/templates', async () => {
    return ctx.db.all('SELECT * FROM templates ORDER BY is_builtin DESC, updated_at DESC').map((t) => ({
      ...t,
      is_builtin: Boolean(t.is_builtin),
    }));
  });

  app.post('/api/templates', async (req, reply) => {
    const parsed = templateSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '模板参数错误', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('tpl');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO templates (id, name, category, version, subject_template, body_template, is_builtin, updated_at)
       VALUES (?, ?, ?, 1, ?, ?, 0, ?)`,
      id,
      d.name,
      d.category,
      d.subject_template,
      d.body_template,
      now
    );
    logAudit(ctx.db, { action: 'CREATE_TEMPLATE', entityType: 'template', entityId: id, summary: `新建通知模板：${d.name}` });
    return reply.code(201).send(ctx.db.get('SELECT * FROM templates WHERE id = ?', id));
  });

  app.patch('/api/templates/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM templates WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '模板不存在' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const nextVersion = Number(existing.version || 1) + 1;

    ctx.db.run(
      `UPDATE templates SET name = ?, subject_template = ?, body_template = ?, version = ?, updated_at = ? WHERE id = ?`,
      typeof body.name === 'string' ? body.name : existing.name,
      typeof body.subject_template === 'string' ? body.subject_template : existing.subject_template,
      typeof body.body_template === 'string' ? body.body_template : existing.body_template,
      nextVersion,
      now,
      id
    );

    logAudit(ctx.db, {
      action: 'UPDATE_TEMPLATE',
      entityType: 'template',
      entityId: id,
      summary: `更新通知模板至 v${nextVersion}`,
    });

    return ctx.db.get('SELECT * FROM templates WHERE id = ?', id);
  });

  app.get('/api/legal-clauses', async () => {
    return ctx.db.all('SELECT * FROM legal_clauses ORDER BY id ASC').map((lc) => ({
      ...lc,
      applicable_facts: JSON.parse(String(lc.applicable_facts || '[]')),
    }));
  });
}
