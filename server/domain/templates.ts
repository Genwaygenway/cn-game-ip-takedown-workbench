import { FACT_TYPE_LABELS, RIGHT_TYPE_LABELS, type InfringementFactType, type RightType } from '../../shared/types.js';
import { formatShanghaiDateCn } from './hash.js';

/**
 * 安全的纯文本模板插值（严格禁止任意 JavaScript 执行）
 */
export function renderSafeTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : `{{${key}}}`;
  });
}

export interface RenderContextInput {
  complaintNo: string;
  platformTicketNo?: string;
  caseNo: string;
  factType: InfringementFactType;
  caseSummary: string;
  requestedMeasures: string;
  platformGroupName: string;
  routeServiceName: string;
  gameName: string;
  gameOfficialWebsite?: string;
  complainant?: {
    name: string;
    unified_credit_code: string;
    contact_name: string;
    contact_phone: string;
    contact_email: string;
    address: string;
    is_agent: number;
    principal_name: string;
  };
  rights: Array<{
    right_type: RightType;
    title: string;
    registration_no: string;
    owner_name: string;
    valid_until: string;
    scope_note: string;
  }>;
  authorizations: Array<{
    grantor_name: string;
    grantee_name: string;
    scope_rights: string;
    territory: string;
    channels: string;
    valid_from: string;
    valid_until: string;
  }>;
  targets: Array<{
    target_name: string;
    target_type: string;
    raw_url: string;
    platform_identifier: string;
    publisher_displayed: string;
    discovered_at: string;
    comparison_note: string;
  }>;
  legalClauses: Array<{
    title: string;
    clause_text: string;
  }>;
  attachments: Array<{
    title: string;
    original_filename: string;
    kind: string;
    sha256: string;
    size_bytes: number;
  }>;
}

