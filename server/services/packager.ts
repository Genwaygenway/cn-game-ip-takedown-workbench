import archiver from 'archiver';
import { PassThrough } from 'node:stream';
import { sha256Buffer } from '../domain/hash.js';
import { sanitizeFilename } from './blobs.js';

export interface SubmissionKitInput {
  complaintNo: string;
  caseNo: string;
  platformGroupName: string;
  routeServiceName: string;
  portalUrl: string;
  filingGuide: string;
  toEmail: string;
  ccEmails: string[];
  subject: string;
  bodyText: string;
  payloadHash: string;
  pdfBuffer: Buffer;
  emlBuffer: Buffer;
  targets: Array<{
    target_name: string;
    platform_identifier: string;
    raw_url: string;
    publisher_displayed: string;
    discovered_at: string;
    comparison_note: string;
  }>;
  attachments: Array<{
    id: string;
    title: string;
    kind: string;
    original_filename: string;
    sha256: string;
    buffer: Buffer;
  }>;
}

/**
 * 流式构建单平台完整维权提交材料压缩包（.zip）
 * 同时包含：正式通知函 PDF、标准 .eml 邮件草稿、逐项上传用证据目录、工单字段速查与 SHA-256 manifest.json
 */
export async function buildPlatformSubmissionZip(input: SubmissionKitInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 6 } });
    const stream = new PassThrough();
    const chunks: Buffer[] = [];

    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
    archive.on('error', reject);
    archive.pipe(stream);

    const pdfName = `01_正式侵权下架通知函_${sanitizeFilename(input.complaintNo)}.pdf`;
    const emlName = `02_邮件草稿_${sanitizeFilename(input.complaintNo)}.eml`;
    const guideText = [
      `【单平台工单填报与提交指引】`,
      `平台/业务线：${input.platformGroupName} - ${input.routeServiceName}`,
      `官方提交入口：${input.portalUrl || '见邮件收件地址'}`,
      `主送邮箱：${input.toEmail || '（仅在线工单）'}`,
      `抄送邮箱：${input.ccEmails.join(', ') || '无'}`,
      `文书编号：${input.complaintNo} / 案件号：${input.caseNo}`,
      `快照哈希：${input.payloadHash}`,
      ``,
      `--- 平台填写说明 ---`,
      input.filingGuide,
      ``,
      `--- 邮件/工单标题 ---`,
      input.subject,
      ``,
      `--- 本平台涉侵权目标清单 ---`,
      ...input.targets.map(
        (t, i) =>
          `${i + 1}. ${t.target_name} | 标识:${t.platform_identifier || '-'} | 链接:${t.raw_url || '-'} | 发布者:${t.publisher_displayed || '-'}`
      ),
      ``,
      `--- 通知正文（可直接复制粘贴至在线工单文本框） ---`,
      input.bodyText,
    ].join('\n');

    const guideBuf = Buffer.from(guideText, 'utf8');
    const fieldsJsonBuf = Buffer.from(
      JSON.stringify(
        {
          complaintNo: input.complaintNo,
          caseNo: input.caseNo,
          platformGroupName: input.platformGroupName,
          routeServiceName: input.routeServiceName,
          portalUrl: input.portalUrl,
          toEmail: input.toEmail,
          ccEmails: input.ccEmails,
          subject: input.subject,
          bodyText: input.bodyText,
          targets: input.targets,
        },
        null,
        2
      ),
      'utf8'
    );

    const manifestFiles: Array<{ path: string; purpose: string; sizeBytes: number; sha256: string }> = [];

    archive.append(input.pdfBuffer, { name: pdfName });
    manifestFiles.push({
      path: pdfName,
      purpose: '正式侵权投诉及下架通知函 PDF',
      sizeBytes: input.pdfBuffer.length,
      sha256: sha256Buffer(input.pdfBuffer),
    });

    archive.append(input.emlBuffer, { name: emlName });
    manifestFiles.push({
      path: emlName,
      purpose: '标准 RFC-5322 邮件草稿（.eml）',
      sizeBytes: input.emlBuffer.length,
      sha256: sha256Buffer(input.emlBuffer),
    });

    archive.append(guideBuf, { name: '03_工单填报指引与正文.txt' });
    manifestFiles.push({
      path: '03_工单填报指引与正文.txt',
      purpose: '工单复制文本与填报指引',
      sizeBytes: guideBuf.length,
      sha256: sha256Buffer(guideBuf),
    });

    archive.append(fieldsJsonBuf, { name: '03_工单结构化字段.json' });
    manifestFiles.push({
      path: '03_工单结构化字段.json',
      purpose: '结构化工单字段数据',
      sizeBytes: fieldsJsonBuf.length,
      sha256: sha256Buffer(fieldsJsonBuf),
    });

    input.attachments.forEach((att, idx) => {
      const safeName = `${String(idx + 1).padStart(2, '0')}_${sanitizeFilename(att.original_filename)}`;
      const entryPath = `04_逐项上传证据附件/${safeName}`;
      archive.append(att.buffer, { name: entryPath });
      manifestFiles.push({
        path: entryPath,
        purpose: `${att.kind} - ${att.title}`,
        sizeBytes: att.buffer.length,
        sha256: att.sha256,
      });
    });

    const manifestBuf = Buffer.from(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          complaintNo: input.complaintNo,
          caseNo: input.caseNo,
          payloadHash: input.payloadHash,
          note: '本清单仅记录本地文件完整性 SHA-256 哈希，不替代司法存证或公证效力。',
          files: manifestFiles,
        },
        null,
        2
      ),
      'utf8'
    );
    archive.append(manifestBuf, { name: 'manifest.json' });

    void archive.finalize();
  });
}
