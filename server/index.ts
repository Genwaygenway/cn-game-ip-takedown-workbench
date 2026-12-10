import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Handle both dev (server/index.ts) and built (dist/server/server/index.js)
const rootDir = __dirname.includes(`${path.sep}dist${path.sep}`)
  ? path.resolve(__dirname, '../../..')
  : path.resolve(__dirname, '..');

const dataDir = process.env.WORKBENCH_DATA_DIR || path.join(rootDir, 'data');
const clientDistDir = path.join(rootDir, 'dist', 'client');
const port = Number(process.env.PORT || 3789);
const host = process.env.HOST || '127.0.0.1';

const { app } = await buildApp({
  dataDir,
  clientDistDir,
  logger: false,
});

await app.listen({ port, host });
console.log(`[API] 中国游戏维权工作台服务已启动: http://${host}:${port}`);
console.log(`[DATA] 本地数据目录: ${dataDir}`);
