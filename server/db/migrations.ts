import type { SqliteAdapter } from './database.js';

export function runMigrations(db: SqliteAdapter): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db.all<{ version: number }>('SELECT version FROM schema_migrations').map((r) => r.version)
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.transaction(() => {
      db.exec(migration.sql);
      db.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        migration.version,
        migration.name,
        new Date().toISOString()
      );
    });
  }
}

const MIGRATIONS: Array<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: 'initial_workbench_schema',
    sql: `
      -- 1. 平台集团与业务线渠道目录（版本化）
      CREATE TABLE IF NOT EXISTS platform_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        aliases TEXT NOT NULL DEFAULT '[]',
        region TEXT NOT NULL DEFAULT 'CN_MAINLAND',
        operator_name TEXT NOT NULL DEFAULT '',
        website TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS platform_routes (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES platform_groups(id) ON DELETE CASCADE,
        service_name TEXT NOT NULL,
        category TEXT NOT NULL,
        procedure_type TEXT NOT NULL DEFAULT 'RIGHTS_INFRINGEMENT',
        strategy TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        operation_status TEXT NOT NULL DEFAULT 'ACTIVE',
        primary_email TEXT NOT NULL DEFAULT '',
        alternative_emails TEXT NOT NULL DEFAULT '[]',
        cc_emails TEXT NOT NULL DEFAULT '[]',
        conditional_email TEXT NOT NULL DEFAULT '',
        conditional_email_rule TEXT NOT NULL DEFAULT '',
        portal_url TEXT NOT NULL DEFAULT '',
        portal_login_required INTEGER NOT NULL DEFAULT 0,
        postal_address TEXT NOT NULL DEFAULT '',
        official_source_url TEXT NOT NULL DEFAULT '',
        verified_at TEXT NOT NULL DEFAULT '',
        verified_scope TEXT NOT NULL DEFAULT '',
        subject_pattern TEXT NOT NULL DEFAULT '',
        filing_guide TEXT NOT NULL DEFAULT '',
        required_fields TEXT NOT NULL DEFAULT '[]',
        max_attachment_mb INTEGER NOT NULL DEFAULT 15,
        allow_zip_upload INTEGER NOT NULL DEFAULT 1,
        deadline_note TEXT NOT NULL DEFAULT '',
        deadline_conflict INTEGER NOT NULL DEFAULT 0,
        custom_undertaking_warning TEXT NOT NULL DEFAULT '',
        can_direct_email INTEGER NOT NULL DEFAULT 0,
        is_private_override INTEGER NOT NULL DEFAULT 0,
        catalog_version TEXT NOT NULL DEFAULT 'v2026.12.10-cn',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 2. 权利人/投诉主体、游戏、具体权利证书与授权链
      CREATE TABLE IF NOT EXISTS parties (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        party_type TEXT NOT NULL DEFAULT 'COMPANY',
        unified_credit_code TEXT NOT NULL DEFAULT '',
        contact_name TEXT NOT NULL DEFAULT '',
        contact_phone TEXT NOT NULL DEFAULT '',
        contact_email TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        is_agent INTEGER NOT NULL DEFAULT 0,
        principal_name TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        aliases TEXT NOT NULL DEFAULT '[]',
        owner_party_id TEXT REFERENCES parties(id) ON DELETE SET NULL,
        official_website TEXT NOT NULL DEFAULT '',
        authorized_channels TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rights (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        right_type TEXT NOT NULL,
        title TEXT NOT NULL,
        registration_no TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        valid_from TEXT NOT NULL DEFAULT '',
        valid_until TEXT NOT NULL DEFAULT '',
        scope_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS authorizations (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        grantor_name TEXT NOT NULL,
        grantee_party_id TEXT REFERENCES parties(id) ON DELETE SET NULL,
        grantee_name TEXT NOT NULL,
        scope_rights TEXT NOT NULL DEFAULT '',
        territory TEXT NOT NULL DEFAULT '中国大陆',
        channels TEXT NOT NULL DEFAULT '全渠道',
        can_enforce_takedown INTEGER NOT NULL DEFAULT 1,
        valid_from TEXT NOT NULL DEFAULT '',
        valid_until TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      -- 3. 维权案件、侵权目标、证据原件库
      CREATE TABLE IF NOT EXISTS cases (
        id TEXT PRIMARY KEY,
        case_no TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        game_id TEXT REFERENCES games(id) ON DELETE SET NULL,
        complainant_party_id TEXT REFERENCES parties(id) ON DELETE SET NULL,
        fact_type TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        requested_measures TEXT NOT NULL DEFAULT '删除侵权内容、停止下载分发并断开侵权链接',
        legal_clause_ids TEXT NOT NULL DEFAULT '[]',
        whitelist_checked INTEGER NOT NULL DEFAULT 0,
        whitelist_check_note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'OPEN',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS targets (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        route_id TEXT NOT NULL REFERENCES platform_routes(id) ON DELETE RESTRICT,
        target_name TEXT NOT NULL,
        target_type TEXT NOT NULL DEFAULT 'APP_PACKAGE',
        raw_url TEXT NOT NULL DEFAULT '',
        normalized_key TEXT NOT NULL DEFAULT '',
        platform_identifier TEXT NOT NULL DEFAULT '',
        publisher_displayed TEXT NOT NULL DEFAULT '',
        discovered_at TEXT NOT NULL,
        comparison_note TEXT NOT NULL DEFAULT '',
        observation_status TEXT NOT NULL DEFAULT 'ONLINE_CONFIRMED',
        last_observed_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS evidence_files (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        original_filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        sensitivity TEXT NOT NULL DEFAULT 'PUBLIC_SENDABLE',
        allow_external_send INTEGER NOT NULL DEFAULT 1,
        proves_right_id TEXT REFERENCES rights(id) ON DELETE SET NULL,
        capture_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      -- 4. 平台业务线投诉、不可变快照、审批、发件队列与尝试记录
      CREATE TABLE IF NOT EXISTS complaints (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        route_id TEXT NOT NULL REFERENCES platform_routes(id) ON DELETE RESTRICT,
        complaint_no TEXT NOT NULL UNIQUE,
        template_id TEXT,
        selected_channel_mode TEXT NOT NULL DEFAULT 'AUTO',
        selected_to_email TEXT NOT NULL DEFAULT '',
        selected_cc_emails TEXT NOT NULL DEFAULT '[]',
        conditional_reason TEXT NOT NULL DEFAULT '',
        custom_subject TEXT NOT NULL DEFAULT '',
        custom_body TEXT NOT NULL DEFAULT '',
        selected_evidence_ids TEXT NOT NULL DEFAULT '[]',
        sensitive_disclosure_confirmed INTEGER NOT NULL DEFAULT 0,
        custom_undertaking_confirmed INTEGER NOT NULL DEFAULT 0,
        submission_status TEXT NOT NULL DEFAULT 'DRAFT',
        platform_status TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
        platform_ticket_no TEXT NOT NULL DEFAULT '',
        latest_snapshot_id TEXT,
        approved_snapshot_hash TEXT NOT NULL DEFAULT '',
        approved_by TEXT NOT NULL DEFAULT '',
        approved_at TEXT NOT NULL DEFAULT '',
        close_reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS complaint_targets (
        complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
        PRIMARY KEY (complaint_id, target_id)
      );

      CREATE TABLE IF NOT EXISTS submission_snapshots (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        version INTEGER NOT NULL,
        notice_kind TEXT NOT NULL DEFAULT 'FORMAL_NOTICE',
        payload_hash TEXT NOT NULL,
        route_snapshot_json TEXT NOT NULL,
        to_email TEXT NOT NULL DEFAULT '',
        cc_emails_json TEXT NOT NULL DEFAULT '[]',
        subject TEXT NOT NULL,
        body_text TEXT NOT NULL,
        targets_json TEXT NOT NULL,
        attachments_json TEXT NOT NULL,
        encoded_mime_bytes INTEGER NOT NULL DEFAULT 0,
        policy_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS submission_attempts (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        snapshot_id TEXT NOT NULL REFERENCES submission_snapshots(id) ON DELETE CASCADE,
        idempotency_key TEXT NOT NULL UNIQUE,
        mode TEXT NOT NULL, -- DRY_RUN | TEST_SEND | REAL_SMTP | PORTAL_MANUAL
        effective_to TEXT NOT NULL DEFAULT '',
        effective_cc TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL, -- SUCCEEDED | FAILED | UNCERTAIN | DRY_RUN_OK
        smtp_message_id TEXT NOT NULL DEFAULT '',
        smtp_response TEXT NOT NULL DEFAULT '',
        error_message TEXT NOT NULL DEFAULT '',
        eml_sha256 TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      -- 5. 回函、工单凭证、期限提醒与目标状态复核
      CREATE TABLE IF NOT EXISTS receipts (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        receipt_type TEXT NOT NULL, -- PORTAL_SUBMISSION | PLATFORM_REPLY | SUPPLEMENT_NOTICE | COUNTER_NOTICE | REMOVAL_CONFIRM
        ticket_no TEXT NOT NULL DEFAULT '',
        sender_info TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        attachment_sha256 TEXT NOT NULL DEFAULT '',
        attachment_filename TEXT NOT NULL DEFAULT '',
        received_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS target_observations (
        id TEXT PRIMARY KEY,
        target_id TEXT NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        observer TEXT NOT NULL DEFAULT 'local-user',
        observed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS deadlines (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
        deadline_type TEXT NOT NULL, -- INTERNAL_REMINDER | PLATFORM_RULE | LEGAL_PROCEDURE
        title TEXT NOT NULL,
        due_at TEXT NOT NULL,
        basis_note TEXT NOT NULL DEFAULT '',
        is_conflict INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      -- 6. 模板与法律条款版本库
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        subject_template TEXT NOT NULL,
        body_template TEXT NOT NULL,
        is_builtin INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS legal_clauses (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        law_name TEXT NOT NULL,
        article_ref TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        applicable_facts TEXT NOT NULL DEFAULT '[]',
        clause_text TEXT NOT NULL,
        caution_note TEXT NOT NULL DEFAULT ''
      );

      -- 7. 应用设置、加密 SMTP 配置、只追加审计日志
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL DEFAULT 'local-user',
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        summary TEXT NOT NULL,
        payload_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_routes_category ON platform_routes(category);
      CREATE INDEX IF NOT EXISTS idx_routes_group ON platform_routes(group_id);
      CREATE INDEX IF NOT EXISTS idx_targets_case ON targets(case_id);
      CREATE INDEX IF NOT EXISTS idx_complaints_case ON complaints(case_id);
      CREATE INDEX IF NOT EXISTS idx_snapshots_complaint ON submission_snapshots(complaint_id);
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at);
    `,
  },
];
