import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(rootDir, 'catalog', 'cn-game-platforms.json');

const CATEGORIES = new Set([
  'OEM_STORE',
  'ANDROID_COMMUNITY',
  'AGGREGATOR_BOX',
  'MINIGAME_HOST',
  'AD_NETWORK',
  'EMULATOR',
  'CLOUD_GAMING',
  'PC_STORE',
  'CONTENT_SOCIAL',
  'IOS_STORE',
  'GOOGLE_PLAY',
  'ECOMMERCE_CLOUDDISK',
  'HISTORICAL',
]);

const STRATEGIES = new Set([
  'EMAIL_ONLY',
  'EMAIL_WITH_CC',
  'EMAIL_ALTERNATIVE',
  'PORTAL_ONLY',
  'PORTAL_PRIMARY_EMAIL_CONDITIONAL',
  'DUAL_CHANNEL',
  'UNAVAILABLE_PENDING',
]);

const VERIFICATION_STATUSES = new Set([
  'VERIFIED_OFFICIAL',
  'OFFICIAL_GENERAL_REVIEW_NEEDED',
  'CONFLICT_REVIEW',
  'PENDING_VERIFICATION',
]);

const OPERATION_STATUSES = new Set(['ACTIVE', 'SUSPECTED_INACTIVE', 'HISTORICAL']);
const PROCEDURE_TYPES = new Set([
  'RIGHTS_INFRINGEMENT',
  'NAME_TRADEMARK_CLAIM',
  'AD_CREATIVE_COMPLAINT',
  'CONTENT_COPYRIGHT',
  'DEV_APPEAL',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/.+/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];

const raw = fs.readFileSync(catalogPath, 'utf8');
const data = JSON.parse(raw);

if (!data.catalogVersion || typeof data.catalogVersion !== 'string') {
  errors.push('Missing or invalid catalogVersion');
}
if (!Array.isArray(data.groups) || data.groups.length === 0) {
  errors.push('groups must be a non-empty array');
}
if (!Array.isArray(data.routes) || data.routes.length === 0) {
  errors.push('routes must be a non-empty array');
}

const groupIds = new Set();
for (const g of data.groups || []) {
  if (!g.id || !g.name) {
    errors.push(`Group missing id or name: ${JSON.stringify(g)}`);
    continue;
  }
  if (groupIds.has(g.id)) errors.push(`Duplicate group id: ${g.id}`);
  groupIds.add(g.id);
  if (g.website && !URL_RE.test(g.website)) {
    errors.push(`Group ${g.id} has invalid website URL: ${g.website}`);
  }
}

const routeIds = new Set();
for (const r of data.routes || []) {
  const tag = `Route[${r.id || '?'}]`;
  if (!r.id || !r.service_name) {
    errors.push(`${tag}: missing id or service_name`);
    continue;
  }
  if (routeIds.has(r.id)) errors.push(`Duplicate route id: ${r.id}`);
  routeIds.add(r.id);

  if (!groupIds.has(r.group_id)) errors.push(`${tag}: unknown group_id "${r.group_id}"`);
  if (!CATEGORIES.has(r.category)) errors.push(`${tag}: invalid category "${r.category}"`);
  if (!PROCEDURE_TYPES.has(r.procedure_type)) errors.push(`${tag}: invalid procedure_type "${r.procedure_type}"`);
  if (!STRATEGIES.has(r.strategy)) errors.push(`${tag}: invalid strategy "${r.strategy}"`);
  if (!VERIFICATION_STATUSES.has(r.verification_status)) {
    errors.push(`${tag}: invalid verification_status "${r.verification_status}"`);
  }
  if (!OPERATION_STATUSES.has(r.operation_status)) {
    errors.push(`${tag}: invalid operation_status "${r.operation_status}"`);
  }

  // Email & URL format checks
  if (r.primary_email && !EMAIL_RE.test(r.primary_email)) {
    errors.push(`${tag}: invalid primary_email "${r.primary_email}"`);
  }
  if (r.conditional_email && !EMAIL_RE.test(r.conditional_email)) {
    errors.push(`${tag}: invalid conditional_email "${r.conditional_email}"`);
  }
  for (const em of r.alternative_emails || []) {
    if (!EMAIL_RE.test(em)) errors.push(`${tag}: invalid alternative_email "${em}"`);
  }
  for (const em of r.cc_emails || []) {
    if (!EMAIL_RE.test(em)) errors.push(`${tag}: invalid cc_email "${em}"`);
  }
  if (r.portal_url && !URL_RE.test(r.portal_url)) {
    errors.push(`${tag}: invalid portal_url "${r.portal_url}"`);
  }
  if (r.official_source_url && !URL_RE.test(r.official_source_url)) {
    errors.push(`${tag}: invalid official_source_url "${r.official_source_url}"`);
  }

  // Open-source catalog governance rules
  if (r.verified_at && !DATE_RE.test(r.verified_at)) {
    errors.push(`${tag}: verified_at must be YYYY-MM-DD (got "${r.verified_at}")`);
  }
  if (r.verification_status === 'VERIFIED_OFFICIAL') {
    if (!r.official_source_url) errors.push(`${tag}: VERIFIED_OFFICIAL requires official_source_url`);
    if (!r.verified_at) errors.push(`${tag}: VERIFIED_OFFICIAL requires verified_at`);
    if (!r.verified_scope) errors.push(`${tag}: VERIFIED_OFFICIAL requires verified_scope`);
  }
  if (r.operation_status === 'HISTORICAL' && r.can_direct_email) {
    errors.push(`${tag}: HISTORICAL route must have can_direct_email=false`);
  }
  if (r.verification_status === 'PENDING_VERIFICATION' && r.can_direct_email) {
    errors.push(`${tag}: PENDING_VERIFICATION route must have can_direct_email=false`);
  }
  if (r.strategy === 'PORTAL_ONLY') {
    if (r.can_direct_email) errors.push(`${tag}: PORTAL_ONLY route must have can_direct_email=false`);
    if (!r.portal_url) errors.push(`${tag}: PORTAL_ONLY route must provide portal_url`);
  }
  if (r.strategy === 'EMAIL_WITH_CC' && (!Array.isArray(r.cc_emails) || r.cc_emails.length === 0)) {
    errors.push(`${tag}: EMAIL_WITH_CC route must define cc_emails`);
  }
  if (r.strategy === 'EMAIL_ALTERNATIVE' && (!Array.isArray(r.alternative_emails) || r.alternative_emails.length < 2)) {
    errors.push(`${tag}: EMAIL_ALTERNATIVE route must define at least 2 alternative_emails`);
  }
}

if (errors.length > 0) {
  console.error(`❌ Catalog validation failed (${errors.length} errors):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `✅ Catalog validated: ${data.catalogVersion} (${data.groups.length} groups, ${data.routes.length} business-line routes)`
);
