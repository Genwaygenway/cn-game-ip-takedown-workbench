import type { PolicyCheckItem, PolicyEvaluation, RouteStrategy, VerificationStatus, OperationStatus, PlatformStatus } from '../../shared/types.js';

export interface PolicyInput {
  party?: {
    name: string;
    unified_credit_code: string;
    contact_name: string;
    contact_phone: string;
    contact_email: string;
    is_agent: number;
    principal_name: string;
  };
  rightsCount: number;
  expiredRightsCount: number;
  targets: Array<{ id: string; target_name: string; raw_url: string; platform_identifier: string; publisher_displayed: string }>;
  authorizedChannels: string[];
  whitelistChecked: boolean;
  attachments: Array<{
    id: string;
    title: string;
    sensitivity: string;
    allow_external_send: number;
    size_bytes: number;
  }>;
  route: {
    id: string;
    service_name: string;
    strategy: RouteStrategy;
    verification_status: VerificationStatus;
    operation_status: OperationStatus;
    primary_email: string;
    alternative_emails: string[];
    cc_emails: string[];
    conditional_email: string;
    conditional_email_rule: string;
    portal_url: string;
    max_attachment_mb: number;
    deadline_conflict: number;
    custom_undertaking_warning: string;
    can_direct_email: number;
  };
  complaint: {
    selected_channel_mode: string;
    selected_to_email: string;
    selected_cc_emails: string[];
    conditional_reason: string;
    sensitive_disclosure_confirmed: number;
    custom_undertaking_confirmed: number;
    platform_status: PlatformStatus;
    submission_status: string;
    approved_snapshot_hash: string;
  };
  currentPayloadHash?: string;
  encodedMimeBytes?: number;
  maxEncodedEmailMb?: number;
  factType?: string;
}

/**
 * 集中式提交前硬性风控策略引擎（SubmissionPolicy）
 * 严格落实 GPT 6 Pro 讨论结论中的 10 项核心合规检查，前后端统一由服务端强制执行
 */
