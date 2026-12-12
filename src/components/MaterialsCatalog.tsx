import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.ts';
import { normalizeUnit, UNIT_OPTIONS } from '../constants.ts';
import type { MaterialItem, UserRole } from '../types.ts';

interface MaterialsCatalogProps {
  materials: MaterialItem[];
  categories: string[];
  userRole: UserRole;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectForRequisition: (material: MaterialItem) => void;
}

const PAGE_SIZE = 40;

export function MaterialsCatalog({
  materials,
  categories,
  userRole,
  loading,
  onRefresh,
  onSelectForRequisition,
}: MaterialsCatalogProps) {
  const canManageCatalog = userRole === 'warehouse' || userRole === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showInactive, setShowInactive] = useState(false);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formUnit, setFormUnit] = useState('KG');
  const [customUnitMode, setCustomUnitMode] = useState(false);
  const [formCategory, setFormCategory] = useState('');
  const [formStockQty, setFormStockQty] = useState('0');
  const [formMinStock, setFormMinStock] = useState('0');
  const [formLocation, setFormLocation] = useState('คลังวัตถุดิบหลัก');
  const [formNotes, setFormNotes] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((m) => {
      if (!showInactive && !m.active) return false;
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false;
      if (q) {
        return (
          m.code.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.unit.toLowerCase().includes(q) ||
          m.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [materials, searchQuery, selectedCategory, showInactive]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function openCreateModal() {
    setEditingItem(null);
    setFormCode('');
    setFormName('');
    setFormUnit('KG');
    setCustomUnitMode(false);
    setFormCategory('');
    setFormStockQty('0');
    setFormMinStock('0');
    setFormLocation('คลังวัตถุดิบหลัก');
    setFormNotes('');
    setFormActive(true);
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(item: MaterialItem) {
    const normalized = normalizeUnit(item.unit);
    const isPreset = (UNIT_OPTIONS as readonly string[]).includes(normalized);
    setEditingItem(item);
    setFormCode(item.code);
    setFormName(item.name);
    setFormUnit(isPreset ? normalized : item.unit);
    setCustomUnitMode(!isPreset && Boolean(item.unit.trim()));
    setFormCategory(item.category);
    setFormStockQty(String(item.stockQty));
    setFormMinStock(String(item.minStock));
    setFormLocation(item.location);
    setFormNotes(item.notes);
    setFormActive(item.active);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSaveMaterial(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingItem) {
        await api.updateMaterial(editingItem.id, {
          code: formCode.trim(),
          name: formName.trim(),
          unit: formUnit.trim() || 'kg',
          category: formCategory.trim() || undefined,
          stockQty: Number(formStockQty) || 0,
          minStock: Number(formMinStock) || 0,
          location: formLocation.trim(),
          notes: formNotes.trim(),
          active: formActive,
        });
      } else {
        await api.createMaterial({
          code: formCode.trim(),
          name: formName.trim(),
          unit: formUnit.trim() || 'kg',
          category: formCategory.trim() || undefined,
          stockQty: Number(formStockQty) || 0,
          minStock: Number(formMinStock) || 0,
          location: formLocation.trim(),
          notes: formNotes.trim(),
        });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลวัตถุดิบได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportExcel() {
    setExporting(true);
    try {
      await api.exportMaterialsExcel();
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              ค้นหาตรวจสอบและจัดการรายการวัตถุดิบคลังสินค้า
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ค้นหาด้วยรหัสวัตถุดิบหรือชื่อภาษาไทย/อังกฤษเพื่อตรวจสอบก่อนเบิก · ทั้งหมด{' '}
              <span className="font-mono-tabular font-semibold text-slate-700">
                {materials.length}
              </span>{' '}
              รายการ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรชรายการ</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'กำลังส่งออก...' : 'ส่งออก Excel'}</span>
            </button>

            {canManageCatalog ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                <span>เพิ่มรายการวัตถุดิบใหม่</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="พิมพ์รหัสสินค้า (เช่น DM-01-005) หรือชื่อวัตถุดิบ (เช่น ปลาป่น, แป้ง, วิตามิน)..."
              className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-900"
            >
              <option value="all">หมวดหมู่วัตถุดิบทั้งหมด ({categories.length} หมวด)</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => {
                  setShowInactive(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300"
              />
              <span>แสดงที่ระงับใช้</span>
            </label>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">รหัสสินค้า</th>
                <th className="py-3 px-4">รายละเอียด (ไทย / Eng)</th>
                <th className="py-3 px-4 whitespace-nowrap">หมวดหมู่</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">คงเหลือ</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">หน่วยนับ</th>
                <th className="py-3 px-4 whitespace-nowrap">จุดจัดเก็บ</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={7} className="py-3 px-4">
                      <div className="h-4 bg-slate-100 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-slate-500">
                    ไม่พบรายการวัตถุดิบที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                pageItems.map((item) => {
                  const isLowStock = item.minStock > 0 && item.stockQty <= item.minStock;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        !item.active ? 'opacity-55 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        <div className="font-medium leading-snug">{item.name}</div>
                        {item.notes ? (
                          <div className="text-xs text-slate-400 mt-0.5">{item.notes}</div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular whitespace-nowrap">
                        <span
                          className={
                            isLowStock ? 'text-amber-700 font-semibold' : 'text-slate-700'
                          }
                        >
                          {item.stockQty.toLocaleString('th-TH')}
                        </span>
                        {isLowStock ? (
                          <span className="ml-1.5 text-[11px] text-amber-700">· ต่ำกว่าเกณฑ์</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4 text-center text-xs text-slate-600 whitespace-nowrap">
                        {item.unit}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {item.location || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectForRequisition(item)}
                            disabled={!item.active}
                            className="px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>เลือกเบิก</span>
                          </button>
                          {canManageCatalog ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>แก้ไข</span>
                            </button>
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

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            แสดง{' '}
            <span className="font-mono-tabular font-semibold">
              {filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filtered.length)}
            </span>{' '}
            จาก <span className="font-mono-tabular font-semibold">{filtered.length}</span> รายการ
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
            >
              ก่อนหน้า
            </button>
            <span className="font-mono-tabular">
              หน้า {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
            >
              ถัดไป
            </button>
          </div>
        </div>
      </div>

      {/* Add/Edit Material Modal (Warehouse & Admin) */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingItem ? 'แก้ไขรายการวัตถุดิบ' : 'เพิ่มรายการวัตถุดิบใหม่เข้าคลัง'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError ? (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSaveMaterial} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รหัสสินค้า *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="เช่น DM-01-099"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หน่วยนับ *
                  </label>
                  {customUnitMode ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        required
                        value={formUnit}
                        onChange={(e) => setFormUnit(e.target.value)}
                        placeholder="ระบุหน่วยนับ..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCustomUnitMode(false);
                          setFormUnit('KG');
                        }}
                        className="px-2.5 py-2 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
                      >
                        รายการ
                      </button>
                    </div>
                  ) : (
                    <select
                      value={
                        (UNIT_OPTIONS as readonly string[]).includes(normalizeUnit(formUnit))
                          ? normalizeUnit(formUnit)
                          : 'KG'
                      }
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setCustomUnitMode(true);
                          setFormUnit('');
                        } else {
                          setFormUnit(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                      <option value="__custom__">อื่นๆ (ระบุเอง)...</option>
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รายละเอียดวัตถุดิบ (ไทย / Eng) *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="เช่น Wheat Gluten (วีทกลูเตนท์)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หมวดหมู่
                  </label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="เว้นว่างเพื่อจัดหมวดอัตโนมัติ"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    จุดจัดเก็บ
                  </label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ยอดคงเหลือ (เพื่อตรวจสอบก่อนเบิก)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formStockQty}
                    onChange={(e) => setFormStockQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เกณฑ์แจ้งเตือนขั้นต่ำ
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุ</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              {editingItem ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>เปิดใช้งานรายการนี้สำหรับการเบิก</span>
                </label>
              ) : null}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกรายการวัตถุดิบ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
