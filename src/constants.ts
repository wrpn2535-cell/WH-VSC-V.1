import type { RequisitionLineItem, RequisitionStatus, UserRole } from './types.ts';

export const UNIT_OPTIONS = [
  'KG',
  'g',
  'L',
  'ml',
  'ฟอง',
  'pcs',
  'ชุด',
  'ถุง',
  'แกลลอน',
  'กล่อง',
] as const;

export function normalizeUnit(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'KG';
  const lower = trimmed.toLowerCase();
  if (lower === 'kg' || lower === 'kgs' || lower === 'กก.') return 'KG';
  if (lower === 'g' || lower === 'gm' || lower === 'กรัม') return 'g';
  if (lower === 'l' || lower === 'ltr' || lower === 'ลิตร') return 'L';
  if (lower === 'ml' || lower === 'มล.') return 'ml';
  return trimmed;
}

export function parseNumericQuantity(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export interface RequisitionTotalSummary {
  hasNumericQty: boolean;
  totalValue: number | null;
  formattedTotal: string;
  unitLabel: string;
  formattedSets: string;
}

function formatNumberTh(n: number): string {
  return (Math.round(n * 10000) / 10000).toLocaleString('th-TH', {
    maximumFractionDigits: 4,
  });
}

export interface RequisitionTotalOverrides {
  customTotalQty?: string;
  customTotalUnit?: string;
  customTotalSets?: string;
}

export function summarizeRequisitionQuantities(
  items: RequisitionLineItem[],
  produceQty?: string,
  overrides?: RequisitionTotalOverrides
): RequisitionTotalSummary {
  const distinctSets: string[] = [];
  const seenSets = new Set<string>();

  for (const item of items) {
    const rawSet = (item.sets ?? '').trim();
    if (rawSet && rawSet !== '-') {
      const key = rawSet.toLowerCase();
      if (!seenSets.has(key)) {
        seenSets.add(key);
        distinctSets.push(rawSet);
      }
    }
  }

  const rawProduce = (produceQty ?? '').trim();
  const splitParts = rawProduce.split(/[*×]/);
  const basePart = (splitParts[0] ?? '').trim();
  const multiplierPart = splitParts.slice(1).join('*').trim();

  if (distinctSets.length === 0 && multiplierPart) {
    distinctSets.push(multiplierPart);
  }

  let hasNumericQty = false;
  let totalValue: number | null = null;
  let formattedTotal = '-';
  let unitLabel = '';

  if (basePart) {
    const match = basePart.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)\s*(.*)$/);
    if (match) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) {
        hasNumericQty = true;
        totalValue = Math.round(parsed * 10000) / 10000;
        formattedTotal = formatNumberTh(totalValue);
        unitLabel = match[2].trim();
      } else {
        formattedTotal = basePart;
      }
    } else {
      formattedTotal = basePart;
    }
  }

  const customQty = (overrides?.customTotalQty ?? '').trim();
  const customUnit = (overrides?.customTotalUnit ?? '').trim();
  const customSets = (overrides?.customTotalSets ?? '').trim();

  if (customQty) {
    formattedTotal = customQty;
    const parsedCustom = parseNumericQuantity(customQty);
    if (parsedCustom !== null) {
      hasNumericQty = true;
      totalValue = Math.round(parsedCustom * 10000) / 10000;
    } else {
      hasNumericQty = false;
      totalValue = null;
    }
  }

  if (customUnit) {
    unitLabel = customUnit;
  }

  return {
    hasNumericQty,
    totalValue,
    formattedTotal,
    unitLabel,
    formattedSets: customSets || distinctSets.join(', '),
  };
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  warehouse: 'ฝ่ายคลังวัตถุดิบ',
  production: 'ฝ่ายผลิต',
  qa: 'ฝ่ายตรวจสอบ (QA / ผู้อนุมัติ)',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'จัดการผู้ใช้งาน สิทธิ์ระบบ ดาวน์โหลดไฟล์สำรองข้อมูลจาก Firebase และอนุมัติ/จัดการใบเบิกทั้งหมด',
  warehouse: 'เพิ่ม/แก้ไขฐานข้อมูลวัตถุดิบ จ่ายวัตถุดิบ ระบุ LOT ปริ้นสติ๊กเกอร์ และลงชื่อผู้ชั่งเตรียม/ผู้จ่าย',
  production: 'ค้นหาตรวจสอบวัตถุดิบ สร้างใบเบิกวัตถุดิบ ระบุจำนวนเบิก อนุมัติ ระบุ MAC 5 และพิมพ์เอกสาร',
  qa: 'ตรวจสอบและอนุมัติใบเบิกวัตถุดิบ ลงชื่อ QA Line และผู้ตรวจสอบท้ายเอกสาร',
};

export const STATUS_LABELS: Record<RequisitionStatus, string> = {
  draft: 'ฉบับร่าง',
  pending_approval: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  issued: 'จ่ายวัตถุดิบแล้ว',
  qa_verified: 'QA ตรวจสอบแล้ว',
  cancelled: 'ยกเลิก',
};

export const STATUS_COLORS: Record<RequisitionStatus, string> = {
  draft: 'text-slate-600',
  pending_approval: 'text-amber-700',
  approved: 'text-blue-700',
  issued: 'text-teal-700',
  qa_verified: 'text-emerald-700',
  cancelled: 'text-rose-700',
};

export function formatThaiDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
