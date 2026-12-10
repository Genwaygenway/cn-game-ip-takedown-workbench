import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Transporter } from 'nodemailer';
import { buildApp } from '../server/app.js';
import { SqliteAdapter } from '../server/db/database.js';
import { createFullBackup, verifyAndRestoreBackup } from '../server/services/backup.js';

describe('中国游戏维权与侵权下架工作台 - 完整验收测试（GPT 6 Pro 8.3 全部场景）', () => {
  let tmpRoot: string;
  let dataDir: string;
  let vaultDir: string;
  let app: Awaited<ReturnType<typeof buildApp>>['app'];
  let ctx: Awaited<ReturnType<typeof buildApp>>['ctx'];

  // 可控模拟 SMTP 传输器，用于验证测试白名单重写与中途断连 UNCERTAIN 保护
  let lastSentMail: any = null;
  let simulateDisconnect = false;

  before(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'game-ip-workbench-test-'));
    dataDir = path.join(tmpRoot, 'data');
    vaultDir = path.join(tmpRoot, 'vault');

    const built = await buildApp({
      dataDir,
      vaultKeyDir: vaultDir,
      logger: false,
      smtpTransporterFactory: () =>
        ({
          sendMail: async (mailOptions: any) => {
            lastSentMail = mailOptions;
            if (simulateDisconnect) {
              const err: any = new Error('Connection reset during DATA');
              err.code = 'ECONNRESET';
              err.command = 'DATA';
              throw err;
            }
            return {
              messageId: '<mock-msg-001@local.test>',
              response: '250 2.0.0 OK mock queued',
            };
          },
          close: () => {},
        }) as unknown as Transporter,
    });
    app = built.app;
    ctx = built.ctx;
  });

  after(async () => {
    await app.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('1. 启动即内置覆盖小米/华为/OPPO/vivo/九游/TapTap/腾讯/抖音及补充平台在内的完整业务线目录', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/catalog/routes' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.total >= 35, `Expected >= 35 routes, got ${body.total}`);

    const names = body.items.map((r: any) => `${r.group_name} ${r.service_name}`).join('\n');
    for (const kw of ['小米游戏', '华为应用市场', 'OPPO', 'vivo', '九游', 'TapTap', '腾讯应用宝', '微信小游戏', '抖音小游戏', '好游快爆', '4399', '哔哩哔哩', 'App Store']) {
      assert.ok(names.includes(kw), `Missing platform keyword: ${kw}`);
    }
  });

  it('2. 一案跨三业务线（小米游戏 + 华为应用市场 + 抖音广告）拆组生成三份内容严格隔离的独立投诉，且华为不自动选冻结备用邮箱', async () => {
    // 建主体、游戏、权属
    const partyRes = await app.inject({
      method: 'POST',
      url: '/api/parties',
      payload: {
        name: '星辰互娱有限公司',
        unified_credit_code: '91440300MA5TEST001X',
        contact_name: '张维权',
        contact_phone: '13800138000',
        contact_email: 'legal@star.test',
        address: '深圳市南山区测试路1号',
      },
    });
    assert.equal(partyRes.statusCode, 201);
    const party = partyRes.json();

    const gameRes = await app.inject({
      method: 'POST',
      url: '/api/games',
      payload: {
        name: '星穹纪元',
        owner_party_id: party.id,
        authorized_channels: ['星辰官方发行'],
      },
    });
    assert.equal(gameRes.statusCode, 201);
    const game = gameRes.json();

    await app.inject({
      method: 'POST',
      url: '/api/rights',
      payload: {
        game_id: game.id,
        right_type: 'SOFTWARE_COPYRIGHT',
        title: '星穹纪元客户端软件 V1.0',
        registration_no: '软著登字第10982345号',
      },
    });

    // 建案
    const caseRes = await app.inject({
      method: 'POST',
      url: '/api/cases',
      payload: {
        title: '星穹纪元跨渠道盗版维权案',
        game_id: game.id,
        complainant_party_id: party.id,
        fact_type: 'UNAUTH_PACKAGE',
        summary: '未经授权上架盗版安装包并盗用游戏美术素材进行买量推广。',
        legal_clause_ids: ['lc-civil-1195', 'lc-copyright-info-net'],
        whitelist_checked: true,
      },
    });
    assert.equal(caseRes.statusCode, 201);
    const caseObj = caseRes.json();

    // 添加 3 个不同业务线的侵权目标
    await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/targets`,
      payload: {
        route_id: 'rt-xiaomi-game',
        target_name: '山寨星穹小米包',
        raw_url: 'https://app.mi.com/details?id=com.fake.mi',
        platform_identifier: 'com.fake.mi',
        publisher_displayed: '山寨工作室A',
      },
    });
    await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/targets`,
      payload: {
        route_id: 'rt-huawei-appgallery-game',
        target_name: '山寨星穹华为包',
        raw_url: 'https://appgallery.huawei.com/app/C999999',
        platform_identifier: 'com.fake.hw',
        publisher_displayed: '山寨工作室B',
      },
    });
    await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/targets`,
      payload: {
        route_id: 'rt-douyin-ads',
        target_name: '盗版星穹巨量广告创意01',
        raw_url: 'https://ad.oceanengine.com/mock/creative/888',
        platform_identifier: 'ad_creative_888',
        publisher_displayed: '某买量代理',
      },
    });

    // 上传 1 份可外发证据 + 1 份仅内部留存机密文件
    const evdPublicRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/evidence`,
      payload: {
        kind: 'RIGHT_CERTIFICATE',
        title: '软著登记证书扫描件',
        original_filename: 'soft-copyright.txt',
        content_text: 'MOCK SOFTWARE COPYRIGHT CERT DATA',
        sensitivity: 'PUBLIC_SENDABLE',
        allow_external_send: true,
      },
    });
    assert.equal(evdPublicRes.statusCode, 201);

    const evdInternalRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/evidence`,
      payload: {
        kind: 'OTHER',
        title: '内部商业分成合同（禁外发）',
        original_filename: 'secret-contract.txt',
        content_text: 'CONFIDENTIAL REVENUE SHARE 50/50',
        sensitivity: 'INTERNAL_ONLY',
        allow_external_send: false,
      },
    });
    assert.equal(evdInternalRes.statusCode, 201);

    // 一键拆组
    const splitRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseObj.id}/split-complaints`,
    });
    assert.equal(splitRes.statusCode, 200);
    const { complaintIds } = splitRes.json();
    assert.equal(complaintIds.length, 3);

    const details = await Promise.all(
      complaintIds.map(async (cid: string) => (await app.inject({ method: 'GET', url: `/api/complaints/${cid}` })).json())
    );

    const mi = details.find((d: any) => d.route.id === 'rt-xiaomi-game');
    const hw = details.find((d: any) => d.route.id === 'rt-huawei-appgallery-game');
    const dy = details.find((d: any) => d.route.id === 'rt-douyin-ads');

    assert.ok(mi && hw && dy);

    // 严格材料隔离校验
    assert.ok(mi.rendered.bodyText.includes('com.fake.mi'));
    assert.ok(!mi.rendered.bodyText.includes('com.fake.hw'));
    assert.ok(!mi.rendered.bodyText.includes('ad_creative_888'));
    assert.equal(mi.rendered.toEmail, 'mi-gamebd@xiaomi.com');

    // 内部机密附件未被自动选入
    assert.equal(mi.attachments.length, 1);
    assert.equal(mi.attachments[0].original_filename, 'soft-copyright.txt');

    // 华为普通账号场景：不自动选被冻结账号的邮件备用入口，且禁止直发邮件
    assert.equal(hw.rendered.toEmail, '');
    assert.equal(hw.policy.canSendRealEmail, false);

    // 无网络无 SMTP 配置下，离线 Dry-run、PDF、EML、ZIP 全部可用
    const dryRes = await app.inject({ method: 'POST', url: `/api/complaints/${mi.complaint.id}/dry-run` });
    assert.equal(dryRes.statusCode, 200);
    assert.ok(dryRes.json().pdfBytes > 500);
    assert.ok(dryRes.json().encodedEmlBytes > 500);

    const pdfRes = await app.inject({ method: 'GET', url: `/api/complaints/${mi.complaint.id}/export/pdf` });
    assert.equal(pdfRes.statusCode, 200);
    assert.equal(pdfRes.rawPayload.subarray(0, 5).toString('ascii'), '%PDF-');

    const emlRes = await app.inject({ method: 'GET', url: `/api/complaints/${mi.complaint.id}/export/eml` });
    assert.equal(emlRes.statusCode, 200);
    assert.ok(emlRes.body.includes('To: mi-gamebd@xiaomi.com'));

    const zipRes = await app.inject({ method: 'GET', url: `/api/complaints/${mi.complaint.id}/export/zip` });
    assert.equal(zipRes.statusCode, 200);
    assert.equal(zipRes.rawPayload.subarray(0, 2).toString('ascii'), 'PK');
  });

  it('3. 抖音小游戏存在期限规则冲突时不输出法定逾期结论；审核后修改正文/收件人原批准立即失效', async () => {
    const casesRes = await app.inject({ method: 'GET', url: '/api/cases' });
    const caseId = casesRes.json()[0].id;

    // 新增抖音小游戏原创保护目标
    await app.inject({
      method: 'POST',
      url: `/api/cases/${caseId}/targets`,
      payload: {
        route_id: 'rt-douyin-minigame-ip',
        target_name: '盗版星穹抖音小游戏',
        raw_url: 'https://microapp.bytedance.com/tt123456',
        platform_identifier: 'tt123456',
      },
    });
    await app.inject({ method: 'POST', url: `/api/cases/${caseId}/split-complaints` });

    const complaints = (await app.inject({ method: 'GET', url: '/api/complaints' })).json();
    const dyMini = complaints.find((c: any) => c.route_id === 'rt-douyin-minigame-ip');
    assert.ok(dyMini);

    // 确认敏感信息外发 + 平台特别条款后进行审核锁定
    await app.inject({
      method: 'PATCH',
      url: `/api/complaints/${dyMini.id}`,
      payload: {
        sensitive_disclosure_confirmed: true,
        custom_undertaking_confirmed: true,
      },
    });

    const beforeDetail = (await app.inject({ method: 'GET', url: `/api/complaints/${dyMini.id}` })).json();
    assert.equal(beforeDetail.route.deadline_conflict, true);
    assert.ok(beforeDetail.policy.checks.some((c: any) => c.code === 'DEADLINE_CONFLICT_NOTICE'));
    assert.ok(!beforeDetail.rendered.bodyText.includes('法定逾期'));

    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${dyMini.id}/approve`,
      payload: { reviewer: '法务张三' },
    });
    assert.equal(approveRes.statusCode, 200);

    // 审核通过后改动正文 -> 原审批哈希必须立即失效！
    await app.inject({
      method: 'PATCH',
      url: `/api/complaints/${dyMini.id}`,
      payload: { custom_subject: '【修改后的标题】导致哈希变化' },
    });

    const afterEdit = (await app.inject({ method: 'GET', url: `/api/complaints/${dyMini.id}` })).json();
    assert.equal(afterEdit.complaint.submission_status, 'READY_FOR_REVIEW');
    assert.equal(afterEdit.policy.canSendRealEmail, false);
    const hashCheck = afterEdit.policy.checks.find((c: any) => c.code === 'APPROVAL_HASH_MATCH');
    assert.equal(hashCheck.passed, false);
  });

  it('4. 测试发信强制替换全部 To/CC/BCC 为白名单；正式 SMTP 连接中断标 UNCERTAIN 禁盲目重发；SMTP 密码绝不回传前端', async () => {
    // 保存加密 SMTP 与测试白名单
    const smtpSave = await app.inject({
      method: 'PUT',
      url: '/api/settings/smtp',
      payload: {
        host: 'smtp.mock.test',
        port: 465,
        secure: true,
        user: 'legal@star.test',
        pass: 'SUPER_SECRET_SMTP_PASS_123',
        fromName: '星辰法务',
        fromEmail: 'legal@star.test',
      },
    });
    assert.equal(smtpSave.statusCode, 200);

    // 验证 GET /api/settings 不泄露密码
    const settingsGet = (await app.inject({ method: 'GET', url: '/api/settings' })).json();
    assert.equal(settingsGet.smtp.hasPassword, true);
    assert.equal(JSON.stringify(settingsGet).includes('SUPER_SECRET_SMTP_PASS_123'), false);

    await app.inject({
      method: 'PUT',
      url: '/api/settings/send-policy',
      payload: {
        maxBatchSize: 10,
        delaySecondsBetweenEmails: 60,
        maxEncodedEmailMb: 18,
        testWhitelistEmails: ['qa-safe@internal.test'],
      },
    });

    const complaints = (await app.inject({ method: 'GET', url: '/api/complaints' })).json();
    const mi = complaints.find((c: any) => c.route_id === 'rt-xiaomi-game');

    // 测试发信（带真实平台 To 和额外 BCC）-> 实际信封和收件人必须全被白名单替换！
    simulateDisconnect = false;
    lastSentMail = null;
    const testRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${mi.id}/test-send`,
      payload: { extraBccForTest: ['leak-check@external.test'] },
    });
    assert.equal(testRes.statusCode, 200);
    assert.equal(lastSentMail.to, 'qa-safe@internal.test');
    assert.deepEqual(lastSentMail.envelope.to, ['qa-safe@internal.test']);
    assert.equal(lastSentMail.bcc, undefined);

    // 审核锁定小米投诉，模拟正式 SMTP DATA 阶段断连 -> 必须标记 UNCERTAIN 并锁死后续重发！
    await app.inject({
      method: 'PATCH',
      url: `/api/complaints/${mi.id}`,
      payload: { sensitive_disclosure_confirmed: true },
    });
    const appRes = await app.inject({ method: 'POST', url: `/api/complaints/${mi.id}/approve`, payload: {} });
    assert.equal(appRes.statusCode, 200);

    simulateDisconnect = true;
    const sendRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${mi.id}/send-smtp`,
      payload: { confirmedFinalSummary: true },
    });
    assert.equal(sendRes.statusCode, 200);
    assert.equal(sendRes.json().status, 'UNCERTAIN');

    // 再次尝试直接发送 -> 必须被策略阻断！
    simulateDisconnect = false;
    const retryRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${mi.id}/send-smtp`,
      payload: { confirmedFinalSummary: true, idempotencyKey: 'force-new-key' },
    });
    assert.equal(retryRes.statusCode, 400);
  });

  it('5. 页面暂时 404 不自动标记维权成功；收到反通知阻断重发；一致性备份与恢复校验全部哈希完整', async () => {
    const cases = (await app.inject({ method: 'GET', url: '/api/cases' })).json();
    const caseDetail = (await app.inject({ method: 'GET', url: `/api/cases/${cases[0].id}` })).json();
    const target = caseDetail.targets[0];

    const obsRes = await app.inject({
      method: 'POST',
      url: `/api/targets/${target.id}/observations`,
      payload: { status: 'TEMPORARILY_UNAVAILABLE_404', note: '单次访问返回404' },
    });
    assert.equal(obsRes.statusCode, 200);
    assert.ok(obsRes.json().warning.includes('不代表维权成功'));

    // 反通知归档 -> 阻断重发
    const dyMini = caseDetail.complaints.find((c: any) => c.route_id === 'rt-douyin-minigame-ip');
    const rcpRes = await app.inject({
      method: 'POST',
      url: `/api/complaints/${dyMini.id}/receipts`,
      payload: {
        receipt_type: 'COUNTER_NOTICE',
        ticket_no: 'DY-CN-999',
        sender_info: 'mgame@bytedance.com',
        content: '被投诉方提交了不侵权声明，请15日内反馈。',
      },
    });
    assert.equal(rcpRes.statusCode, 201);
    const dyAfter = (await app.inject({ method: 'GET', url: `/api/complaints/${dyMini.id}` })).json();
    assert.equal(dyAfter.complaint.platform_status, 'COUNTER_NOTICE_RECEIVED');
    assert.equal(dyAfter.policy.canSendRealEmail, false);

    // 跨站 Origin 安全拦截测试
    const csrfRes = await app.inject({
      method: 'POST',
      url: '/api/settings/backup',
      headers: { origin: 'https://evil-site.example.com' },
    });
    assert.equal(csrfRes.statusCode, 403);

    // 一致性备份与恢复验证
    const backupDir = path.join(tmpRoot, 'backup-snap');
    const restoredDir = path.join(tmpRoot, 'restored-data');
    const backup = createFullBackup(ctx.db, ctx.blobs, backupDir);
    assert.ok(backup.manifest.blobs.length >= 2);

    const restored = verifyAndRestoreBackup(backupDir, restoredDir);
    assert.equal(restored.dbSha256, backup.manifest.dbSha256);
    assert.equal(restored.verifiedBlobs, backup.manifest.blobs.length);

    const restoredDb = new SqliteAdapter(restored.targetDbPath);
    const snapCount = restoredDb.get<{ c: number }>('SELECT COUNT(*) as c FROM submission_snapshots')?.c ?? 0;
    assert.ok(snapCount >= 4);
    restoredDb.close();
  });
});
