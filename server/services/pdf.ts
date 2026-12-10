import fs from 'node:fs';
import PDFDocument from 'pdfkit';

function findCjkFont(): { path: string; family?: string } | null {
  const candidates: Array<{ path: string; family?: string }> = [
    // macOS pure TTF with complete CJK coverage (most reliable in PDFKit)
    { path: '/System/Library/Fonts/Supplemental/Arial Unicode.ttf' },
    { path: '/System/Library/Fonts/STHeiti Medium.ttc', family: 'STHeitiSC-Medium' },
    { path: '/System/Library/Fonts/STHeiti Light.ttc', family: 'STHeitiSC-Light' },
    { path: '/System/Library/Fonts/Supplemental/Songti.ttc', family: 'STSongti-SC-Regular' },
    // Windows
    { path: 'C:\\Windows\\Fonts\\simhei.ttf' },
    { path: 'C:\\Windows\\Fonts\\msyh.ttc', family: 'MicrosoftYaHei' },
    { path: 'C:\\Windows\\Fonts\\simsun.ttc', family: 'SimSun' },
    // Linux
    { path: '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', family: 'NotoSansCJKsc-Regular' },
    { path: '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', family: 'WenQuanYiZenHei' },
    { path: '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf' },
  ];

  for (const c of candidates) {
    if (fs.existsSync(c.path)) return c;
  }
  return null;
}

export interface PdfNoticeInput {
  complaintNo: string;
  caseNo: string;
  subject: string;
  bodyText: string;
  platformGroupName: string;
  routeServiceName: string;
  payloadHash: string;
  generatedAt: string;
}

/**
 * 生成正式排版的中文侵权投诉及下架通知函 PDF
 * - 绝不自动伪造电子公章，清晰留出正式盖章/签字栏
 * - 支持多页自动分页与页脚文书编号/哈希标识
 */
export async function generateNoticePdf(input: PdfNoticeInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 56, bottom: 60, left: 54, right: 54 },
      bufferPages: true,
      info: {
        Title: input.subject,
        Author: '中国游戏维权与侵权下架工作台',
        Subject: `案件 ${input.caseNo} / 文书 ${input.complaintNo}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fontInfo = findCjkFont();
    let activeFont = 'Helvetica';
    if (fontInfo) {
      try {
        if (fontInfo.family) {
          doc.registerFont('CJK', fontInfo.path, fontInfo.family);
        } else {
          doc.registerFont('CJK', fontInfo.path);
        }
        activeFont = 'CJK';
      } catch {
        activeFont = 'Helvetica';
      }
    }

    doc.font(activeFont);

    // Header banner bar
    doc.rect(54, 42, 487, 3).fill('#1e3a8a');
    doc.fillColor('#0f172a');

    doc.moveDown(0.5);
    doc.fontSize(15).text(input.subject, { align: 'center', lineGap: 4 });
    doc.moveDown(0.4);

    // Metadata box
    const boxY = doc.y;
    doc.rect(54, boxY, 487, 46).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#334155').fontSize(8.5);
    doc.text(`受理平台 / 业务线：${input.platformGroupName} · ${input.routeServiceName}`, 64, boxY + 8, { width: 465 });
    doc.text(
      `文书编号：${input.complaintNo}    案件号：${input.caseNo}    生成时间：${input.generatedAt.slice(0, 19).replace('T', ' ')} UTC`,
      64,
      boxY + 22,
      { width: 465 }
    );
    doc.text(`快照哈希（SHA-256）：${input.payloadHash}`, 64, boxY + 34, { width: 465 });

    doc.y = boxY + 58;
    doc.fillColor('#0f172a').fontSize(10.5);

    const lines = input.bodyText.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line) {
        doc.moveDown(0.45);
        continue;
      }
      if (/^[一二三四五六七八九十]+、/.test(line)) {
        doc.moveDown(0.35);
        doc.fontSize(11.5).fillColor('#1e3a8a').text(line, { lineGap: 4 });
        doc.fillColor('#0f172a').fontSize(10);
      } else {
        doc.fontSize(10).text(line, { lineGap: 3.5, width: 487 });
      }
    }

    // Formal wet-signature / seal reminder box (never fake stamps!)
    doc.moveDown(1.2);
    if (doc.y > 700) doc.addPage();
    const sigY = doc.y;
    doc.rect(54, sigY, 487, 62).stroke('#94a3b8');
    doc.fontSize(9).fillColor('#475569');
    doc.text('【正式签署与盖章栏（请打印盖章后扫描归档，本工具不伪造任何电子公章）】', 64, sigY + 8);
    doc.text('权利人 / 授权代理人（签字或盖章）：____________________________', 64, sigY + 26);
    doc.text('签署日期：________ 年 ____ 月 ____ 日', 64, sigY + 44);

    // Page footers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font(activeFont).fontSize(8).fillColor('#64748b');
      doc.text(
        `文书编号：${input.complaintNo}  |  快照哈希：${input.payloadHash.slice(0, 16)}  |  第 ${i + 1} / ${range.count} 页`,
        54,
        792,
        { width: 487, align: 'center' }
      );
    }

    doc.end();
  });
}
