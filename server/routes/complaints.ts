import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { logAudit, shortId } from '../domain/hash.js';
import { sanitizeFilename } from '../services/blobs.js';
import { executeSmtpSend, sendTestWhitelistedEmail, type SmtpConfigDecrypted } from '../services/email.js';
import { buildPlatformSubmissionZip } from '../services/packager.js';
import { createImmutableSnapshot, hydrateAndEvaluateComplaint, renderSnapshotArtifacts } from '../services/snapshot.js';

function loadDecryptedSmtpConfig(ctx: AppContext): SmtpConfigDecrypted | null {
  const row = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'smtp_config'");
  if (!row) return null;
  const parsed = JSON.parse(row.value_json) as {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    encryptedPass: string;
    fromName: string;
    fromEmail: string;
    replyTo?: string;
  };
  return {
    host: parsed.host,
    port: parsed.port,
    secure: parsed.secure,
    user: parsed.user,
    pass: parsed.encryptedPass ? ctx.vault.decrypt(parsed.encryptedPass) : '',
    fromName: parsed.fromName,
    fromEmail: parsed.fromEmail,
    replyTo: parsed.replyTo,
  };
}

function loadSendPolicy(ctx: AppContext): {
  maxBatchSize: number;
  delaySecondsBetweenEmails: number;
  maxEncodedEmailMb: number;
  testWhitelistEmails: string[];
} {
  const row = ctx.db.get<{ value_json: string }>("SELECT value_json FROM app_settings WHERE key = 'send_policy'");
  if (!row) {
    return { maxBatchSize: 10, delaySecondsBetweenEmails: 60, maxEncodedEmailMb: 18, testWhitelistEmails: [] };
  }
  return JSON.parse(row.value_json);
}

