import type { SqliteAdapter } from '../db/database.js';
import type { InfringementFactType, OperationStatus, PlatformStatus, PolicyEvaluation, RightType, RouteStrategy, VerificationStatus } from '../../shared/types.js';
import { computePayloadHash, shortId } from '../domain/hash.js';
import { evaluateSubmissionPolicy } from '../domain/policy.js';
import { buildTemplateVariables, renderSafeTemplate } from '../domain/templates.js';
import type { BlobStore } from './blobs.js';
import { composeEmlBuffer } from './email.js';
import { generateNoticePdf } from './pdf.js';

export interface HydratedComplaintData {
  complaint: Record<string, unknown>;
  caseRow: Record<string, unknown>;
  route: Record<string, unknown>;
  group: Record<string, unknown>;
  party?: Record<string, unknown>;
  game?: Record<string, unknown>;
  rights: Array<Record<string, unknown>>;
  authorizations: Array<Record<string, unknown>>;
  targets: Array<Record<string, unknown>>;
  attachments: Array<Record<string, unknown>>;
  legalClauses: Array<Record<string, unknown>>;
  subject: string;
  bodyText: string;
  toEmail: string;
  ccEmails: string[];
  payloadHash: string;
  policy: PolicyEvaluation;
  encodedMimeBytes: number;
}

