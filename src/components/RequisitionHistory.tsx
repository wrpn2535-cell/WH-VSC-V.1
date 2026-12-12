import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  PackageCheck,
  Printer,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api.ts';
import { STATUS_COLORS, STATUS_LABELS } from '../constants.ts';
import type {
  MaterialStickerData,
  PublicUser,
  RequisitionRecord,
  RequisitionStatus,
} from '../types.ts';
import { triggerFmPrint } from '../utils/printDoc.ts';
import { FmWh002Document } from './FmWh002Document.tsx';
import { StickerPrintModal } from './StickerPrintModal.tsx';

interface RequisitionHistoryProps {
  currentUser: PublicUser;
  requisitions: RequisitionRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onEditRequisition: (rec: RequisitionRecord) => void;
  onCopyRequisition: (rec: RequisitionRecord) => void;
  onPrintDirect: (rec: RequisitionRecord) => void;
  onPrintStickers: (stickers: MaterialStickerData[]) => void;
}

function getTodayBuddhistDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear() + 543;
  return `${dd}/${mm}/${yyyy}`;
}

export function RequisitionHistory({
  currentUser,
  requisitions,
  loading,
  onRefresh,
  onEditRequisition,
  onCopyRequisition,
  onPrintDirect,
  onPrintStickers,
}: RequisitionHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [variantFilter, setVariantFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [previewRecord, setPreviewRecord] = useState<RequisitionRecord | null>(null);
  const [stickerModalRecord, setStickerModalRecord] = useState<RequisitionRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingAll, setExportingAll] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requisitions.filter((rec) => {
      if (
        currentUser.role !== 'admin' &&
        rec.createdBy !== currentUser.id &&
        !(
          currentUser.role === 'warehouse' &&
          rec.mac5DocNo.trim().length > 0 &&
          rec.status !== 'draft' &&
          rec.status !== 'cancelled'
        )
      ) {
        return false;
      }
      if (deptFilter !== 'all' && rec.departmentType !== deptFilter) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (variantFilter !== 'all' && rec.formVariant !== variantFilter) return false;
      if (dateFrom && rec.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && rec.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        const headerMatch =
          rec.docNumber.toLowerCase().includes(q) ||
          rec.mac5DocNo.toLowerCase().includes(q) ||
          rec.mac5Job.toLowerCase().includes(q) ||
          rec.productCode.toLowerCase().includes(q) ||
          rec.forProductName.toLowerCase().includes(q) ||
          rec.productionRef.toLowerCase().includes(q) ||
          rec.createdByName.toLowerCase().includes(q);
        const itemMatch = rec.items.some(
          (it) =>
            it.materialCode.toLowerCase().includes(q) ||
            it.materialName.toLowerCase().includes(q) ||
            it.lot.toLowerCase().includes(q)
        );
        return headerMatch || itemMatch;
      }
      return true;
    });
  }, [
    requisitions,
    currentUser.id,
    currentUser.role,
    searchQuery,
    deptFilter,
    statusFilter,
    variantFilter,
    dateFrom,
    dateTo,
  ]);

  async function handleExportFilteredExcel() {
    setExportingAll(true);
    setErrorMsg('');
    try {
      await api.exportRequisitionsExcel({
        q: searchQuery,
        departmentType: deptFilter,
        status: statusFilter,
        formVariant: variantFilter,
        dateFrom,
        dateTo,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถส่งออกไฟล์ Excel ได้');
    } finally {
      setExportingAll(false);
    }
  }

  async function handleTransitionStatus(rec: RequisitionRecord, nextStatus: RequisitionStatus) {
    setActionBusyId(rec.id);
    setErrorMsg('');
    const today = getTodayBuddhistDate();
    const nextSignatures = { ...rec.signatures };

    if (nextStatus === 'approved') {
      nextSignatures.approver = { name: '', date: today };
    } else if (nextStatus === 'issued') {
      nextSignatures.issuer = { name: currentUser.displayName, date: today };
    } else if (nextStatus === 'qa_verified') {
      nextSignatures.inspector = { name: currentUser.displayName, date: today };
    }

    try {
      const res = await api.updateRequisition(rec.id, {
        status: nextStatus,
        signatures: nextSignatures,
      });
      if (previewRecord?.id === rec.id) {
        setPreviewRecord(res.requisition);
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDelete(rec: RequisitionRecord) {
    setActionBusyId(rec.id);
    setErrorMsg('');
    try {
      await api.deleteRequisition(rec.id);
      setConfirmDeleteId((prev) => (prev === rec.id ? null : prev));
      if (previewRecord?.id === rec.id) {
        setPreviewRecord(null);
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบใบเบิกไม่สำเร็จ');
    } finally {
      setActionBusyId(null);
    }
  }

  function renderDeptLabel(rec: RequisitionRecord): string {
    if (rec.departmentType === 'production') return 'ฝ่ายผลิต';
    if (rec.departmentType === 'rd') return 'ฝ่าย R&D';
    return rec.departmentOther ? `อื่นๆ (${rec.departmentOther})` : 'อื่นๆ';
  }

  return (
    <div className="space-y-5">
      {/* Filter & Export Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              ประวัติการเบิกวัตถุดิบและส่งออกรายงาน Excel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser.role === 'admin'
                ? 'แสดงใบเบิกทั้งหมดในระบบ Firebase (สิทธิ์ผู้ดูแลระบบ)'
                : currentUser.role === 'warehouse'
                ? 'แสดงใบเบิกที่ระบุเลขที่ใบสำคัญ MAC 5 แล้ว (สิทธิ์ฝ่ายคลังวัตถุดิบเพื่อเตรียมจัดวัตถุดิบและปริ้นสติ๊กเกอร์)'
                : `แสดงเฉพาะประวัติใบเบิกที่คุณเป็นผู้บันทึก (${currentUser.displayName}) · ระบุเลขที่ใบสำคัญ MAC 5 เพื่อส่งให้คลังเห็น`}{' '}
              · ค้นหาตามเลขที่ใบเบิก, MAC 5, JOB, รหัสสินค้า, วัตถุดิบ หรือ LOT · พบ{' '}
              <span className="font-mono-tabular font-semibold text-slate-700">
                {filtered.length}
              </span>{' '}
              ฉบับ
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportFilteredExcel}
            disabled={exportingAll || filtered.length === 0}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 rounded-lg transition-colors inline-flex items-center gap-2 self-start whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>
              {exportingAll
                ? 'กำลังสร้างไฟล์ Excel...'
                : `ส่งออก Excel ตามตัวกรอง (${filtered.length} ฉบับ)`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขที่ใบเบิก, JOB, รหัสสินค้า, วัตถุดิบ, LOT..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            >
              <option value="all">ทุกฝ่ายที่ขอเบิก</option>
              <option value="production">ฝ่ายผลิต</option>
              <option value="rd">ฝ่าย R&D</option>
              <option value="other">อื่นๆ</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="draft">ฉบับร่าง</option>
              <option value="pending_approval">รออนุมัติ</option>
              <option value="approved">อนุมัติแล้ว</option>
              <option value="issued">จ่ายวัตถุดิบแล้ว</option>
              <option value="qa_verified">QA ตรวจสอบแล้ว</option>
              <option value="cancelled">ยกเลิก</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={variantFilter}
              onChange={(e) => setVariantFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            >
              <option value="all">ทุกรูปแบบฟอร์ม</option>
              <option value="short">แบบสั้น (10 แถว)</option>
              <option value="long">แบบยาว (22 แถว)</option>
            </select>
          </div>

          <div className="lg:col-span-2 flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="ตั้งแต่วันที่"
              className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="ถึงวันที่"
              className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </div>

      {errorMsg ? (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          {errorMsg}
        </div>
      ) : null}

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">เลขที่ใบเบิก</th>
                <th className="py-3 px-4 whitespace-nowrap">วันที่เอกสาร</th>
                <th className="py-3 px-4 whitespace-nowrap">ฝ่ายที่ขอเบิก</th>
                <th className="py-3 px-4">สินค้า / JOB MAC 5</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">รายการ</th>
                <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ / พิมพ์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7} className="py-3 px-4">
                      <div className="h-4 bg-slate-100 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-slate-500 text-sm">
                    ยังไม่มีประวัติใบเบิกวัตถุดิบของคุณที่ตรงตามเงื่อนไข
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const isBusy = actionBusyId === rec.id;
                  const canApprove =
                    (rec.createdBy === currentUser.id ||
                      currentUser.role === 'qa' ||
                      currentUser.role === 'admin') &&
                    (rec.status === 'pending_approval' || rec.status === 'draft');
                  const canIssue =
                    (currentUser.role === 'warehouse' || currentUser.role === 'admin') &&
                    (rec.status === 'approved' || rec.status === 'pending_approval');
                  const canQaVerify =
                    (currentUser.role === 'qa' || currentUser.role === 'admin') &&
                    rec.status === 'issued';
                  const canPrintStickers =
                    currentUser.role === 'warehouse' || currentUser.role === 'admin';
                  const canDelete =
                    currentUser.role === 'admin' ||
                    (rec.createdBy === currentUser.id && rec.status === 'draft');

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/75 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono-tabular text-xs font-bold text-slate-900">
                          {rec.docNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.formVariant === 'long' ? 'แบบยาว (22 แถว)' : 'แบบสั้น (10 แถว)'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                        {rec.issueDate}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <div>{renderDeptLabel(rec)}</div>
                        <div className="text-[11px] text-slate-500">
                          ผู้เบิก: {rec.signatures.requester.name || rec.createdByName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-900">
                          {rec.forProductName || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          รหัส: {rec.productCode || '-'} · JOB: {rec.mac5Job || '-'}
                        </div>
                        <div className="text-[11px] font-mono-tabular mt-0.5">
                          <span
                            className={
                              rec.mac5DocNo.trim()
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700'
                            }
                          >
                            MAC 5: {rec.mac5DocNo.trim() || 'ยังไม่ระบุ (ยังไม่ส่งคลัง)'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {rec.items.length}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${STATUS_COLORS[rec.status]}`}>
                          {STATUS_LABELS[rec.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(rec)}
                            className="px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1 cursor-pointer"
                            title="ดูตัวอย่างเอกสาร FM-WH-002"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>ดูแบบฟอร์ม</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onPrintDirect(rec);
                              triggerFmPrint(rec.formVariant);
                            }}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                            title="พิมพ์เอกสารทันที"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => api.exportSingleRequisitionExcel(rec.id, rec.docNumber)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            title="ส่งออกใบเบิกนี้เป็น Excel"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onCopyRequisition(rec)}
                            className="px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded inline-flex items-center gap-1 cursor-pointer"
                            title="คัดลอกรายการจากใบเบิกนี้เพื่อสร้างใบเบิกใหม่"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>คัดลอกเบิกใหม่</span>
                          </button>

                          {currentUser.role === 'admin' || rec.status !== 'cancelled' ? (
                            <button
                              type="button"
                              onClick={() => onEditRequisition(rec)}
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                              title={
                                currentUser.role === 'admin'
                                  ? 'แก้ไขใบเบิก (Admin)'
                                  : 'แก้ไขใบเบิก'
                              }
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          ) : null}

                          {canPrintStickers ? (
                            <button
                              type="button"
                              disabled={rec.items.length === 0}
                              onClick={() => setStickerModalRecord(rec)}
                              className="px-2 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 rounded inline-flex items-center gap-1 cursor-pointer"
                              title="ปริ้นสติ๊กเกอร์วัตถุดิบสำหรับผลิต (6.5×5.7 cm)"
                            >
                              <Tag className="w-3.5 h-3.5" />
                              <span>สติ๊กเกอร์</span>
                            </button>
                          ) : null}

                          {canApprove ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransitionStatus(rec, 'approved')}
                              className="px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded inline-flex items-center gap-1 cursor-pointer"
                              title="อนุมัติใบเบิก (ไม่แสดงชื่อผู้อนุมัติในรายงาน)"
                            >
                              <CheckSquare className="w-3.5 h-3.5" />
                              <span>อนุมัติ</span>
                            </button>
                          ) : null}

                          {canIssue ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransitionStatus(rec, 'issued')}
                              className="px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded inline-flex items-center gap-1 cursor-pointer"
                              title="คลังลงชื่อผู้จ่าย"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>จ่ายของ</span>
                            </button>
                          ) : null}

                          {canQaVerify ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransitionStatus(rec, 'qa_verified')}
                              className="px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 rounded inline-flex items-center gap-1 cursor-pointer"
                              title="QA ลงชื่อผู้ตรวจสอบ"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>QA ตรวจ</span>
                            </button>
                          ) : null}

                          {canDelete ? (
                            confirmDeleteId === rec.id ? (
                              <span className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDelete(rec)}
                                  className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded cursor-pointer"
                                >
                                  {isBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title={
                                  currentUser.role === 'admin'
                                    ? 'ลบใบเบิก (สิทธิ์ Admin)'
                                    : 'ลบเอกสาร'
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Modal */}
      {previewRecord ? (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex flex-col">
          <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-sm font-bold text-slate-900">
                เอกสาร FM-WH-002 Rev.03 · {previewRecord.docNumber}
              </span>
              <span className="ml-3 text-xs text-slate-500">
                ({previewRecord.formVariant === 'long' ? 'แบบยาว แนวตั้ง A4' : 'แบบสั้น แนวนอน A5'})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentUser.role === 'admin' || previewRecord.createdBy === currentUser.id ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = previewRecord;
                    setPreviewRecord(null);
                    onEditRequisition(target);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>แก้ไขใบเบิก</span>
                </button>
              ) : null}
              {currentUser.role === 'admin' ||
              (previewRecord.createdBy === currentUser.id && previewRecord.status === 'draft') ? (
                confirmDeleteId === previewRecord.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={actionBusyId === previewRecord.id}
                      onClick={() => handleDelete(previewRecord)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      {actionBusyId === previewRecord.id ? 'กำลังลบ...' : 'ยืนยันลบเอกสาร'}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === previewRecord.id}
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(previewRecord.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบเอกสาร</span>
                  </button>
                )
              ) : null}
              <button
                type="button"
                onClick={() => {
                  const target = previewRecord;
                  setPreviewRecord(null);
                  onCopyRequisition(target);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>คัดลอกเพื่อเบิกใหม่</span>
              </button>
              {currentUser.role === 'warehouse' || currentUser.role === 'admin' ? (
                <button
                  type="button"
                  disabled={previewRecord.items.length === 0}
                  onClick={() => {
                    const target = previewRecord;
                    setPreviewRecord(null);
                    setStickerModalRecord(target);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>ปริ้นสติ๊กเกอร์</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  onPrintDirect(previewRecord);
                  triggerFmPrint(previewRecord.formVariant);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์เอกสาร 100%</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  api.exportSingleRequisitionExcel(previewRecord.id, previewRecord.docNumber)
                }
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ส่งออก Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setPreviewRecord(null);
                }}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-6 bg-slate-200/80">
            <FmWh002Document requisition={previewRecord} />
          </div>
        </div>
      ) : null}

      {stickerModalRecord ? (
        <StickerPrintModal
          requisition={stickerModalRecord}
          onClose={() => setStickerModalRecord(null)}
          onPrintStickers={onPrintStickers}
        />
      ) : null}
    </div>
  );
}
