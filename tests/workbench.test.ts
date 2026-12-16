import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Transporter } from 'nodemailer';
import { buildApp } from '../server/app.js';
import { SqliteAdapter } from '../server/db/database.js';
import { handleMcpRequest } from '../server/mcp.js';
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
      fetchFn: (async (url: string | URL) => {
        const u = String(url);
        if (u.includes('itunes.apple.com/search')) {
          const isUs = u.includes('country=us');
          return new Response(
            JSON.stringify({
              results: isUs
                ? [
                    {
                      trackName: 'Star Era Fake Global',
                      bundleId: 'com.pirate.starglobal',
                      sellerName: 'Overseas Clone Ltd',
                      trackViewUrl: 'https://apps.apple.com/us/app/star-era-fake/id8888888',
                      releaseDate: '2026-11-15T00:00:00Z',
                      artworkUrl100: 'https://example.com/icon-us.png',
                    },
                  ]
                : [
                    {
                      trackName: '星穹纪元（官方正版）',
                      bundleId: 'com.star.official',
                      sellerName: '星辰官方发行',
                      trackViewUrl: 'https://apps.apple.com/cn/app/id1000001',
                      releaseDate: '2024-01-10T00:00:00Z',
                      artworkUrl100: 'https://example.com/icon1.png',
                    },
                    {
                      trackName: '星穹纪元BT变态版',
                      bundleId: 'com.pirate.starbt',
                      sellerName: '某盗版壳公司',
                      trackViewUrl: 'https://apps.apple.com/cn/app/id9999999',
                      releaseDate: '2026-11-01T00:00:00Z',
                      artworkUrl100: 'https://example.com/icon2.png',
                    },
                  ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('store.steampowered.com/api/storesearch')) {
          return new Response(
            JSON.stringify({
              items: [{ id: 1234567, name: 'Frostbound', tiny_image: 'https://example.com/steam.png' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('{}', { status: 404 });
      }) as unknown as typeof fetch,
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
    for (const kw of ['小米游戏', '华为应用市场', 'OPPO', 'vivo', '九游', 'TapTap', '腾讯应用宝', '微信小游戏', '抖音小游戏', '好游快爆', '4399', '哔哩哔哩', 'App Store', 'Google Play', 'Apple Legal DMCA']) {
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

  it('6. 海外无国内软著/版号游戏（伯尔尼公约）+ MCP AI 自动化端到端建案拆组导出与人工发信护栏', async () => {
    // 1) MCP initialize & tools/list
    const initResp = await handleMcpRequest(app, ctx, { jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.ok(initResp?.result);
    const listResp = await handleMcpRequest(app, ctx, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tools = (listResp?.result as any).tools;
    assert.ok(tools.length >= 8);

    // 2) MCP 搜索渠道
    const searchResp = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'search_china_game_platforms', arguments: { search: 'TapTap' } },
    });
    const searchData = JSON.parse((searchResp?.result as any).content[0].text);
    assert.ok(searchData.routes.some((r: any) => r.id === 'rt-taptap-game'));

    // 3) MCP 建海外游戏档案（无国内软著、无版号，仅海外首发记录）
    const upsertResp = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'upsert_party_and_game',
        arguments: {
          party: {
            name: 'Nordic Indie Studio AB',
            party_type: 'OVERSEAS_COMPANY',
            unified_credit_code: 'SE-ORG-559123-4567',
            contact_name: 'Erik Lind',
            contact_email: 'legal@nordic.test',
            address: 'Stockholm, Sweden',
          },
          game: {
            name: 'Frostbound',
            official_website: 'https://store.steampowered.com/app/1234567',
            authorized_channels: ['Nordic Indie Studio AB'],
          },
          rights: [
            {
              right_type: 'OVERSEAS_FIRST_PUBLICATION',
              title: 'Steam 首发记录与开发者后台证明',
              registration_no: 'Steam AppID 1234567 | 首发 2024-03-01',
              scope_note: '无国内软著版号，依《伯尔尼公约》主张自动著作权',
            },
          ],
        },
      },
    });
    const upsertData = JSON.parse((upsertResp?.result as any).content[0].text);
    assert.ok(upsertData.party.id && upsertData.game.id);

    // 4) 准备一份本机模拟 Steam 后台截图文件，通过 MCP 自动建案并导入证据
    const mockShot = path.join(tmpRoot, 'steamworks-backend.txt');
    fs.writeFileSync(mockShot, 'STEAMWORKS BACKEND RELEASE 2024-03-01 FROSTBOUND');

    const caseResp = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'create_case_with_targets',
        arguments: {
          title: 'Frostbound 海外游戏境内盗版清理案',
          game_id: upsertData.game.id,
          complainant_party_id: upsertData.party.id,
          is_overseas_game: true,
          fact_type: 'UNAUTH_PACKAGE',
          summary: '境外 Steam 首发独立游戏被未经授权打包搬运至 TapTap 与小米游戏。',
          whitelist_checked: true,
          targets: [
            {
              route_id: 'rt-taptap-game',
              target_name: '盗版 Frostbound 搬运版',
              raw_url: 'https://www.taptap.cn/app/998877',
              platform_identifier: '998877',
              publisher_displayed: '某盗版搬运号',
              comparison_note: '完整复制客户端资源与图标，早于其上架 2 年已在 Steam 首发',
            },
          ],
          evidence_files: [
            {
              file_path: mockShot,
              kind: 'OVERSEAS_STORE_BACKEND',
              title: 'Steamworks 开发者后台首发截图',
              sensitivity: 'PUBLIC_SENDABLE',
            },
          ],
        },
      },
    });
    const caseData = JSON.parse((caseResp?.result as any).content[0].text);
    assert.equal(caseData.evidence.length, 1);

    // 5) MCP 一键拆组并导出全部 PDF/EML/ZIP 到本地目录（自动套用海外伯尔尼公约模板）
    const exportDir = path.join(tmpRoot, 'mcp-exports');
    const prepResp = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'split_and_prepare_complaints',
        arguments: { case_id: caseData.case.id, export_dir: exportDir },
      },
    });
    const prepData = JSON.parse((prepResp?.result as any).content[0].text);
    assert.equal(prepData.count, 1);
    const cmp = prepData.complaints[0];
    assert.ok(fs.existsSync(cmp.files.pdfPath));
    assert.ok(fs.existsSync(cmp.files.emlPath));
    assert.ok(fs.existsSync(cmp.files.zipPath));

    // 校验自动匹配了海外首发《伯尔尼公约》模板正文
    const cmpDetail = (await app.inject({ method: 'GET', url: `/api/complaints/${cmp.complaint_id}` })).json();
    assert.ok(cmpDetail.rendered.bodyText.includes('伯尔尼公约'));
    assert.ok(cmpDetail.rendered.bodyText.includes('无国内软著/版号'));

    // 6) MCP 安全护栏验证：未获 human_approved=true 时强制拦截正式发信！
    const blockedSend = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'send_approved_email',
        arguments: {
          complaint_id: cmp.complaint_id,
          mode: 'real',
          human_approved: false,
          expected_payload_hash: cmp.payload_hash,
        },
      },
    });
    assert.equal((blockedSend?.result as any).isError, true);

    // 7) 人工审阅确认 + 提供正确 payload_hash + 确认敏感与特别条款 -> 允许正式发送！
    simulateDisconnect = false;
    const approvedSend = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'send_approved_email',
        arguments: {
          complaint_id: cmp.complaint_id,
          mode: 'real',
          human_approved: true,
          expected_payload_hash: cmp.payload_hash,
          sensitive_disclosure_confirmed: true,
          custom_undertaking_confirmed: true,
          reviewer: 'Erik Lind',
        },
      },
    });
    assert.equal((approvedSend?.result as any).isError, false);
    const sendOut = JSON.parse((approvedSend?.result as any).content[0].text);
    assert.equal(sendOut.status, 'SUCCEEDED');
    assert.equal(sendOut.effectiveTo, 'dmca@taptap.com');
  });

  it('7. 浅层合规排查（Apple App Store 中国区 API + Steam + 公开直达矩阵 + URL 自动识别 + 一键转入案件）', async () => {
    const provRes = await app.inject({ method: 'GET', url: '/api/discovery/providers' });
    assert.equal(provRes.statusCode, 200);
    assert.ok(provRes.json().providers.some((p: any) => p.id === 'apple_appstore_cn'));

    const games = (await app.inject({ method: 'GET', url: '/api/games' })).json();
    const starGame = games.find((g: any) => g.name === '星穹纪元');
    const cases = (await app.inject({ method: 'GET', url: '/api/cases' })).json();
    const starCase = cases.find((c: any) => c.game_id === starGame.id);

    // 1) 执行浅层排查：自动识别官方白名单，区分正版与疑似盗版，并返回 12 组境内渠道直达检索链接
    const scanRes = await app.inject({
      method: 'POST',
      url: '/api/discovery/scan',
      payload: { keyword: '星穹纪元', game_id: starGame.id },
    });
    assert.equal(scanRes.statusCode, 200);
    const scanBody = scanRes.json();
    assert.ok(scanBody.shortcuts.length >= 12);

    const officialLead = scanBody.leads.find((l: any) => l.platformIdentifier === 'com.star.official');
    const pirateLead = scanBody.leads.find((l: any) => l.platformIdentifier === 'com.pirate.starbt');
    assert.equal(officialLead.matchedWhitelist, true);
    assert.equal(pirateLead.matchedWhitelist, false);

    // 2) URL 自动推断平台业务线与包名/AppID
    const inferMi = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/infer-route',
        payload: { url: 'https://app.mi.com/details?id=com.pirate.demo' },
      })
    ).json();
    assert.equal(inferMi.routeId, 'rt-xiaomi-game');
    assert.equal(inferMi.extractedIdentifier, 'com.pirate.demo');

    const inferTap = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/infer-route',
        payload: { url: 'https://www.taptap.cn/app/654321' },
      })
    ).json();
    assert.equal(inferTap.routeId, 'rt-taptap-game');
    assert.equal(inferTap.extractedIdentifier, '654321');

    // 3) 一键将疑似盗版线索转入案件目标（重复转入自动去重）
    const promote1 = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/promote-to-case',
        payload: {
          case_id: starCase.id,
          leads: [
            {
              route_id: pirateLead.routeId,
              target_name: pirateLead.targetName,
              raw_url: pirateLead.rawUrl,
              platform_identifier: pirateLead.platformIdentifier,
              publisher_displayed: pirateLead.publisherDisplayed,
            },
          ],
        },
      })
    ).json();
    assert.equal(promote1.inserted, 1);

    const promote2 = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/promote-to-case',
        payload: {
          case_id: starCase.id,
          leads: [
            {
              route_id: pirateLead.routeId,
              target_name: pirateLead.targetName,
              raw_url: pirateLead.rawUrl,
              platform_identifier: pirateLead.platformIdentifier,
              publisher_displayed: pirateLead.publisherDisplayed,
            },
          ],
        },
      })
    ).json();
    assert.equal(promote2.inserted, 0);
    assert.equal(promote2.skippedDup, 1);

    // 4) MCP shallow_scan_platforms 工具端到端调用
    const mcpScan = await handleMcpRequest(app, ctx, {
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'shallow_scan_platforms', arguments: { keyword: '星穹纪元', game_id: starGame.id } },
    });
    assert.equal((mcpScan?.result as any).isError, false);
    const mcpData = JSON.parse((mcpScan?.result as any).content[0].text);
    assert.ok(mcpData.leads.length >= 3 && mcpData.shortcuts.length >= 14);
    assert.ok(mcpData.leads.some((l: any) => l.providerId === 'apple_appstore_global'));
    assert.ok(mcpData.shortcuts.some((s: any) => s.routeId === 'rt-google-play-copyright-dmca'));
  });

  it('8. Google Play（GP）与 Apple App Store（iOS）全链路：URL 自动识别、英文 DMCA/商标模板自动匹配、条件邮箱护栏与离线导出', async () => {
    // 1) 目录分类过滤验证（GOOGLE_PLAY & IOS_STORE）
    const gpRoutes = (await app.inject({ method: 'GET', url: '/api/catalog/routes?category=GOOGLE_PLAY' })).json();
    assert.equal(gpRoutes.total, 3);
    const iosRoutes = (await app.inject({ method: 'GET', url: '/api/catalog/routes?category=IOS_STORE' })).json();
    assert.equal(iosRoutes.total, 5);

    // 2) URL 自动推断 GP 与 iOS（区分全球区与中国区）
    const inferGp = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/infer-route',
        payload: { url: 'https://play.google.com/store/apps/details?id=com.pirate.gpclone&hl=en' },
      })
    ).json();
    assert.equal(inferGp.routeId, 'rt-google-play-copyright-dmca');
    assert.equal(inferGp.extractedIdentifier, 'com.pirate.gpclone');

    const inferIosGlobal = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/infer-route',
        payload: { url: 'https://apps.apple.com/us/app/fake-star-era/id888777666' },
      })
    ).json();
    assert.equal(inferIosGlobal.routeId, 'rt-apple-appstore-global');
    assert.equal(inferIosGlobal.extractedIdentifier, '888777666');

    const inferIosCn = (
      await app.inject({
        method: 'POST',
        url: '/api/discovery/infer-route',
        payload: { url: 'https://apps.apple.com/cn/app/fake-cn/id111222333' },
      })
    ).json();
    assert.equal(inferIosCn.routeId, 'rt-apple-appstore-cn');
    assert.equal(inferIosCn.extractedIdentifier, '111222333');

    // 3) 创建跨 GP & iOS 案件并录入 5 条业务线目标
    const games = (await app.inject({ method: 'GET', url: '/api/games' })).json();
    const starGame = games.find((g: any) => g.name === '星穹纪元');
    const parties = (await app.inject({ method: 'GET', url: '/api/parties' })).json();
    const starParty = parties.find((p: any) => p.name === '星辰互娱有限公司');

    const gpIosCase = (
      await app.inject({
        method: 'POST',
        url: '/api/cases',
        payload: {
          title: '星穹纪元 Google Play & App Store 全球维权案',
          game_id: starGame.id,
          complainant_party_id: starParty.id,
          fact_type: 'UNAUTH_PACKAGE',
          summary: 'Unauthorized clone distributed on Google Play and Apple App Store copying game art, icon, and brand title.',
          legal_clause_ids: ['lc-dmca-512c3', 'lc-gp-ios-trademark'],
          whitelist_checked: true,
        },
      })
    ).json();

    const targetPayloads = [
      {
        route_id: 'rt-google-play-copyright-dmca',
        target_name: 'Star Era GP Pirated Build',
        raw_url: 'https://play.google.com/store/apps/details?id=com.pirate.gpclone',
        platform_identifier: 'com.pirate.gpclone',
        publisher_displayed: 'Clone Studio GP',
      },
      {
        route_id: 'rt-google-play-trademark',
        target_name: 'Star Era Official TM Clone',
        raw_url: 'https://play.google.com/store/apps/details?id=com.pirate.gptm',
        platform_identifier: 'com.pirate.gptm',
        publisher_displayed: 'Clone Studio GP',
      },
      {
        route_id: 'rt-apple-appstore-global',
        target_name: 'Star Era iOS Global Clone',
        raw_url: 'https://apps.apple.com/us/app/star-era-clone/id888777666',
        platform_identifier: '888777666',
        publisher_displayed: 'Clone Studio iOS',
      },
      {
        route_id: 'rt-apple-appstore-name-dispute',
        target_name: 'Star Era App Name Squatter',
        raw_url: 'https://apps.apple.com/us/app/star-era/id777666555',
        platform_identifier: '777666555',
        publisher_displayed: 'Name Squatter LLC',
      },
      {
        route_id: 'rt-apple-dmca-copyright',
        target_name: 'Star Era iOS DMCA Target',
        raw_url: 'https://apps.apple.com/us/app/star-era-pirate/id666555444',
        platform_identifier: '666555444',
        publisher_displayed: 'Pirate Apps Inc',
      },
    ];

    for (const tp of targetPayloads) {
      const tRes = await app.inject({
        method: 'POST',
        url: `/api/cases/${gpIosCase.id}/targets`,
        payload: tp,
      });
      assert.equal(tRes.statusCode, 201);
    }

    const splitRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${gpIosCase.id}/split-complaints`,
    });
    assert.equal(splitRes.statusCode, 200);
    const { complaintIds } = splitRes.json();
    assert.equal(complaintIds.length, 5);

    const details = await Promise.all(
      complaintIds.map(async (cid: string) => (await app.inject({ method: 'GET', url: `/api/complaints/${cid}` })).json())
    );

    const gpDmca = details.find((d: any) => d.route.id === 'rt-google-play-copyright-dmca');
    const gpTm = details.find((d: any) => d.route.id === 'rt-google-play-trademark');
    const iosGlobal = details.find((d: any) => d.route.id === 'rt-apple-appstore-global');
    const iosName = details.find((d: any) => d.route.id === 'rt-apple-appstore-name-dispute');
    const iosDmca = details.find((d: any) => d.route.id === 'rt-apple-dmca-copyright');

    assert.ok(gpDmca && gpTm && iosGlobal && iosName && iosDmca);

    // 4) 自动选用英文 DMCA / Trademark 模板校验
    assert.equal(gpDmca.complaint.template_id, 'tpl-gp-ios-dmca-notice');
    assert.ok(gpDmca.rendered.bodyText.includes('17 U.S.C. § 512(c)(3)'));
    assert.ok(gpDmca.rendered.bodyText.includes('com.pirate.gpclone'));
    assert.ok(!gpDmca.rendered.bodyText.includes('888777666')); // 严格跨平台隔离

    assert.equal(gpTm.complaint.template_id, 'tpl-gp-ios-trademark-notice');
    assert.ok(gpTm.rendered.bodyText.includes('TRADEMARK INFRINGEMENT / APP NAME'));

    assert.equal(iosGlobal.complaint.template_id, 'tpl-gp-ios-dmca-notice');
    assert.equal(iosName.complaint.template_id, 'tpl-gp-ios-trademark-notice');
    assert.equal(iosDmca.complaint.template_id, 'tpl-gp-ios-dmca-notice');

    // 5) 通道策略护栏验证：GP DMCA 与 Apple Global 不自动填条件备用邮箱；Apple Legal DMCA 自动填 copyrightnotices@apple.com
    assert.equal(gpDmca.rendered.toEmail, '');
    assert.equal(gpDmca.policy.canSendRealEmail, false);
    assert.equal(iosGlobal.rendered.toEmail, '');
    assert.equal(iosGlobal.policy.canSendRealEmail, false);
    assert.equal(iosDmca.rendered.toEmail, 'copyrightnotices@apple.com');

    // 6) GP/iOS 工单一键复制字段包含英文 DMCA 法定声明
    assert.ok(gpDmca.portalCopyFields.some((f: any) => f.label.includes('DMCA Good-Faith & Perjury Statement')));

    // 7) 离线 PDF / EML / ZIP 导出正常
    const gpPdf = await app.inject({ method: 'GET', url: `/api/complaints/${gpDmca.complaint.id}/export/pdf` });
    assert.equal(gpPdf.statusCode, 200);
    assert.equal(gpPdf.rawPayload.subarray(0, 5).toString('ascii'), '%PDF-');

    const iosEml = await app.inject({ method: 'GET', url: `/api/complaints/${iosDmca.complaint.id}/export/eml` });
    assert.equal(iosEml.statusCode, 200);
    assert.ok(iosEml.body.includes('To: copyrightnotices@apple.com'));

    const gpZip = await app.inject({ method: 'GET', url: `/api/complaints/${gpDmca.complaint.id}/export/zip` });
    assert.equal(gpZip.statusCode, 200);
    assert.equal(gpZip.rawPayload.subarray(0, 2).toString('ascii'), 'PK');
  });
});
