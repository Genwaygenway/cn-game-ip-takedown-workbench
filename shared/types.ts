// 共享领域类型与枚举定义 —— 严格遵循「服务形态 × 业务线 × 投诉程序」与「三套独立状态机」设计

export type PlatformCategory =
  | 'OEM_STORE'           // 手机厂商应用商店与游戏中心
  | 'ANDROID_COMMUNITY'   // 综合安卓渠道与游戏社区商店
  | 'AGGREGATOR_BOX'      // 聚合商店、游戏盒与折扣联运
  | 'MINIGAME_HOST'       // 小游戏、快游戏与 H5 宿主
  | 'AD_NETWORK'          // 广告买量与商业化平台
  | 'EMULATOR'            // 安卓模拟器与内置商店
  | 'CLOUD_GAMING'        // 云游戏与云电脑
  | 'PC_STORE'            // PC 商城、启动器与联运平台
  | 'CONTENT_SOCIAL'      // 内容、直播与社交传播平台
  | 'IOS_STORE'           // Apple App Store（iOS 全球与中国区）
  | 'GOOGLE_PLAY'         // Google Play（GP 全球应用商店）
  | 'ECOMMERCE_CLOUDDISK' // 配套交易、网盘与搜索节点
  | 'HISTORICAL';         // 历史渠道线索（仅检索，禁发信）

export const PLATFORM_CATEGORY_LABELS: Record<PlatformCategory, string> = {
  OEM_STORE: '手机厂商商店/游戏中心',
  ANDROID_COMMUNITY: '综合安卓与游戏社区',
  AGGREGATOR_BOX: '聚合商店/游戏盒/联运',
  MINIGAME_HOST: '小游戏/快游戏宿主',
  AD_NETWORK: '广告买量与联盟平台',
  EMULATOR: '安卓模拟器与商店',
  CLOUD_GAMING: '云游戏/云电脑',
  PC_STORE: 'PC 商城与启动器',
  CONTENT_SOCIAL: '内容/直播/社交传播',
  IOS_STORE: 'Apple App Store（iOS）',
  GOOGLE_PLAY: 'Google Play（GP 商店）',
  ECOMMERCE_CLOUDDISK: '电商/网盘/搜索节点',
  HISTORICAL: '历史渠道线索（禁发）',
};

// 通道策略：远不止“邮件/工单/两者”
export type RouteStrategy =
  | 'EMAIL_ONLY'                     // 仅邮件直投
  | 'EMAIL_WITH_CC'                  // 邮件主送 + 必需抄送（如抖音小游戏商标/抢注）
  | 'EMAIL_ALTERNATIVE'              // 官方提供多选一替代邮箱（如 4399，仅选其一绝不群发）
  | 'PORTAL_ONLY'                    // 仅在线工单/官方表单
  | 'PORTAL_PRIMARY_EMAIL_CONDITIONAL' // 在线优先 + 特定条件邮件备用（如华为账号冻结）
  | 'DUAL_CHANNEL'                   // 在线工单 + 邮件辅助并行
  | 'UNAVAILABLE_PENDING';           // 未确认可用通道（禁止直投）

export const ROUTE_STRATEGY_LABELS: Record<RouteStrategy, string> = {
  EMAIL_ONLY: '官方邮件直投',
  EMAIL_WITH_CC: '邮件主送+必需抄送',
  EMAIL_ALTERNATIVE: '邮件二选一（禁群发）',
  PORTAL_ONLY: '仅在线工单/表单',
  PORTAL_PRIMARY_EMAIL_CONDITIONAL: '在线优先（条件邮件备用）',
  DUAL_CHANNEL: '工单+邮件双通道',
  UNAVAILABLE_PENDING: '通道待核验（禁发）',
};

// 核验状态（与通道类型、运营状态解耦）
export type VerificationStatus =
  | 'VERIFIED_OFFICIAL'              // 官方说明已核验，可按范围使用
  | 'OFFICIAL_GENERAL_REVIEW_NEEDED' // 官方通用入口，游戏专用范围待复核
  | 'CONFLICT_REVIEW'                // 官方条款存在字段冲突（如期限），需人工复核
  | 'PENDING_VERIFICATION';          // 待人工核验（禁止直接发信）

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  VERIFIED_OFFICIAL: '官方说明已核验',
  OFFICIAL_GENERAL_REVIEW_NEEDED: '官方通用入口（范围待复核）',
  CONFLICT_REVIEW: '规则存在冲突（待复核）',
  PENDING_VERIFICATION: '待人工核验（禁直发）',
};

// 运营状态
export type OperationStatus = 'ACTIVE' | 'SUSPECTED_INACTIVE' | 'HISTORICAL';

export const OPERATION_STATUS_LABELS: Record<OperationStatus, string> = {
  ACTIVE: '正常运营',
  SUSPECTED_INACTIVE: '疑似停运/变更',
  HISTORICAL: '历史品牌（禁发）',
};

