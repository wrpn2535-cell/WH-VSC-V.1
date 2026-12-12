import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Download,
  Eye,
  FilePlus2,
  PenLine,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../api.ts';
import {
  normalizeUnit,
  summarizeRequisitionQuantities,
  UNIT_OPTIONS,
} from '../constants.ts';
import type {
  DepartmentType,
  FormVariant,
  MaterialItem,
  PublicUser,
  RequisitionLineItem,
  RequisitionRecord,
  RequisitionStatus,
} from '../types.ts';
import { triggerFmPrint } from '../utils/printDoc.ts';
import { FmWh002Document } from './FmWh002Document.tsx';

interface RequisitionBuilderProps {
  currentUser: PublicUser;
  materials: MaterialItem[];
  draftRecord: RequisitionRecord;
  infoNotice?: string | null;
  onDismissNotice?: () => void;
  onChangeDraft: (next: RequisitionRecord) => void;
  onResetDraft: () => void;
  onSaved: (saved: RequisitionRecord) => Promise<void>;
  onPrintDirect: (record: RequisitionRecord) => void;
}

export function getTodayBuddhistDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear() + 543;
  return `${dd}/${mm}/${yyyy}`;
}

export function createEmptyRequisitionDraft(user: PublicUser): RequisitionRecord {
  const today = getTodayBuddhistDate();
  return {
    id: '',
    docNumber: '',
    issueDate: today,
    departmentType: 'production',
    departmentOther: '',
    mac5DocNo: '',
    mac5Job: '',
    productCode: '',
    forProductName: '',
    produceQty: '',
    chartOrderQty: '',
    customTotalQty: '',
    customTotalUnit: '',
    customTotalSets: '',
    productionRef: '',
    formVariant: 'short',
    items: [],
    remark: '',
    status: 'pending_approval',
    signatures: {
      requester: { name: user.displayName, date: today },
      approver: { name: '', date: '' },
      issuer: { name: '', date: '' },
      inspector: { name: '', date: '' },
    },
    createdBy: user.id,
    createdByName: user.displayName,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function RequisitionBuilder({
  currentUser,
  materials,
  draftRecord,
  infoNotice,
  onDismissNotice,
  onChangeDraft,
  onResetDraft,
  onSaved,
  onPrintDirect,
}: RequisitionBuilderProps) {
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [materialSearch, setMaterialSearch] = useState('');
  const [showLookupDropdown, setShowLookupDropdown] = useState(false);
  const [customUnitRows, setCustomUnitRows] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canFillWarehouseFields =
    currentUser.role === 'warehouse' || currentUser.role === 'admin';
  const canFillQaFields = currentUser.role === 'qa' || currentUser.role === 'admin';

  const autoQuantitySummary = useMemo(
    () => summarizeRequisitionQuantities(draftRecord.items, draftRecord.produceQty),
    [draftRecord.items, draftRecord.produceQty]
  );

  const hasCustomTotal = Boolean(
    draftRecord.customTotalQty?.trim() ||
      draftRecord.customTotalUnit?.trim() ||
      draftRecord.customTotalSets?.trim()
  );

  const isLockedCancelled =
    Boolean(draftRecord.id) &&
    draftRecord.status === 'cancelled' &&
    currentUser.role !== 'admin';

  const canApproveCurrent =
    !isLockedCancelled &&
    Boolean(draftRecord.id) &&
    (draftRecord.createdBy === currentUser.id ||
      currentUser.role === 'qa' ||
      currentUser.role === 'admin') &&
    (draftRecord.status === 'draft' || draftRecord.status === 'pending_approval');

  const lookupMatches = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    const activeMaterials = materials.filter((m) => m.active);
    if (!q) return activeMaterials.slice(0, 12);
    return activeMaterials
      .filter(
        (m) =>
          m.code.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.unit.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [materials, materialSearch]);

  function updateField<K extends keyof RequisitionRecord>(key: K, value: RequisitionRecord[K]) {
    onChangeDraft({ ...draftRecord, [key]: value });
  }

  function updateSignature(
    roleKey: keyof RequisitionRecord['signatures'],
    field: 'name' | 'date',
    value: string
  ) {
    onChangeDraft({
      ...draftRecord,
      signatures: {
        ...draftRecord.signatures,
        [roleKey]: {
          ...draftRecord.signatures[roleKey],
          [field]: value,
        },
      },
    });
  }

  function addMaterialLine(mat: MaterialItem) {
    const nextLineNo = draftRecord.items.length + 1;
    const newLine: RequisitionLineItem = {
      lineNo: nextLineNo,
      materialCode: mat.code,
      materialName: mat.name,
      quantity: '',
      unit: normalizeUnit(mat.unit),
      sets: '',
      lot: '',
      weigherSign: '',
      qaLineSign: '',
    };
    const nextItems = [...draftRecord.items, newLine];
    onChangeDraft({
      ...draftRecord,
      formVariant: nextItems.length > 10 ? 'long' : draftRecord.formVariant,
      items: nextItems,
    });
    setMaterialSearch('');
    setShowLookupDropdown(false);
  }

  function addBlankLine() {
    const nextLineNo = draftRecord.items.length + 1;
    const newLine: RequisitionLineItem = {
      lineNo: nextLineNo,
      materialCode: '',
      materialName: '',
      quantity: '',
      unit: 'KG',
      sets: '',
      lot: '',
      weigherSign: '',
      qaLineSign: '',
    };
    const nextItems = [...draftRecord.items, newLine];
    onChangeDraft({
      ...draftRecord,
      formVariant: nextItems.length > 10 ? 'long' : draftRecord.formVariant,
      items: nextItems,
    });
  }

  function updateLine(index: number, patch: Partial<RequisitionLineItem>) {
    const nextItems = draftRecord.items.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChangeDraft({ ...draftRecord, items: nextItems });
  }

  function removeLine(index: number) {
    const nextItems = draftRecord.items
      .filter((_, idx) => idx !== index)
      .map((item, idx) => ({ ...item, lineNo: idx + 1 }));
    onChangeDraft({ ...draftRecord, items: nextItems });
  }

  async function saveRequisition(targetStatus: RequisitionStatus) {
    setFeedback(null);
    if (draftRecord.items.length === 0) {
      setFeedback({ type: 'err', text: 'กรุณาเพิ่มรายการวัตถุดิบอย่างน้อย 1 รายการก่อนบันทึก' });
      return;
    }
    const missingQty = draftRecord.items.some((it) => !it.quantity || !it.quantity.trim());
    if (missingQty) {
      setFeedback({ type: 'err', text: 'กรุณาระบุจำนวนที่ต้องการเบิกให้ครบทุกรายการ' });
      return;
    }

    setSaving(true);
    try {
      const sanitizedSignatures = {
        ...draftRecord.signatures,
        approver: {
          name: '',
          date:
            targetStatus === 'approved'
              ? draftRecord.signatures.approver?.date || getTodayBuddhistDate()
              : draftRecord.signatures.approver?.date || '',
        },
      };
      const payload = {
        ...draftRecord,
        status: targetStatus,
        signatures: sanitizedSignatures,
      };
      const res = draftRecord.id
        ? await api.updateRequisition(draftRecord.id, payload)
        : await api.createRequisition(payload);
      onChangeDraft(res.requisition);
      await onSaved(res.requisition);

      const hasMac5 = res.requisition.mac5DocNo.trim().length > 0;
      let statusHint = `บันทึกใบเบิกเลขที่ ${res.requisition.docNumber} ลงในฐานข้อมูล Firebase เรียบร้อยแล้ว`;
      if (targetStatus === 'approved') {
        statusHint = hasMac5
          ? `อนุมัติใบเบิก ${res.requisition.docNumber} แล้ว และส่งรายการให้ฝ่ายคลังวัตถุดิบเห็นแล้ว (MAC 5: ${res.requisition.mac5DocNo})`
          : `อนุมัติใบเบิก ${res.requisition.docNumber} แล้ว (ไม่แสดงชื่อผู้อนุมัติในรายงาน) · กรุณาระบุเลขที่ใบสำคัญ MAC 5 แล้วกดบันทึกเพื่อส่งให้คลังสินค้าเห็น`;
      } else if (hasMac5 && res.requisition.status !== 'draft') {
        statusHint += ` · ส่งแสดงที่ฝ่ายคลังวัตถุดิบแล้ว (MAC 5: ${res.requisition.mac5DocNo})`;
      }
      setFeedback({ type: 'ok', text: statusHint });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกใบเบิกได้',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleExportSingleExcel() {
    if (!draftRecord.id) {
      setFeedback({
        type: 'err',
        text: 'กรุณาบันทึกใบเบิกวัตถุดิบก่อนส่งออกเป็นไฟล์ Excel',
      });
      return;
    }
    setExporting(true);
    try {
      await api.exportSingleRequisitionExcel(draftRecord.id, draftRecord.docNumber);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ส่งออก Excel ไม่สำเร็จ',
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'edit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>กรอกข้อมูลใบเบิก</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === 'preview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>ตัวอย่างแบบฟอร์ม FM-WH-002 (100%)</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => updateField('formVariant', 'short' as FormVariant)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                draftRecord.formVariant === 'short'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              แบบสั้น (10 แถว · แนวนอน A5)
            </button>
            <button
              type="button"
              onClick={() => updateField('formVariant', 'long' as FormVariant)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                draftRecord.formVariant === 'long'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              แบบยาว (22 แถว · แนวตั้ง A4)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetDraft}
            className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>สร้างใบใหม่</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onPrintDirect(draftRecord);
              triggerFmPrint(draftRecord.formVariant);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์เอกสาร</span>
          </button>

          {draftRecord.id ? (
            <button
              type="button"
              onClick={handleExportSingleExcel}
              disabled={exporting}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'กำลังส่งออก...' : 'Excel ใบเบิกนี้'}</span>
            </button>
          ) : null}

          {!isLockedCancelled &&
          (!draftRecord.id ||
            draftRecord.createdBy === currentUser.id ||
            currentUser.role === 'admin') ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveRequisition('draft')}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>บันทึกฉบับร่าง</span>
            </button>
          ) : null}

          {!isLockedCancelled ? (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                saveRequisition(
                  draftRecord.status === 'draft' ? 'pending_approval' : draftRecord.status
                )
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกใบเบิกวัตถุดิบ'}</span>
            </button>
          ) : (
            <span className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              ใบเบิกถูกยกเลิกแล้ว (เฉพาะ Admin แก้ไขได้)
            </span>
          )}

          {canApproveCurrent ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveRequisition('approved')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>อนุมัติใบเบิก</span>
            </button>
          ) : null}
        </div>
      </div>

      {infoNotice ? (
        <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50 text-xs font-medium text-blue-800 flex items-center justify-between gap-3">
          <span>{infoNotice}</span>
          {onDismissNotice ? (
            <button
              type="button"
              onClick={onDismissNotice}
              className="text-blue-700 hover:text-blue-950 font-semibold shrink-0 cursor-pointer"
            >
              ปิด
            </button>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {draftRecord.id && draftRecord.status !== 'draft' ? (
        draftRecord.mac5DocNo.trim().length > 0 ? (
          <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-800">
            เลขที่ใบสำคัญ MAC 5: <strong className="font-mono-tabular">{draftRecord.mac5DocNo}</strong> · ใบเบิกนี้ถูกส่งแสดงให้ฝ่ายคลังวัตถุดิบเพื่อเตรียมจัดวัตถุดิบแล้ว
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800">
            กรุณาระบุ <strong>เลขที่ใบสำคัญ MAC 5</strong> แล้วกดบันทึก เพื่อให้ใบเบิกนี้แสดงที่หน้าฝ่ายคลังวัตถุดิบสำหรับการจัดเตรียมวัตถุดิบ
          </div>
        )
      ) : null}

      {viewMode === 'preview' ? (
        <div className="bg-slate-200/70 border border-slate-300 rounded-xl p-4 sm:p-6 overflow-x-auto">
          <FmWh002Document requisition={draftRecord} />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Document Header Fields */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ข้อมูลหัวเอกสารใบเบิกวัตถุดิบทางตรง (FM-WH-002 Rev.03)
                </h2>
                <p className="text-xs text-slate-500">
                  {draftRecord.id
                    ? `กำลังแก้ไขเลขที่ ${draftRecord.docNumber}${
                        draftRecord.createdBy !== currentUser.id
                          ? ` · ผู้สร้างใบเบิก: ${draftRecord.createdByName || '-'}${
                              currentUser.role === 'admin' ? ' (แก้ไขโดย Admin)' : ''
                            }`
                          : ''
                      }`
                    : 'เลขที่ใบเบิกจะถูกสร้างอัตโนมัติเมื่อบันทึก (หรือระบุเองได้)'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {draftRecord.id && currentUser.role === 'admin' ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">สถานะ (Admin):</span>
                    <select
                      value={draftRecord.status}
                      onChange={(e) =>
                        updateField('status', e.target.value as RequisitionStatus)
                      }
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                    >
                      <option value="draft">ฉบับร่าง</option>
                      <option value="pending_approval">รออนุมัติ</option>
                      <option value="approved">อนุมัติแล้ว</option>
                      <option value="issued">จ่ายวัตถุดิบแล้ว</option>
                      <option value="qa_verified">QA ตรวจสอบแล้ว</option>
                      <option value="cancelled">ยกเลิก</option>
                    </select>
                  </div>
                ) : null}
                <div className="sm:hidden flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateField('formVariant', 'short')}
                    className={`px-2.5 py-1 text-xs rounded ${
                      draftRecord.formVariant === 'short' ? 'bg-white font-semibold' : ''
                    }`}
                  >
                    แบบสั้น (A5)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('formVariant', 'long')}
                    className={`px-2.5 py-1 text-xs rounded ${
                      draftRecord.formVariant === 'long' ? 'bg-white font-semibold' : ''
                    }`}
                  >
                    แบบยาว (A4)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  วันที่ออกเอกสาร
                </label>
                <input
                  type="text"
                  value={draftRecord.issueDate}
                  onChange={(e) => updateField('issueDate', e.target.value)}
                  placeholder="วว/ดด/พ.ศ."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ฝ่ายที่ขอเบิก
                </label>
                <div className="flex flex-wrap items-center gap-3 pt-1.5">
                  {(
                    [
                      ['production', 'ฝ่ายผลิต'],
                      ['rd', 'ฝ่ายR&D'],
                      ['other', 'อื่นๆ'],
                    ] as [DepartmentType, string][]
                  ).map(([val, label]) => (
                    <label
                      key={val}
                      className="inline-flex items-center gap-1.5 text-sm text-slate-800 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="departmentType"
                        checked={draftRecord.departmentType === val}
                        onChange={() => updateField('departmentType', val)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                  {draftRecord.departmentType === 'other' ? (
                    <input
                      type="text"
                      value={draftRecord.departmentOther}
                      onChange={(e) => updateField('departmentOther', e.target.value)}
                      placeholder="ระบุชื่อฝ่าย..."
                      className="flex-1 min-w-[140px] px-2.5 py-1 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                  ) : null}
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เลขที่ใบเบิก
                </label>
                <input
                  type="text"
                  value={draftRecord.docNumber}
                  onChange={(e) => updateField('docNumber', e.target.value)}
                  placeholder="สร้างอัตโนมัติ (เช่น WH-6912-0001)"
                  disabled={Boolean(draftRecord.id)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular disabled:bg-slate-100 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เลขที่ใบสำคัญ MAC 5
                </label>
                <input
                  type="text"
                  value={draftRecord.mac5DocNo}
                  onChange={(e) => updateField('mac5DocNo', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  JOB งาน MAC 5
                </label>
                <input
                  type="text"
                  value={draftRecord.mac5Job}
                  onChange={(e) => updateField('mac5Job', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสสินค้า
                </label>
                <input
                  type="text"
                  value={draftRecord.productCode}
                  onChange={(e) => updateField('productCode', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-6">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สำหรับผลิตสินค้า
                </label>
                <input
                  type="text"
                  value={draftRecord.forProductName}
                  onChange={(e) => updateField('forProductName', e.target.value)}
                  placeholder="ชื่อสินค้าหรือสูตรที่ผลิต"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  จำนวนที่ผลิต
                </label>
                <input
                  type="text"
                  value={draftRecord.produceQty}
                  onChange={(e) => updateField('produceQty', e.target.value)}
                  placeholder="เช่น 1,000 kg"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  จำนวนสั่งตาม Chart
                </label>
                <input
                  type="text"
                  value={draftRecord.chartOrderQty}
                  onChange={(e) => updateField('chartOrderQty', e.target.value)}
                  placeholder="เช่น 1,000 kg"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="md:col-span-12">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  อ้างอิงใบแจ้งผลิต/ใบสั่งงาน
                </label>
                <input
                  type="text"
                  value={draftRecord.productionRef}
                  onChange={(e) => updateField('productionRef', e.target.value)}
                  placeholder="เลขที่ใบแจ้งผลิต / ใบสั่งงาน"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Line Items & Quick Material Lookup */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  รายการวัตถุดิบที่ขอเบิก ({draftRecord.items.length} รายการ)
                </h3>
                <p className="text-xs text-slate-500">
                  พิมพ์รหัสวัตถุดิบหรือชื่อเพื่อตรวจสอบและเพิ่มลงในตารางเบิก
                </p>
              </div>

              <button
                type="button"
                onClick={addBlankLine}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 self-start cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มแถวเปล่า</span>
              </button>
            </div>

            {/* Instant Search & Add Combobox */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={materialSearch}
                onFocus={() => setShowLookupDropdown(true)}
                onChange={(e) => {
                  setMaterialSearch(e.target.value);
                  setShowLookupDropdown(true);
                }}
                placeholder="ค้นหารหัสวัตถุดิบ หรือชื่อวัตถุดิบ (เช่น DM-01-005, ปลาป่น, วิตามิน) เพื่อคลิกเพิ่มลงใบเบิก..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />

              {showLookupDropdown ? (
                <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-slate-100">
                  <div className="px-3 py-2 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500 sticky top-0">
                    <span>
                      พบ {lookupMatches.length} รายการ (คลิกเพื่อเพิ่มเข้าใบเบิก)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowLookupDropdown(false)}
                      className="text-slate-600 hover:text-slate-900 font-semibold"
                    >
                      ปิด
                    </button>
                  </div>
                  {lookupMatches.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      ไม่พบวัตถุดิบที่ค้นหา
                    </div>
                  ) : (
                    lookupMatches.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => addMaterialLine(mat)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-mono-tabular font-semibold text-slate-900">
                            {mat.code}
                          </div>
                          <div className="text-sm text-slate-700 truncate">{mat.name}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-semibold text-slate-700">
                            หน่วย: {mat.unit}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-tabular">
                            คงเหลือ: {mat.stockQty.toLocaleString('th-TH')}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>

            {/* Editable Items Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-2.5 w-12 text-center">NO.</th>
                    <th className="py-2.5 px-2.5 w-36">รหัสวัตถุดิบ</th>
                    <th className="py-2.5 px-2.5 min-w-[220px]">รายการวัตถุดิบ</th>
                    <th className="py-2.5 px-2.5 w-28 text-right">จำนวนเบิก *</th>
                    <th className="py-2.5 px-2.5 w-28 text-center">หน่วย</th>
                    <th className="py-2.5 px-2.5 w-20 text-center">ชุด</th>
                    <th className="py-2.5 px-2.5 w-32">LOT</th>
                    <th className="py-2.5 px-2.5 w-28">ผู้ชั่งเตรียม</th>
                    <th className="py-2.5 px-2.5 w-28">QA Line</th>
                    <th className="py-2.5 px-2.5 w-12 text-center">ลบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftRecord.items.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-xs text-slate-500">
                        ยังไม่มีรายการวัตถุดิบในใบเบิก กรุณาค้นหาและเลือกวัตถุดิบจากช่องค้นหาด้านบน
                      </td>
                    </tr>
                  ) : (
                    draftRecord.items.map((item, idx) => {
                      const normalized = normalizeUnit(item.unit);
                      const isPreset = (UNIT_OPTIONS as readonly string[]).includes(normalized);
                      const showCustomInput = Boolean(customUnitRows[idx]) || (!isPreset && item.unit.trim() !== '');
                      return (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-2 text-center font-mono-tabular text-xs text-slate-500">
                            {item.lineNo}
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.materialCode}
                              onChange={(e) =>
                                updateLine(idx, { materialCode: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono-tabular focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.materialName}
                              onChange={(e) =>
                                updateLine(idx, { materialName: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.quantity}
                              onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                              placeholder="0.00"
                              className="w-full px-2 py-1 text-xs text-right border border-slate-300 rounded font-mono-tabular focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            {showCustomInput ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={item.unit}
                                  onChange={(e) => updateLine(idx, { unit: e.target.value })}
                                  placeholder="หน่วย"
                                  className="w-full px-1.5 py-1 text-xs text-center border border-slate-300 rounded focus:outline-none focus:border-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomUnitRows((prev) => ({ ...prev, [idx]: false }));
                                    if (!isPreset) {
                                      updateLine(idx, { unit: 'KG' });
                                    }
                                  }}
                                  className="px-1 py-1 text-[10px] text-slate-500 hover:text-slate-900 border border-slate-200 rounded cursor-pointer shrink-0"
                                  title="เลือกจากรายการหน่วยมาตรฐาน"
                                >
                                  ▼
                                </button>
                              </div>
                            ) : (
                              <select
                                value={isPreset ? normalized : 'KG'}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '__custom__') {
                                    setCustomUnitRows((prev) => ({ ...prev, [idx]: true }));
                                    updateLine(idx, { unit: '' });
                                  } else {
                                    setCustomUnitRows((prev) => ({ ...prev, [idx]: false }));
                                    updateLine(idx, { unit: val });
                                  }
                                }}
                                className="w-full px-1.5 py-1 text-xs text-center bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-900 cursor-pointer"
                              >
                                {UNIT_OPTIONS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                                <option value="__custom__">ระบุเอง...</option>
                              </select>
                            )}
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.sets}
                              onChange={(e) => updateLine(idx, { sets: e.target.value })}
                              placeholder="-"
                              className="w-full px-2 py-1 text-xs text-center border border-slate-200 rounded font-mono-tabular focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.lot}
                              onChange={(e) => updateLine(idx, { lot: e.target.value })}
                              placeholder={canFillWarehouseFields ? 'LOT' : 'คลังระบุ'}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono-tabular focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.weigherSign}
                              onChange={(e) =>
                                updateLine(idx, { weigherSign: e.target.value })
                              }
                              placeholder={canFillWarehouseFields ? 'ผู้ชั่ง' : '-'}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={item.qaLineSign}
                              onChange={(e) =>
                                updateLine(idx, { qaLineSign: e.target.value })
                              }
                              placeholder={canFillQaFields ? 'QA' : '-'}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:border-slate-900"
                            />
                          </td>
                          <td className="py-2 px-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              aria-label="ลบแถว"
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {draftRecord.items.length > 0 ? (
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs font-bold text-slate-900">
                      <td colSpan={3} className="py-2.5 px-3 text-right">
                        <div>รวมจำนวนเบิกทั้งหมด</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          พิมพ์เพื่อปรับแก้เองได้ (เว้นว่าง = ดึงจากจำนวนที่ผลิต:{' '}
                          {autoQuantitySummary.formattedTotal}
                          {autoQuantitySummary.unitLabel ? ` ${autoQuantitySummary.unitLabel}` : ''}
                          )
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          value={draftRecord.customTotalQty ?? ''}
                          onChange={(e) => updateField('customTotalQty', e.target.value)}
                          placeholder={
                            autoQuantitySummary.formattedTotal !== '-'
                              ? autoQuantitySummary.formattedTotal
                              : 'จำนวนรวม'
                          }
                          title="ระบุจำนวนรวมเองได้ (เว้นว่างเพื่อใช้ค่าอัตโนมัติ)"
                          className="w-full px-2 py-1 text-xs font-bold text-right bg-white border border-slate-300 rounded font-mono-tabular placeholder:text-slate-600 focus:outline-none focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          value={draftRecord.customTotalUnit ?? ''}
                          onChange={(e) => updateField('customTotalUnit', e.target.value)}
                          placeholder={autoQuantitySummary.unitLabel || 'หน่วย'}
                          title="ระบุหน่วยของจำนวนรวมเองได้"
                          className="w-full px-1.5 py-1 text-xs font-semibold text-center bg-white border border-slate-300 rounded placeholder:text-slate-600 focus:outline-none focus:border-slate-900"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          value={draftRecord.customTotalSets ?? ''}
                          onChange={(e) => updateField('customTotalSets', e.target.value)}
                          placeholder={autoQuantitySummary.formattedSets || 'ชุด'}
                          title="ระบุจำนวนชุดรวมเองได้"
                          className="w-full px-1.5 py-1 text-xs font-semibold text-center bg-white border border-slate-300 rounded font-mono-tabular placeholder:text-slate-600 focus:outline-none focus:border-slate-900"
                        />
                      </td>
                      <td colSpan={4} className="py-2.5 px-2 text-left">
                        {hasCustomTotal ? (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeDraft({
                                ...draftRecord,
                                customTotalQty: '',
                                customTotalUnit: '',
                                customTotalSets: '',
                              })
                            }
                            className="px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer whitespace-nowrap"
                          >
                            รีเซ็ตค่าอัตโนมัติ
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </div>

          {/* Remark & 4 Signatures */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุท้ายใบเบิก
              </label>
              <input
                type="text"
                value={draftRecord.remark}
                onChange={(e) => updateField('remark', e.target.value)}
                placeholder="ระบุหมายเหตุเพิ่มเติม (ถ้ามี)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              {(
                [
                  ['requester', 'ผู้เบิก'],
                  ['approver', 'ผู้อนุมัติ'],
                  ['issuer', 'ผู้จ่าย'],
                  ['inspector', 'ผู้ตรวจสอบ'],
                ] as [keyof RequisitionRecord['signatures'], string][]
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="text-xs font-bold text-slate-800">{label}</div>
                  {key === 'approver' ? (
                    <div className="w-full px-2.5 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded text-slate-500">
                      ไม่แสดงชื่อผู้อนุมัติในใบรายงาน
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={draftRecord.signatures[key].name}
                      onChange={(e) => updateSignature(key, 'name', e.target.value)}
                      placeholder={`ลงชื่อ${label}`}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-900"
                    />
                  )}
                  <input
                    type="text"
                    value={draftRecord.signatures[key].date}
                    onChange={(e) => updateSignature(key, 'date', e.target.value)}
                    placeholder="วันที่ (วว/ดด/พ.ศ.)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono-tabular focus:outline-none focus:border-slate-900"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