export function registerComplaintRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/complaints', async () => {
    return ctx.db.all(
      `SELECT cp.*, r.service_name, r.category, r.strategy, r.verification_status, r.portal_url,
              g.name as platform_group_name,
              cs.case_no, cs.title as case_title,
              (SELECT COUNT(*) FROM complaint_targets ct WHERE ct.complaint_id = cp.id) as target_count
       FROM complaints cp
       JOIN platform_routes r ON r.id = cp.route_id
       JOIN platform_groups g ON g.id = r.group_id
       JOIN cases cs ON cs.id = cp.case_id
       ORDER BY cp.updated_at DESC`
    );
  });

  app.get('/api/complaints/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, id, { measureMime: true });
      const snapshots = ctx.db.all(
        'SELECT id, version, notice_kind, payload_hash, to_email, cc_emails_json, subject, encoded_mime_bytes, created_at FROM submission_snapshots WHERE complaint_id = ? ORDER BY version DESC',
        id
      );
      const attempts = ctx.db.all(
        'SELECT * FROM submission_attempts WHERE complaint_id = ? ORDER BY created_at DESC',
        id
      );
      const receipts = ctx.db.all(
        'SELECT * FROM receipts WHERE complaint_id = ? ORDER BY created_at DESC',
        id
      );
      const deadlines = ctx.db.all(
        'SELECT * FROM deadlines WHERE complaint_id = ? ORDER BY due_at ASC',
        id
      );
      const caseEvidence = ctx.db.all(
        'SELECT * FROM evidence_files WHERE case_id = ? ORDER BY created_at DESC',
        hydrated.caseRow.id
      );

      // 工单一键复制结构化字段包（对 Google Play / Apple App Store 自动补充英文表单直贴字段）
      const routeCategory = String(hydrated.route.category || '');
      const isGpOrIos = routeCategory === 'GOOGLE_PLAY' || routeCategory === 'IOS_STORE';
      const portalCopyFields = [
        { label: isGpOrIos ? 'Dispute Subject / 投诉标题' : '投诉/工单标题', value: hydrated.subject },
        { label: isGpOrIos ? 'Rights Holder / Legal Name（权利人）' : '权利人/投诉主体', value: String(hydrated.party?.name || '') },
        { label: isGpOrIos ? 'Registration / ID No.（证件号）' : '证件号/统一社会信用代码', value: String(hydrated.party?.unified_credit_code || '') },
        { label: isGpOrIos ? 'Contact Name & Phone（联系人与电话）' : '联系人与电话', value: `${String(hydrated.party?.contact_name || '')} / ${String(hydrated.party?.contact_phone || '')}` },
        { label: isGpOrIos ? 'Contact Email（对外联系邮箱）' : '联系邮箱', value: String(hydrated.party?.contact_email || '') },
        { label: isGpOrIos ? 'Original Game Title（正版游戏名）' : '正版游戏名称', value: String(hydrated.game?.name || '') },
        {
          label: isGpOrIos ? 'Infringing Store URL(s)（涉侵权商店链接）' : '涉侵权目标链接清单',
          value: hydrated.targets.map((t) => String(t.raw_url || '')).filter(Boolean).join('\n'),
        },
        {
          label: isGpOrIos ? 'Package Name / Apple App ID（包名/App ID）' : '涉侵权包名 / AppID 标识',
          value: hydrated.targets.map((t) => `${String(t.target_name)}: ${String(t.platform_identifier || '-')}`).join('\n'),
        },
        ...(isGpOrIos
          ? [
              {
                label: 'DMCA Good-Faith & Perjury Statement（英文法定声明）',
                value:
                  'I have a good-faith belief that use of the material in the manner complained of is not authorized by the rights owner, its agent, or the law. I swear, under penalty of perjury, that the information in this notification is accurate and that I am the rights owner, or am authorized to act on behalf of the owner.',
              },
            ]
          : []),
        { label: isGpOrIos ? 'Requested Action / 请求措施' : '请求采取的必要措施', value: String(hydrated.caseRow.requested_measures || '') },
        { label: isGpOrIos ? 'Complete Dispute Statement / 完整陈述正文' : '完整投诉正文', value: hydrated.bodyText },
      ];

      return {
        complaint: {
          ...hydrated.complaint,
          selected_cc_emails: JSON.parse(String(hydrated.complaint.selected_cc_emails || '[]')),
          selected_evidence_ids: JSON.parse(String(hydrated.complaint.selected_evidence_ids || '[]')),
          sensitive_disclosure_confirmed: Boolean(hydrated.complaint.sensitive_disclosure_confirmed),
          custom_undertaking_confirmed: Boolean(hydrated.complaint.custom_undertaking_confirmed),
        },
        caseRow: hydrated.caseRow,
        route: {
          ...hydrated.route,
          alternative_emails: JSON.parse(String(hydrated.route.alternative_emails || '[]')),
          cc_emails: JSON.parse(String(hydrated.route.cc_emails || '[]')),
          required_fields: JSON.parse(String(hydrated.route.required_fields || '[]')),
          deadline_conflict: Boolean(hydrated.route.deadline_conflict),
          can_direct_email: Boolean(hydrated.route.can_direct_email),
        },
        group: hydrated.group,
        party: hydrated.party ?? null,
        game: hydrated.game ?? null,
        rights: hydrated.rights,
        targets: hydrated.targets,
        attachments: hydrated.attachments,
        caseEvidence: caseEvidence.map((e) => ({ ...e, allow_external_send: Boolean(e.allow_external_send) })),
        rendered: {
          subject: hydrated.subject,
          bodyText: hydrated.bodyText,
          toEmail: hydrated.toEmail,
          ccEmails: hydrated.ccEmails,
          payloadHash: hydrated.payloadHash,
          encodedMimeBytes: hydrated.encodedMimeBytes,
        },
        policy: hydrated.policy,
        portalCopyFields,
        snapshots,
        attempts,
        receipts,
        deadlines,
      };
    } catch (err) {
      return reply.code(404).send({ error: err instanceof Error ? err.message : '投诉单不存在' });
    }
  });

  // 更新投诉草稿参数 —— 只要改了收件人/正文/附件，payloadHash 自动变化，旧审批自动失效！
  app.patch('/api/complaints/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM complaints WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '投诉单不存在' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    ctx.db.run(
      `UPDATE complaints
       SET template_id = ?, selected_channel_mode = ?, selected_to_email = ?, selected_cc_emails = ?,
           conditional_reason = ?, custom_subject = ?, custom_body = ?, selected_evidence_ids = ?,
           sensitive_disclosure_confirmed = ?, custom_undertaking_confirmed = ?, updated_at = ?
       WHERE id = ?`,
      typeof body.template_id === 'string' ? body.template_id : existing.template_id,
      typeof body.selected_channel_mode === 'string' ? body.selected_channel_mode : existing.selected_channel_mode,
      typeof body.selected_to_email === 'string' ? body.selected_to_email : existing.selected_to_email,
      Array.isArray(body.selected_cc_emails) ? JSON.stringify(body.selected_cc_emails) : existing.selected_cc_emails,
      typeof body.conditional_reason === 'string' ? body.conditional_reason : existing.conditional_reason,
      typeof body.custom_subject === 'string' ? body.custom_subject : existing.custom_subject,
      typeof body.custom_body === 'string' ? body.custom_body : existing.custom_body,
      Array.isArray(body.selected_evidence_ids)
        ? JSON.stringify(body.selected_evidence_ids)
        : existing.selected_evidence_ids,
      typeof body.sensitive_disclosure_confirmed === 'boolean'
        ? body.sensitive_disclosure_confirmed
          ? 1
          : 0
        : existing.sensitive_disclosure_confirmed,
      typeof body.custom_undertaking_confirmed === 'boolean'
        ? body.custom_undertaking_confirmed
          ? 1
          : 0
        : existing.custom_undertaking_confirmed,
      now,
      id
    );

    const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, id, { measureMime: true });

    // 如果已审核过，但修改导致 payloadHash 与 approved_snapshot_hash 不再一致，立即退回 READY_FOR_REVIEW！
    const prevApprovedHash = String(existing.approved_snapshot_hash || '');
    if (prevApprovedHash && prevApprovedHash !== hydrated.payloadHash) {
      ctx.db.run(
        `UPDATE complaints SET submission_status = 'READY_FOR_REVIEW', updated_at = ? WHERE id = ? AND submission_status = 'APPROVED'`,
        now,
        id
      );
      logAudit(ctx.db, {
        action: 'APPROVAL_INVALIDATED',
        entityType: 'complaint',
        entityId: id,
        summary: `内容/收件人/附件变更，原审批哈希 ${prevApprovedHash.slice(0, 10)} 已自动失效，新哈希 ${hydrated.payloadHash.slice(0, 10)}`,
        payloadHash: hydrated.payloadHash,
      });
    }

    return { ok: true, payloadHash: hydrated.payloadHash, policy: hydrated.policy };
  });

  // 审核并锁定不可变快照（绑定 payload_hash）
  app.post('/api/complaints/:id/approve', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { reviewer?: string };

    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, 'FORMAL_NOTICE');
    if (!snap.hydrated.policy.canApprove) {
      return reply.code(400).send({
        error: '尚有硬性风控阻塞项未通过，无法审核锁定',
        blockers: snap.hydrated.policy.blockers,
      });
    }

    const now = new Date().toISOString();
    const reviewer = body.reviewer?.trim() || 'local-reviewer';
    ctx.db.run(
      `UPDATE complaints
       SET approved_snapshot_hash = ?, approved_by = ?, approved_at = ?, submission_status = 'APPROVED', updated_at = ?
       WHERE id = ?`,
      snap.payloadHash,
      reviewer,
      now,
      now,
      id
    );

    logAudit(ctx.db, {
      action: 'APPROVE_COMPLAINT',
      entityType: 'complaint',
      entityId: id,
      summary: `审核锁定投诉快照 v${snap.version}（审核人：${reviewer}）`,
      payloadHash: snap.payloadHash,
    });

    return {
      ok: true,
      snapshotId: snap.snapshotId,
      version: snap.version,
      payloadHash: snap.payloadHash,
      approvedBy: reviewer,
    };
  });

  // Dry-run：完全离线检查 + 生成完整 MIME/PDF 并返回编码后体积（绝不连接 SMTP）
  app.post('/api/complaints/:id/dry-run', async (req, reply) => {
    const { id } = req.params as { id: string };
    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, 'FORMAL_NOTICE');
    const artifacts = await renderSnapshotArtifacts(snap.hydrated, ctx.blobs);

    const attemptId = shortId('att');
    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO submission_attempts (id, complaint_id, snapshot_id, idempotency_key, mode, effective_to, effective_cc, status, smtp_message_id, smtp_response, error_message, eml_sha256, created_at)
       VALUES (?, ?, ?, ?, 'DRY_RUN', ?, ?, 'DRY_RUN_OK', '', 'OFFLINE_DRY_RUN_NO_NETWORK', '', ?, ?)`,
      attemptId,
      id,
      snap.snapshotId,
      `dryrun-${id}-${Date.now()}`,
      snap.hydrated.toEmail,
      JSON.stringify(snap.hydrated.ccEmails),
      artifacts.emlSha256,
      now
    );

    return reply.send({
      ok: true,
      mode: 'DRY_RUN',
      snapshotId: snap.snapshotId,
      version: snap.version,
      payloadHash: snap.payloadHash,
      pdfBytes: artifacts.pdfBuffer.length,
      encodedEmlBytes: artifacts.encodedBytes,
      emlSha256: artifacts.emlSha256,
      policy: snap.hydrated.policy,
    });
  });

  // 测试发信：强制替换全部 To/CC/BCC 为白名单测试地址
  app.post('/api/complaints/:id/test-send', async (req, reply) => {
    const { id } = req.params as { id: string };
    const smtpCfg = loadDecryptedSmtpConfig(ctx);
    if (!smtpCfg) {
      return reply.code(400).send({ error: '尚未在「设置与备份」中配置 SMTP 邮箱' });
    }
    const sendPolicy = loadSendPolicy(ctx);
    const body = (req.body ?? {}) as { overrideTestEmails?: string[]; extraBccForTest?: string[] };
    const whitelist =
      body.overrideTestEmails && body.overrideTestEmails.length > 0
        ? body.overrideTestEmails
        : sendPolicy.testWhitelistEmails;

    if (!whitelist || whitelist.length === 0) {
      return reply.code(400).send({ error: '请先在设置中配置测试发信允许名单（白名单邮箱），严禁未设白名单执行测试发信' });
    }

    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, 'FORMAL_NOTICE');
    const artifacts = await renderSnapshotArtifacts(snap.hydrated, ctx.blobs, smtpCfg.fromEmail);

    const extraAttachments = snap.hydrated.attachments
      .filter((a) => ctx.blobs.exists(String(a.sha256)))
      .map((a) => ({
        filename: String(a.original_filename),
        content: ctx.blobs.get(String(a.sha256)),
        contentType: String(a.mime_type || 'application/octet-stream'),
      }));

    const transporter = ctx.smtpTransporterFactory ? ctx.smtpTransporterFactory(smtpCfg) : undefined;
    const result = await sendTestWhitelistedEmail(
      smtpCfg,
      {
        from: smtpCfg.fromEmail,
        to: snap.hydrated.toEmail || 'unconfigured@platform.invalid',
        cc: snap.hydrated.ccEmails,
        bcc: body.extraBccForTest ?? [],
        replyTo: smtpCfg.replyTo || smtpCfg.fromEmail,
        subject: snap.hydrated.subject,
        text: snap.hydrated.bodyText,
        attachments: [
          {
            filename: `正式侵权下架通知函_${String(snap.hydrated.complaint.complaint_no)}.pdf`,
            content: artifacts.pdfBuffer,
            contentType: 'application/pdf',
          },
          ...extraAttachments,
        ],
        complaintNo: String(snap.hydrated.complaint.complaint_no),
        snapshotVersion: snap.version,
      },
      whitelist,
      transporter
    );

    const now = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO submission_attempts (id, complaint_id, snapshot_id, idempotency_key, mode, effective_to, effective_cc, status, smtp_message_id, smtp_response, error_message, eml_sha256, created_at)
       VALUES (?, ?, ?, ?, 'TEST_SEND', ?, ?, ?, ?, ?, ?, ?, ?)`,
      shortId('att'),
      id,
      snap.snapshotId,
      `test-${id}-${Date.now()}`,
      result.effectiveTo,
      JSON.stringify(result.effectiveCc),
      result.status,
      result.messageId,
      result.smtpResponse,
      result.errorMessage,
      result.emlSha256,
      now
    );

    logAudit(ctx.db, {
      action: 'TEST_SEND_EMAIL',
      entityType: 'complaint',
      entityId: id,
      summary: `测试发信（实际投递白名单 ${result.effectiveTo}，原平台收件人已拦截）：${result.status}`,
      payloadHash: snap.payloadHash,
    });

    return result;
  });

  // 正式 SMTP 发送：强校验审批哈希、策略检查、幂等键与 UNCERTAIN 中断保护
  app.post('/api/complaints/:id/send-smtp', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { idempotencyKey?: string; confirmedFinalSummary?: boolean };
    if (!body.confirmedFinalSummary) {
      return reply.code(400).send({ error: '正式发送必须经过最终摘要核对确认弹窗' });
    }

    const smtpCfg = loadDecryptedSmtpConfig(ctx);
    if (!smtpCfg) {
      return reply.code(400).send({ error: '尚未配置 SMTP 发信邮箱，可先使用导出 PDF/.eml/ZIP 材料包' });
    }

    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, 'FORMAL_NOTICE');
    if (!snap.hydrated.policy.canSendRealEmail) {
      return reply.code(400).send({
        error: '风控策略拦截：当前投诉未满足正式 SMTP 发信条件（请检查审批哈希锁定、入口核验或缺失材料）',
        policy: snap.hydrated.policy,
      });
    }

    const idempKey = body.idempotencyKey?.trim() || `smtp-${id}-${snap.payloadHash}`;
    const existingAttempt = ctx.db.get<Record<string, unknown>>(
      'SELECT * FROM submission_attempts WHERE idempotency_key = ?',
      idempKey
    );
    if (existingAttempt) {
      return reply.code(409).send({
        error: '检测到相同版本幂等键已存在提交记录，已阻断重复发送',
        existingAttempt,
      });
    }

    const artifacts = await renderSnapshotArtifacts(snap.hydrated, ctx.blobs, smtpCfg.fromEmail);
    const extraAttachments = snap.hydrated.attachments
      .filter((a) => ctx.blobs.exists(String(a.sha256)))
      .map((a) => ({
        filename: String(a.original_filename),
        content: ctx.blobs.get(String(a.sha256)),
        contentType: String(a.mime_type || 'application/octet-stream'),
      }));

    const now = new Date().toISOString();
    ctx.db.run("UPDATE complaints SET submission_status = 'SENDING', updated_at = ? WHERE id = ?", now, id);

    const transporter = ctx.smtpTransporterFactory ? ctx.smtpTransporterFactory(smtpCfg) : undefined;
    const result = await executeSmtpSend(
      smtpCfg,
      {
        from: smtpCfg.fromEmail,
        to: snap.hydrated.toEmail,
        cc: snap.hydrated.ccEmails,
        replyTo: smtpCfg.replyTo || smtpCfg.fromEmail,
        subject: snap.hydrated.subject,
        text: snap.hydrated.bodyText,
        attachments: [
          {
            filename: `正式侵权下架通知函_${String(snap.hydrated.complaint.complaint_no)}.pdf`,
            content: artifacts.pdfBuffer,
            contentType: 'application/pdf',
          },
          ...extraAttachments,
        ],
        complaintNo: String(snap.hydrated.complaint.complaint_no),
        snapshotVersion: snap.version,
      },
      transporter
    );

    const attemptId = shortId('att');
    const doneAt = new Date().toISOString();
    ctx.db.run(
      `INSERT INTO submission_attempts (id, complaint_id, snapshot_id, idempotency_key, mode, effective_to, effective_cc, status, smtp_message_id, smtp_response, error_message, eml_sha256, created_at)
       VALUES (?, ?, ?, ?, 'REAL_SMTP', ?, ?, ?, ?, ?, ?, ?, ?)`,
      attemptId,
      id,
      snap.snapshotId,
      idempKey,
      result.effectiveTo,
      JSON.stringify(result.effectiveCc),
      result.status,
      result.messageId,
      result.smtpResponse,
      result.errorMessage,
      result.emlSha256,
      doneAt
    );

    if (result.status === 'SUCCEEDED') {
      ctx.db.run(
        `UPDATE complaints SET submission_status = 'SENT_ACCEPTED_BY_SMTP', platform_status = 'SUBMITTED_PENDING_ACCEPTANCE', updated_at = ? WHERE id = ?`,
        doneAt,
        id
      );
      // 自动创建一条内部跟进提醒（明确标注为「团队内部跟进提醒」，绝不冒充法定期限）
      const followUpDate = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
      ctx.db.run(
        `INSERT INTO deadlines (id, complaint_id, deadline_type, title, due_at, basis_note, is_conflict, completed, created_at)
         VALUES (?, ?, 'INTERNAL_REMINDER', '团队内部跟进：核查平台受理与回函进展', ?, ?, ?, 0, ?)`,
        shortId('ddl'),
        id,
        followUpDate,
        snap.hydrated.route.deadline_conflict
          ? '注意：该平台官方期限表述存在冲突，此提醒仅作团队内部跟进，非平台法定期限。'
          : '团队内部 3 日常规跟进提醒（非平台法定义务期限）。',
        Number(snap.hydrated.route.deadline_conflict || 0),
        doneAt
      );
    } else if (result.status === 'UNCERTAIN') {
      ctx.db.run(
        `UPDATE complaints SET submission_status = 'UNCERTAIN', updated_at = ? WHERE id = ?`,
        doneAt,
        id
      );
    } else {
      ctx.db.run(
        `UPDATE complaints SET submission_status = 'FAILED', updated_at = ? WHERE id = ?`,
        doneAt,
        id
      );
    }

    logAudit(ctx.db, {
      action: 'REAL_SMTP_SEND',
      entityType: 'complaint',
      entityId: id,
      summary: `正式 SMTP 提交至 ${result.effectiveTo} -> ${result.status}${result.status === 'UNCERTAIN' ? '（结果不确定，已锁定防重发）' : ''}`,
      payloadHash: snap.payloadHash,
    });

    return {
      ...result,
      attemptId,
      snapshotId: snap.snapshotId,
      notice:
        result.status === 'SUCCEEDED'
          ? '发件服务器已接收邮件（注意：SMTP 已接收 ≠ 对方已读 ≠ 平台受理 ≠ 已下架，请持续跟进回函与目标复核）。'
          : result.status === 'UNCERTAIN'
            ? 'SMTP 连接在提交阶段中断，结果不确定！系统已锁定防自动重发，请先人工核对发件箱已发送目录。'
            : `发送失败：${result.errorMessage}`,
    };
  });

  // 人工在官方在线工单提交后回填工单凭证
  app.post('/api/complaints/:id/mark-portal-submitted', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        ticket_no: z.string().min(1),
        note: z.string().default(''),
        submitted_at: z.string().optional(),
      })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '请填写官方平台返回的工单号/受理编号' });

    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, 'FORMAL_NOTICE');
    const now = new Date().toISOString();

    ctx.db.run(
      `INSERT INTO submission_attempts (id, complaint_id, snapshot_id, idempotency_key, mode, effective_to, effective_cc, status, smtp_message_id, smtp_response, error_message, eml_sha256, created_at)
       VALUES (?, ?, ?, ?, 'PORTAL_MANUAL', ?, '[]', 'SUCCEEDED', ?, 'PORTAL_TICKET_RECORDED', '', '', ?)`,
      shortId('att'),
      id,
      snap.snapshotId,
      `portal-${id}-${body.data.ticket_no}-${Date.now()}`,
      String(snap.hydrated.route.portal_url || '官方在线工单'),
      body.data.ticket_no,
      now
    );

    ctx.db.run(
      `INSERT INTO receipts (id, complaint_id, receipt_type, ticket_no, sender_info, subject, content, received_at, created_at)
       VALUES (?, ?, 'PORTAL_SUBMISSION', ?, '人工在线提交回填', '官方在线工单提交凭证', ?, ?, ?)`,
      shortId('rcp'),
      id,
      body.data.ticket_no,
      body.data.note || `已人工前往官方入口提交，工单号：${body.data.ticket_no}`,
      body.data.submitted_at || now,
      now
    );

    ctx.db.run(
      `UPDATE complaints SET submission_status = 'PORTAL_SUBMITTED', platform_status = 'SUBMITTED_PENDING_ACCEPTANCE', platform_ticket_no = ?, updated_at = ? WHERE id = ?`,
      body.data.ticket_no,
      now,
      id
    );

    logAudit(ctx.db, {
      action: 'PORTAL_SUBMITTED',
      entityType: 'complaint',
      entityId: id,
      summary: `登记官方在线工单提交凭证：${body.data.ticket_no}`,
      payloadHash: snap.payloadHash,
    });

    return { ok: true, ticketNo: body.data.ticket_no };
  });

  // 登记平台回函 / 补正通知 / 反通知 / 处置结果（禁止仅靠相同主题自动胡乱归档！）
  app.post('/api/complaints/:id/receipts', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM complaints WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '投诉单不存在' });

    const body = z
      .object({
        receipt_type: z.enum([
          'PORTAL_SUBMISSION',
          'PLATFORM_REPLY',
          'SUPPLEMENT_NOTICE',
          'COUNTER_NOTICE',
          'REMOVAL_CONFIRM',
        ]),
        ticket_no: z.string().default(''),
        sender_info: z.string().default(''),
        subject: z.string().default(''),
        content: z.string().min(1),
        received_at: z.string().optional(),
      })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '回函内容不完整' });

    const d = body.data;
    const now = new Date().toISOString();
    const receiptId = shortId('rcp');
    ctx.db.run(
      `INSERT INTO receipts (id, complaint_id, receipt_type, ticket_no, sender_info, subject, content, received_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      receiptId,
      id,
      d.receipt_type,
      d.ticket_no,
      d.sender_info,
      d.subject,
      d.content,
      d.received_at || now,
      now
    );

    // 根据回函类型同步更新平台处理状态（但不自动把目标标为已下架——必须人工复核！）
    let nextPlatformStatus = String(existing.platform_status);
    if (d.receipt_type === 'SUPPLEMENT_NOTICE') nextPlatformStatus = 'SUPPLEMENT_REQUIRED';
    else if (d.receipt_type === 'COUNTER_NOTICE') nextPlatformStatus = 'COUNTER_NOTICE_RECEIVED';
    else if (d.receipt_type === 'REMOVAL_CONFIRM') nextPlatformStatus = 'ACTION_TAKEN';
    else if (d.receipt_type === 'PLATFORM_REPLY' && nextPlatformStatus === 'SUBMITTED_PENDING_ACCEPTANCE') {
      nextPlatformStatus = 'ACCEPTED';
    }

    ctx.db.run(
      `UPDATE complaints SET platform_status = ?, platform_ticket_no = CASE WHEN ? != '' THEN ? ELSE platform_ticket_no END, updated_at = ? WHERE id = ?`,
      nextPlatformStatus,
      d.ticket_no,
      d.ticket_no,
      now,
      id
    );

    logAudit(ctx.db, {
      action: 'RECORD_RECEIPT',
      entityType: 'complaint',
      entityId: id,
      summary: `归档平台回函（${d.receipt_type}，工单号：${d.ticket_no || '-'}），平台状态更新为 ${nextPlatformStatus}`,
    });

    return reply.code(201).send(ctx.db.get('SELECT * FROM receipts WHERE id = ?', receiptId));
  });

  // 切换为跟进函模板（补正 / 催办 / 撤回 / 反通知回应），引用原编号与原工单号
  app.post('/api/complaints/:id/follow-up', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        kind: z.enum(['SUPPLEMENT', 'URGE', 'WITHDRAWAL', 'COUNTER_NOTICE_REPLY']),
      })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '无效的跟进函类型' });

    const tpl = ctx.db.get<{ id: string }>(
      'SELECT id FROM templates WHERE category = ? ORDER BY version DESC LIMIT 1',
      body.data.kind
    );
    if (!tpl) return reply.code(404).send({ error: '未找到对应跟进模板' });

    const now = new Date().toISOString();
    ctx.db.run(
      `UPDATE complaints SET template_id = ?, custom_subject = '', custom_body = '', approved_snapshot_hash = '', submission_status = 'DRAFT', updated_at = ? WHERE id = ?`,
      tpl.id,
      now,
      id
    );
    const snap = await createImmutableSnapshot(ctx.db, ctx.blobs, id, body.data.kind);
    return {
      ok: true,
      templateId: tpl.id,
      subject: snap.hydrated.subject,
      bodyText: snap.hydrated.bodyText,
      snapshotId: snap.snapshotId,
    };
  });

  // 手动更新平台处理状态/结案原因或解除 UNCERTAIN 人工核查锁
  app.patch('/api/complaints/:id/status', async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = ctx.db.get<Record<string, unknown>>('SELECT * FROM complaints WHERE id = ?', id);
    if (!existing) return reply.code(404).send({ error: '投诉单不存在' });

    const body = (req.body ?? {}) as {
      platform_status?: string;
      submission_status?: string;
      close_reason?: string;
      platform_ticket_no?: string;
    };
    const now = new Date().toISOString();
    ctx.db.run(
      `UPDATE complaints
       SET platform_status = ?, submission_status = ?, close_reason = ?, platform_ticket_no = ?, updated_at = ?
       WHERE id = ?`,
      body.platform_status ?? existing.platform_status,
      body.submission_status ?? existing.submission_status,
      body.close_reason ?? existing.close_reason,
      body.platform_ticket_no ?? existing.platform_ticket_no,
      now,
      id
    );

    logAudit(ctx.db, {
      action: 'UPDATE_COMPLAINT_STATUS',
      entityType: 'complaint',
      entityId: id,
      summary: `状态更新：平台=${body.platform_status ?? existing.platform_status}，提交=${body.submission_status ?? existing.submission_status}${body.close_reason ? `，原因=${body.close_reason}` : ''}`,
    });

    return { ok: true };
  });

  // === 导出能力：PDF / .eml / 单平台完整材料包 ZIP ===
  app.get('/api/complaints/:id/export/pdf', async (req, reply) => {
    const { id } = req.params as { id: string };
    const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, id, { measureMime: false });
    const artifacts = await renderSnapshotArtifacts(hydrated, ctx.blobs);
    const filename = encodeURIComponent(`侵权下架通知函_${String(hydrated.complaint.complaint_no)}.pdf`);
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${filename}`)
      .send(artifacts.pdfBuffer);
  });

  app.get('/api/complaints/:id/export/eml', async (req, reply) => {
    const { id } = req.params as { id: string };
    const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, id, { measureMime: false });
    const artifacts = await renderSnapshotArtifacts(hydrated, ctx.blobs);
    const filename = encodeURIComponent(`邮件草稿_${String(hydrated.complaint.complaint_no)}.eml`);
    return reply
      .header('Content-Type', 'message/rfc822')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${filename}`)
      .send(artifacts.emlBuffer);
  });

  app.get('/api/complaints/:id/export/zip', async (req, reply) => {
    const { id } = req.params as { id: string };
    const hydrated = await hydrateAndEvaluateComplaint(ctx.db, ctx.blobs, id, { measureMime: false });
    const artifacts = await renderSnapshotArtifacts(hydrated, ctx.blobs);

    const zipBuffer = await buildPlatformSubmissionZip({
      complaintNo: String(hydrated.complaint.complaint_no),
      caseNo: String(hydrated.caseRow.case_no),
      platformGroupName: String(hydrated.group.name),
      routeServiceName: String(hydrated.route.service_name),
      portalUrl: String(hydrated.route.portal_url || ''),
      filingGuide: String(hydrated.route.filing_guide || ''),
      toEmail: hydrated.toEmail,
      ccEmails: hydrated.ccEmails,
      subject: hydrated.subject,
      bodyText: hydrated.bodyText,
      payloadHash: hydrated.payloadHash,
      pdfBuffer: artifacts.pdfBuffer,
      emlBuffer: artifacts.emlBuffer,
      targets: hydrated.targets.map((t) => ({
        target_name: String(t.target_name || ''),
        platform_identifier: String(t.platform_identifier || ''),
        raw_url: String(t.raw_url || ''),
        publisher_displayed: String(t.publisher_displayed || ''),
        discovered_at: String(t.discovered_at || ''),
        comparison_note: String(t.comparison_note || ''),
      })),
      attachments: hydrated.attachments
        .filter((a) => ctx.blobs.exists(String(a.sha256)))
        .map((a) => ({
          id: String(a.id),
          title: String(a.title || ''),
          kind: String(a.kind || ''),
          original_filename: sanitizeFilename(String(a.original_filename || 'file.bin')),
          sha256: String(a.sha256),
          buffer: ctx.blobs.get(String(a.sha256)),
        })),
    });

    const filename = encodeURIComponent(
      `维权材料包_${String(hydrated.route.service_name).slice(0, 18)}_${String(hydrated.complaint.complaint_no)}.zip`
    );
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${filename}`)
      .send(zipBuffer);
  });
}
