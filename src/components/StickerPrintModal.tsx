import { useMemo, useState } from 'react';
import { CheckSquare, Copy, Printer, Tag, X } from 'lucide-react';
import type { MaterialStickerData, RequisitionRecord } from '../types.ts';
import { triggerFmPrint } from '../utils/printDoc.ts';
import { StickerBatchDocument } from './StickerBatchDocument.tsx';

interface StickerPrintModalProps {
  requisition: RequisitionRecord;
  onClose: () => void;
  onPrintStickers: (stickers: MaterialStickerData[]) => void;
}

export function StickerPrintModal({
  requisition,
  onClose,
  onPrintStickers,
}: StickerPrintModalProps) {
  const [rows, setRows] = useState<MaterialStickerData[]>(() =>
    (requisition.items || []).map((it) => ({
      selected: true,
      lineNo: it.lineNo,
      forProductName: requisition.forProductName || '',
      referenceDocNo: requisition.mac5DocNo || '',
      materialCode: it.materialCode,
      productName: it.materialName,
      lotNumber: it.lot || '',
      netWeight: it.quantity || '',
      netUnit: it.unit || '',
      grossWeight: '',
      grossUnit: it.unit || '',
      weighedBy: it.weigherSign || requisition.signatures?.issuer?.name || '',
      weighedByExtra: requisition.signatures?.issuer?.date || '',
      checkedBy: it.qaLineSign || requisition.signatures?.inspector?.name || '',
      checkedByExtra: requisition.signatures?.inspector?.date || '',
    }))
  );

  const [bulkRefNo, setBulkRefNo] = useState(requisition.mac5DocNo || '');
  const [bulkWeighedBy, setBulkWeighedBy] = useState(requisition.signatures?.issuer?.name || '');
  const [bulkWeighedExtra, setBulkWeighedExtra] = useState(
    requisition.signatures?.issuer?.date || ''
  );
  const [bulkCheckedBy, setBulkCheckedBy] = useState(
    requisition.signatures?.inspector?.name || ''
  );
  const [bulkCheckedExtra, setBulkCheckedExtra] = useState(
    requisition.signatures?.inspector?.date || ''
  );

  const selectedStickers = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const allSelected = rows.length > 0 && selectedStickers.length === rows.length;

  function updateRow(idx: number, patch: Partial<MaterialStickerData>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function applyBulkToAll() {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        referenceDocNo: bulkRefNo,
        weighedBy: bulkWeighedBy,
        weighedByExtra: bulkWeighedExtra,
        checkedBy: bulkCheckedBy,
        checkedByExtra: bulkCheckedExtra,
      }))
    );
  }

  function toggleAll(checked: boolean) {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  }

  function handlePrint() {
    if (selectedStickers.length === 0) return;
    onPrintStickers(selectedStickers);
    triggerFmPrint('sticker');
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/65 flex flex-col">
      {/* Top Modal Header */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">
              ปริ้นสติ๊กเกอร์วัตถุดิบสำหรับผลิต (ขนาด 6.5 × 5.7 cm) · ใบเบิก {requisition.docNumber}
            </div>
            <div className="text-xs text-slate-500">
              MAC 5: <span className="font-mono-tabular font-semibold">{requisition.mac5DocNo || '-'}</span> · สำหรับผลิต: {requisition.forProductName || '-'} · เลือกพิมพ์แล้ว {selectedStickers.length}/{rows.length} รายการ (พิมพ์เรียงทีละแผ่นจนครบ)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={selectedStickers.length === 0}
            onClick={handlePrint}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์สติ๊กเกอร์เรียงตามรายการ ({selectedStickers.length} แผ่น)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 overflow-hidden grid grid-cols-1 xl:grid-cols-12 bg-slate-100">
        {/* Left: Editable Items & Bulk Fill */}
        <div className="xl:col-span-8 overflow-y-auto p-5 space-y-4">
          {/* Bulk Fill Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">
                กรอกข้อมูลร่วม (กดปุ่มเพื่อคัดลอกลงทุกรายการ หรือแก้ไขแยกรายการด้านล่าง)
              </div>
              <button
                type="button"
                onClick={applyBulkToAll}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ใช้ค่านี้กับทุกรายการ</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  เลขที่อ้างอิง (MAC 5)
                </label>
                <input
                  type="text"
                  value={bulkRefNo}
                  onChange={(e) => setBulkRefNo(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ชั่งเตรียมโดย (ช่อง 1)
                </label>
                <input
                  type="text"
                  value={bulkWeighedBy}
                  onChange={(e) => setBulkWeighedBy(e.target.value)}
                  placeholder="ชื่อผู้ชั่ง"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ชั่งเตรียมโดย (ช่อง 2)
                </label>
                <input
                  type="text"
                  value={bulkWeighedExtra}
                  onChange={(e) => setBulkWeighedExtra(e.target.value)}
                  placeholder="วันที่/เวลา"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ตรวจสอบโดย (ช่อง 1)
                </label>
                <input
                  type="text"
                  value={bulkCheckedBy}
                  onChange={(e) => setBulkCheckedBy(e.target.value)}
                  placeholder="ชื่อผู้ตรวจ"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ตรวจสอบโดย (ช่อง 2)
                </label>
                <input
                  type="text"
                  value={bulkCheckedExtra}
                  onChange={(e) => setBulkCheckedExtra(e.target.value)}
                  placeholder="วันที่/เวลา"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>
            </div>
          </div>

          {/* Per-item Editor Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                รายละเอียดสติ๊กเกอร์แต่ละรายการ ({rows.length} รายการ)
              </span>
              <button
                type="button"
                onClick={() => toggleAll(!allSelected)}
                className="text-xs font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{allSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกพิมพ์ทั้งหมด'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-2.5 text-center w-10">พิมพ์</th>
                    <th className="py-2.5 px-2 text-center w-10">No.</th>
                    <th className="py-2.5 px-2 min-w-[160px]">รหัส / Product Name</th>
                    <th className="py-2.5 px-2 w-28">เลขที่อ้างอิง</th>
                    <th className="py-2.5 px-2 w-28">Lot Number</th>
                    <th className="py-2.5 px-2 w-20 text-right">Net wt.</th>
                    <th className="py-2.5 px-2 w-32">Gross weight / หน่วย</th>
                    <th className="py-2.5 px-2 w-36">ชั่งเตรียมโดย</th>
                    <th className="py-2.5 px-2 w-36">ตรวจสอบโดย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, idx) => (
                    <tr key={`${r.lineNo}-${idx}`} className={r.selected ? 'bg-white' : 'bg-slate-50 opacity-60'}>
                      <td className="py-2 px-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => updateRow(idx, { selected: e.target.checked })}
                          className="cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-mono-tabular font-bold text-slate-700">
                        {r.lineNo}
                      </td>
                      <td className="py-2 px-2">
                        <div className="font-mono-tabular font-semibold text-slate-900">
                          {r.materialCode}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate max-w-[200px]">
                          {r.productName}
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          value={r.referenceDocNo}
                          onChange={(e) => updateRow(idx, { referenceDocNo: e.target.value })}
                          className="w-full px-2 py-1 border border-slate-300 rounded font-mono-tabular"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          value={r.lotNumber}
                          onChange={(e) => updateRow(idx, { lotNumber: e.target.value })}
                          placeholder="LOT"
                          className="w-full px-2 py-1 border border-slate-300 rounded font-mono-tabular"
                        />
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular whitespace-nowrap text-slate-800">
                        {r.netWeight} {r.netUnit}
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={r.grossWeight}
                            onChange={(e) => updateRow(idx, { grossWeight: e.target.value })}
                            placeholder="น้ำหนัก"
                            className="w-20 px-1.5 py-1 text-right border border-slate-300 rounded font-mono-tabular"
                          />
                          <input
                            type="text"
                            value={r.grossUnit}
                            onChange={(e) => updateRow(idx, { grossUnit: e.target.value })}
                            className="w-12 px-1 py-1 text-center border border-slate-300 rounded"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={r.weighedBy}
                            onChange={(e) => updateRow(idx, { weighedBy: e.target.value })}
                            placeholder="ชื่อผู้ชั่ง"
                            className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={r.weighedByExtra}
                            onChange={(e) => updateRow(idx, { weighedByExtra: e.target.value })}
                            placeholder="วันที่/หมายเหตุ"
                            className="w-full px-1.5 py-1 border border-slate-200 rounded text-[11px]"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={r.checkedBy}
                            onChange={(e) => updateRow(idx, { checkedBy: e.target.value })}
                            placeholder="ชื่อผู้ตรวจ"
                            className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={r.checkedByExtra}
                            onChange={(e) => updateRow(idx, { checkedByExtra: e.target.value })}
                            placeholder="วันที่/หมายเหตุ"
                            className="w-full px-1.5 py-1 border border-slate-200 rounded text-[11px]"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Exact 6.5x5.7cm Sequential Preview */}
        <div className="xl:col-span-4 border-t xl:border-t-0 xl:border-l border-slate-200 bg-slate-200/80 overflow-y-auto p-5">
          <div className="text-xs font-bold text-slate-700 text-center mb-3">
            ตัวอย่างก่อนพิมพ์จริง (ขนาด 6.5 × 5.7 cm ต่อแผ่น · เรียง {selectedStickers.length} แผ่น)
          </div>
          {selectedStickers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              กรุณาเลือกรายการอย่างน้อย 1 รายการเพื่อดูตัวอย่างสติ๊กเกอร์
            </div>
          ) : (
            <StickerBatchDocument stickers={selectedStickers} previewMode />
          )}
        </div>
      </div>
    </div>
  );
}