export function buildTemplateVariables(input: RenderContextInput): Record<string, string> {
  const c = input.complainant;
  const agentSection =
    c && c.is_agent
      ? `- 代理关系说明：受原始权利人「${c.principal_name || '（待补充委托人）'}」合法委托行使本次维权投诉权限（详见随附授权委托书）`
      : '- 权利人身份：投诉方即原始权利人或经完整授权链取得维权权限的合法主体';

  const agentSectionEn =
    c && c.is_agent
      ? `- Representation: Authorized representative acting on behalf of rights owner "${c.principal_name || '(Principal Name Required)'}" (see attached Power of Attorney)`
      : '- Representation: Direct rights holder / original copyright & trademark owner';

  const rightsLines: string[] = [];
  const rightsLinesEn: string[] = [];
  input.rights.forEach((r, idx) => {
    const typeLabel = RIGHT_TYPE_LABELS[r.right_type] ?? r.right_type;
    rightsLines.push(
      `${idx + 1}. [${typeLabel}] ${r.title}｜登记/证号：${r.registration_no || '详见证书扫描件'}｜权利人：${r.owner_name || c?.name || '见主体证明'}${r.valid_until ? `｜有效期至：${r.valid_until}` : ''}${r.scope_note ? `（说明：${r.scope_note}）` : ''}`
    );
    rightsLinesEn.push(
      `${idx + 1}. [${r.right_type}] ${r.title} | Reg/ID: ${r.registration_no || 'See attached certificate/proof'} | Owner: ${r.owner_name || c?.name || 'See identity proof'}${r.valid_until ? ` | Valid Until: ${r.valid_until}` : ''}${r.scope_note ? ` (${r.scope_note})` : ''}`
    );
  });
  if (input.authorizations.length > 0) {
    rightsLines.push('授权链说明：');
    rightsLinesEn.push('Authorization Chain:');
    input.authorizations.forEach((a, idx) => {
      rightsLines.push(
        `  (${idx + 1}) ${a.grantor_name} -> ${a.grantee_name}｜地域：${a.territory}｜渠道：${a.channels}｜期限：${a.valid_from || '自签署日起'} 至 ${a.valid_until || '长期有效'}｜范围：${a.scope_rights || '包含维权下架权限'}`
      );
      rightsLinesEn.push(
        `  (${idx + 1}) ${a.grantor_name} -> ${a.grantee_name} | Territory: ${a.territory} | Channels: ${a.channels} | Term: ${a.valid_from || 'Effective Date'} to ${a.valid_until || 'Ongoing'} | Scope: ${a.scope_rights || 'Includes IP enforcement and takedown authority'}`
      );
    });
  }

  const targetsLines = input.targets.map((t, idx) => {
    const parts = [
      `${idx + 1}. 目标名称：${t.target_name}`,
      t.platform_identifier ? `包名/AppID/标识：${t.platform_identifier}` : '',
      t.raw_url ? `准确链接/路径：${t.raw_url}` : '',
      t.publisher_displayed ? `页面显示发布者：${t.publisher_displayed}` : '',
      `发现取证时间：${t.discovered_at.slice(0, 10)}`,
    ].filter(Boolean);
    return parts.join(' ｜ ');
  });

  const targetsLinesEn = input.targets.map((t, idx) => {
    const parts = [
      `${idx + 1}. App/Listing Name: ${t.target_name}`,
      t.platform_identifier ? `Package / App ID: ${t.platform_identifier}` : '',
      t.raw_url ? `Store URL: ${t.raw_url}` : '',
      t.publisher_displayed ? `Displayed Developer/Seller: ${t.publisher_displayed}` : '',
      `Captured Date: ${t.discovered_at.slice(0, 10)}`,
    ].filter(Boolean);
    return parts.join(' | ');
  });

  const comparisonLines = input.targets.map((t, idx) => {
    return `${idx + 1}. 针对「${t.target_name}」（${t.platform_identifier || t.raw_url || '见目标清单'}）：${t.comparison_note || '详见随附《侵权逐项比对表》与页面取证截图。'}`;
  });

  const comparisonLinesEn = input.targets.map((t, idx) => {
    return `${idx + 1}. Target "${t.target_name}" (${t.platform_identifier || t.raw_url || 'see target list'}): ${t.comparison_note || 'See attached side-by-side infringement comparison table and store listing screenshots.'}`;
  });

  const clausesText =
    input.legalClauses.length > 0
      ? input.legalClauses.map((lc, idx) => `${idx + 1}. ${lc.title}：\n${lc.clause_text}`).join('\n\n')
      : '（请根据本案所主张具体权利选择对应法律条款，勿堆砌无关法条）';

  const attachmentLines =
    input.attachments.length > 0
      ? input.attachments.map(
          (a, idx) =>
            `${idx + 1}. ${a.title}（${a.original_filename}，${(a.size_bytes / 1024).toFixed(1)} KB，SHA-256: ${a.sha256.slice(0, 16)}...）`
        )
      : ['（尚未勾选随函外发附件，请在发送前至少关联主体资质、权属证书与侵权比对材料）'];

  const attachmentLinesEn =
    input.attachments.length > 0
      ? input.attachments.map(
          (a, idx) =>
            `${idx + 1}. ${a.title} (${a.original_filename}, ${(a.size_bytes / 1024).toFixed(1)} KB, SHA-256: ${a.sha256.slice(0, 16)}...)`
        )
      : ['(No external attachments selected yet — attach ownership proof and comparison screenshots before submitting)'];

  return {
    complaint_no: input.complaintNo,
    platform_ticket_no: input.platformTicketNo || '（待平台受理后分配）',
    ticket_or_complaint_no: input.platformTicketNo || input.complaintNo,
    case_no: input.caseNo,
    date_cn: formatShanghaiDateCn(),
    date_iso: new Date().toISOString().slice(0, 10),
    platform_group_name: input.platformGroupName,
    route_service_name: input.routeServiceName,
    game_name: input.gameName || '（未关联游戏）',
    game_official_website: input.gameOfficialWebsite || '(See attached official store listing / release proof)',
    target_name: input.targets[0]?.target_name || '（涉侵权目标）',
    complainant_name: c?.name || '（未配置投诉主体）',
    complainant_id_no: c?.unified_credit_code || '（未填写证件号）',
    contact_name: c?.contact_name || '（未填写联系人）',
    contact_phone: c?.contact_phone || '（未填写电话）',
    contact_email: c?.contact_email || '（未填写邮箱）',
    complainant_address: c?.address || '（未填写联系地址）',
    agent_section: agentSection,
    agent_section_en: agentSectionEn,
    fact_type_label: FACT_TYPE_LABELS[input.factType] ?? input.factType,
    case_summary: input.caseSummary || '（请填写具体侵权事实摘要）',
    requested_measures: input.requestedMeasures || '删除涉侵权内容、停止下载分发并断开侵权链接',
    rights_list: rightsLines.length > 0 ? rightsLines.join('\n') : '（尚未登记权属证书，请先在「权利与游戏档案」中添加软著/著作权/商标证）',
    rights_list_en: rightsLinesEn.length > 0 ? rightsLinesEn.join('\n') : '(No ownership records added yet — add copyright/trademark/release proof in Rights & Game Assets)',
    targets_list: targetsLines.length > 0 ? targetsLines.join('\n') : '（尚未关联本平台侵权目标）',
    targets_list_en: targetsLinesEn.length > 0 ? targetsLinesEn.join('\n') : '(No infringing targets linked for this store route)',
    targets_comparison: comparisonLines.length > 0 ? comparisonLines.join('\n') : '（无）',
    targets_comparison_en: comparisonLinesEn.length > 0 ? comparisonLinesEn.join('\n') : '(None)',
    legal_clauses_text: clausesText,
    attachments_list: attachmentLines.join('\n'),
    attachments_list_en: attachmentLinesEn.join('\n'),
  };
}
