import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';
import {
  applyWhitelistFlag,
  buildChannelSearchMatrix,
  inferRouteFromUrl,
  type DiscoveryLead,
} from '../services/discovery.js';

const scanSchema = z.object({
  keyword: z.string().min(1),
  game_id: z.string().optional(),
  provider_ids: z.array(z.string()).optional(),
  limit: z.number().int().min(1).max(25).default(12),
});

const promoteSchema = z.object({
  case_id: z.string().min(1),
  leads: z
    .array(
      z.object({
        route_id: z.string().min(1),
        target_name: z.string().min(1),
        target_type: z.string().default('APP_PACKAGE'),
        raw_url: z.string().default(''),
        platform_identifier: z.string().default(''),
        publisher_displayed: z.string().default(''),
        comparison_note: z.string().default(''),
      })
    )
    .min(1),
});

export function registerDiscoveryRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/discovery/providers', async () => {
    return {
      providers: ctx.discovery.list().map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        kind: p.kind,
        defaultEnabled: p.defaultEnabled,
      })),
      extensionNote:
        '内置仅提供合法公开接口与公开检索直达的浅层排查；如需微信/抖音小游戏或买量广告深层巡检，请实现 DiscoveryProvider 接口并通过 ctx.discovery.register() 自行接入。',
    };
  });

  app.post('/api/discovery/scan', async (req, reply) => {
    const parsed = scanSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: '请输入排查关键词', details: parsed.error.flatten() });
    }
    const { keyword, game_id, provider_ids, limit } = parsed.data;

    let authorizedChannels: string[] = [];
    if (game_id) {
      const game = ctx.db.get<{ authorized_channels: string }>('SELECT authorized_channels FROM games WHERE id = ?', game_id);
      if (game) {
        try {
          authorizedChannels = JSON.parse(game.authorized_channels || '[]');
        } catch {
          authorizedChannels = [];
        }
      }
    }

    const selectedProviders = ctx.discovery
      .list()
      .filter((p) => (provider_ids && provider_ids.length > 0 ? provider_ids.includes(p.id) : p.defaultEnabled));

    const fetchFn = ctx.fetchFn ?? fetch;
    const leads: DiscoveryLead[] = [];
    const providerReports: Array<{ id: string; name: string; ok: boolean; count: number; error?: string }> = [];

    for (const provider of selectedProviders) {
      try {
        const rawLeads = await provider.scan({ keyword: keyword.trim(), limit, fetchFn });
        const flagged = applyWhitelistFlag(rawLeads, authorizedChannels);
        leads.push(...flagged);
        providerReports.push({ id: provider.id, name: provider.name, ok: true, count: flagged.length });
      } catch (err) {
        providerReports.push({
          id: provider.id,
          name: provider.name,
          ok: false,
          count: 0,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const shortcuts = buildChannelSearchMatrix(keyword.trim());

    logAudit(ctx.db, {
      action: 'SHALLOW_DISCOVERY_SCAN',
      entityType: 'discovery',
      entityId: game_id || keyword.trim(),
      summary: `浅层排查关键词「${keyword.trim()}」：公开接口命中 ${leads.length} 条线索（白名单命中 ${leads.filter((l) => l.matchedWhitelist).length} 条）`,
    });

    return {
      keyword: keyword.trim(),
      scannedAt: new Date().toISOString(),
      authorizedChannels,
      providerReports,
      leads,
      shortcuts,
    };
  });

  app.post('/api/discovery/infer-route', async (req, reply) => {
    const body = (req.body ?? {}) as { url?: string };
    if (!body.url || !body.url.trim()) {
      return reply.code(400).send({ error: '请提供待识别的链接 URL' });
    }
    return inferRouteFromUrl(body.url);
  });

  app.post('/api/discovery/promote-to-case', async (req, reply) => {
    const parsed = promoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: '转入案件参数错误', details: parsed.error.flatten() });
    }
    const { case_id, leads } = parsed.data;
    const caseRow = ctx.db.get('SELECT id FROM cases WHERE id = ?', case_id);
    if (!caseRow) return reply.code(404).send({ error: '目标案件不存在' });

    const now = new Date().toISOString();
    let inserted = 0;
    let skippedDup = 0;
    const targetIds: string[] = [];

    for (const item of leads) {
      const route = ctx.db.get('SELECT id FROM platform_routes WHERE id = ?', item.route_id);
      if (!route) continue;
      const cleanId = item.platform_identifier.trim().toLowerCase();
      const normKey = cleanId
        ? `${item.route_id}::id::${cleanId}`
        : `${item.route_id}::url::${item.raw_url.trim().toLowerCase()}`;

      const dup = ctx.db.get<{ id: string }>(
        'SELECT id FROM targets WHERE case_id = ? AND normalized_key = ? AND normalized_key != ?',
        case_id,
        normKey,
        `${item.route_id}::url::`
      );
      if (dup) {
        skippedDup += 1;
        continue;
      }

      const targetId = shortId('tgt');
      ctx.db.run(
        `INSERT INTO targets (id, case_id, route_id, target_name, target_type, raw_url, normalized_key, platform_identifier, publisher_displayed, discovered_at, comparison_note, observation_status, last_observed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ONLINE_CONFIRMED', ?, ?)`,
        targetId,
        case_id,
        item.route_id,
        item.target_name,
        item.target_type,
        item.raw_url,
        normKey,
        item.platform_identifier,
        item.publisher_displayed,
        now,
        item.comparison_note || '来自浅层排查线索转入，请补充逐项对比截图与说明',
        now,
        now
      );
      ctx.db.run(
        `INSERT INTO target_observations (id, target_id, status, note, observer, observed_at)
         VALUES (?, ?, 'ONLINE_CONFIRMED', '浅层排查发现并转入案件', 'local-user', ?)`,
        shortId('obs'),
        targetId,
        now
      );
      inserted += 1;
      targetIds.push(targetId);
    }

    logAudit(ctx.db, {
      action: 'PROMOTE_DISCOVERY_LEADS',
      entityType: 'case',
      entityId: case_id,
      summary: `从浅层排查转入 ${inserted} 条疑似侵权目标（跳过重复 ${skippedDup} 条）`,
    });

    return { ok: true, inserted, skippedDup, targetIds };
  });
}