export function evaluateSubmissionPolicy(input: PolicyInput): PolicyEvaluation {
  const checks: PolicyCheckItem[] = [];

  // 1. 投诉主体与代理资格完整
  const p = input.party;
  const partyComplete = Boolean(
    p &&
      p.name.trim() &&
      p.unified_credit_code.trim() &&
      p.contact_name.trim() &&
      (p.contact_phone.trim() || p.contact_email.trim()) &&
      (!p.is_agent || p.principal_name.trim())
  );
  checks.push({
    code: 'PARTY_IDENTITY',
    label: '投诉主体及代理资格完整',
    passed: partyComplete,
    severity: 'BLOCKER',
    message: partyComplete
      ? `投诉主体：${p!.name}${p!.is_agent ? `（代理：${p!.principal_name}）` : ''}`
      : '缺少投诉主体法定名称、证件号、联系方式或代理委托人信息，依法属于不合格通知，禁止正式提交。',
  });

  // 2. 至少存在明确权利、具体目标和证据
  const hasRightsAndTargets = input.rightsCount > 0 && input.targets.length > 0;
  checks.push({
    code: 'RIGHTS_AND_TARGETS',
    label: '权利基础与侵权目标明确',
    passed: hasRightsAndTargets,
    severity: 'BLOCKER',
    message: hasRightsAndTargets
      ? `已关联 ${input.rightsCount} 项权属证明与 ${input.targets.length} 个本业务线侵权目标`
      : '必须至少登记 1 项权属证明（软著/著作权/商标等）并关联至少 1 个具体侵权目标。',
  });

  if (input.expiredRightsCount > 0) {
    checks.push({
      code: 'RIGHTS_EXPIRY',
      label: '权利/授权有效期校验',
      passed: false,
      severity: 'WARNING',
      message: `检测到 ${input.expiredRightsCount} 项权属或授权已过有效期，请法务核对后再提交。`,
    });
  }

  // 3. 目标定位精确度检查（不能仅填游戏名，应有链接或包名/AppID）
  const targetsPositioned =
    input.targets.length > 0 &&
    input.targets.every((t) => Boolean(t.raw_url.trim() || t.platform_identifier.trim()));
  checks.push({
    code: 'TARGET_LOCATORS',
    label: '侵权目标定位信息精确',
    passed: targetsPositioned,
    severity: 'BLOCKER',
    message: targetsPositioned
      ? '所有目标均包含准确链接或包名/AppID 标识符'
      : '存在未填写准确链接（URL）且未填写包名/AppID 的目标，渠道审核大概率直接驳回。',
  });

  // 4. 自家授权渠道白名单核对（防误伤合作发行商）
  const normalizedAuth = input.authorizedChannels.map((s) => s.toLowerCase()).filter(Boolean);
  const suspectedSelfHit = input.targets.some((t) => {
    const pub = (t.publisher_displayed || '').toLowerCase();
    return pub && normalizedAuth.some((ac) => pub.includes(ac) || ac.includes(pub));
  });
  checks.push({
    code: 'WHITELIST_CHECK',
    label: '自家授权渠道/联运白名单防误伤核对',
    passed: input.whitelistChecked && !suspectedSelfHit,
    severity: suspectedSelfHit ? 'BLOCKER' : 'WARNING',
    message: suspectedSelfHit
      ? '警告：被投诉目标显示发布者命中自家已授权渠道名单！已阻断正式提交，请核查是否误伤己方或合作联运。'
      : input.whitelistChecked
        ? '已人工确认排除自家授权渠道与合作素材许可'
        : '尚未在案件中勾选「已核对自家授权白名单」，建议先确认防误伤。',
  });

  // 5. 运营状态与入口核验状态校验
  const opActive = input.route.operation_status === 'ACTIVE';
  checks.push({
    code: 'ROUTE_OPERATION_ACTIVE',
    label: '渠道当前运营状态',
    passed: opActive,
    severity: 'BLOCKER',
    message: opActive
      ? '渠道处于正常运营状态'
      : `该渠道状态为「${input.route.operation_status}」（历史品牌或疑似停运），禁止直接提交。`,
  });

  // 6. 渠道直发邮件资格与条件备用规则检查（重点落实华为普通账号不选冻结备用邮箱、4399二选一、未核验禁发）
  const effectiveTo = input.complaint.selected_to_email.trim();
  const isConditionalEmail =
    input.route.strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' &&
    Boolean(effectiveTo) &&
    effectiveTo.toLowerCase() === input.route.conditional_email.toLowerCase();

  let emailAllowed = true;
  let emailRuleMsg = '收件邮箱符合该业务线官方规则';

  if (input.route.verification_status === 'PENDING_VERIFICATION' && !input.route.can_direct_email) {
    emailAllowed = false;
    emailRuleMsg = '该渠道入口处于「待人工核验」状态，禁止直接通过 SMTP 发信（可先导出 PDF/材料包或经人工核验后开启私有覆盖）。';
  } else if (input.route.strategy === 'PORTAL_ONLY') {
    emailAllowed = false;
    emailRuleMsg = '该业务线为「仅在线工单/表单」通道，请使用本台「导出材料包 + 一键复制字段」前往官方网页提交并回填工单号。';
  } else if (input.route.strategy === 'PORTAL_PRIMARY_EMAIL_CONDITIONAL') {
    if (!isConditionalEmail) {
      emailAllowed = false;
      emailRuleMsg = `该业务线为「在线优先，条件邮件备用」。正常场景请走官方在线入口（${input.route.portal_url}）；不可自动改发邮件。`;
    } else if (!input.complaint.conditional_reason.trim()) {
      emailAllowed = false;
      emailRuleMsg = `已选择条件备用邮箱（${effectiveTo}），但未填写触发条件说明（规则：${input.route.conditional_email_rule}）。`;
    } else {
      emailAllowed = true;
      emailRuleMsg = `已核准启用条件备用邮箱（${effectiveTo}），原因：${input.complaint.conditional_reason}`;
    }
  } else if (input.route.strategy === 'EMAIL_WITH_CC') {
    const requiredCc = input.route.cc_emails.map((e) => e.toLowerCase());
    const actualCc = input.complaint.selected_cc_emails.map((e) => e.toLowerCase());
    const missingCc = requiredCc.filter((r) => !actualCc.includes(r));
    if (!effectiveTo) {
      emailAllowed = false;
      emailRuleMsg = '缺少主送收件人邮箱。';
    } else if (missingCc.length > 0) {
      emailAllowed = false;
      emailRuleMsg = `该业务线规则要求必须抄送：${missingCc.join(', ')}。`;
    }
  } else if (!effectiveTo) {
    emailAllowed = false;
    emailRuleMsg = '未指定收件人邮箱。';
  }

  checks.push({
    code: 'EMAIL_ROUTE_POLICY',
    label: '收件入口核验与通道策略合规',
    passed: emailAllowed,
    severity: input.route.strategy === 'PORTAL_ONLY' ? 'WARNING' : 'BLOCKER',
    message: emailRuleMsg,
  });

  // 7. 附件外发许可 & 敏感信息转送确认
  const blockedAttachments = input.attachments.filter(
    (a) => a.sensitivity === 'INTERNAL_ONLY' || !a.allow_external_send
  );
  checks.push({
    code: 'ATTACHMENT_PRIVACY',
    label: '附件外发权限与内部机密隔离',
    passed: blockedAttachments.length === 0,
    severity: 'BLOCKER',
    message:
      blockedAttachments.length === 0
        ? `已选 ${input.attachments.length} 份可对外提交附件`
        : `检测到 ${blockedAttachments.length} 份标记为「仅内部留存/禁止外发」的文件被选入附件，已自动拦截。`,
  });

  checks.push({
    code: 'SENSITIVE_DISCLOSURE_CONFIRM',
    label: '材料可能转送给被投诉方的脱敏确认',
    passed: Boolean(input.complaint.sensitive_disclosure_confirmed),
    severity: 'BLOCKER',
    message: input.complaint.sensitive_disclosure_confirmed
      ? '已确认提交材料完成脱敏，知悉平台可能依法转送给被投诉方'
      : '请勾选确认：知悉《民法典》第1195条下平台可能将投诉材料转送给被投诉方，且已排除无关身份证件/合同商业机密。',
  });

  // 8. 平台特别保证条款确认（如腾讯、TapTap）
  if (input.route.custom_undertaking_warning.trim()) {
    checks.push({
      code: 'CUSTOM_UNDERTAKING',
      label: '平台特别保证与免责条款单独确认',
      passed: Boolean(input.complaint.custom_undertaking_confirmed),
      severity: 'BLOCKER',
      message: input.complaint.custom_undertaking_confirmed
        ? '已单独审阅并确认该平台特别保证条款'
        : `该平台存在特别条款提示：${input.route.custom_undertaking_warning}`,
    });
  }

  // 9. 反通知状态与不确定状态拦截
  const blockedByCounterNotice = input.complaint.platform_status === 'COUNTER_NOTICE_RECEIVED';
  checks.push({
    code: 'COUNTER_NOTICE_HOLD',
    label: '反通知与重复发送保护',
    passed: !blockedByCounterNotice && input.complaint.submission_status !== 'UNCERTAIN',
    severity: 'BLOCKER',
    message: blockedByCounterNotice
      ? '当前投诉处于「收到被投诉方反通知」状态，禁止直接重发原投诉，请转法务审阅并使用「反通知异议回应函」。'
      : input.complaint.submission_status === 'UNCERTAIN'
        ? '上次提交结果处于「不确定（UNCERTAIN）」状态，禁止自动重复发送！请先人工核查发件箱已发送记录后再决定是否重置。'
        : '无反通知阻断或不确定发送锁',
  });

  // 10. 邮件编码后真实体积检查
  const maxMb = Math.min(input.route.max_attachment_mb || 15, input.maxEncodedEmailMb || 18);
  if (typeof input.encodedMimeBytes === 'number' && input.encodedMimeBytes > 0) {
    const encodedMb = input.encodedMimeBytes / (1024 * 1024);
    const sizeOk = encodedMb <= maxMb;
    checks.push({
      code: 'ENCODED_EMAIL_SIZE',
      label: '编码后完整邮件体积检查',
      passed: sizeOk,
      severity: 'BLOCKER',
      message: sizeOk
        ? `完整 MIME 邮件编码后体积 ${encodedMb.toFixed(2)} MB（上限 ${maxMb} MB）`
        : `完整 MIME 邮件编码后体积达 ${encodedMb.toFixed(2)} MB，超过上限 ${maxMb} MB！请压缩附件或改用单平台材料包逐项上传。`,
    });
  }

  // 11. 审批哈希绑定校验（修改正文/附件/收件人即失效！）
  const approvalValid =
    Boolean(input.complaint.approved_snapshot_hash) &&
    Boolean(input.currentPayloadHash) &&
    input.complaint.approved_snapshot_hash === input.currentPayloadHash;
  checks.push({
    code: 'APPROVAL_HASH_MATCH',
    label: '审批哈希（payload_hash）与当前版本一致',
    passed: approvalValid,
    severity: 'WARNING',
    message: approvalValid
      ? `审批已锁定版本 ${input.currentPayloadHash!.slice(0, 12)}`
      : input.complaint.approved_snapshot_hash
        ? '内容/收件人/附件已发生变更，原审核批准已自动失效，必须重新审核锁定后才可正式发信。'
        : '当前快照尚未通过审核锁定（Dry-run 与导出不受影响，正式 SMTP 发信前必须审核锁定）。',
  });

  // 12. 特殊法务提醒（换皮争议 / 期限规则冲突）
  if (input.factType === 'RESKIN_SUSPECTED') {
    checks.push({
      code: 'RESKIN_LEGAL_CAUTION',
      label: '换皮争议法务复核提醒',
      passed: true,
      severity: 'WARNING',
      message: '「玩法规则相似」不能自动等同于著作权侵权；请确保比对表已拆解具体受保护美术/代码表达或结合2025年修订《反不正当竞争法》第7条/第2条经法务审核。',
    });
  }
  if (input.route.deadline_conflict) {
    checks.push({
      code: 'DEADLINE_CONFLICT_NOTICE',
      label: '平台官方处理期限存在规则冲突',
      passed: true,
      severity: 'WARNING',
      message: '该业务线官方公开文档中处理期限存在不同表述，系统不会生成确定性的「法定逾期」结论，催办请仅作礼貌商请。',
    });
  }

  const blockers = checks.filter((c) => !c.passed && c.severity === 'BLOCKER');
  const warnings = checks.filter((c) => !c.passed && c.severity === 'WARNING');

  // 对纯工单通道，排除 EMAIL_ROUTE_POLICY 以外的阻塞项全部通过即视为可准备工单提交
  const portalBlockers = blockers.filter((b) => b.code !== 'EMAIL_ROUTE_POLICY');

  return {
    canDryRun: true,
    canApprove: portalBlockers.length === 0,
    canSendRealEmail: blockers.length === 0 && emailAllowed && approvalValid,
    canMarkPortalReady: portalBlockers.length === 0,
    blockers,
    warnings,
    checks,
  };
}
