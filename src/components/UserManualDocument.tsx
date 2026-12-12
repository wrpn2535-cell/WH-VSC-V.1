import React from 'react';
import {
  CheckSquare,
  Cloud,
  Copy,
  Download,
  Edit3,
  Eye,
  LogIn,
  MonitorDown,
  PackageCheck,
  PackagePlus,
  PackageSearch,
  Printer,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
} from 'lucide-react';

export type ManualSectionFilter = 'all' | 'general' | 'production' | 'warehouse' | 'qa';

interface UserManualDocumentProps {
  sectionFilter?: ManualSectionFilter;
}

function StepPin({
  n,
  color = 'rose',
}: {
  n: number;
  color?: 'rose' | 'blue' | 'amber' | 'emerald' | 'slate';
}) {
  const palette: Record<string, string> = {
    rose: 'bg-rose-600 text-white border-white',
    blue: 'bg-blue-700 text-white border-white',
    amber: 'bg-amber-600 text-white border-white',
    emerald: 'bg-emerald-700 text-white border-white',
    slate: 'bg-slate-900 text-white border-white',
  };
  return (
    <span
      className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold border shadow-xs shrink-0 ${palette[color]}`}
    >
      {n}
    </span>
  );
}

function FigureCaption({ number, title }: { number: number; title: string }) {
  return (
    <div className="mt-2 text-center text-[11px] font-semibold text-slate-600">
      ภาพประกอบที่ {number} : {title}
    </div>
  );
}

export function UserManualDocument({ sectionFilter = 'all' }: UserManualDocumentProps) {
  const showGeneral = sectionFilter === 'all' || sectionFilter === 'general';
  const showProduction = sectionFilter === 'all' || sectionFilter === 'production';
  const showWarehouse = sectionFilter === 'all' || sectionFilter === 'warehouse';
  const showQa = sectionFilter === 'all' || sectionFilter === 'qa';

  return (
    <div className="manual-print-root font-thai text-slate-900 space-y-6">
      {/* ==================== PAGE 1 : OVERVIEW, INSTALL & LOGIN ==================== */}
      {showGeneral ? (
        <section className="manual-section-card bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-5">
          {/* Cover Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                USER MANUAL · ระบบออนไลน์ฐานข้อมูลกลาง
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                คู่มือการใช้งานระบบใบเบิกวัตถุดิบทางตรง (FM-WH-002 Rev.03)
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                ครอบคลุมสิทธิ์ผู้ใช้งาน 3 ฝ่าย: <strong>ฝ่ายผลิต</strong>, <strong>ฝ่ายคลังวัตถุดิบ</strong> และ <strong>ฝ่ายตรวจสอบ (QA / ผู้อนุมัติ)</strong>
              </p>
            </div>
            <div className="text-left sm:text-right text-[11px] text-slate-500">
              <div>เอกสารอ้างอิง: FM-WH-002 Rev.03</div>
              <div>ลิงก์ระบบ: https://ais-pre-j4n7iurz6twotrvn2wdeaf-705201463835.asia-northeast1.run.app</div>
            </div>
          </div>

          {/* Workflow Overview Banner */}
          <div className="manual-avoid-break bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-900">
              ภาพรวมขั้นตอนการทำงานร่วมกันระหว่าง 3 ฝ่าย
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-bold text-blue-800">1. ฝ่ายผลิต</div>
                <div className="text-slate-600 mt-0.5">
                  สร้างใบเบิก + กรอก <strong>MAC 5</strong> + กด <strong>บันทึก/อนุมัติ</strong>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-bold text-amber-800">2. ฝ่ายคลังวัตถุดิบ</div>
                <div className="text-slate-600 mt-0.5">
                  เห็นใบเบิกที่มี MAC 5 · ลง <strong>LOT/ผู้ชั่ง</strong> · พิมพ์ <strong>สติ๊กเกอร์</strong>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-bold text-teal-800">3. ฝ่ายคลังจ่ายของ</div>
                <div className="text-slate-600 mt-0.5">
                  กดปุ่ม <strong>จ่ายของ</strong> (ลงชื่อผู้จ่าย + วันที่อัตโนมัติ)
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="font-bold text-emerald-800">4. ฝ่ายตรวจสอบ (QA)</div>
                <div className="text-slate-600 mt-0.5">
                  ลง <strong>QA Line</strong> + กด <strong>QA ตรวจ</strong> ปิดงานเอกสาร
                </div>
              </div>
            </div>
          </div>

          {/* 1.1 & 1.2 Installation & Login */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 space-y-3 text-xs leading-relaxed">
              <h2 className="text-sm font-bold text-slate-900 border-l-4 border-slate-900 pl-2.5">
                1.1 การเปิดใช้งานและติดตั้งลงเครื่อง (Desktop / iPad)
              </h2>
              <ol className="space-y-1.5 list-decimal pl-4 text-slate-700">
                <li>
                  เปิดเว็บเบราว์เซอร์ <strong>Google Chrome</strong> หรือ <strong>Microsoft Edge</strong> แล้วเข้าลิงก์ระบบ
                </li>
                <li>
                  <StepPin n={1} color="blue" /> กดไอคอนรูปหน้าจอมีลูกศรที่ขวาบนของช่อง Address Bar <em>(หรือใน Chrome กด ⋮ &rarr; Cast, save, and share &rarr; Install page as app...)</em>
                </li>
                <li>
                  <StepPin n={3} color="emerald" /> หรือกดปุ่ม <strong>ติดตั้งแอปลงคอมพิวเตอร์</strong> ที่ด้านล่างหน้า Login (หรือมุมขวาบนหลังเข้าระบบ) แล้วกด <strong>Install</strong>
                </li>
                <li>
                  <strong>สำหรับ iPad / iPhone (Safari):</strong> กดปุ่ม <strong>Share</strong> &rarr; เลือก <strong>Add to Home Screen</strong> &rarr; กด <strong>Add</strong>
                </li>
              </ol>

              <h2 className="text-sm font-bold text-slate-900 border-l-4 border-slate-900 pl-2.5 pt-2">
                1.2 การเข้าสู่ระบบด้วย Google (ระบบปิดเฉพาะผู้มีสิทธิ์)
              </h2>
              <ol className="space-y-1.5 list-decimal pl-4 text-slate-700">
                <li>
                  แจ้ง <strong>อีเมล Google</strong> ให้ผู้ดูแลระบบ (Admin) เพิ่มสิทธิ์เข้าใช้งานก่อน *(บุคคลภายนอกจะถูกปฏิเสธอัตโนมัติ)*
                </li>
                <li>
                  <StepPin n={2} /> กดปุ่มสีดำ <strong>เข้าสู่ระบบด้วย Google</strong> แล้วเลือกบัญชีอีเมลที่ได้รับอนุญาต
                </li>
                <li>
                  เมื่อเข้าระบบแล้ว ด้านซ้ายจะมี 3 เมนูหลัก: <strong>สร้างใบเบิกวัตถุดิบ</strong>, <strong>ประวัติและส่งออก Excel</strong>, และ <strong>ค้นหาและคลังวัตถุดิบ</strong>
                </li>
              </ol>
            </div>

            {/* Figure 1: Visual Mockup of Browser + Login + Install */}
            <div className="lg:col-span-6 manual-avoid-break">
              <div className="border border-slate-300 rounded-xl overflow-hidden bg-slate-100 shadow-xs">
                {/* Browser Top Bar */}
                <div className="bg-slate-200 px-3 py-1.5 flex items-center justify-between gap-2 border-b border-slate-300">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  </div>
                  <div className="flex-1 bg-white rounded px-2 py-0.5 text-[9px] text-slate-500 font-mono-tabular truncate flex items-center justify-between">
                    <span>https://ais-pre-...run.app</span>
                    <span className="inline-flex items-center gap-1 text-blue-700 font-bold bg-blue-50 px-1 rounded">
                      <MonitorDown className="w-2.5 h-2.5" />
                      <StepPin n={1} color="blue" />
                    </span>
                  </div>
                </div>

                {/* Auth Gate Mockup Body */}
                <div className="p-4 flex justify-center bg-slate-50">
                  <div className="w-full max-w-[260px] bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded bg-slate-900 text-white flex items-center justify-center shrink-0">
                        <Cloud className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-slate-900 leading-tight">
                          ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002
                        </div>
                        <div className="text-[8px] text-slate-500">ระบบออนไลน์ฐานข้อมูลกลาง</div>
                      </div>
                    </div>

                    <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[8px] text-slate-600">
                      <div className="font-bold text-emerald-800 flex items-center gap-1">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        <span>ระบบปิดสำหรับพนักงานที่ได้รับอนุญาต</span>
                      </div>
                    </div>

                    <div className="relative">
                      <div className="w-full py-1.5 px-2 bg-slate-900 text-white text-[10px] font-semibold rounded flex items-center justify-center gap-1.5">
                        <LogIn className="w-3 h-3" />
                        <span>เข้าสู่ระบบด้วย Google</span>
                      </div>
                      <div className="absolute -right-2 -top-2">
                        <StepPin n={2} />
                      </div>
                    </div>

                    <div className="relative pt-1 border-t border-slate-100">
                      <div className="w-full py-1 px-2 bg-slate-100 text-slate-700 text-[9px] font-semibold rounded flex items-center justify-center gap-1">
                        <MonitorDown className="w-2.5 h-2.5" />
                        <span>ติดตั้งแอปลงคอมพิวเตอร์</span>
                      </div>
                      <div className="absolute -right-2 top-0">
                        <StepPin n={3} color="emerald" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <FigureCaption number={1} title="ตำแหน่งปุ่มติดตั้งแอปลงเครื่อง (①, ③) และปุ่มเข้าสู่ระบบด้วย Google (②)" />
            </div>
          </div>

          {/* 1.3 Status Table */}
          <div className="manual-avoid-break space-y-2 pt-1">
            <h2 className="text-sm font-bold text-slate-900 border-l-4 border-slate-900 pl-2.5">
              1.3 ความหมายของสถานะใบเบิกวัตถุดิบ (6 สถานะ)
            </h2>
            <table className="w-full text-left border-collapse text-[11px] border border-slate-200">
              <thead>
                <tr className="bg-slate-100 text-slate-800 font-bold">
                  <th className="py-1.5 px-2.5 border border-slate-200 w-32">สถานะ</th>
                  <th className="py-1.5 px-2.5 border border-slate-200">ความหมายและผลต่อการมองเห็น</th>
                  <th className="py-1.5 px-2.5 border border-slate-200 w-44">ผู้ดำเนินการถัดไป</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-slate-600">ฉบับร่าง</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">บันทึกไว้ชั่วคราว เห็นเฉพาะผู้สร้าง (คลังยังไม่เห็น และยังลบเอกสารได้)</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">ผู้เบิก (แก้ไข/บันทึกส่ง/ลบ)</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-amber-700">รออนุมัติ</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">บันทึกส่งเบิกแล้ว หากกรอกเลข <strong>MAC 5</strong> แล้ว ฝ่ายคลังจะเห็นรายการทันที</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">ผู้เบิก / ผู้อนุมัติ / คลัง</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-blue-700">อนุมัติแล้ว</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">อนุมัติแล้ว (แสดงเฉพาะวันที่อนุมัติ ไม่แสดงชื่อผู้อนุมัติในใบรายงาน)</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">ฝ่ายคลังวัตถุดิบ</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-teal-700">จ่ายวัตถุดิบแล้ว</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">คลังลงชื่อผู้จ่าย (ปุ่ม <strong>จ่ายของ</strong>) และจัดเตรียมวัตถุดิบแล้ว</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">ฝ่ายตรวจสอบ (QA)</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-emerald-700">QA ตรวจสอบแล้ว</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">QA กดปุ่ม <strong>QA ตรวจ</strong> พร้อมลงชื่อผู้ตรวจสอบและวันที่เรียบร้อยแล้ว</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">เสร็จสมบูรณ์ (พิมพ์/เก็บประวัติ)</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-2.5 border border-slate-200 font-bold text-rose-700">ยกเลิก</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">เอกสารถูกยกเลิกโดย Admin (ผู้ใช้งานทั่วไปแก้ไขหรือบันทึกต่อไม่ได้)</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">Admin เท่านั้น</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ==================== PAGE 2 : PRODUCTION ROLE ==================== */}
      {showProduction ? (
        <section className="manual-section-card bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="border-b-2 border-blue-800 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-900 rounded">
                บทที่ 2 · สิทธิ์ฝ่ายผลิต (Production)
              </span>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                คู่มือสำหรับฝ่ายผลิต : การสร้างใบเบิก บันทึก อนุมัติ และพิมพ์เอกสาร
              </h2>
            </div>
            <div className="text-[11px] text-slate-500">
              เห็นประวัติเฉพาะใบเบิกที่ตนเองเป็นผู้สร้าง
            </div>
          </div>

          {/* Scope Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg">
              <div className="font-bold text-blue-900 mb-1">สิ่งที่ฝ่ายผลิตทำได้</div>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                <li>ค้นหาและดูยอดคงเหลือในคลัง กด <strong>เลือกเบิก</strong> เข้าใบเบิก</li>
                <li>สร้าง แก้ไข และคัดลอกใบเบิก (แบบสั้น 10 แถว A5 / แบบยาว 22 แถว A4)</li>
                <li>แก้ตัวเลข/หน่วย/ชุด ในช่อง <strong>รวมจำนวนเบิกทั้งหมด</strong> ด้วยตัวเอง</li>
                <li>บันทึกฉบับร่าง, บันทึกส่งคลัง (MAC 5), อนุมัติ, พิมพ์, ส่งออก Excel</li>
              </ul>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-bold text-slate-800 mb-1">ข้อจำกัดสิทธิ์ฝ่ายผลิต</div>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                <li>เห็นประวัติเฉพาะใบที่ตนเองเป็นผู้สร้าง (ลบได้เฉพาะสถานะ <strong>ฉบับร่าง</strong>)</li>
                <li>ไม่สามารถเพิ่ม/แก้ไขข้อมูลพื้นฐานในฐานข้อมูลวัตถุดิบ</li>
                <li>ไม่มีปุ่ม <strong>จ่ายของ</strong>, <strong>QA ตรวจ</strong> และ <strong>สติ๊กเกอร์</strong></li>
              </ul>
            </div>
          </div>

          {/* Figure 2: Requisition Builder Annotated Diagram */}
          <div className="manual-avoid-break border border-slate-300 rounded-xl overflow-hidden bg-slate-50 p-3 space-y-2.5">
            {/* Top Toolbar Mock */}
            <div className="bg-white border border-slate-200 rounded-lg p-2 flex flex-wrap items-center justify-between gap-2 text-[9px]">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-1 bg-slate-100 rounded font-bold text-slate-800">
                  กรอกข้อมูลใบเบิก | ตัวอย่างแบบฟอร์ม (100%)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 border border-blue-300 rounded font-bold text-blue-900">
                  <StepPin n={1} color="blue" />
                  <span>แบบสั้น (10 แถว · A5) / แบบยาว (22 แถว · A4)</span>
                </span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <span className="px-1.5 py-1 border border-slate-300 rounded inline-flex items-center gap-1">
                  <Printer className="w-2.5 h-2.5" /> พิมพ์เอกสาร
                </span>
                <span className="px-1.5 py-1 border border-slate-300 rounded inline-flex items-center gap-1">
                  <Download className="w-2.5 h-2.5" /> Excel ใบเบิกนี้
                </span>
                <span className="px-1.5 py-1 bg-slate-100 rounded font-semibold inline-flex items-center gap-1">
                  <Save className="w-2.5 h-2.5" /> บันทึกฉบับร่าง
                </span>
                <span className="px-2 py-1 bg-slate-900 text-white rounded font-bold inline-flex items-center gap-1">
                  <StepPin n={6} />
                  <span>บันทึกใบเบิกวัตถุดิบ</span>
                </span>
                <span className="px-2 py-1 bg-blue-700 text-white rounded font-bold inline-flex items-center gap-1">
                  <StepPin n={7} color="blue" />
                  <span>อนุมัติใบเบิก</span>
                </span>
              </div>
            </div>

            {/* Header Form Mock */}
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 grid grid-cols-3 gap-2 text-[9px]">
              <div className="border border-slate-200 rounded p-1.5">
                <div className="text-slate-500">วันที่ / ฝ่ายที่ขอเบิก</div>
                <div className="font-semibold">ฝ่ายผลิต / ฝ่ายR&D / อื่นๆ</div>
              </div>
              <div className="border-2 border-amber-500 bg-amber-50 rounded p-1.5 relative">
                <div className="font-bold text-amber-900 flex items-center gap-1">
                  <StepPin n={2} color="amber" />
                  <span>เลขที่ใบสำคัญ MAC 5 *</span>
                </div>
                <div className="text-[8px] text-amber-800">ต้องกรอกเพื่อให้คลังมองเห็นใบเบิก</div>
              </div>
              <div className="border border-blue-300 bg-blue-50/50 rounded p-1.5">
                <div className="font-bold text-blue-900 flex items-center gap-1">
                  <StepPin n={3} color="blue" />
                  <span>สำหรับผลิต / จำนวนที่ผลิต</span>
                </div>
                <div className="font-mono-tabular text-[8px] text-slate-600">เช่น 50 kg*1ชุด</div>
              </div>
            </div>

            {/* Search & Table Mock */}
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2 text-[9px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 px-2 py-1 bg-slate-50 border border-slate-300 rounded flex items-center gap-1.5 text-slate-600">
                  <StepPin n={4} color="emerald" />
                  <Search className="w-2.5 h-2.5" />
                  <span>พิมพ์รหัสวัตถุดิบ หรือชื่อวัตถุดิบ เพื่อคลิกเพิ่มลงใบเบิก (หรือกด เพิ่มแถวเปล่า)</span>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-200 text-[9px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold">
                    <th className="p-1 border border-slate-200 text-center w-8">NO.</th>
                    <th className="p-1 border border-slate-200">รหัส / รายการวัตถุดิบ</th>
                    <th className="p-1 border border-slate-200 text-right w-20">จำนวนเบิก *</th>
                    <th className="p-1 border border-slate-200 text-center w-16">หน่วย</th>
                    <th className="p-1 border border-slate-200 text-center w-14">ชุด</th>
                    <th className="p-1 border border-slate-200 text-center">LOT / ผู้ชั่ง / QA Line</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-1 border border-slate-200 text-center">1</td>
                    <td className="p-1 border border-slate-200">DM-01-005 · ปลาป่นเกรด A</td>
                    <td className="p-1 border border-slate-200 text-right font-mono-tabular bg-blue-50/40 font-bold">25.00</td>
                    <td className="p-1 border border-slate-200 text-center">KG</td>
                    <td className="p-1 border border-slate-200 text-center">1 ชุด</td>
                    <td className="p-1 border border-slate-200 text-center text-slate-400">(คลัง / QA ลงภายหลัง)</td>
                  </tr>
                  <tr className="bg-amber-50/60 font-bold">
                    <td colSpan={2} className="p-1.5 border border-slate-200 text-right">
                      <span className="inline-flex items-center gap-1">
                        <StepPin n={5} color="amber" />
                        <span>รวมจำนวนเบิกทั้งหมด (พิมพ์ปรับแก้เองได้)</span>
                      </span>
                    </td>
                    <td className="p-1 border border-slate-200 text-right bg-white">50</td>
                    <td className="p-1 border border-slate-200 text-center bg-white">kg</td>
                    <td className="p-1 border border-slate-200 text-center bg-white">1 ชุด</td>
                    <td className="p-1 border border-slate-200 text-left">
                      <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-[8px]">รีเซ็ตค่าอัตโนมัติ</span>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* 4 Signatures Mock */}
              <div className="grid grid-cols-4 gap-1.5 pt-1 text-[8px]">
                <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-bold">ผู้เบิก</div>
                  <div className="text-slate-600">ลงชื่อผู้เบิก + วันที่อัตโนมัติ</div>
                </div>
                <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-bold">ผู้อนุมัติ</div>
                  <div className="text-slate-500">ไม่แสดงชื่อผู้อนุมัติในรายงาน (แสดงเฉพาะวันที่)</div>
                </div>
                <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-bold">ผู้จ่าย</div>
                  <div className="text-slate-400">ฝ่ายคลังลงชื่อ</div>
                </div>
                <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="font-bold">ผู้ตรวจสอบ</div>
                  <div className="text-slate-400">ฝ่าย QA ลงชื่อ</div>
                </div>
              </div>
            </div>
            <FigureCaption number={2} title="หน้าจอสร้างใบเบิกวัตถุดิบ (FM-WH-002) พร้อมจุดกรอกสำคัญ ①–⑦" />
          </div>

          {/* Step-by-step Production Instructions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] leading-relaxed">
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900">ขั้นตอนสร้างและส่งเบิกให้คลัง</div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-700">
                <li>
                  <StepPin n={1} color="blue" /> เลือกรูปแบบ <strong>แบบสั้น (10 แถว · แนวนอน A5)</strong> หรือ <strong>แบบยาว (22 แถว · แนวตั้ง A4)</strong> *(หากเพิ่มเกิน 10 แถว ระบบสลับเป็นแบบยาวให้อัตโนมัติ)*
                </li>
                <li>
                  <StepPin n={2} color="amber" /> <strong>สำคัญ:</strong> กรอก <strong>เลขที่ใบสำคัญ MAC 5</strong> และ <StepPin n={3} color="blue" /> กรอกรหัสสินค้า / สำหรับผลิตสินค้า / <strong>จำนวนที่ผลิต</strong> (เช่น <code className="bg-slate-100 px-1 rounded">50 kg*1ชุด</code>)
                </li>
                <li>
                  <StepPin n={4} color="emerald" /> ค้นหาและคลิกเลือกวัตถุดิบ *(หรือกด <strong>เลือกเบิก</strong> จากเมนู ค้นหาและคลังวัตถุดิบ)* จากนั้นกรอก <strong>จำนวนเบิก *</strong> และเลือก <strong>หน่วย</strong> (หรือเลือก <em>ระบุเอง...</em>)
                </li>
                <li>
                  <StepPin n={5} color="amber" /> ตรวจสอบช่อง <strong>รวมจำนวนเบิกทั้งหมด</strong> ท้ายตาราง (พิมพ์แก้เลข/หน่วย/ชุดเองได้ หรือกด <strong>รีเซ็ตค่าอัตโนมัติ</strong>)
                </li>
              </ol>
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900">การบันทึก อนุมัติ คัดลอกเบิกใหม่ และส่งออก</div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-700">
                <li>
                  <StepPin n={6} /> กด <strong>บันทึกฉบับร่าง</strong> หากยังไม่ส่งคลัง หรือกด <strong>บันทึกใบเบิกวัตถุดิบ</strong> เพื่อส่งเบิก *(เมื่อใส่ MAC 5 แล้วคลังจะเห็นทันที)*
                </li>
                <li>
                  <StepPin n={7} color="blue" /> กด <strong>อนุมัติใบเบิก</strong> (หรือกด <strong>อนุมัติ</strong> ที่หน้าประวัติ) สถานะจะเปลี่ยนเป็น <em>อนุมัติแล้ว</em> โดยไม่พิมพ์ชื่อผู้อนุมัติลงในใบรายงาน
                </li>
                <li>
                  <strong>เบิกซ้ำสูตรเดิม:</strong> เข้าเมนู <strong>ประวัติและส่งออก Excel</strong> &rarr; กด <strong>คัดลอกเบิกใหม่</strong> ระบบจะสร้างใบใหม่โดยล้าง LOT และลายเซ็นเก่าให้
                </li>
                <li>
                  <strong>พิมพ์ / Excel:</strong> กด <strong>ตัวอย่างแบบฟอร์ม (100%)</strong> / <strong>พิมพ์เอกสาร</strong> หรือ <strong>Excel ใบเบิกนี้</strong> / <strong>ส่งออก Excel ตามตัวกรอง</strong>
                </li>
              </ol>
            </div>
          </div>
        </section>
      ) : null}

      {/* ==================== PAGE 3 : WAREHOUSE ROLE ==================== */}
      {showWarehouse ? (
        <section className="manual-section-card bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="border-b-2 border-amber-700 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded">
                บทที่ 3 · สิทธิ์ฝ่ายคลังวัตถุดิบ (Warehouse)
              </span>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                คู่มือสำหรับฝ่ายคลังวัตถุดิบ : จัดจ่ายวัตถุดิบ ปริ้นสติ๊กเกอร์ และจัดการคลัง
              </h2>
            </div>
            <div className="text-[11px] text-slate-500">
              เห็นใบเบิกทุกฝ่ายที่ใส่เลข MAC 5 แล้ว
            </div>
          </div>

          {/* 3.1 History & Issuing */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-900">
              3.1 การรับใบเบิก ลง LOT / ผู้ชั่งเตรียม และกดจ่ายของ
            </div>
            <div className="manual-avoid-break border border-slate-300 rounded-xl bg-slate-50 p-3 space-y-2">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-[9px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                      <th className="p-1.5">เลขที่ใบเบิก</th>
                      <th className="p-1.5">สินค้า / JOB MAC 5</th>
                      <th className="p-1.5">สถานะ</th>
                      <th className="p-1.5 text-right">จัดการ / พิมพ์</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="p-1.5 font-mono-tabular font-bold">
                        WH-6912-0012
                        <div className="text-[8px] font-normal text-slate-500">แบบสั้น (10 แถว)</div>
                      </td>
                      <td className="p-1.5">
                        <div className="font-bold">สูตรอาหารสัตว์ A</div>
                        <div className="text-emerald-700 font-bold font-mono-tabular inline-flex items-center gap-1">
                          <StepPin n={1} color="emerald" />
                          <span>MAC 5: MC69-0145</span>
                        </div>
                      </td>
                      <td className="p-1.5 text-blue-700 font-bold">อนุมัติแล้ว</td>
                      <td className="p-1.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          <span className="px-1.5 py-0.5 bg-slate-100 rounded inline-flex items-center gap-0.5">
                            <Eye className="w-2.5 h-2.5" /> ดูแบบฟอร์ม
                          </span>
                          <span className="p-1 bg-slate-100 rounded">
                            <Printer className="w-2.5 h-2.5" />
                          </span>
                          <span className="p-1 bg-emerald-50 text-emerald-700 rounded">
                            <Download className="w-2.5 h-2.5" />
                          </span>
                          <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded inline-flex items-center gap-0.5">
                            <Copy className="w-2.5 h-2.5" /> คัดลอกเบิกใหม่
                          </span>
                          <span className="px-1.5 py-0.5 bg-slate-100 rounded inline-flex items-center gap-0.5 font-bold">
                            <StepPin n={2} color="slate" />
                            <Edit3 className="w-2.5 h-2.5" />
                          </span>
                          <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded font-bold inline-flex items-center gap-0.5">
                            <StepPin n={3} color="amber" />
                            <Tag className="w-2.5 h-2.5" /> สติ๊กเกอร์
                          </span>
                          <span className="px-1.5 py-0.5 bg-teal-100 text-teal-800 rounded font-bold inline-flex items-center gap-0.5">
                            <StepPin n={4} color="emerald" />
                            <PackageCheck className="w-2.5 h-2.5" /> จ่ายของ
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <FigureCaption number={3} title="แถวรายการในหน้าประวัติและส่งออก Excel สำหรับฝ่ายคลังวัตถุดิบ (①–④)" />
            </div>

            <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
              <li>
                <StepPin n={1} color="emerald" /> เข้าเมนู <strong>ประวัติและส่งออก Excel</strong> ระบบจะแสดงใบเบิกที่ฝ่ายผลิตใส่เลข <strong>MAC 5</strong> แล้ว *(ตัวหนังสือสีเขียว)*
              </li>
              <li>
                <StepPin n={2} color="slate" /> กดไอคอน <strong>ดินสอ (แก้ไขใบเบิก)</strong> เพื่อกรอกคอลัมน์ <strong>LOT</strong>, <strong>ผู้ชั่งเตรียม</strong>, <strong>หมายเหตุ</strong>, ปรับ <strong>รวมจำนวนเบิกทั้งหมด</strong> (ถ้ามี) แล้วกด <strong>บันทึกใบเบิกวัตถุดิบ</strong>
              </li>
              <li>
                <StepPin n={4} color="emerald" /> เมื่อจัดเตรียมเสร็จ กดปุ่ม <strong>จ่ายของ</strong> ระบบจะประทับชื่อผู้จ่าย + วันที่ปัจจุบันอัตโนมัติ และเปลี่ยนสถานะเป็น <strong>จ่ายวัตถุดิบแล้ว</strong>
              </li>
            </ol>
          </div>

          {/* 3.2 Sticker Printing Diagram */}
          <div className="manual-avoid-break space-y-2 pt-1">
            <div className="text-xs font-bold text-slate-900">
              3.2 การพิมพ์สติ๊กเกอร์วัตถุดิบสำหรับผลิต (ขนาด 6.5 × 5.7 cm)
            </div>
            <div className="border border-slate-300 rounded-xl bg-slate-100 p-3 space-y-2">
              <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[9px]">
                <div className="font-bold text-slate-900 inline-flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>ปริ้นสติ๊กเกอร์วัตถุดิบสำหรับผลิต (6.5 × 5.7 cm) · WH-6912-0012</span>
                </div>
                <span className="px-2 py-1 bg-slate-900 text-white rounded font-bold inline-flex items-center gap-1">
                  <StepPin n={4} />
                  <Printer className="w-2.5 h-2.5" />
                  <span>พิมพ์สติ๊กเกอร์เรียงตามรายการ (10 แผ่น)</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start text-[9px]">
                {/* Left Side: Bulk Fill & Row Table */}
                <div className="md:col-span-7 space-y-2">
                  <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                        <StepPin n={1} color="blue" />
                        <span>กรอกข้อมูลร่วม (MAC 5 / ชั่งเตรียมโดย / ตรวจสอบโดย)</span>
                      </span>
                      <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 font-bold rounded">
                        ใช้ค่านี้กับทุกรายการ
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1 text-[8px] text-slate-500">
                      <div className="p-1 border border-slate-200 rounded bg-slate-50">MAC 5</div>
                      <div className="p-1 border border-slate-200 rounded bg-slate-50">ผู้ชั่ง (1)</div>
                      <div className="p-1 border border-slate-200 rounded bg-slate-50">วันที่ชั่ง (2)</div>
                      <div className="p-1 border border-slate-200 rounded bg-slate-50">ผู้ตรวจ (1)</div>
                      <div className="p-1 border border-slate-200 rounded bg-slate-50">วันที่ตรวจ (2)</div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="font-bold text-slate-800 mb-1 inline-flex items-center gap-1">
                      <StepPin n={2} color="amber" />
                      <span>ตารางรายละเอียดรายแถว (ติ๊กเลือกพิมพ์ / กรอก Lot Number / Gross weight)</span>
                    </div>
                    <table className="w-full border-collapse border border-slate-200 text-[8px]">
                      <thead>
                        <tr className="bg-slate-50 font-bold">
                          <th className="p-1 border border-slate-200">พิมพ์</th>
                          <th className="p-1 border border-slate-200">No.</th>
                          <th className="p-1 border border-slate-200">รหัส / Product</th>
                          <th className="p-1 border border-slate-200">Lot Number</th>
                          <th className="p-1 border border-slate-200">Net wt.</th>
                          <th className="p-1 border border-slate-200">Gross weight</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="p-1 border border-slate-200 text-center">☑</td>
                          <td className="p-1 border border-slate-200 text-center">1</td>
                          <td className="p-1 border border-slate-200">DM-01-005</td>
                          <td className="p-1 border border-slate-200 bg-amber-50">L69-088</td>
                          <td className="p-1 border border-slate-200 text-right">25 KG</td>
                          <td className="p-1 border border-slate-200 bg-amber-50">25.4 KG</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right Side: Exact Sticker Mockup */}
                <div className="md:col-span-5 bg-slate-200 rounded-lg p-2 flex flex-col items-center">
                  <div className="font-bold text-slate-700 mb-1 inline-flex items-center gap-1">
                    <StepPin n={3} color="emerald" />
                    <span>ตัวอย่างก่อนพิมพ์จริง (6.5 × 5.7 cm)</span>
                  </div>
                  <div className="w-full max-w-[205px] bg-white border-2 border-black p-1.5 text-[8px] leading-tight font-thai">
                    <div className="text-center font-bold border-b border-black pb-0.5">
                      วัตถุดิบสำหรับผลิต
                    </div>
                    <div className="grid grid-cols-12 border-b border-black">
                      <div className="col-span-8 p-0.5 border-r border-black truncate">
                        สำหรับผลิต: สูตร A
                      </div>
                      <div className="col-span-4 p-0.5 text-center font-bold">No. 1</div>
                    </div>
                    <div className="p-0.5 border-b border-black">
                      เลขที่อ้างอิง: <span className="font-mono-tabular font-bold">MC69-0145</span>
                    </div>
                    <div className="p-0.5 border-b border-black">
                      รหัสวัตถุดิบ: <span className="font-mono-tabular font-bold">DM-01-005</span>
                    </div>
                    <div className="p-0.5 border-b border-black truncate">Product Name: ปลาป่นเกรด A</div>
                    <div className="p-0.5 border-b border-black">Lot Number: L69-088</div>
                    <div className="grid grid-cols-2 border-b border-black">
                      <div className="p-0.5 border-r border-black">Net wt: 25 KG</div>
                      <div className="p-0.5">Gross wt: 25.4 KG</div>
                    </div>
                    <div className="grid grid-cols-2 text-[7px]">
                      <div className="p-0.5 border-r border-black">ชั่งเตรียมโดย: สมชาย</div>
                      <div className="p-0.5">ตรวจสอบโดย: QA01</div>
                    </div>
                  </div>
                </div>
              </div>
              <FigureCaption number={4} title="หน้าต่างปริ้นสติ๊กเกอร์วัตถุดิบสำหรับผลิต ขนาด 6.5 × 5.7 cm (①–④)" />
            </div>
            <p className="text-[11px] text-slate-700">
              <strong>ขั้นตอนย่อ:</strong> กด <StepPin n={3} color="amber" /> <strong>สติ๊กเกอร์</strong> &rarr; กรอกส่วนบนแล้วกด <StepPin n={1} color="blue" /> <strong>ใช้ค่านี้กับทุกรายการ</strong> &rarr; ติ๊กเลือกรายการและเติม <strong>Lot Number / Gross weight</strong> (<StepPin n={2} color="amber" />) &rarr; ตรวจตัวอย่างฝั่งขวา (<StepPin n={3} color="emerald" />) &rarr; กด <StepPin n={4} /> <strong>พิมพ์สติ๊กเกอร์เรียงตามรายการ</strong> (ตั้งกระดาษเครื่องพิมพ์ 6.5 × 5.7 cm, Margins = None)
            </p>
          </div>

          {/* 3.3 Catalog Management */}
          <div className="manual-avoid-break space-y-1.5 pt-1">
            <div className="text-xs font-bold text-slate-900">
              3.3 การเพิ่มและแก้ไขฐานข้อมูลวัตถุดิบ (เมนู ค้นหาและคลังวัตถุดิบ)
            </div>
            <div className="border border-slate-300 rounded-xl bg-slate-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[9px]">
              <div className="flex items-center gap-1.5">
                <PackageSearch className="w-3.5 h-3.5 text-slate-700" />
                <span className="font-bold text-slate-900">ค้นหาตรวจสอบและจัดการรายการวัตถุดิบคลังสินค้า</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-1 bg-white border border-slate-300 rounded inline-flex items-center gap-1">
                  <Download className="w-2.5 h-2.5" /> ส่งออก Excel
                </span>
                <span className="px-2 py-1 bg-slate-900 text-white rounded font-bold inline-flex items-center gap-1">
                  <PackagePlus className="w-2.5 h-2.5" /> เพิ่มรายการวัตถุดิบใหม่
                </span>
                <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded font-bold">+ เลือกเบิก</span>
                <span className="px-2 py-1 bg-slate-200 text-slate-800 rounded font-bold">แก้ไข / ระงับใช้</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-700">
              เฉพาะ <strong>ฝ่ายคลังวัตถุดิบ</strong> (และ Admin) เท่านั้นที่เห็นปุ่ม <strong>เพิ่มรายการวัตถุดิบใหม่</strong> และปุ่ม <strong>แก้ไข</strong> ท้ายแถว เพื่อปรับรหัส ชื่อ หน่วย หมวดหมู่ จุดจัดเก็บ ยอดคงเหลือ เกณฑ์ขั้นต่ำ และเปิด/ระงับใช้งาน
            </p>
          </div>
        </section>
      ) : null}

      {/* ==================== PAGE 4 : QA ROLE + PRINT SETTINGS + TROUBLESHOOTING ==================== */}
      {showQa || showGeneral ? (
        <section className="manual-section-card bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-5">
          {showQa ? (
            <div className="space-y-3">
              <div className="border-b-2 border-emerald-700 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-900 rounded">
                    บทที่ 4 · สิทธิ์ฝ่ายตรวจสอบ (QA / ผู้อนุมัติ)
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">
                    คู่มือสำหรับฝ่ายตรวจสอบ (QA / ผู้อนุมัติ)
                  </h2>
                </div>
                <div className="text-[11px] text-slate-500">
                  ตรวจสอบ อนุมัติ ลง QA Line และกด QA ตรวจ
                </div>
              </div>

              {/* Important Transparency Box */}
              <div className="manual-avoid-break p-3 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-950 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5 leading-relaxed">
                  <div className="font-bold">ข้อควรทราบเรื่องขอบเขตการมองเห็นประวัติใบเบิกในระบบปัจจุบัน</div>
                  <p>
                    ตามการตั้งค่าปิดกั้นสิทธิ์เพื่อรักษาความลับสูตร ปัจจุบันบัญชีสิทธิ์ <strong>QA</strong> จะเห็นในหน้า{' '}
                    <strong>ประวัติและส่งออก Excel</strong> เฉพาะใบเบิกที่ตนเองเป็นผู้สร้าง <em>(ต่างจากฝ่ายคลังที่เห็นใบของทุกฝ่ายเมื่อใส่ MAC 5 แล้ว)</em>{' '}
                    หากต้องการให้ QA เห็นใบเบิกของฝ่ายผลิตทุกคนเพื่อตรวจจากหน้าประวัติของตนเองได้ สามารถแจ้ง Admin / ผู้พัฒนาเปิดสิทธิ์เพิ่มเติมได้
                  </p>
                </div>
              </div>

              {/* Figure 5: QA Actions Diagram */}
              <div className="manual-avoid-break grid grid-cols-1 md:grid-cols-2 gap-3 text-[10px]">
                <div className="border border-slate-300 rounded-xl bg-slate-50 p-3 space-y-2">
                  <div className="font-bold text-slate-900 inline-flex items-center gap-1">
                    <StepPin n={1} color="emerald" />
                    <span>ในหน้าแก้ไขใบเบิก (สำหรับ QA)</span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded p-2 space-y-1.5 text-[9px]">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                      <span>แถววัตถุดิบ &rarr; คอลัมน์ <strong>QA Line</strong></span>
                      <span className="px-2 py-0.5 border border-emerald-400 bg-emerald-50 rounded font-semibold">
                        QA ผ่าน
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>กล่องลายเซ็นท้ายเอกสาร &rarr; <strong>ผู้ตรวจสอบ</strong></span>
                      <span className="px-2 py-0.5 border border-emerald-400 bg-emerald-50 rounded font-semibold">
                        ชื่อ QA + วันที่
                      </span>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-xl bg-slate-50 p-3 space-y-2">
                  <div className="font-bold text-slate-900 inline-flex items-center gap-1">
                    <StepPin n={2} color="blue" />
                    <span>ปุ่มในหน้าประวัติและส่งออก Excel (QA)</span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded p-2 flex flex-wrap items-center gap-2 text-[9px]">
                    <span className="px-2 py-1 bg-blue-50 text-blue-700 font-bold rounded inline-flex items-center gap-1">
                      <CheckSquare className="w-3 h-3" /> อนุมัติ
                    </span>
                    <span className="text-slate-500">ใช้เมื่อสถานะเป็น ฉบับร่าง / รออนุมัติ</span>
                    <div className="w-full border-t border-slate-100 my-0.5" />
                    <span className="px-2 py-1 bg-emerald-50 text-emerald-700 font-bold rounded inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> QA ตรวจ
                    </span>
                    <span className="text-slate-500">ใช้เมื่อสถานะเป็น จ่ายวัตถุดิบแล้ว</span>
                  </div>
                </div>
              </div>
              <FigureCaption number={5} title="จุดกรอก QA Line / ผู้ตรวจสอบ (①) และปุ่ม อนุมัติ / QA ตรวจ (②)" />

              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                <li>สามารถค้นหาและดูยอดคงเหลือวัตถุดิบในเมนู <strong>ค้นหาและคลังวัตถุดิบ</strong> กด <strong>เลือกเบิก</strong> และ <strong>ส่งออก Excel</strong> ได้ (แต่เพิ่ม/แก้ไขฐานข้อมูลวัตถุดิบไม่ได้)</li>
                <li>
                  <strong>การอนุมัติ:</strong> กดปุ่ม <strong>อนุมัติ</strong> ที่หน้าประวัติ หรือกด <strong>อนุมัติใบเบิก</strong> ในหน้าแก้ไข (แสดงเฉพาะวันที่อนุมัติ ไม่แสดงชื่อผู้อนุมัติในรายงาน)
                </li>
                <li>
                  <strong>การตรวจสอบหลังคลังจ่ายของ:</strong> แก้ไขลงชื่อ <strong>QA Line</strong> และ <strong>ผู้ตรวจสอบ</strong> แล้วกดบันทึก หรือกดปุ่ม <strong>QA ตรวจ</strong> เมื่อสถานะเป็น <em>จ่ายวัตถุดิบแล้ว</em> เพื่อปิดสถานะเป็น <strong>QA ตรวจสอบแล้ว</strong>
                </li>
              </ol>
            </div>
          ) : null}

          {showGeneral ? (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="text-sm font-bold text-slate-900 border-l-4 border-slate-900 pl-2.5">
                บทที่ 5 : การตั้งค่าหน้าต่างพิมพ์ (Print / Save as PDF) และวิธีแก้ปัญหาเบื้องต้น
              </div>

              {/* Figure 6: Print Size Comparison */}
              <div className="manual-avoid-break grid grid-cols-1 sm:grid-cols-3 gap-3 text-[10px]">
                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50 space-y-1">
                  <div className="font-bold text-slate-900">1. แบบสั้น (ไม่เกิน 10 แถว)</div>
                  <div className="h-10 w-16 border-2 border-slate-800 bg-white flex items-center justify-center text-[8px] font-bold">
                    A5 แนวนอน
                  </div>
                  <div className="text-slate-600">
                    • Paper size: <strong>A5</strong><br />
                    • Layout: <strong>Landscape (แนวนอน)</strong><br />
                    • Margins: <strong>None</strong> · Scale: <strong>100%</strong>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50 space-y-1">
                  <div className="font-bold text-slate-900">2. แบบยาว (สูงสุด 22 แถว)</div>
                  <div className="h-12 w-9 border-2 border-slate-800 bg-white flex items-center justify-center text-[8px] font-bold text-center">
                    A4<br />แนวตั้ง
                  </div>
                  <div className="text-slate-600">
                    • Paper size: <strong>A4</strong><br />
                    • Layout: <strong>Portrait (แนวตั้ง)</strong><br />
                    • Margins: <strong>None</strong> · Scale: <strong>100%</strong>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-lg p-3 bg-slate-50 space-y-1">
                  <div className="font-bold text-slate-900">3. สติ๊กเกอร์วัตถุดิบ (คลัง)</div>
                  <div className="h-10 w-12 border-2 border-amber-700 bg-white flex items-center justify-center text-[8px] font-bold text-center">
                    6.5×5.7<br />cm
                  </div>
                  <div className="text-slate-600">
                    • Paper size: <strong>6.5 × 5.7 cm</strong><br />
                    • Margins: <strong>None</strong> · Scale: <strong>100%</strong><br />
                    • พิมพ์เรียงแผ่นละ 1 รายการ
                  </div>
                </div>
              </div>
              <FigureCaption number={6} title="ตารางตั้งค่ากระดาษในหน้าต่าง Print ของเบราว์เซอร์ทั้ง 3 รูปแบบ" />

              {/* Troubleshooting Table */}
              <div className="manual-avoid-break">
                <table className="w-full text-left border-collapse text-[11px] border border-slate-200">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-slate-800">
                      <th className="py-1.5 px-2.5 border border-slate-200 w-52">อาการ / ปัญหาที่พบ</th>
                      <th className="py-1.5 px-2.5 border border-slate-200">สาเหตุและวิธีแก้ไข</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1.5 px-2.5 border border-slate-200 font-semibold">เข้าสู่ระบบไม่ได้ / ถูกเด้งออก</td>
                      <td className="py-1.5 px-2.5 border border-slate-200">อีเมล Google ยังไม่ได้รับอนุมัติจาก Admin — แจ้งอีเมลให้ Admin เพิ่มสิทธิ์และกำหนดบทบาทก่อน</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-2.5 border border-slate-200 font-semibold">ฝ่ายคลังไม่เห็นใบเบิกของผลิต</td>
                      <td className="py-1.5 px-2.5 border border-slate-200">
                        ตรวจสอบว่ากรอก <strong>เลขที่ใบสำคัญ MAC 5</strong> แล้ว และกดปุ่ม <strong>บันทึกใบเบิกวัตถุดิบ</strong> (ต้องไม่ใช่สถานะ ฉบับร่าง)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-2.5 border border-slate-200 font-semibold">ปุ่มบันทึกหาย / แจ้งเอกสารถูกยกเลิก</td>
                      <td className="py-1.5 px-2.5 border border-slate-200">Admin ยกเลิกใบเบิกนั้นแล้ว ให้กด <strong>คัดลอกเบิกใหม่</strong> เพื่อสร้างใบเบิกฉบับใหม่ หรือติดต่อ Admin</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-2.5 border border-slate-200 font-semibold">พิมพ์ตกขอบ / ล้นไปอีกหน้า</td>
                      <td className="py-1.5 px-2.5 border border-slate-200">ตั้ง Margins เป็น <strong>None</strong>, Scale เป็น <strong>100%</strong> และเลือกขนาดกระดาษ A5 แนวนอน / A4 แนวตั้ง / 6.5×5.7 cm ให้ตรงแบบฟอร์ม</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