// 投诉程序类型（严格区分权利人侵权投诉、名称抢注、反通知等）
export type ProcedureType =
  | 'RIGHTS_INFRINGEMENT'   // 权利人侵权下架投诉
  | 'NAME_TRADEMARK_CLAIM'  // 名称占用/商标抢注申诉
  | 'AD_CREATIVE_COMPLAINT' // 买量广告素材侵权举报
  | 'CONTENT_COPYRIGHT'     // 社区/视频/图文版权投诉
  | 'DEV_APPEAL';           // 开发者下架申诉（独立区分）

export const PROCEDURE_TYPE_LABELS: Record<ProcedureType, string> = {
  RIGHTS_INFRINGEMENT: '权利人侵权投诉',
  NAME_TRADEMARK_CLAIM: '名称/商标抢注申诉',
  AD_CREATIVE_COMPLAINT: '买量广告素材侵权',
  CONTENT_COPYRIGHT: '社区/视频版权投诉',
  DEV_APPEAL: '开发者下架申诉',
};

// 侵权事实分类（与主张的法律权利分离存储）
export type InfringementFactType =
  | 'UNAUTH_PACKAGE'        // 未经授权上架/复制/分发完整包体
  | 'ART_ASSET_COPY'        // 美术/UI/立绘/音视频/文案素材抄袭
  | 'NAME_ICON_TRADEMARK'   // 游戏名称/图标/商标及混淆
  | 'RESKIN_SUSPECTED'      // 换皮/整体模仿（需法务复核）
  | 'AD_CREATIVE_COPY'      // 买量广告素材侵权
  | 'CHEAT_PRIVATE_SERVER'; // 私服/破解版/外挂相关分发

export const FACT_TYPE_LABELS: Record<InfringementFactType, string> = {
  UNAUTH_PACKAGE: '未经授权上架/分发包体',
  ART_ASSET_COPY: '美术/UI/音视频素材抄袭',
  NAME_ICON_TRADEMARK: '游戏名称/图标/商标混淆',
  RESKIN_SUSPECTED: '疑似换皮/整体模仿（须法务复核）',
  AD_CREATIVE_COPY: '买量广告素材侵权',
  CHEAT_PRIVATE_SERVER: '私服/破解版/外挂分发',
};

// 权利类型（版号、软著、商标、美术著作权及海外自动著作权独立管理，不混淆）
export type RightType =
  | 'SOFTWARE_COPYRIGHT'         // 计算机软件著作权（软著）
  | 'ART_AUDIO_COPYRIGHT'        // 美术/文字/音乐/视听作品著作权
  | 'TRADEMARK'                  // 注册商标专用权
  | 'GAME_ISBN_APPROVAL'         // 游戏版号（出版运营资质，不等同全部版权）
  | 'ANTI_UNFAIR_COMPETITION'    // 具有一定影响的标识/反不正当竞争权益
  | 'OVERSEAS_FIRST_PUBLICATION' // 海外首发/自动著作权（伯尔尼公约，无需国内软著/版号）
  | 'OVERSEAS_REGISTRATION';     // 海外版权/商标登记证（USCO/USPTO/EUIPO/马德里等）

export const RIGHT_TYPE_LABELS: Record<RightType, string> = {
  SOFTWARE_COPYRIGHT: '计算机软件著作权（软著）',
  ART_AUDIO_COPYRIGHT: '美术/音视频/文字著作权',
  TRADEMARK: '注册商标专用权',
  GAME_ISBN_APPROVAL: '游戏版号（资质证明）',
  ANTI_UNFAIR_COMPETITION: '有一定影响的标识/竞争权益',
  OVERSEAS_FIRST_PUBLICATION: '海外首发/自动著作权（伯尔尼公约，无国内软著）',
  OVERSEAS_REGISTRATION: '海外版权/商标登记证（USCO/USPTO/EUIPO等）',
};

// 证据类型
export type EvidenceKind =
  | 'BUSINESS_LICENSE'       // 营业执照/主体身份证明
  | 'OVERSEAS_ENTITY_CERT'   // 海外主体注册证明/护照及中文译文
  | 'POWER_OF_ATTORNEY'      // 授权委托书/维权授权链
  | 'RIGHT_CERTIFICATE'      // 软著/著作权证/商标证/版号
  | 'OVERSEAS_STORE_BACKEND' // 海外商店开发者后台首发截图（Steam/App Store/Google Play）
  | 'CREATION_SOURCE_PROOF'  // 创作底稿/源码Git提交时间线证明
  | 'COMPARISON_TABLE'       // 侵权比对表
  | 'SCREENSHOT_CAPTURE'     // 侵权页面截图/录屏存证
  | 'PACKAGE_METADATA'       // 侵权包体/签名/MD5说明
  | 'OTHER';

