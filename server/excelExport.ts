import ExcelJS from 'exceljs';
import {
  normalizeUnit,
  parseNumericQuantity,
  summarizeRequisitionQuantities,
} from '../src/constants.ts';
import type { MaterialItem, RequisitionRecord } from '../src/types.ts';

function formatDepartmentLabel(req: RequisitionRecord): string {
  if (req.departmentType === 'production') return 'ฝ่ายผลิต';
  if (req.departmentType === 'rd') return 'ฝ่าย R&D';
  return req.departmentOther ? `อื่นๆ (${req.departmentOther})` : 'อื่นๆ';
}

function formatStatusLabel(status: RequisitionRecord['status']): string {
  switch (status) {
    case 'draft':
      return 'ฉบับร่าง';
    case 'pending_approval':
      return 'รออนุมัติ';
    case 'approved':
      return 'อนุมัติแล้ว';
    case 'issued':
      return 'จ่ายวัตถุดิบแล้ว';
    case 'qa_verified':
      return 'QA ตรวจสอบแล้ว';
    case 'cancelled':
      return 'ยกเลิก';
    default:
      return status;
  }
}

export async function buildRequisitionHistoryWorkbook(
  records: RequisitionRecord[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002';
  workbook.created = new Date();

  // Sheet 1: Summary
  const summarySheet = workbook.addWorksheet('สรุปใบเบิกวัตถุดิบ', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  summarySheet.mergeCells('A1:O1');
  summarySheet.getCell('A1').value =
    'รายงานสรุปประวัติใบเบิกวัตถุดิบทางตรง (FM-WH-002 Rev.03 / 01-12-2569)';
  summarySheet.getCell('A1').font = { name: 'Sarabun', size: 14, bold: true };
  summarySheet.getCell('A1').alignment = { vertical: 'middle', horizontal: 'left' };

  summarySheet.mergeCells('A2:O2');
  summarySheet.getCell('A2').value = `ส่งออกเมื่อ: ${new Date().toLocaleString('th-TH')} · จำนวนเอกสารทั้งหมด ${records.length} ฉบับ`;
  summarySheet.getCell('A2').font = { name: 'Sarabun', size: 10, color: { argb: 'FF475569' } };

  const headers = [
    'เลขที่ใบเบิก',
    'วันที่ออกเอกสาร',
    'รูปแบบเอกสาร',
    'ฝ่ายที่ขอเบิก',
    'เลขที่ใบสำคัญ MAC 5',
    'JOB งาน MAC 5',
    'รหัสสินค้า',
    'สำหรับผลิตสินค้า',
    'จำนวนที่ผลิต',
    'จำนวนสั่งตาม Chart',
    'อ้างอิงใบแจ้งผลิต/ใบสั่งงาน',
    'จำนวนรายการ',
    'สถานะเอกสาร',
    'ผู้เบิก',
    'หมายเหตุ',
  ];

  const headerRow = summarySheet.getRow(3);
  headers.forEach((title, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: 'Sarabun', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });
  headerRow.height = 28;

  records.forEach((rec, rIdx) => {
    const row = summarySheet.getRow(4 + rIdx);
    const vals = [
      rec.docNumber,
      rec.issueDate,
      rec.formVariant === 'long' ? 'แบบยาว (22 แถว)' : 'แบบสั้น (10 แถว)',
      formatDepartmentLabel(rec),
      rec.mac5DocNo,
      rec.mac5Job,
      rec.productCode,
      rec.forProductName,
      rec.produceQty,
      rec.chartOrderQty,
      rec.productionRef,
      rec.items.length,
      formatStatusLabel(rec.status),
      rec.signatures.requester.name || rec.createdByName,
      rec.remark,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Sarabun', size: 11 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 11 ? 'right' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  summarySheet.columns = [
    { width: 18 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 18 },
    { width: 16 },
    { width: 28 },
    { width: 14 },
    { width: 16 },
    { width: 24 },
    { width: 12 },
    { width: 18 },
    { width: 18 },
    { width: 26 },
  ];

  // Sheet 2: Line-Item Detail
  const detailSheet = workbook.addWorksheet('รายละเอียดวัตถุดิบที่เบิก', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  detailSheet.mergeCells('A1:P1');
  detailSheet.getCell('A1').value =
    'รายละเอียดรายการเบิกวัตถุดิบทางตรงทั้งหมด (FM-WH-002 Rev.03)';
  detailSheet.getCell('A1').font = { name: 'Sarabun', size: 13, bold: true };

  const detailHeaders = [
    'เลขที่ใบเบิก',
    'วันที่ออกเอกสาร',
    'ฝ่ายที่ขอเบิก',
    'JOB งาน MAC 5',
    'รหัสสินค้า',
    'สำหรับผลิตสินค้า',
    'NO.',
    'รหัสวัตถุดิบ',
    'รายการวัตถุดิบ',
    'จำนวน',
    'หน่วย',
    'จำนวน (ชุด)',
    'LOT',
    'ผู้ชั่งเตรียม',
    'ผู้ตรวจสอบ (QA Line)',
    'สถานะเอกสาร',
  ];

  const dHeaderRow = detailSheet.getRow(2);
  detailHeaders.forEach((title, idx) => {
    const cell = dHeaderRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: 'Sarabun', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  dHeaderRow.height = 26;

  let lineCursor = 3;
  for (const rec of records) {
    for (const item of rec.items) {
      const row = detailSheet.getRow(lineCursor++);
      const numericQty = Number(item.quantity);
      const vals = [
        rec.docNumber,
        rec.issueDate,
        formatDepartmentLabel(rec),
        rec.mac5Job,
        rec.productCode,
        rec.forProductName,
        item.lineNo,
        item.materialCode,
        item.materialName,
        Number.isFinite(numericQty) && item.quantity !== '' ? numericQty : item.quantity,
        item.unit,
        item.sets,
        item.lot,
        item.weigherSign,
        item.qaLineSign,
        formatStatusLabel(rec.status),
      ];
      vals.forEach((v, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = v;
        cell.font = { name: 'Sarabun', size: 11 };
        cell.alignment = {
          vertical: 'middle',
          horizontal: cIdx === 6 || cIdx === 9 || cIdx === 11 ? 'right' : 'left',
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
      });
    }
  }

  detailSheet.columns = [
    { width: 18 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 15 },
    { width: 24 },
    { width: 8 },
    { width: 16 },
    { width: 40 },
    { width: 12 },
    { width: 10 },
    { width: 12 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildSingleRequisitionWorkbook(
  rec: RequisitionRecord
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheetTitle = rec.formVariant === 'long' ? 'แบบยาว' : 'แบบสั้น';
  const sheet = workbook.addWorksheet(`ใบเบิก_${sheetTitle}`);
  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: rec.formVariant === 'long' ? 'portrait' : 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  };

  sheet.mergeCells('G1:I1');
  sheet.getCell('G1').value = 'FM-WH-002 Rev.03 /01-12-2569';
  sheet.getCell('G1').font = { name: 'Sarabun', size: 10, bold: true };
  sheet.getCell('G1').alignment = { horizontal: 'right' };

  sheet.mergeCells('A2:I2');
  sheet.getCell('A2').value = `แบบฟอร์ม เรื่อง ใบเบิกวัตถุดิบ ทางตรง (${sheetTitle})`;
  sheet.getCell('A2').font = { name: 'Sarabun', size: 13, bold: true };
  sheet.getCell('A2').alignment = { horizontal: 'center' };

  const deptText = `${rec.departmentType === 'production' ? '☑' : '☐'} ฝ่ายผลิต   ${
    rec.departmentType === 'rd' ? '☑' : '☐'
  } ฝ่ายR&D   ${rec.departmentType === 'other' ? '☑' : '☐'} อื่นๆ ${rec.departmentOther || ''}`;

  const metaRows: [string, string, string, string, string, string][] = [
    ['วันที่ออกเอกสาร', rec.issueDate, 'ฝ่ายที่ขอเบิก', deptText, '', ''],
    ['เลขที่ใบเบิก', rec.docNumber, 'เลขที่ใบสำคัญ MAC 5', rec.mac5DocNo, 'JOB งาน MAC 5', rec.mac5Job],
    ['รหัสสินค้า', rec.productCode, 'สำหรับผลิตสินค้า', rec.forProductName, '', ''],
    ['จำนวนที่ผลิต', rec.produceQty, 'จำนวนสั่งตาม Chart', rec.chartOrderQty, '', ''],
    ['อ้างอิงใบแจ้งผลิต/ใบสั่งงาน', rec.productionRef, '', '', '', ''],
  ];

  metaRows.forEach((m, idx) => {
    const r = sheet.getRow(4 + idx);
    r.getCell(1).value = m[0];
    r.getCell(1).font = { name: 'Sarabun', size: 10, bold: true };
    r.getCell(2).value = m[1];
    r.getCell(2).font = { name: 'Sarabun', size: 10 };
    if (m[2]) {
      r.getCell(3).value = m[2];
      r.getCell(3).font = { name: 'Sarabun', size: 10, bold: true };
      r.getCell(4).value = m[3];
      r.getCell(4).font = { name: 'Sarabun', size: 10 };
    }
    if (m[4]) {
      r.getCell(7).value = m[4];
      r.getCell(7).font = { name: 'Sarabun', size: 10, bold: true };
      r.getCell(8).value = m[5];
      r.getCell(8).font = { name: 'Sarabun', size: 10 };
    }
  });

  // Table header rows 10-11 matching FM-WH-002 exactly
  sheet.mergeCells('A10:A11');
  sheet.mergeCells('B10:B11');
  sheet.mergeCells('C10:C11');
  sheet.mergeCells('D10:E10');
  sheet.mergeCells('G10:G11');

  sheet.getCell('A10').value = 'NO.';
  sheet.getCell('B10').value = 'รหัสวัตถุดิบ';
  sheet.getCell('C10').value = 'รายการวัตถุดิบ';
  sheet.getCell('D10').value = 'ปริมาณ';
  sheet.getCell('D11').value = 'จำนวน';
  sheet.getCell('E11').value = 'หน่วย';
  sheet.getCell('F10').value = 'จำนวน';
  sheet.getCell('F11').value = '(ชุด)';
  sheet.getCell('G10').value = 'LOT';
  sheet.getCell('H10').value = 'ลงชื่อ';
  sheet.getCell('H11').value = '(ผู้ชั่งเตรียม)';
  sheet.getCell('I10').value = 'ลงชื่อผู้ตรวจสอบ';
  sheet.getCell('I11').value = '(QA Line)';

  for (let r = 10; r <= 11; r++) {
    const row = sheet.getRow(r);
    row.height = 18;
    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Sarabun', size: 10, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };
    }
  }

  const targetRows = Math.max(rec.formVariant === 'long' ? 22 : 10, rec.items.length);
  for (let i = 0; i < targetRows; i++) {
    const item = rec.items[i];
    const row = sheet.getRow(12 + i);
    row.height = 20;
    const parsedQty = item ? parseNumericQuantity(item.quantity) : null;
    const vals = item
      ? [
          item.lineNo,
          item.materialCode,
          item.materialName,
          parsedQty !== null ? parsedQty : item.quantity,
          normalizeUnit(item.unit),
          item.sets,
          item.lot,
          item.weigherSign,
          item.qaLineSign,
        ]
      : ['', '', '', '', '', '', '', '', ''];

    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Sarabun', size: 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          cIdx === 0 || cIdx === 4 || cIdx === 5
            ? 'center'
            : cIdx === 3
            ? 'right'
            : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };
    });
  }

  const summary = summarizeRequisitionQuantities(rec.items || [], rec.produceQty);
  const totalRowIdx = 12 + targetRows;
  const totalRow = sheet.getRow(totalRowIdx);
  totalRow.height = 22;
  sheet.mergeCells(`A${totalRowIdx}:C${totalRowIdx}`);
  totalRow.getCell(1).value = 'รวมจำนวนเบิกทั้งหมด';
  totalRow.getCell(4).value =
    summary.totalValue !== null ? summary.totalValue : summary.formattedTotal;
  totalRow.getCell(5).value = summary.unitLabel || '';
  totalRow.getCell(6).value = summary.formattedSets || '';
  for (let c = 1; c <= 9; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { name: 'Sarabun', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c <= 4 ? 'right' : 'center',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };
  }

  const remarkRowIdx = totalRowIdx + 2;
  sheet.getCell(`A${remarkRowIdx}`).value = 'หมายเหตุ';
  sheet.getCell(`A${remarkRowIdx}`).font = { name: 'Sarabun', size: 10, bold: true };
  sheet.mergeCells(`B${remarkRowIdx}:I${remarkRowIdx}`);
  sheet.getCell(`B${remarkRowIdx}`).value = rec.remark || '';

  const signRowIdx = remarkRowIdx + 2;
  sheet.getCell(`A${signRowIdx}`).value = `ผู้เบิก: ${rec.signatures.requester.name || '....................'}`;
  sheet.getCell(`A${signRowIdx + 1}`).value = `วันที่: ${rec.signatures.requester.date || '....../....../......'}`;
  sheet.getCell(`C${signRowIdx}`).value = 'ผู้อนุมัติ: ....................';
  sheet.getCell(`C${signRowIdx + 1}`).value = `วันที่: ${rec.signatures.approver.date || '....../....../......'}`;
  sheet.getCell(`F${signRowIdx}`).value = `ผู้จ่าย: ${rec.signatures.issuer.name || '....................'}`;
  sheet.getCell(`F${signRowIdx + 1}`).value = `วันที่: ${rec.signatures.issuer.date || '....../....../......'}`;
  sheet.getCell(`H${signRowIdx}`).value = `ผู้ตรวจสอบ: ${rec.signatures.inspector.name || '....................'}`;
  sheet.getCell(`H${signRowIdx + 1}`).value = `วันที่: ${rec.signatures.inspector.date || '....../....../......'}`;

  sheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 38 },
    { width: 11 },
    { width: 9 },
    { width: 9 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildMaterialsWorkbook(materials: MaterialItem[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('รายการวัตถุดิบคลัง');

  sheet.mergeCells('A1:G1');
  sheet.getCell('A1').value = `ฐานข้อมูลรายการวัตถุดิบคลังสินค้า (${materials.length} รายการ)`;
  sheet.getCell('A1').font = { name: 'Sarabun', size: 13, bold: true };

  const headers = ['รหัสสินค้า', 'รายละเอียด (ไทย)', 'หน่วยนับ', 'หมวดหมู่', 'คงเหลือ', 'จุดจัดเก็บ', 'สถานะ'];
  const headerRow = sheet.getRow(2);
  headers.forEach((h, idx) => {
    const c = headerRow.getCell(idx + 1);
    c.value = h;
    c.font = { name: 'Sarabun', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  materials.forEach((m, idx) => {
    const row = sheet.getRow(3 + idx);
    [
      m.code,
      m.name,
      m.unit,
      m.category,
      m.stockQty,
      m.location,
      m.active ? 'ใช้งาน' : 'ระงับใช้งาน',
    ].forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = { name: 'Sarabun', size: 11 };
    });
  });

  sheet.columns = [
    { width: 18 },
    { width: 48 },
    { width: 10 },
    { width: 28 },
    { width: 12 },
    { width: 22 },
    { width: 14 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
