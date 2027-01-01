import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Upload, Link2, Check } from 'lucide-react';
import {
  KcAccentKey,
  KcApprovalStatus,
  KcAttachment,
  KcCategory,
  KcCategoryType,
  KcIconKey,
  KcItem,
  KcRole,
  KcSubcategory,
  KcTip,
} from '../../types/knowledge';
import {
  KC_ACCENT_STYLES,
  KC_ANNOUNCEMENT_TYPES,
  KC_ICON_MAP,
  KC_ICON_OPTIONS,
  KC_REFERENCE_TYPES,
  KC_ROLE_LABELS,
  KC_TEMPLATE_TYPES,
} from './kcConfig';
import { showToast } from '../../utils/toast';

const ALL_ROLES: KcRole[] = ['Admin', 'TeamLeader', 'ContentOwner', 'Employee'];

/* ========================================================================= */
/* 1. Dynamic Category Create / Edit Modal                                    */
/* ========================================================================= */
interface CategoryModalProps {
  isOpen: boolean;
  isEn: boolean;
  initial?: KcCategory | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (category: KcCategory, isEdit: boolean) => void;
}

export const KcCategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  isEn,
  initial,
  nextOrder,
  onClose,
  onSave,
}) => {
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [type, setType] = useState<KcCategoryType>('custom');
  const [icon, setIcon] = useState<KcIconKey>('folder');
  const [accent, setAccent] = useState<KcAccentKey>('navy');
  const [order, setOrder] = useState(nextOrder);
  const [active, setActive] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [visibilityRoles, setVisibilityRoles] = useState<KcRole[]>(ALL_ROLES);

  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setNameEn(initial.nameEn);
      setNameAr(initial.nameAr);
      setDescriptionEn(initial.descriptionEn);
      setDescriptionAr(initial.descriptionAr);
      setType(initial.type);
      setIcon(initial.icon);
      setAccent(initial.accent);
      setOrder(initial.order);
      setActive(initial.active);
      setImageUrl(initial.imageUrl || '');
      setVisibilityRoles(initial.visibilityRoles?.length ? initial.visibilityRoles : ALL_ROLES);
    } else {
      setNameEn('');
      setNameAr('');
      setDescriptionEn('');
      setDescriptionAr('');
      setType('custom');
      setIcon('folder');
      setAccent('navy');
      setOrder(nextOrder);
      setActive(true);
      setImageUrl('');
      setVisibilityRoles(ALL_ROLES);
    }
  }, [isOpen, initial, nextOrder]);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      showToast(isEn ? 'Image must be under 1.5 MB' : 'يجب أن يكون حجم الصورة أقل من 1.5 ميجابايت', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const toggleRole = (role: KcRole) => {
    setVisibilityRoles((prev) =>
      prev.includes(role)
        ? prev.length > 1
          ? prev.filter((r) => r !== role)
          : prev
        : [...prev, role]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim() && !nameAr.trim()) {
      showToast(isEn ? 'Please enter a category name' : 'يرجى كتابة اسم القسم', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const finalEn = nameEn.trim() || nameAr.trim();
    const finalAr = nameAr.trim() || nameEn.trim();
    const slug = (initial?.slug || finalEn)
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-|-$/g, '') || `section-${Date.now()}`;

    onSave(
      {
        id: initial?.id || `cat-${Date.now()}`,
        slug,
        type,
        nameEn: finalEn,
        nameAr: finalAr,
        descriptionEn: descriptionEn.trim() || descriptionAr.trim(),
        descriptionAr: descriptionAr.trim() || descriptionEn.trim(),
        icon,
        accent,
        imageUrl: imageUrl.trim() || undefined,
        order: Number.isFinite(Number(order)) ? Number(order) : nextOrder,
        active,
        visibilityRoles,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
      },
      Boolean(initial)
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#021221]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-gradient-to-b from-[#07314F] to-[#042036] border border-[#38BDF8]/30 shadow-2xl text-slate-100 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white">
          <h3 className="font-bold text-sm sm:text-base">
            {initial
              ? isEn
                ? 'Edit Category'
                : 'تعديل القسم'
              : isEn
              ? 'Add New Section'
              : 'إضافة قسم جديد'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Category Name (English) *' : 'اسم القسم (بالإنجليزية)'}
              </label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Policies & Compliance"
                dir="ltr"
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Category Name (Arabic) *' : 'اسم القسم (بالعربية) *'}
              </label>
              <input
                type="text"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: السياسات واللوائح"
                dir="rtl"
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Short Description (English)' : 'وصف مختصر (بالإنجليزية)'}
              </label>
              <input
                type="text"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="Brief purpose of this section"
                dir="ltr"
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Short Description (Arabic)' : 'وصف مختصر (بالعربية)'}
              </label>
              <input
                type="text"
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                placeholder="وصف واضح لمحتوى القسم"
                dir="rtl"
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Content Structure' : 'نوع المحتوى'}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as KcCategoryType)}
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              >
                <option className="bg-[#042036] text-white" value="custom">{isEn ? 'General / Custom' : 'محتوى عام / مخصص'}</option>
                <option className="bg-[#042036] text-white" value="systems">{isEn ? 'Systems Directory' : 'دليل الأنظمة'}</option>
                <option className="bg-[#042036] text-white" value="contacts">{isEn ? 'Contacts Directory' : 'دليل جهات الاتصال'}</option>
                <option className="bg-[#042036] text-white" value="procedures">{isEn ? 'Operational Procedures' : 'إجراءات التشغيل'}</option>
                <option className="bg-[#042036] text-white" value="references">{isEn ? 'Important References' : 'المراجع والأكواد'}</option>
                <option className="bg-[#042036] text-white" value="templates">{isEn ? 'Templates & Documents' : 'النماذج والمستندات'}</option>
                <option className="bg-[#042036] text-white" value="announcements">{isEn ? 'Announcements & Updates' : 'التحديثات والإعلانات'}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Display Order' : 'ترتيب العرض'}
              </label>
              <input
                type="number"
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 font-semibold text-sky-100/90 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400"
                />
                <span>{isEn ? 'Active & visible' : 'مفعّل وظاهر بالرئيسية'}</span>
              </label>
            </div>
          </div>

          {/* Accent Color Picker */}
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1.5">
              {isEn ? 'Accent Color' : 'لون التمييز'}
            </label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(KC_ACCENT_STYLES) as KcAccentKey[]).map((key) => {
                const st = KC_ACCENT_STYLES[key];
                const selected = accent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAccent(key)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      selected ? 'border-cyan-400 bg-cyan-500/20 text-white' : 'border-[#38BDF8]/20 bg-[#031B2E]/70 text-sky-100/80 hover:bg-[#083B5E]/70'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${st.swatch}`} />
                    <span>{isEn ? st.labelEn : st.labelAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Icon Picker */}
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1.5">
              {isEn ? 'Category Icon' : 'أيقونة القسم'}
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {KC_ICON_OPTIONS.map((opt) => {
                const Icon = KC_ICON_MAP[opt.key];
                const selected = icon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setIcon(opt.key)}
                    title={isEn ? opt.labelEn : opt.labelAr}
                    className={`h-10 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#12304D] bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white'
                        : 'border-[#38BDF8]/20 bg-[#031B2E]/70 text-sky-100/80 hover:bg-[#083B5E]/70'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Image Upload */}
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1">
              {isEn ? 'Optional Category Image' : 'صورة اختيارية للقسم'}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="px-3 py-2 rounded-lg border border-[#38BDF8]/30 bg-[#031B2E]/75 hover:bg-[#083B5E] text-sky-100 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Upload Image' : 'رفع صورة'}</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              {imageUrl && (
                <div className="flex items-center gap-2">
                  <img src={imageUrl} alt="preview" className="w-10 h-10 rounded-lg object-cover border border-[#38BDF8]/20" />
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Remove' : 'حذف الصورة'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Visibility Roles */}
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1.5">
              {isEn ? 'Visibility Permissions' : 'صلاحيات الظهور'}
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_ROLES.map((r) => {
                const checked = visibilityRoles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleRole(r)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                      checked
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-[#38BDF8]/20 bg-[#031B2E]/60 text-sky-200/70'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                    <span>{isEn ? KC_ROLE_LABELS[r].en : KC_ROLE_LABELS[r].ar}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#38BDF8]/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 text-sky-100 font-semibold hover:bg-white/10 cursor-pointer"
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white shadow-md shadow-cyan-900/35 font-bold cursor-pointer"
            >
              {initial ? (isEn ? 'Save Changes' : 'حفظ التعديلات') : isEn ? 'Create Section' : 'إنشاء القسم'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 2. Subcategory Modal                                                       */
/* ========================================================================= */
interface SubcategoryModalProps {
  isOpen: boolean;
  isEn: boolean;
  categoryId: string;
  initial?: KcSubcategory | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (sub: KcSubcategory, isEdit: boolean) => void;
}

export const KcSubcategoryModal: React.FC<SubcategoryModalProps> = ({
  isOpen,
  isEn,
  categoryId,
  initial,
  nextOrder,
  onClose,
  onSave,
}) => {
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [order, setOrder] = useState(nextOrder);

  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setNameEn(initial.nameEn);
      setNameAr(initial.nameAr);
      setDescriptionEn(initial.descriptionEn);
      setDescriptionAr(initial.descriptionAr);
      setOrder(initial.order);
    } else {
      setNameEn('');
      setNameAr('');
      setDescriptionEn('');
      setDescriptionAr('');
      setOrder(nextOrder);
    }
  }, [isOpen, initial, nextOrder]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim() && !nameAr.trim()) {
      showToast(isEn ? 'Enter a subcategory name' : 'يرجى كتابة اسم القسم الفرعي', 'warning');
      return;
    }
    const now = new Date().toISOString();
    onSave(
      {
        id: initial?.id || `sub-${Date.now()}`,
        categoryId,
        nameEn: nameEn.trim() || nameAr.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        descriptionEn: descriptionEn.trim() || descriptionAr.trim(),
        descriptionAr: descriptionAr.trim() || descriptionEn.trim(),
        order: Number.isFinite(Number(order)) ? Number(order) : nextOrder,
        active: initial ? initial.active : true,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
      },
      Boolean(initial)
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#021221]/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-lg rounded-2xl bg-gradient-to-b from-[#07314F] to-[#042036] border border-[#38BDF8]/30 shadow-2xl text-slate-100 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white">
          <h3 className="font-bold text-sm">
            {initial
              ? isEn
                ? 'Edit Subcategory'
                : 'تعديل القسم الفرعي'
              : isEn
              ? 'Add Subcategory'
              : 'إضافة قسم فرعي'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="Name (English)"
              dir="ltr"
              className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
            />
            <input
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="الاسم (بالعربية)"
              dir="rtl"
              className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              placeholder="Short description (EN)"
              dir="ltr"
              className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
            />
            <input
              type="text"
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              placeholder="وصف مختصر (عربي)"
              dir="rtl"
              className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1">{isEn ? 'Order' : 'الترتيب'}</label>
            <input
              type="number"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-28 rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 tabular-nums"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#38BDF8]/20">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 text-sky-100 font-semibold hover:bg-white/10 cursor-pointer">
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white shadow-md shadow-cyan-900/35 font-bold cursor-pointer">
              {isEn ? 'Save' : 'حفظ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 3. Dynamic Knowledge Item Modal (Adapts to all 6+ Category Types)          */
/* ========================================================================= */
interface ItemModalProps {
  isOpen: boolean;
  isEn: boolean;
  category: KcCategory;
  subcategories: KcSubcategory[];
  defaultSubcategoryId?: string;
  initial?: KcItem | null;
  currentUserName: string;
  canApprove: boolean;
  onClose: () => void;
  onSave: (item: KcItem, isEdit: boolean) => void;
}

export const KcItemModal: React.FC<ItemModalProps> = ({
  isOpen,
  isEn,
  category,
  subcategories,
  defaultSubcategoryId,
  initial,
  currentUserName,
  canApprove,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [owner, setOwner] = useState('');
  const [version, setVersion] = useState('1.0');
  const [versionNote, setVersionNote] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Important' | 'Urgent'>('Normal');
  const [approvalStatus, setApprovalStatus] = useState<KcApprovalStatus>('approved');
  const [tagsInput, setTagsInput] = useState('');
  const [details, setDetails] = useState<KcItem['details']>({});
  const [stepsText, setStepsText] = useState('');
  const [attachments, setAttachments] = useState<KcAttachment[]>([]);
  const [relatedLinks, setRelatedLinks] = useState<{ label: string; url: string }[]>([]);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setTitle(initial.title);
      setSummary(initial.summary);
      setSubcategoryId(initial.subcategoryId || '');
      setOwner(initial.owner || '');
      setVersion(initial.version || '1.0');
      setVersionNote('');
      setReviewDate(initial.reviewDate || '');
      setPriority(initial.priority || 'Normal');
      setApprovalStatus(initial.approvalStatus || 'approved');
      setTagsInput((initial.tags || []).join(', '));
      setDetails(initial.details || {});
      setStepsText((initial.details?.steps || []).join('\n'));
      setAttachments(initial.attachments || []);
      setRelatedLinks(initial.relatedLinks || []);
    } else {
      setTitle('');
      setSummary('');
      setSubcategoryId(defaultSubcategoryId || '');
      setOwner(currentUserName);
      setVersion('1.0');
      setVersionNote(isEn ? 'Initial entry' : 'إضافة أولية');
      setReviewDate('');
      setPriority('Normal');
      setApprovalStatus(canApprove ? 'approved' : 'pending');
      setTagsInput('');
      setDetails(
        category.type === 'announcements'
          ? { publicationDate: new Date().toISOString().slice(0, 10), announcementType: 'Operational Instruction' }
          : category.type === 'references'
          ? { referenceType: 'Error Codes' }
          : category.type === 'templates'
          ? { templateType: 'Excel Template' }
          : {}
      );
      setStepsText('');
      setAttachments([]);
      setRelatedLinks([]);
    }
    setNewLinkLabel('');
    setNewLinkUrl('');
  }, [isOpen, initial, category.type, defaultSubcategoryId, currentUserName, canApprove, isEn]);

  if (!isOpen) return null;

  const updateDetail = (key: keyof KcItem['details'], value: string) => {
    setDetails((prev) => ({ ...prev, [key]: value }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast(isEn ? 'Max file size is 2 MB' : 'الحد الأقصى لحجم الملف 2 ميجابايت', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const att: KcAttachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        url: String(reader.result || ''),
        size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        mimeType: file.type,
        version: version || '1.0',
      };
      setAttachments((prev) => [...prev, att]);
      if (category.type === 'templates' && !details.fileName) {
        updateDetail('fileName', file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddLink = () => {
    if (!newLinkUrl.trim()) return;
    setRelatedLinks((prev) => [
      ...prev,
      { label: newLinkLabel.trim() || newLinkUrl.trim(), url: newLinkUrl.trim() },
    ]);
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast(isEn ? 'Please enter a title' : 'يرجى كتابة العنوان', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const cleanedSteps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const finalDetails: KcItem['details'] = {
      ...details,
      ...(category.type === 'procedures' ? { steps: cleanedSteps } : {}),
    };

    const nextHistory = [
      {
        version: version.trim() || '1.0',
        updatedAt: now,
        updatedBy: currentUserName,
        note: versionNote.trim() || (initial ? (isEn ? 'Updated content' : 'تحديث المحتوى') : isEn ? 'Created entry' : 'إنشاء سجل جديد'),
      },
      ...(initial?.versionHistory || []),
    ].slice(0, 20);

    onSave(
      {
        id: initial?.id || `kci-${Date.now()}`,
        categoryId: category.id,
        subcategoryId: subcategoryId || undefined,
        itemType: category.type,
        title: title.trim(),
        summary: summary.trim(),
        active: initial ? initial.active : true,
        approvalStatus: canApprove ? approvalStatus : 'pending',
        priority: category.type === 'announcements' ? priority : undefined,
        owner: owner.trim() || currentUserName,
        reviewDate: reviewDate || undefined,
        version: version.trim() || '1.0',
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        attachments,
        relatedLinks,
        details: finalDetails,
        versionHistory: nextHistory,
        createdBy: initial?.createdBy || currentUserName,
        updatedBy: currentUserName,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
      },
      Boolean(initial)
    );
    onClose();
  };

  const inputClass =
    'w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-400/60 focus:border-cyan-400';

  return (
    <div className="fixed inset-0 z-50 bg-[#021221]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl bg-gradient-to-b from-[#07314F] to-[#042036] border border-[#38BDF8]/30 shadow-2xl text-slate-100 overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white">
          <div>
            <h3 className="font-bold text-sm sm:text-base">
              {initial
                ? isEn
                  ? `Edit — ${isEn ? category.nameEn : category.nameAr}`
                  : `تعديل — ${category.nameAr}`
                : isEn
                ? `Add New — ${category.nameEn}`
                : `إضافة جديد — ${category.nameAr}`}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-sky-100/90 mb-1">
                {category.type === 'systems'
                  ? isEn
                    ? 'System Name *'
                    : 'اسم النظام *'
                  : category.type === 'contacts'
                  ? isEn
                    ? 'Contact Name *'
                    : 'اسم جهة الاتصال *'
                  : category.type === 'procedures'
                  ? isEn
                    ? 'Procedure Title *'
                    : 'عنوان إجراء التشغيل *'
                  : isEn
                  ? 'Title *'
                  : 'العنوان *'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                dir="auto"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Description / Summary' : 'الوصف / الملخص'}
              </label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                dir="auto"
                className={inputClass}
              />
            </div>

            {subcategories.length > 0 && (
              <div>
                <label className="block font-semibold text-sky-100/90 mb-1">
                  {isEn ? 'Subcategory' : 'القسم الفرعي'}
                </label>
                <select value={subcategoryId} onChange={(e) => setSubcategoryId(e.target.value)} className={inputClass}>
                  <option className="bg-[#042036] text-white" value="">{isEn ? 'General (Top Level)' : 'عام (رئيسي)'}</option>
                  {subcategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {isEn ? sub.nameEn : sub.nameAr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold text-sky-100/90 mb-1">
                {isEn ? 'Content Owner' : 'مالك المحتوى'}
              </label>
              <input type="text" value={owner} onChange={(e) => setOwner(e.target.value)} dir="auto" className={inputClass} />
            </div>
          </div>

          {/* Domain-Specific Fields */}
          {category.type === 'systems' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'System Details & URLs' : 'روابط وبيانات النظام'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Main System URL' : 'الرابط الرئيسي (System URL)'}</label>
                  <input type="url" dir="ltr" value={details.systemUrl || ''} onChange={(e) => updateDetail('systemUrl', e.target.value)} placeholder="https://..." className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Production URL' : 'رابط الإنتاج (Production URL)'}</label>
                  <input type="url" dir="ltr" value={details.prodUrl || ''} onChange={(e) => updateDetail('prodUrl', e.target.value)} placeholder="https://..." className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'UAT URL' : 'رابط الاختبار (UAT URL)'}</label>
                  <input type="url" dir="ltr" value={details.uatUrl || ''} onChange={(e) => updateDetail('uatUrl', e.target.value)} placeholder="https://..." className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'DR URL (Optional)' : 'رابط الطوارئ (DR URL)'}</label>
                  <input type="url" dir="ltr" value={details.drUrl || ''} onChange={(e) => updateDetail('drUrl', e.target.value)} placeholder="https://..." className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'System Owner' : 'مالك النظام'}</label>
                  <input type="text" dir="auto" value={details.systemOwner || ''} onChange={(e) => updateDetail('systemOwner', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Responsible Team' : 'الفريق المسؤول'}</label>
                  <input type="text" dir="auto" value={details.responsibleTeam || ''} onChange={(e) => updateDetail('responsibleTeam', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Support Contact' : 'جهة الدعم'}</label>
                  <input type="text" dir="auto" value={details.supportContact || ''} onChange={(e) => updateDetail('supportContact', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Escalation Contact' : 'جهة التصعيد'}</label>
                  <input type="text" dir="auto" value={details.escalationContact || ''} onChange={(e) => updateDetail('escalationContact', e.target.value)} className={inputClass} />
                </div>
              </div>
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Important Notes' : 'ملاحظات هامة'}</label>
                <textarea rows={2} dir="auto" value={details.notes || ''} onChange={(e) => updateDetail('notes', e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {category.type === 'contacts' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'Contact Information' : 'بيانات جهة الاتصال'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Department / Team' : 'الإدارة / الفريق'}</label>
                  <input type="text" dir="auto" value={details.department || ''} onChange={(e) => updateDetail('department', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Job Title' : 'المسمى الوظيفي'}</label>
                  <input type="text" dir="auto" value={details.jobTitle || ''} onChange={(e) => updateDetail('jobTitle', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Email Address' : 'البريد الإلكتروني'}</label>
                  <input type="email" dir="ltr" value={details.email || ''} onChange={(e) => updateDetail('email', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Phone Number' : 'رقم الهاتف'}</label>
                  <input type="text" dir="ltr" value={details.phone || ''} onChange={(e) => updateDetail('phone', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Area of Responsibility' : 'نطاق المسؤولية'}</label>
                  <input type="text" dir="auto" value={details.areaOfResponsibility || ''} onChange={(e) => updateDetail('areaOfResponsibility', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Types of Requests Handled' : 'أنواع الطلبات المعالجة'}</label>
                  <input type="text" dir="auto" value={details.requestTypesHandled || ''} onChange={(e) => updateDetail('requestTypesHandled', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Escalation Contact' : 'جهة التصعيد'}</label>
                  <input type="text" dir="auto" value={details.escalationContact || ''} onChange={(e) => updateDetail('escalationContact', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Alternative Contact' : 'جهة اتصال بديلة'}</label>
                  <input type="text" dir="auto" value={details.alternativeContact || ''} onChange={(e) => updateDetail('alternativeContact', e.target.value)} className={inputClass} />
                </div>
              </div>
            </div>
          )}

          {category.type === 'procedures' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'Step-by-Step Instructions' : 'خطوات التنفيذ التفصيلية'}</div>
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">
                  {isEn ? 'One step per line' : 'اكتب كل خطوة في سطر مستقل'}
                </label>
                <textarea rows={5} dir="auto" value={stepsText} onChange={(e) => setStepsText(e.target.value)} placeholder={isEn ? '1. Open the system...\n2. Verify status...' : 'افتح النظام...\nتحقق من حالة العملية...'} className={inputClass} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Responsible Team' : 'الفريق المسؤول'}</label>
                  <input type="text" dir="auto" value={details.responsibleTeam || ''} onChange={(e) => updateDetail('responsibleTeam', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Related Systems' : 'الأنظمة المرتبطة'}</label>
                  <input type="text" dir="auto" value={details.notes || ''} onChange={(e) => updateDetail('notes', e.target.value)} className={inputClass} />
                </div>
              </div>
            </div>
          )}

          {category.type === 'references' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'Reference & Code Details' : 'تفاصيل المرجع والكود'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Reference Type' : 'نوع المرجع'}</label>
                  <select value={details.referenceType || 'Error Codes'} onChange={(e) => updateDetail('referenceType', e.target.value)} className={inputClass}>
                    {KC_REFERENCE_TYPES.map((rt) => (
                      <option key={rt} value={rt}>{rt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Code / Key' : 'الكود / الرمز'}</label>
                  <input type="text" dir="ltr" value={details.code || ''} onChange={(e) => updateDetail('code', e.target.value)} placeholder="e.g. 05 / ERR_TIMEOUT" className={`${inputClass} font-mono`} />
                </div>
              </div>
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Meaning / Explanation' : 'المعنى / التفسير'}</label>
                <textarea rows={2} dir="auto" value={details.meaning || ''} onChange={(e) => updateDetail('meaning', e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Recommended Action' : 'الإجراء المطلوب'}</label>
                <textarea rows={2} dir="auto" value={details.recommendedAction || ''} onChange={(e) => updateDetail('recommendedAction', e.target.value)} className={inputClass} />
              </div>
              {details.referenceType === 'Approved SQL Queries' && (
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Approved SQL Query' : 'استعلام SQL معتمد'}</label>
                  <textarea rows={3} dir="ltr" value={details.sqlQuery || ''} onChange={(e) => updateDetail('sqlQuery', e.target.value)} className={`${inputClass} font-mono`} />
                </div>
              )}
            </div>
          )}

          {category.type === 'templates' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'Template / Document Details' : 'بيانات القالب / المستند'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Template Type' : 'نوع القالب'}</label>
                  <select value={details.templateType || 'Excel Template'} onChange={(e) => updateDetail('templateType', e.target.value)} className={inputClass}>
                    {KC_TEMPLATE_TYPES.map((tt) => (
                      <option key={tt} value={tt}>{tt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'File Name' : 'اسم الملف'}</label>
                  <input type="text" dir="auto" value={details.fileName || ''} onChange={(e) => updateDetail('fileName', e.target.value)} className={inputClass} />
                </div>
              </div>
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Template Text / Content (Optional)' : 'نص القالب (مثلاً نص الإيميل — اختياري)'}</label>
                <textarea rows={4} dir="auto" value={details.bodyContent || ''} onChange={(e) => updateDetail('bodyContent', e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {category.type === 'announcements' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 space-y-3">
              <div className="font-bold text-cyan-300">{isEn ? 'Announcement Metadata' : 'بيانات الإعلان والتحديث'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Type' : 'النوع'}</label>
                  <select value={details.announcementType || 'Operational Instruction'} onChange={(e) => updateDetail('announcementType', e.target.value)} className={inputClass}>
                    {KC_ANNOUNCEMENT_TYPES.map((at) => (
                      <option key={at} value={at}>{at}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Priority' : 'الأولوية'}</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className={inputClass}>
                    <option className="bg-[#042036] text-white" value="Normal">{isEn ? 'Normal' : 'عادي'}</option>
                    <option className="bg-[#042036] text-white" value="Important">{isEn ? 'Important' : 'مهم'}</option>
                    <option className="bg-[#042036] text-white" value="Urgent">{isEn ? 'Urgent' : 'عاجل'}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Publication Date' : 'تاريخ النشر'}</label>
                  <input type="date" value={details.publicationDate || ''} onChange={(e) => updateDetail('publicationDate', e.target.value)} className={inputClass} />
                </div>
              </div>
            </div>
          )}

          {category.type === 'custom' && (
            <div className="p-4 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20">
              <label className="block font-semibold text-cyan-300 mb-1.5">{isEn ? 'Detailed Content' : 'التفاصيل الكاملة'}</label>
              <textarea rows={4} dir="auto" value={details.customBody || ''} onChange={(e) => updateDetail('customBody', e.target.value)} className={inputClass} />
            </div>
          )}

          {/* Attachments & Related Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl border border-[#38BDF8]/20 bg-[#031B2E]/55 border-[#38BDF8]/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sky-100/90">{isEn ? 'Attachments' : 'المرفقات'}</span>
                <label className="px-2.5 py-1 rounded-lg bg-[#031B2E]/85 border border-[#38BDF8]/30 text-[11px] font-semibold text-cyan-300 hover:bg-[#083B5E] cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" />
                  <span>{isEn ? 'Upload' : 'رفع ملف'}</span>
                  <input type="file" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              {attachments.map((att) => (
                <div key={att.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#042036] border border-[#38BDF8]/20 text-[11px] text-sky-100">
                  <span className="truncate font-medium text-sky-100/90">{att.name}</span>
                  <button type="button" onClick={() => setAttachments((p) => p.filter((x) => x.id !== att.id))} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl border border-[#38BDF8]/20 bg-[#031B2E]/55 border-[#38BDF8]/20 space-y-2">
              <span className="font-semibold text-sky-100/90 block">{isEn ? 'Related Links' : 'روابط ذات صلة'}</span>
              <div className="flex gap-1.5">
                <input type="text" value={newLinkLabel} onChange={(e) => setNewLinkLabel(e.target.value)} placeholder={isEn ? 'Label' : 'اسم الرابط'} className="w-28 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/90 px-2 py-1 text-[11px] text-white placeholder-slate-400" />
                <input type="url" dir="ltr" value={newLinkUrl} onChange={(e) => setNewLinkUrl(e.target.value)} placeholder="https://..." className="flex-1 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/90 px-2 py-1 text-[11px] text-white placeholder-slate-400" />
                <button type="button" onClick={handleAddLink} className="px-2 rounded-lg bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {relatedLinks.map((lnk, idx) => (
                <div key={`${lnk.url}-${idx}`} className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#042036] border border-[#38BDF8]/20 text-[11px] text-sky-100">
                  <span className="truncate text-cyan-300 flex items-center gap-1">
                    <Link2 className="w-3 h-3 shrink-0" />
                    {lnk.label}
                  </span>
                  <button type="button" onClick={() => setRelatedLinks((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 cursor-pointer">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Governance: Version, Review Date, Status, Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#38BDF8]/20">
            <div>
              <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Version' : 'الإصدار'}</label>
              <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} className={`${inputClass} font-mono`} />
            </div>
            <div>
              <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Review Date' : 'تاريخ المراجعة'}</label>
              <input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Tags (comma)' : 'وسوم (بفاصلة)'}</label>
              <input type="text" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="API, Billing" className={inputClass} />
            </div>
            {canApprove && (
              <div>
                <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Status' : 'حالة الاعتماد'}</label>
                <select value={approvalStatus} onChange={(e) => setApprovalStatus(e.target.value as KcApprovalStatus)} className={inputClass}>
                  <option className="bg-[#042036] text-white" value="approved">{isEn ? 'Approved' : 'معتمد'}</option>
                  <option className="bg-[#042036] text-white" value="pending">{isEn ? 'Pending Review' : 'قيد المراجعة'}</option>
                  <option className="bg-[#042036] text-white" value="draft">{isEn ? 'Draft' : 'مسودة'}</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block font-medium text-sky-200/80 mb-1">{isEn ? 'Change / Version Note' : 'ملاحظة التحديث'}</label>
            <input type="text" value={versionNote} onChange={(e) => setVersionNote(e.target.value)} placeholder={isEn ? 'What changed in this update?' : 'ما الذي تم إضافته أو تعديله؟'} className={inputClass} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#38BDF8]/20">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 text-sky-100 font-semibold hover:bg-white/10 cursor-pointer">
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white shadow-md shadow-cyan-900/35 font-bold cursor-pointer">
              {initial ? (isEn ? 'Save Changes' : 'حفظ التعديلات') : isEn ? 'Add Entry' : 'حفظ وإضافة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 4. Helpful Tip Modal                                                       */
/* ========================================================================= */
interface TipModalProps {
  isOpen: boolean;
  isEn: boolean;
  initial?: KcTip | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (tip: KcTip, isEdit: boolean) => void;
}

export const KcTipModal: React.FC<TipModalProps> = ({ isOpen, isEn, initial, nextOrder, onClose, onSave }) => {
  const [textEn, setTextEn] = useState('');
  const [textAr, setTextAr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTextEn(initial?.textEn || '');
    setTextAr(initial?.textAr || '');
  }, [isOpen, initial]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textEn.trim() && !textAr.trim()) return;
    const now = new Date().toISOString();
    onSave(
      {
        id: initial?.id || `tip-${Date.now()}`,
        textEn: textEn.trim() || textAr.trim(),
        textAr: textAr.trim() || textEn.trim(),
        active: true,
        order: initial?.order || nextOrder,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
      },
      Boolean(initial)
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#021221]/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-md rounded-2xl bg-gradient-to-b from-[#07314F] to-[#042036] border border-[#38BDF8]/30 shadow-2xl text-slate-100 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white">
          <h3 className="font-bold text-sm">{initial ? (isEn ? 'Edit Tip' : 'تعديل النصيحة') : isEn ? 'Add Helpful Tip' : 'إضافة نصيحة تشغيلية'}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 text-sky-200 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1">{isEn ? 'Tip (English)' : 'النصيحة (بالإنجليزية)'}</label>
            <textarea rows={2} dir="ltr" value={textEn} onChange={(e) => setTextEn(e.target.value)} className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400" />
          </div>
          <div>
            <label className="block font-semibold text-sky-100/90 mb-1">{isEn ? 'Tip (Arabic)' : 'النصيحة (بالعربية)'}</label>
            <textarea rows={2} dir="rtl" value={textAr} onChange={(e) => setTextAr(e.target.value)} className="w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-white placeholder-slate-400" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#38BDF8]/20">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 text-sky-100 font-semibold hover:bg-white/10 cursor-pointer">{isEn ? 'Cancel' : 'إلغاء'}</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#031B2E]/75 border-b border-[#38BDF8]/20 text-white font-bold cursor-pointer">{isEn ? 'Save' : 'حفظ'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
