import { summarizeRequisitionQuantities } from '../constants.ts';
import type { RequisitionLineItem, RequisitionRecord } from '../types.ts';

interface FmWh002DocumentProps {
  requisition: RequisitionRecord;
}

function CheckboxBox({ checked, label }: { checked: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 mr-3 whitespace-nowrap">
      <span
        className="inline-flex items-center justify-center border border-black bg-white shrink-0"
        style={{ width: '12px', height: '12px', fontSize: '10px', lineHeight: 1 }}
      >
        {checked ? '✓' : ''}
      </span>
      <span>{label}</span>
    </span>
  );
}

function DottedField({
  value,
  minWidth = '80px',
  align = 'left',
}: {
  value?: string;
  minWidth?: string;
  align?: 'left' | 'center';
}) {
  return (
    <span
      className="inline-block border-b border-dotted border-black px-1.5 leading-tight"
      style={{
        minWidth,
        textAlign: align,
        minHeight: '16px',
      }}
    >
      {value && value.trim().length > 0 ? value : '\u00A0'}
    </span>
  );
}

export function FmWh002Document({ requisition }: FmWh002DocumentProps) {
  const isLong = requisition.formVariant === 'long';
  const rowsPerPage = isLong ? 22 : 10;
  const variantTitle = isLong ? 'แบบยาว' : 'แบบสั้น';

  const items = requisition.items || [];
  const totalPages = Math.max(1, Math.ceil(items.length / rowsPerPage));
  const summary = summarizeRequisitionQuantities(items, requisition.produceQty);

  const pages: (RequisitionLineItem | null)[][] = [];
  for (let p = 0; p < totalPages; p++) {
    const slice = items.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    const padded: (RequisitionLineItem | null)[] = [...slice];
    while (padded.length < rowsPerPage) {
      padded.push(null);
    }
    pages.push(padded);
  }

  return (
    <div className="font-thai text-black">
      {pages.map((pageItems, pageIdx) => {
        const pageNum = pageIdx + 1;
        return (
          <div
            key={pageNum}
            className={`fm-document-sheet ${
              isLong ? 'variant-long' : 'variant-short'
            } mx-auto bg-white text-black shadow-sm border border-slate-300 print:border-0 print:shadow-none mb-6 print:mb-0`}
          >
            {/* Top Form Code */}
            <div className="flex justify-end text-[11px] font-bold leading-none mb-1">
              <span>FM-WH-002 Rev.03 /01-12-2569</span>
            </div>

            {/* Form Title */}
            <div className="text-center text-[14px] font-bold leading-snug mb-0.5">
              แบบฟอร์ม เรื่อง ใบเบิกวัตถุดิบ ทางตรง ({variantTitle})
            </div>

            {/* Page Counter */}
            <div className="flex justify-end text-[11.5px] leading-snug mb-1.5">
              <span>
                หน้าที่
                <span className="inline-block border-b border-dotted border-black w-10 text-center mx-1 tabular-nums">
                  {pageNum}
                </span>
                ของ
                <span className="inline-block border-b border-dotted border-black w-10 text-center mx-1 tabular-nums">
                  {totalPages}
                </span>
              </span>
            </div>

            {/* Header Metadata Rows (matching exact FM-WH-002 PDF layout) */}
            <div className="text-[11.5px] leading-[1.45] space-y-1 mb-2">
              {/* Row 1 */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">วันที่ออกเอกสาร</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 text-center min-h-[16px] tabular-nums">
                    {requisition.issueDate || '\u00A0'}
                  </div>
                </div>
                <div className="col-span-8 flex items-end gap-1.5">
                  <span className="shrink-0 mr-1">ฝ่ายที่ขอเบิก</span>
                  <CheckboxBox
                    checked={requisition.departmentType === 'production'}
                    label="ฝ่ายผลิต"
                  />
                  <CheckboxBox
                    checked={requisition.departmentType === 'rd'}
                    label="ฝ่ายR&D"
                  />
                  <CheckboxBox
                    checked={requisition.departmentType === 'other'}
                    label="อื่นๆ"
                  />
                  <div className="flex-1 border-b border-dotted border-black px-1 min-h-[16px]">
                    {requisition.departmentType === 'other'
                      ? requisition.departmentOther || '\u00A0'
                      : '\u00A0'}
                  </div>
                </div>
              </div>

              {/* Row 2 */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">เลขที่ใบเบิก</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 font-semibold tabular-nums min-h-[16px]">
                    {requisition.docNumber || '\u00A0'}
                  </div>
                </div>
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">เลขที่ใบสำคัญ MAC 5</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 tabular-nums min-h-[16px]">
                    {requisition.mac5DocNo || '\u00A0'}
                  </div>
                </div>
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">JOB งาน MAC 5</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 tabular-nums min-h-[16px]">
                    {requisition.mac5Job || '\u00A0'}
                  </div>
                </div>
              </div>

              {/* Row 3 */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">รหัสสินค้า</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 tabular-nums min-h-[16px]">
                    {requisition.productCode || '\u00A0'}
                  </div>
                </div>
                <div className="col-span-8 flex items-end gap-1.5">
                  <span className="shrink-0">สำหรับผลิตสินค้า</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 min-h-[16px]">
                    {requisition.forProductName || '\u00A0'}
                  </div>
                </div>
              </div>

              {/* Row 4 */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-4 flex items-end gap-1.5">
                  <span className="shrink-0">จำนวนที่ผลิต</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 tabular-nums min-h-[16px]">
                    {requisition.produceQty || '\u00A0'}
                  </div>
                </div>
                <div className="col-span-8 flex items-end gap-1.5">
                  <span className="shrink-0">จำนวนสั่งตาม Chart</span>
                  <div className="flex-1 border-b border-dotted border-black px-1 tabular-nums min-h-[16px]">
                    {requisition.chartOrderQty || '\u00A0'}
                  </div>
                </div>
              </div>

              {/* Row 5 */}
              <div className="flex items-end gap-1.5">
                <span className="shrink-0">อ้างอิงใบแจ้งผลิต/ใบสั่งงาน</span>
                <div className="flex-1 border-b border-dotted border-black px-1 min-h-[16px]">
                  {requisition.productionRef || '\u00A0'}
                </div>
              </div>
            </div>

            {/* Main Requisition Table */}
            <table
              className="w-full border-collapse border-[1.5px] border-black text-[11px]"
              style={{ tableLayout: 'fixed' }}
            >
              <thead>
                <tr className="font-bold text-center bg-white">
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-1 align-middle"
                    style={{ width: '4.5%' }}
                  >
                    NO.
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-1 align-middle"
                    style={{ width: '13%' }}
                  >
                    รหัสวัตถุดิบ
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-black px-1.5 py-1 align-middle"
                    style={{ width: '28.5%' }}
                  >
                    รายการวัตถุดิบ
                  </th>
                  <th
                    colSpan={2}
                    className="border border-black px-1 py-0.5 align-middle"
                    style={{ width: '12%' }}
                  >
                    ปริมาณ
                  </th>
                  <th
                    className="border border-black border-b-0 px-1 pt-0.5 align-bottom"
                    style={{ width: '6%' }}
                  >
                    จำนวน
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-1 align-middle"
                    style={{ width: '14%' }}
                  >
                    LOT
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-0.5 align-middle leading-tight"
                    style={{ width: '11%' }}
                  >
                    <div>ลงชื่อ</div>
                    <div className="font-semibold">(ผู้ชั่งเตรียม)</div>
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-0.5 align-middle leading-tight"
                    style={{ width: '11%' }}
                  >
                    <div>ลงชื่อผู้ตรวจสอบ</div>
                    <div className="font-semibold">(QA Line)</div>
                  </th>
                </tr>
                <tr className="font-bold text-center bg-white">
                  <th
                    className="border border-black px-1 py-0.5 align-middle"
                    style={{ width: '6.5%' }}
                  >
                    จำนวน
                  </th>
                  <th
                    className="border border-black px-1 py-0.5 align-middle"
                    style={{ width: '5.5%' }}
                  >
                    หน่วย
                  </th>
                  <th
                    className="border border-black border-t-0 px-1 pb-0.5 align-top"
                    style={{ width: '6%' }}
                  >
                    (ชุด)
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, rowIdx) => {
                  const rowHeight = isLong ? '25px' : '27px';
                  return (
                    <tr key={rowIdx} style={{ height: rowHeight }}>
                      <td className="border border-black px-1 text-center tabular-nums align-middle">
                        {item ? item.lineNo : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-left tabular-nums align-middle truncate">
                        {item ? item.materialCode : '\u00A0'}
                      </td>
                      <td className="border border-black px-1.5 text-left align-middle truncate">
                        {item ? item.materialName : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-right tabular-nums align-middle">
                        {item ? item.quantity : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-center align-middle">
                        {item ? item.unit : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-center tabular-nums align-middle">
                        {item ? item.sets || '\u00A0' : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-left tabular-nums align-middle truncate">
                        {item ? item.lot || '\u00A0' : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-center align-middle truncate">
                        {item ? item.weigherSign || '\u00A0' : '\u00A0'}
                      </td>
                      <td className="border border-black px-1 text-center align-middle truncate">
                        {item ? item.qaLineSign || '\u00A0' : '\u00A0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {pageIdx === totalPages - 1 ? (
                <tfoot>
                  <tr
                    className="font-bold bg-slate-50/70 print:bg-white"
                    style={{ height: isLong ? '24px' : '26px' }}
                  >
                    <td
                      colSpan={3}
                      className="border border-black px-2 text-right align-middle"
                    >
                      <span>รวมจำนวนเบิกทั้งหมด</span>
                    </td>
                    <td className="border border-black px-1 text-right tabular-nums align-middle">
                      {summary.formattedTotal}
                    </td>
                    <td className="border border-black px-1 text-center align-middle">
                      {summary.unitLabel || '\u00A0'}
                    </td>
                    <td className="border border-black px-1 text-center tabular-nums align-middle">
                      {summary.formattedSets || '\u00A0'}
                    </td>
                    <td className="border border-black px-1 text-center align-middle">
                      {'\u00A0'}
                    </td>
                    <td className="border border-black px-1 text-center align-middle">
                      {'\u00A0'}
                    </td>
                    <td className="border border-black px-1 text-center align-middle">
                      {'\u00A0'}
                    </td>
                  </tr>
                </tfoot>
              ) : null}
            </table>

            {/* Remark Line */}
            <div className="flex items-end gap-2 mt-3 mb-4 text-[11.5px]">
              <span className="shrink-0">หมายเหตุ</span>
              <div className="flex-1 border-b border-dotted border-black px-1 min-h-[16px]">
                {requisition.remark || '\u00A0'}
              </div>
            </div>

            {/* 4 Signature Columns (approver name intentionally hidden on report) */}
            <div className="grid grid-cols-4 gap-4 text-[11px] pt-1">
              {[
                { key: 'requester', label: 'ผู้เบิก', sig: requisition.signatures.requester },
                { key: 'approver', label: 'ผู้อนุมัติ', sig: requisition.signatures.approver },
                { key: 'issuer', label: 'ผู้จ่าย', sig: requisition.signatures.issuer },
                { key: 'inspector', label: 'ผู้ตรวจสอบ', sig: requisition.signatures.inspector },
              ].map((block) => (
                <div key={block.label} className="space-y-1.5">
                  <div className="flex items-end gap-1">
                    <span className="shrink-0">{block.label}</span>
                    <DottedField
                      value={block.key === 'approver' ? '' : block.sig?.name}
                      minWidth="115px"
                      align="center"
                    />
                  </div>
                  <div className="pl-3 flex items-end gap-1">
                    <span className="shrink-0">วันที่</span>
                    <DottedField value={block.sig?.date} minWidth="95px" align="center" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
