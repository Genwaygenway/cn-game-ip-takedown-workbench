import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';

const partySchema = z.object({
  name: z.string().min(1),
  party_type: z.enum(['COMPANY', 'INDIVIDUAL', 'OVERSEAS_COMPANY', 'OVERSEAS_INDIVIDUAL']).default('COMPANY'),
  unified_credit_code: z.string().min(1),
  contact_name: z.string().min(1),
  contact_phone: z.string().default(''),
  contact_email: z.string().default(''),
  address: z.string().default(''),
  is_agent: z.boolean().default(false),
  principal_name: z.string().default(''),
});

const gameSchema = z.object({
  name: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  owner_party_id: z.string().optional().nullable(),
  official_website: z.string().default(''),
  authorized_channels: z.array(z.string()).default([]),
  notes: z.string().default(''),
});

const rightSchema = z.object({
  game_id: z.string().min(1),
  right_type: z.enum([
    'SOFTWARE_COPYRIGHT',
    'ART_AUDIO_COPYRIGHT',
    'TRADEMARK',
    'GAME_ISBN_APPROVAL',
    'ANTI_UNFAIR_COMPETITION',
    'OVERSEAS_FIRST_PUBLICATION',
    'OVERSEAS_REGISTRATION',
  ]),
  title: z.string().min(1),
  registration_no: z.string().default(''),
  owner_name: z.string().default(''),
  valid_from: z.string().default(''),
  valid_until: z.string().default(''),
  scope_note: z.string().default(''),
});

const authSchema = z.object({
  game_id: z.string().min(1),
  grantor_name: z.string().min(1),
  grantee_party_id: z.string().optional().nullable(),
  grantee_name: z.string().min(1),
  scope_rights: z.string().default('含维权举报与申请下架权限'),
  territory: z.string().default('中国大陆'),
  channels: z.string().default('全渠道'),
  can_enforce_takedown: z.boolean().default(true),
  valid_from: z.string().default(''),
  valid_until: z.string().default(''),
  notes: z.string().default(''),
});

export function registerAssetRoutes(app: FastifyInstance, ctx: AppContext): void {
  // === Parties ===
  app.get('/api/parties', async () => {
    return ctx.db.all('SELECT * FROM parties ORDER BY updated_at DESC').map((p) => ({
      ...p,
      is_agent: Boolean(p.is_agent),
    }));
  });

  app.post('/api/parties', async (req, reply) => {
    const parsed = partySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '主体信息不完整', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('pty');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO parties (id, name, party_type, unified_credit_code, contact_name, contact_phone, contact_email, address, is_agent, principal_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      d.name,
      d.party_type,
      d.unified_credit_code,
      d.contact_name,
      d.contact_phone,
      d.contact_email,
      d.address,
      d.is_agent ? 1 : 0,
      d.principal_name,
      now,
      now
    );
    logAudit(ctx.db, { action: 'CREATE_PARTY', entityType: 'party', entityId: id, summary: `新建维权主体：${d.name}` });
    return reply.code(201).send(ctx.db.get('SELECT * FROM parties WHERE id = ?', id));
  });

  app.delete('/api/parties/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM parties WHERE id = ?', id);
    return { ok: true };
  });

  // === Games ===
  app.get('/api/games', async () => {
    const games = ctx.db.all<Record<string, unknown>>('SELECT * FROM games ORDER BY updated_at DESC');
    const rights = ctx.db.all<Record<string, unknown>>('SELECT * FROM rights ORDER BY created_at DESC');
    const auths = ctx.db.all<Record<string, unknown>>('SELECT * FROM authorizations ORDER BY created_at DESC');

    return games.map((g) => ({
      ...g,
      aliases: JSON.parse(String(g.aliases || '[]')),
      authorized_channels: JSON.parse(String(g.authorized_channels || '[]')),
      rights: rights.filter((r) => r.game_id === g.id),
      authorizations: auths
        .filter((a) => a.game_id === g.id)
        .map((a) => ({ ...a, can_enforce_takedown: Boolean(a.can_enforce_takedown) })),
    }));
  });

  app.post('/api/games', async (req, reply) => {
    const parsed = gameSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '游戏档案参数错误', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('gam');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO games (id, name, aliases, owner_party_id, official_website, authorized_channels, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      d.name,
      JSON.stringify(d.aliases),
      d.owner_party_id ?? null,
      d.official_website,
      JSON.stringify(d.authorized_channels),
      d.notes,
      now,
      now
    );
    logAudit(ctx.db, { action: 'CREATE_GAME', entityType: 'game', entityId: id, summary: `新建游戏档案：《${d.name}》` });
    const row = ctx.db.get<Record<string, unknown>>('SELECT * FROM games WHERE id = ?', id)!;
    return reply.code(201).send({
      ...row,
      aliases: JSON.parse(String(row.aliases || '[]')),
      authorized_channels: JSON.parse(String(row.authorized_channels || '[]')),
      rights: [],
      authorizations: [],
    });
  });

  app.delete('/api/games/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM games WHERE id = ?', id);
    return { ok: true };
  });

  // === Rights ===
  app.post('/api/rights', async (req, reply) => {
    const parsed = rightSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '权属证书参数错误', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('rgt');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO rights (id, game_id, right_type, title, registration_no, owner_name, valid_from, valid_until, scope_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      d.game_id,
      d.right_type,
      d.title,
      d.registration_no,
      d.owner_name,
      d.valid_from,
      d.valid_until,
      d.scope_note,
      now
    );
    logAudit(ctx.db, { action: 'CREATE_RIGHT', entityType: 'right', entityId: id, summary: `登记权属证书：${d.title}（${d.registration_no || '无证号'}）` });
    return reply.code(201).send(ctx.db.get('SELECT * FROM rights WHERE id = ?', id));
  });

  app.delete('/api/rights/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM rights WHERE id = ?', id);
    return { ok: true };
  });

  // === Authorizations ===
  app.post('/api/authorizations', async (req, reply) => {
    const parsed = authSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '授权链参数错误', details: parsed.error.flatten() });
    const d = parsed.data;
    const id = shortId('aut');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO authorizations (id, game_id, grantor_name, grantee_party_id, grantee_name, scope_rights, territory, channels, can_enforce_takedown, valid_from, valid_until, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      d.game_id,
      d.grantor_name,
      d.grantee_party_id ?? null,
      d.grantee_name,
      d.scope_rights,
      d.territory,
      d.channels,
      d.can_enforce_takedown ? 1 : 0,
      d.valid_from,
      d.valid_until,
      d.notes,
      now
    );
    return reply.code(201).send(ctx.db.get('SELECT * FROM authorizations WHERE id = ?', id));
  });

  app.delete('/api/authorizations/:id', async (req) => {
    const { id } = req.params as { id: string };
    ctx.db.run('DELETE FROM authorizations WHERE id = ?', id);
    return { ok: true };
  });
}
