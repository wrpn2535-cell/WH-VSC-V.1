import type { MaterialStickerData } from '../types.ts';

interface StickerBatchDocumentProps {
  stickers: MaterialStickerData[];
  previewMode?: boolean;
}

const cellBaseStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  padding: '0 1.4mm',
  fontSize: '7.5pt',
  lineHeight: 1.1,
  overflow: 'hidden',
  boxSizing: 'border-box',
  minWidth: 0,
};

const labelCellStyle: React.CSSProperties = {
  ...cellBaseStyle,
  width: '31.5%',
  fontWeight: 700,
  borderRight: '1px solid #000000',
  whiteSpace: 'nowrap',
};

const fullValueCellStyle: React.CSSProperties = {
  ...cellBaseStyle,
  width: '68.5%',
  fontWeight: 500,
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  width: '100%',
  borderBottom: '1px solid #000000',
  minHeight: 0,
  boxSizing: 'border-box',
};

export function StickerBatchDocument({
  stickers,
  previewMode = false,
}: StickerBatchDocumentProps) {
  return (
    <div
      className={
        previewMode
          ? 'flex flex-col items-center gap-4'
          : 'font-thai text-black'
      }
    >
      {stickers.map((item, idx) => (
        <div
          key={`${item.lineNo}-${item.materialCode}-${idx}`}
          className={`sticker-sheet ${
            previewMode
              ? 'shadow-sm border border-slate-300 shrink-0'
              : ''
          }`}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              border: '1.5px solid #000000',
              display: 'grid',
              gridTemplateRows: 'repeat(10, 1fr)',
              boxSizing: 'border-box',
              background: '#ffffff',
              color: '#000000',
              fontFamily: "'Sarabun', sans-serif",
            }}
          >
            {/* Row 1: Title + No. + LineNo */}
            <div style={rowStyle}>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '74%',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '8pt',
                  borderRight: '1px solid #000000',
                }}
              >
                ฉลากวัตถุดิบสำหรับผลิต
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '13%',
                  justifyContent: 'center',
                  fontWeight: 700,
                  borderRight: '1px solid #000000',
                }}
              >
                No.
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '13%',
                  justifyContent: 'center',
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {item.lineNo}
              </div>
            </div>

            {/* Row 2: สำหรับผลิต */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>สำหรับผลิต</div>
              <div style={fullValueCellStyle}>
                <span className="truncate w-full">{item.forProductName}</span>
              </div>
            </div>

            {/* Row 3: เลขที่อ้างอิง */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>เลขที่อ้างอิง</div>
              <div
                style={{
                  ...fullValueCellStyle,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span className="truncate w-full">{item.referenceDocNo}</span>
              </div>
            </div>

            {/* Row 4: รหัสวัตถุดิบ */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>รหัสวัตถุดิบ</div>
              <div
                style={{
                  ...fullValueCellStyle,
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span className="truncate w-full">{item.materialCode}</span>
              </div>
            </div>

            {/* Row 5: Product Name */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>Product Name</div>
              <div style={fullValueCellStyle}>
                <span className="truncate w-full">{item.productName}</span>
              </div>
            </div>

            {/* Row 6: Lot Number */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>Lot Number</div>
              <div
                style={{
                  ...fullValueCellStyle,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span className="truncate w-full">{item.lotNumber}</span>
              </div>
            </div>

            {/* Row 7: Net weight + unit */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>Net weight</div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '55.5%',
                  justifyContent: 'flex-end',
                  borderRight: '1px solid #000000',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {item.netWeight}
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '13%',
                  justifyContent: 'center',
                }}
              >
                {item.netUnit}
              </div>
            </div>

            {/* Row 8: Gross weight + unit */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>Gross weight</div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '55.5%',
                  justifyContent: 'flex-end',
                  borderRight: '1px solid #000000',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {item.grossWeight}
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '13%',
                  justifyContent: 'center',
                }}
              >
                {item.grossWeight ? item.grossUnit : item.grossUnit || ''}
              </div>
            </div>

            {/* Row 9: ชั่งเตรียมโดย */}
            <div style={rowStyle}>
              <div style={labelCellStyle}>ชั่งเตรียมโดย</div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '35%',
                  justifyContent: 'center',
                  borderRight: '1px solid #000000',
                }}
              >
                <span className="truncate w-full text-center">{item.weighedBy}</span>
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '33.5%',
                  justifyContent: 'center',
                }}
              >
                <span className="truncate w-full text-center">{item.weighedByExtra}</span>
              </div>
            </div>

            {/* Row 10: ตรวจสอบโดย (no bottom border to avoid doubling outer border) */}
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <div style={labelCellStyle}>ตรวจสอบโดย</div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '35%',
                  justifyContent: 'center',
                  borderRight: '1px solid #000000',
                }}
              >
                <span className="truncate w-full text-center">{item.checkedBy}</span>
              </div>
              <div
                style={{
                  ...cellBaseStyle,
                  width: '33.5%',
                  justifyContent: 'center',
                }}
              >
                <span className="truncate w-full text-center">{item.checkedByExtra}</span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
