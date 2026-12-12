import { useState } from 'react';
import { BookOpen, FileDown, X } from 'lucide-react';
import type { UserRole } from '../types.ts';
import { triggerFmPrint } from '../utils/printDoc.ts';
import { type ManualSectionFilter, UserManualDocument } from './UserManualDocument.tsx';

interface UserManualModalProps {
  defaultRole?: UserRole;
  onClose: () => void;
  onRequestPrintManual: (section: ManualSectionFilter) => void;
}

const FILTER_TABS: { id: ManualSectionFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด (รวมทุกสิทธิ์ยกเว้น Admin)' },
  { id: 'general', label: '1. ติดตั้ง & เข้าสู่ระบบ & ตั้งค่าพิมพ์' },
  { id: 'production', label: '2. ฝ่ายผลิต' },
  { id: 'warehouse', label: '3. ฝ่ายคลังวัตถุดิบ' },
  { id: 'qa', label: '4. ฝ่ายตรวจสอบ (QA)' },
];

function getInitialFilter(role?: UserRole): ManualSectionFilter {
  if (role === 'production') return 'production';
  if (role === 'warehouse') return 'warehouse';
  if (role === 'qa') return 'qa';
  return 'all';
}

export function UserManualModal({
  defaultRole,
  onClose,
  onRequestPrintManual,
}: UserManualModalProps) {
  const [section, setSection] = useState<ManualSectionFilter>(() => getInitialFilter(defaultRole));

  function handleSavePdf(targetSection: ManualSectionFilter) {
    onRequestPrintManual(targetSection);
    triggerFmPrint('manual');
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/65 flex flex-col">
      {/* Top Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">
              คู่มือการใช้งานระบบ FM-WH-002 (ฉบับสมบูรณ์พร้อมรูปประกอบ)
            </div>
            <div className="text-xs text-slate-500 truncate">
              กด &ldquo;บันทึกเป็น PDF (A4)&rdquo; แล้วเลือกปลายทางเป็น Save as PDF / บันทึกเป็น PDF เพื่อส่งออกไฟล์ PDF
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSavePdf(section)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>บันทึกเป็น PDF / พิมพ์หน้าที่เลือก</span>
          </button>
          {section !== 'all' ? (
            <button
              type="button"
              onClick={() => handleSavePdf('all')}
              className="px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              <span>บันทึกเป็น PDF (ครบทุกสิทธิ์)</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="ปิดคู่มือ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bg-slate-50 border-b border-slate-200 px-5 py-2 flex items-center gap-1.5 overflow-x-auto">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
              section === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Manual Body */}
      <div className="flex-1 overflow-y-auto bg-slate-200/80 p-4 sm:p-6">
        <div className="max-w-[210mm] mx-auto">
          <UserManualDocument sectionFilter={section} />
        </div>
      </div>
    </div>
  );
}