export const EVIDENCE_KIND_LABELS: Record<EvidenceKind, string> = {
  BUSINESS_LICENSE: '营业执照/身份证明',
  OVERSEAS_ENTITY_CERT: '海外公司注册证/护照（可附中文译文）',
  POWER_OF_ATTORNEY: '授权委托书/授权链',
  RIGHT_CERTIFICATE: '权属证书（软著/商标/版号/海外登记证）',
  OVERSEAS_STORE_BACKEND: '海外商店后台首发截图（Steam/Google Play/App Store）',
  CREATION_SOURCE_PROOF: '创作底稿/源码Git时间线/官网首发证明',
  COMPARISON_TABLE: '侵权逐项比对表',
  SCREENSHOT_CAPTURE: '页面截图/录屏存证',
  PACKAGE_METADATA: '包体/签名/AppID说明',
  OTHER: '其他证明材料',
};

export type SensitivityLevel = 'PUBLIC_SENDABLE' | 'REDACTED_REQUIRED' | 'INTERNAL_ONLY';

export const SENSITIVITY_LABELS: Record<SensitivityLevel, string> = {
  PUBLIC_SENDABLE: '可对外提交',
  REDACTED_REQUIRED: '脱敏后提交（含个人信息）',
  INTERNAL_ONLY: '仅内部留存（禁止外发）',
};

// ===== 三套独立状态机 =====
// A. 提交状态（工具是否完成提交动作）
export type SubmissionStatus =
  | 'DRAFT'
  | 'READY_FOR_REVIEW'
  | 'APPROVED'
  | 'QUEUED'
  | 'SENDING'
  | 'SENT_ACCEPTED_BY_SMTP'  // 发件服务器已接收（≠对方受理）
  | 'PORTAL_SUBMITTED'       // 已人工在官方工单提交并回填凭证
  | 'FAILED'
  | 'UNCERTAIN';             // 提交中途断连/超时，结果不确定，禁止盲目重发

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  DRAFT: '草稿准备中',
  READY_FOR_REVIEW: '待法务/人工审核',
  APPROVED: '已审核锁定',
  QUEUED: '等待发送队列',
  SENDING: '正在提交',
  SENT_ACCEPTED_BY_SMTP: 'SMTP已接收（≠平台受理）',
  PORTAL_SUBMITTED: '官方工单已提交',
  FAILED: '提交失败',
  UNCERTAIN: '结果不确定（禁自动重发）',
};

// B. 平台处理状态（对方如何处理）
export type PlatformStatus =
  | 'NOT_SUBMITTED'
  | 'SUBMITTED_PENDING_ACCEPTANCE'
  | 'ACCEPTED'
  | 'SUPPLEMENT_REQUIRED'
  | 'COUNTER_NOTICE_RECEIVED'
  | 'ACTION_TAKEN'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'ESCALATED_LEGAL'
  | 'CLOSED';

export const PLATFORM_STATUS_LABELS: Record<PlatformStatus, string> = {
  NOT_SUBMITTED: '未提交平台',
  SUBMITTED_PENDING_ACCEPTANCE: '已交待受理',
  ACCEPTED: '平台已受理',
  SUPPLEMENT_REQUIRED: '平台要求补正材料',
  COUNTER_NOTICE_RECEIVED: '收到被投诉方反通知',
  ACTION_TAKEN: '平台称已采取措施',
  REJECTED: '平台驳回',
  WITHDRAWN: '已主动撤回',
  ESCALATED_LEGAL: '转行政/司法诉讼',
  CLOSED: '已结案',
};

// C. 目标实际状态（被投诉内容线上真实状态，404 ≠ 成功）
export type TargetObservationStatus =
  | 'ONLINE_CONFIRMED'
  | 'TEMPORARILY_UNAVAILABLE_404'
  | 'REMOVED_VERIFIED'
  | 'RECTIFIED_VERIFIED'
  | 'STILL_ONLINE';

export const TARGET_OBSERVATION_LABELS: Record<TargetObservationStatus, string> = {
  ONLINE_CONFIRMED: '确认在线侵权中',
  TEMPORARILY_UNAVAILABLE_404: '页面暂时 404（待二次复核，非结案）',
  REMOVED_VERIFIED: '人工复核已下架/删除',
  RECTIFIED_VERIFIED: '人工复核已整改',
  STILL_ONLINE: '复核仍在线',
};

export type TemplateCategory =
  | 'FORMAL_NOTICE'
  | 'SUPPLEMENT'
  | 'URGE'
  | 'WITHDRAWAL'
  | 'COUNTER_NOTICE_REPLY';

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  FORMAL_NOTICE: '正式侵权投诉及下架通知函',
  SUPPLEMENT: '补正材料说明函',
  URGE: '进度催办函（引用原工单）',
  WITHDRAWAL: '投诉撤回通知函',
  COUNTER_NOTICE_REPLY: '反通知回应与异议函',
};

export interface PolicyCheckItem {
  code: string;
  label: string;
  passed: boolean;
  severity: 'BLOCKER' | 'WARNING';
  message: string;
}

export interface PolicyEvaluation {
  canDryRun: boolean;
  canApprove: boolean;
  canSendRealEmail: boolean;
  canMarkPortalReady: boolean;
  blockers: PolicyCheckItem[];
  warnings: PolicyCheckItem[];
  checks: PolicyCheckItem[];
}
