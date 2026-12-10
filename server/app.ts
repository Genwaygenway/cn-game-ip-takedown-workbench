import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Transporter } from 'nodemailer';
import type { AppContext } from './context.js';
import { SqliteAdapter } from './db/database.js';
import { runMigrations } from './db/migrations.js';
import { seedInitialData } from './db/seed.js';
import { SecretVault } from './domain/crypto.js';
import { registerAssetRoutes } from './routes/assets.js';
import { registerCaseRoutes } from './routes/cases.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerComplaintRoutes } from './routes/complaints.js';
import { registerDashboardRoutes } from './routes/dashboard.js';
import { registerDiscoveryRoutes } from './routes/discovery.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerTemplateRoutes } from './routes/templates.js';
import { BlobStore } from './services/blobs.js';
import { DiscoveryRegistry, type DiscoveryProvider } from './services/discovery.js';
import type { SmtpConfigDecrypted } from './services/email.js';

export interface BuildAppOptions {
  dataDir: string;
  dbPath?: string;
  vaultKeyDir?: string;
  clientDistDir?: string;
  logger?: boolean;
  fetchFn?: typeof fetch;
  extraDiscoveryProviders?: DiscoveryProvider[];
  smtpTransporterFactory?: (cfg: SmtpConfigDecrypted) => Transporter;
}

export async function buildApp(options: BuildAppOptions): Promise<{ app: FastifyInstance; ctx: AppContext }> {
  fs.mkdirSync(options.dataDir, { recursive: true });
  const dbPath = options.dbPath ?? path.join(options.dataDir, 'workbench.sqlite');
  const db = new SqliteAdapter(dbPath);
  runMigrations(db);
  seedInitialData(db);

  const blobs = new BlobStore(options.dataDir);
  const vault = new SecretVault(options.vaultKeyDir);
  const discovery = new DiscoveryRegistry();
  for (const provider of options.extraDiscoveryProviders ?? []) {
    discovery.register(provider);
  }
  const ctx: AppContext = {
    db,
    blobs,
    vault,
    discovery,
    dataDir: options.dataDir,
    fetchFn: options.fetchFn,
    smtpTransporterFactory: options.smtpTransporterFactory,
  };

  const app = Fastify({ logger: options.logger ?? false });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      return cb(null, false);
    },
  });

  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024,
      files: 10,
    },
  });

  // 本地 CSRF / Host 防护：阻止外部恶意网页通过浏览器诱导本机服务发信
  app.addHook('onRequest', async (req, reply) => {
    const host = req.headers.host || '';
    if (host && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host)) {
      return reply.code(403).send({ error: '仅允许本机回环地址访问（Host 校验未通过）' });
    }
    const origin = req.headers.origin;
    if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) {
      return reply.code(403).send({ error: '跨站请求已被本地安全策略拦截（Origin 校验未通过）' });
    }
  });

  app.get('/api/health', async () => ({
    ok: true,
    service: 'cn-game-ip-takedown-workbench',
    time: new Date().toISOString(),
  }));

  registerDashboardRoutes(app, ctx);
  registerDiscoveryRoutes(app, ctx);
  registerCatalogRoutes(app, ctx);
  registerAssetRoutes(app, ctx);
  registerCaseRoutes(app, ctx);
  registerComplaintRoutes(app, ctx);
  registerTemplateRoutes(app, ctx);
  registerSettingsRoutes(app, ctx);

  // 生产模式下挂载前端静态资源
  if (options.clientDistDir && fs.existsSync(options.clientDistDir)) {
    await app.register(fastifyStatic, {
      root: options.clientDistDir,
      prefix: '/',
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'API route not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  app.addHook('onClose', async () => {
    db.close();
  });

  return { app, ctx };
}