function safeJsonArray<T = string>(raw: unknown): T[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function hydrateAndEvaluateComplaint(
  db: SqliteAdapter,
  blobs: BlobStore,
  complaintId: string,
  options?: { overrideTemplateId?: string; measureMime?: boolean }
): Promise<HydratedComplaintData> {
  const complaint = db.get<Record<string, unknown>>('SELECT * FROM complaints WHERE id = ?', complaintId);
  if (!complaint) throw new Error(`Complaint not found: ${complaintId}`);

  const caseRow = db.get<Record<string, unknown>>('SELECT * FROM cases WHERE id = ?', complaint.case_id);
  if (!caseRow) throw new Error('Case not found');

  const route = db.get<Record<string, unknown>>('SELECT * FROM platform_routes WHERE id = ?', complaint.route_id);
  if (!route) throw new Error('Route not found');

  const group = db.get<Record<string, unknown>>('SELECT * FROM platform_groups WHERE id = ?', route.group_id);
  if (!group) throw new Error('Platform group not found');

  const party = caseRow.complainant_party_id
    ? db.get<Record<string, unknown>>('SELECT * FROM parties WHERE id = ?', caseRow.complainant_party_id)
    : undefined;

  const game = caseRow.game_id
    ? db.get<Record<string, unknown>>('SELECT * FROM games WHERE id = ?', caseRow.game_id)
    : undefined;

  const rights = game
    ? db.all<Record<string, unknown>>('SELECT * FROM rights WHERE game_id = ? ORDER BY created_at ASC', game.id)
    : [];

  const authorizations = game
    ? db.all<Record<string, unknown>>('SELECT * FROM authorizations WHERE game_id = ? ORDER BY created_at ASC', game.id)
    : [];

  const targets = db.all<Record<string, unknown>>(
    `SELECT t.* FROM targets t
     INNER JOIN complaint_targets ct ON ct.target_id = t.id
     WHERE ct.complaint_id = ?
     ORDER BY t.created_at ASC`,
    complaintId
  );

  const selectedEvidenceIds = safeJsonArray<string>(complaint.selected_evidence_ids);
  const allCaseEvidence = db.all<Record<string, unknown>>(
    'SELECT * FROM evidence_files WHERE case_id = ? ORDER BY created_at ASC',
    caseRow.id
  );
  const attachments =
    selectedEvidenceIds.length > 0
      ? allCaseEvidence.filter((e) => selectedEvidenceIds.includes(String(e.id)))
      : allCaseEvidence.filter((e) => Number(e.allow_external_send) === 1 && String(e.sensitivity) !== 'INTERNAL_ONLY');

  const clauseIds = safeJsonArray<string>(caseRow.legal_clause_ids);
  const legalClauses =
    clauseIds.length > 0
      ? db
          .all<Record<string, unknown>>('SELECT * FROM legal_clauses')
          .filter((lc) => clauseIds.includes(String(lc.id)))
      : [];

  const tplId = options?.overrideTemplateId || String(complaint.template_id || 'tpl-formal-notice');
  const template =
    db.get<Record<string, unknown>>('SELECT * FROM templates WHERE id = ?', tplId) ??
    db.get<Record<string, unknown>>("SELECT * FROM templates WHERE category = 'FORMAL_NOTICE' LIMIT 1");

  const vars = buildTemplateVariables({
    complaintNo: String(complaint.complaint_no),
    platformTicketNo: String(complaint.platform_ticket_no || ''),
    caseNo: String(caseRow.case_no),
    factType: String(caseRow.fact_type) as InfringementFactType,
    caseSummary: String(caseRow.summary || ''),
    requestedMeasures: String(caseRow.requested_measures || ''),
    platformGroupName: String(group.name),
    routeServiceName: String(route.service_name),
    gameName: String(game?.name || caseRow.title || ''),
    gameOfficialWebsite: String(game?.official_website || ''),
    complainant: party
      ? {
          name: String(party.name || ''),
          unified_credit_code: String(party.unified_credit_code || ''),
          contact_name: String(party.contact_name || ''),
          contact_phone: String(party.contact_phone || ''),
          contact_email: String(party.contact_email || ''),
          address: String(party.address || ''),
          is_agent: Number(party.is_agent || 0),
          principal_name: String(party.principal_name || ''),
        }
      : undefined,
    rights: rights.map((r) => ({
      right_type: String(r.right_type) as RightType,
      title: String(r.title || ''),
      registration_no: String(r.registration_no || ''),
      owner_name: String(r.owner_name || ''),
      valid_until: String(r.valid_until || ''),
      scope_note: String(r.scope_note || ''),
    })),
    authorizations: authorizations.map((a) => ({
      grantor_name: String(a.grantor_name || ''),
      grantee_name: String(a.grantee_name || ''),
      scope_rights: String(a.scope_rights || ''),
      territory: String(a.territory || ''),
      channels: String(a.channels || ''),
      valid_from: String(a.valid_from || ''),
      valid_until: String(a.valid_until || ''),
    })),
    targets: targets.map((t) => ({
      target_name: String(t.target_name || ''),
      target_type: String(t.target_type || ''),
      raw_url: String(t.raw_url || ''),
      platform_identifier: String(t.platform_identifier || ''),
      publisher_displayed: String(t.publisher_displayed || ''),
      discovered_at: String(t.discovered_at || ''),
      comparison_note: String(t.comparison_note || ''),
    })),
    legalClauses: legalClauses.map((lc) => ({
      title: String(lc.title || ''),
      clause_text: String(lc.clause_text || ''),
    })),
    attachments: attachments.map((a) => ({
      title: String(a.title || ''),
      original_filename: String(a.original_filename || ''),
      kind: String(a.kind || ''),
      sha256: String(a.sha256 || ''),
      size_bytes: Number(a.size_bytes || 0),
    })),
  });

  const subjectPattern = String(route.subject_pattern || '') || String(template?.subject_template || '侵权投诉通知');
  const renderedSubject = renderSafeTemplate(subjectPattern, vars);
  const renderedBody = renderSafeTemplate(String(template?.body_template || ''), vars);

  const subject = String(complaint.custom_subject || '').trim() || renderedSubject;
  const bodyText = String(complaint.custom_body || '').trim() || renderedBody;

  const toEmail = String(complaint.selected_to_email || '').trim();
  const ccEmails = safeJsonArray<string>(complaint.selected_cc_emails);

  const payloadHash = computePayloadHash({
    routeId: String(route.id),
    toEmail,
    ccEmails,
    subject,
    bodyText,
    targets: targets.map((t) => ({
      id: String(t.id),
      raw_url: String(t.raw_url || ''),
      platform_identifier: String(t.platform_identifier || ''),
      target_name: String(t.target_name || ''),
    })),
    attachments: attachments.map((a) => ({
      id: String(a.id),
      sha256: String(a.sha256 || ''),
      original_filename: String(a.original_filename || ''),
    })),
  });

  // Measure encoded MIME size when requested (e.g. snapshot / dry-run / send)
  let encodedMimeBytes = 0;
  if (options?.measureMime !== false) {
    const attachmentBuffers = attachments
      .filter((a) => blobs.exists(String(a.sha256)))
      .map((a) => ({
        filename: String(a.original_filename),
        content: blobs.get(String(a.sha256)),
        contentType: String(a.mime_type || 'application/octet-stream'),
      }));
    const eml = await composeEmlBuffer(
      {
        from: String(party?.contact_email || 'rights@local.invalid'),
        to: toEmail || 'portal-only@local.invalid',
        cc: ccEmails,
        subject,
        text: bodyText,
        attachments: attachmentBuffers,
        complaintNo: String(complaint.complaint_no),
        snapshotVersion: 1,
      },
      { stripBccHeader: true }
    );
    encodedMimeBytes = eml.sizeBytes;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const expiredRightsCount = rights.filter((r) => {
    const until = String(r.valid_until || '').trim();
    return Boolean(until) && until < todayStr;
  }).length;

  const sendPolicyRow = db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'send_policy'");
  const sendPolicy = sendPolicyRow ? (JSON.parse(sendPolicyRow.value_json) as { maxEncodedEmailMb?: number }) : {};

  const policy = evaluateSubmissionPolicy({
    party: party
      ? {
          name: String(party.name || ''),
          unified_credit_code: String(party.unified_credit_code || ''),
          contact_name: String(party.contact_name || ''),
          contact_phone: String(party.contact_phone || ''),
          contact_email: String(party.contact_email || ''),
          is_agent: Number(party.is_agent || 0),
          principal_name: String(party.principal_name || ''),
        }
      : undefined,
    rightsCount: rights.length,
    expiredRightsCount,
    targets: targets.map((t) => ({
      id: String(t.id),
      target_name: String(t.target_name || ''),
      raw_url: String(t.raw_url || ''),
      platform_identifier: String(t.platform_identifier || ''),
      publisher_displayed: String(t.publisher_displayed || ''),
    })),
    authorizedChannels: safeJsonArray<string>(game?.authorized_channels),
    whitelistChecked: Boolean(Number(caseRow.whitelist_checked || 0)),
    attachments: attachments.map((a) => ({
      id: String(a.id),
      title: String(a.title || ''),
      sensitivity: String(a.sensitivity || 'PUBLIC_SENDABLE'),
      allow_external_send: Number(a.allow_external_send || 0),
      size_bytes: Number(a.size_bytes || 0),
    })),
    route: {
      id: String(route.id),
      service_name: String(route.service_name),
      strategy: String(route.strategy) as RouteStrategy,
      verification_status: String(route.verification_status) as VerificationStatus,
      operation_status: String(route.operation_status) as OperationStatus,
      primary_email: String(route.primary_email || ''),
      alternative_emails: safeJsonArray<string>(route.alternative_emails),
      cc_emails: safeJsonArray<string>(route.cc_emails),
      conditional_email: String(route.conditional_email || ''),
      conditional_email_rule: String(route.conditional_email_rule || ''),
      portal_url: String(route.portal_url || ''),
      max_attachment_mb: Number(route.max_attachment_mb || 15),
      deadline_conflict: Number(route.deadline_conflict || 0),
      custom_undertaking_warning: String(route.custom_undertaking_warning || ''),
      can_direct_email: Number(route.can_direct_email || 0),
    },
    complaint: {
      selected_channel_mode: String(complaint.selected_channel_mode || 'AUTO'),
      selected_to_email: toEmail,
      selected_cc_emails: ccEmails,
      conditional_reason: String(complaint.conditional_reason || ''),
      sensitive_disclosure_confirmed: Number(complaint.sensitive_disclosure_confirmed || 0),
      custom_undertaking_confirmed: Number(complaint.custom_undertaking_confirmed || 0),
      platform_status: String(complaint.platform_status || 'NOT_SUBMITTED') as PlatformStatus,
      submission_status: String(complaint.submission_status || 'DRAFT'),
      approved_snapshot_hash: String(complaint.approved_snapshot_hash || ''),
    },
    currentPayloadHash: payloadHash,
    encodedMimeBytes,
    maxEncodedEmailMb: sendPolicy.maxEncodedEmailMb ?? 18,
    factType: String(caseRow.fact_type || ''),
  });

  return {
    complaint,
    caseRow,
    route,
    group,
    party,
    game,
    rights,
    authorizations,
    targets,
    attachments,
    legalClauses,
    subject,
    bodyText,
    toEmail,
    ccEmails,
    payloadHash,
    policy,
    encodedMimeBytes,
  };
}

/**
 * 创建不可变提交快照（submission_snapshots 只追加，永不就地覆盖）
 */
export async function createImmutableSnapshot(
  db: SqliteAdapter,
  blobs: BlobStore,
  complaintId: string,
  noticeKind = 'FORMAL_NOTICE'
): Promise<{ snapshotId: string; version: number; payloadHash: string; hydrated: HydratedComplaintData }> {
  const hydrated = await hydrateAndEvaluateComplaint(db, blobs, complaintId, { measureMime: true });
  const latest = db.get<{ max_v: number | null }>(
    'SELECT MAX(version) as max_v FROM submission_snapshots WHERE complaint_id = ?',
    complaintId
  );
  const version = (latest?.max_v ?? 0) + 1;
  const snapshotId = shortId('snap');
  const now = new Date().toISOString();

  db.run(
    `INSERT INTO submission_snapshots (
      id, complaint_id, version, notice_kind, payload_hash, route_snapshot_json,
      to_email, cc_emails_json, subject, body_text, targets_json, attachments_json,
      encoded_mime_bytes, policy_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    snapshotId,
    complaintId,
    version,
    noticeKind,
    hydrated.payloadHash,
    JSON.stringify({
      routeId: hydrated.route.id,
      serviceName: hydrated.route.service_name,
      strategy: hydrated.route.strategy,
      verificationStatus: hydrated.route.verification_status,
      verifiedAt: hydrated.route.verified_at,
      officialSourceUrl: hydrated.route.official_source_url,
    }),
    hydrated.toEmail,
    JSON.stringify(hydrated.ccEmails),
    hydrated.subject,
    hydrated.bodyText,
    JSON.stringify(hydrated.targets),
    JSON.stringify(hydrated.attachments),
    hydrated.encodedMimeBytes,
    JSON.stringify(hydrated.policy),
    now
  );

  db.run(
    'UPDATE complaints SET latest_snapshot_id = ?, updated_at = ? WHERE id = ?',
    snapshotId,
    now,
    complaintId
  );

  return { snapshotId, version, payloadHash: hydrated.payloadHash, hydrated };
}

export async function renderSnapshotArtifacts(
  hydrated: HydratedComplaintData,
  blobs: BlobStore,
  fromEmail?: string
): Promise<{ pdfBuffer: Buffer; emlBuffer: Buffer; emlSha256: string; encodedBytes: number }> {
  const pdfBuffer = await generateNoticePdf({
    complaintNo: String(hydrated.complaint.complaint_no),
    caseNo: String(hydrated.caseRow.case_no),
    subject: hydrated.subject,
    bodyText: hydrated.bodyText,
    platformGroupName: String(hydrated.group.name),
    routeServiceName: String(hydrated.route.service_name),
    payloadHash: hydrated.payloadHash,
    generatedAt: new Date().toISOString(),
  });

  const extraAttachments = hydrated.attachments
    .filter((a) => blobs.exists(String(a.sha256)))
    .map((a) => ({
      filename: String(a.original_filename),
      content: blobs.get(String(a.sha256)),
      contentType: String(a.mime_type || 'application/octet-stream'),
    }));

  const eml = await composeEmlBuffer(
    {
      from: fromEmail || String(hydrated.party?.contact_email || 'rights@local.invalid'),
      to: hydrated.toEmail || 'portal-submission@local.invalid',
      cc: hydrated.ccEmails,
      subject: hydrated.subject,
      text: hydrated.bodyText,
      attachments: [
        {
          filename: `正式侵权下架通知函_${String(hydrated.complaint.complaint_no)}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
        ...extraAttachments,
      ],
      complaintNo: String(hydrated.complaint.complaint_no),
      snapshotVersion: 1,
    },
    { stripBccHeader: true }
  );

  return {
    pdfBuffer,
    emlBuffer: eml.buffer,
    emlSha256: eml.sha256,
    encodedBytes: eml.sizeBytes,
  };
}
