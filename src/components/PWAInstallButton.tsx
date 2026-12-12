import { useState } from 'react';
import { MonitorDown, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isFileProtocol, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled || isFileProtocol) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuideModal(true);
  }

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleClick()}
        className={
          compact
            ? 'w-full px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer'
            : 'px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer'
        }
        title="ติดตั้งแอปลงคอมพิวเตอร์ (Desktop PWA)"
      >
        <MonitorDown className="w-4 h-4 text-slate-700 shrink-0" />
        <span>
          {installing
            ? 'กำลังติดตั้ง...'
            : isInstallable
            ? 'ติดตั้งแอปลงคอมพิวเตอร์'
            : 'ติดตั้งลงคอมพิวเตอร์'}
        </span>
      </button>

      {showGuideModal ? (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {isIOS ? 'ติดตั้งแอปลงหน้าจอหลัก (iPhone / iPad)' : 'วิธีติดตั้งแอปลงคอมพิวเตอร์ (Desktop App)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
                <p>1. กดปุ่ม <strong>Share</strong> (ไอคอนสี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบเครื่องมือ Safari</p>
                <p>2. เลื่อนลงแล้วเลือก <strong>Add to Home Screen (เพิ่มไปยังหน้าจอโฮม)</strong></p>
                <p>3. กด <strong>Add</strong> เพื่อเปิดใช้งานแบบเต็มหน้าจอ</p>
              </div>
            ) : (
              <div className="text-xs text-slate-700 space-y-2.5 leading-relaxed">
                <p>
                  เว็บแอปนี้รองรับการติดตั้งลง Desktop (Windows / macOS) เป็นไอคอนโปรแกรมแยกต่างหาก และซิงก์ข้อมูลออนไลน์กับเซิร์ฟเวอร์กลางตลอดเวลา:
                </p>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                  <p>
                    <strong>Google Chrome:</strong> กดไอคอนติดตั้ง (รูปจอคอมพิวเตอร์มีลูกศร) ด้านขวาของแถบ Address Bar หรือกดเมนู <strong>⋮ &rarr; Cast, save, and share &rarr; Install page as app...</strong>
                  </p>
                  <p>
                    <strong>Microsoft Edge:</strong> กดไอคอน <strong>App available</strong> ด้านขวาของ Address Bar หรือกดเมนู <strong>⋯ &rarr; Apps &rarr; Install this site as an app</strong>
                  </p>
                </div>
                <p className="text-[11px] text-slate-500">
                  หมายเหตุ: ปุ่มติดตั้ง 1 คลิกอัตโนมัติจะทำงานเมื่อเปิดผ่าน HTTPS หรือ localhost (กรณีเข้าผ่าน IP ภายใน LAN สามารถสั่งติดตั้งผ่านเมนู Edge/Chrome ด้านบนได้ทันที)
                </p>
              </div>
            )}

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                รับทราบ
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
