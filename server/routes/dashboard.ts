import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';

export function registerDashboardRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/dashboard', async () => {
    const { db } = ctx;

    const totalRoutes = db.get<{ c: number }>('SELECT COUNT(*) as c FROM platform_routes')?.c ?? 0;
    const verifiedRoutes = db.get<{ c: number }>("SELECT COUNT(*) as c FROM platform_routes WHERE verification_status = 'VERIFIED_OFFICIAL'")?.c ?? 0;
    const directEmailRoutes = db.get<{ c: number }>('SELECT COUNT(*) as c FROM platform_routes WHERE can_direct_email = 1')?.c ?? 0;
    const pendingVerifyRoutes = db.get<{ c: number }>("SELECT COUNT(*) as c FROM platform_routes WHERE verification_status IN ('PENDING_VERIFICATION', 'CONFLICT_REVIEW')")?.c ?? 0;

    const totalCases = db.get<{ c: number }>('SELECT COUNT(*) as c FROM cases')?.c ?? 0;
    const totalComplaints = db.get<{ c: number }>('SELECT COUNT(*) as c FROM complaints')?.c ?? 0;
    const pendingReview = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE submission_status IN ('DRAFT', 'READY_FOR_REVIEW')")?.c ?? 0;
    const approvedWaitingSend = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE submission_status = 'APPROVED'")?.c ?? 0;
    const submittedActive = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE submission_status IN ('SENT_ACCEPTED_BY_SMTP', 'PORTAL_SUBMITTED') AND platform_status NOT IN ('CLOSED', 'WITHDRAWN')")?.c ?? 0;
    const supplementRequired = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE platform_status = 'SUPPLEMENT_REQUIRED'")?.c ?? 0;
    const counterNotices = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE platform_status = 'COUNTER_NOTICE_RECEIVED'")?.c ?? 0;
    const uncertainSubmissions = db.get<{ c: number }>("SELECT COUNT(*) as c FROM complaints WHERE submission_status = 'UNCERTAIN'")?.c ?? 0;

    const recentComplaints = db.all(
      `SELECT c.id, c.complaint_no, c.submission_status, c.platform_status, c.platform_ticket_no, c.updated_at,
              r.service_name, r.category, r.strategy, r.verification_status,
              g.name as platform_group_name,
              cs.case_no, cs.title as case_title
       FROM complaints c
       JOIN platform_routes r ON r.id = c.route_id
       JOIN platform_groups g ON g.id = r.group_id
       JOIN cases cs ON cs.id = c.case_id
       ORDER BY c.updated_at DESC
       LIMIT 12`
    );

    const recentAudit = db.all(
      `SELECT * FROM audit_events ORDER BY id DESC LIMIT 15`
    );

    const smtpConfigured = Boolean(db.get("SELECT key FROM app_settings WHERE key = 'smtp_config'"));

    return {
      stats: {
        totalRoutes,
        verifiedRoutes,
        directEmailRoutes,
        pendingVerifyRoutes,
        totalCases,
        totalComplaints,
        pendingReview,
        approvedWaitingSend,
        submittedActive,
        supplementRequired,
        counterNotices,
        uncertainSubmissions,
        smtpConfigured,
      },
      recentComplaints,
      recentAudit,
    };
  });
}
