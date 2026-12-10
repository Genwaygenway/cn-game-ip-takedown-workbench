import type { Transporter } from 'nodemailer';
import type { SqliteAdapter } from './db/database.js';
import type { SecretVault } from './domain/crypto.js';
import type { BlobStore } from './services/blobs.js';
import type { DiscoveryRegistry } from './services/discovery.js';
import type { SmtpConfigDecrypted } from './services/email.js';

export interface AppContext {
  db: SqliteAdapter;
  blobs: BlobStore;
  vault: SecretVault;
  discovery: DiscoveryRegistry;
  dataDir: string;
  fetchFn?: typeof fetch;
  smtpTransporterFactory?: (cfg: SmtpConfigDecrypted) => Transporter;
}
