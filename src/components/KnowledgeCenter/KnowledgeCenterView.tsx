import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Phone,
  Mail,
  Copy,
  Check,
  Download,
  FileText,
  FileSpreadsheet,
  Upload,
  Lightbulb,
  Bell,
  Headphones,
  BookOpen,
  ShieldCheck,
  History,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  FolderPlus,
  Link2,
  Globe,
  Clock,
  Home,
  Headset,
  CheckCircle2,
  X,
} from 'lucide-react';
import { AppUser } from '../../types';
import {
  KcCategory,
  KcItem,
  KcStore,
  KcSubcategory,
  KcTip,
  createDefaultKnowledgeCenterStore,
} from '../../types/knowledge';
import {
  KC_ACCENT_STYLES,
  KC_ANNOUNCEMENT_TYPES,
  KC_ICON_MAP,
  KC_REFERENCE_TYPES,
  KC_ROLE_LABELS,
  KC_TEMPLATE_TYPES,
  buildItemSearchBlob,
  canAddOrEditContent,
  canApproveContent,
  canManageCategories,
  formatKcDate,
  isReviewExpired,
  isSafeHttpUrl,
  resolveKcRole,
} from './kcConfig';
import { KcCategoryModal, KcItemModal, KcSubcategoryModal, KcTipModal } from './KcModals';
import { KcExcelImportModal } from './KcExcelImportModal';
import { downloadCategoryExcelTemplate, exportCategoryItemsToExcel } from './kcExcel';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { useLanguage } from '../../context/LanguageContext';
import { withAuthHeaders } from '../../utils/authSession';
import { showToast } from '../../utils/toast';
import { ToolLogoMark } from '../ToolLogoMark';
import { AmanToolLogo } from '../AmanToolLogo';

const KC_LOCAL_CACHE_KEY = 'KC_PORTAL_STORE_V1';

type KcActiveView =
  | { kind: 'home' }
  | { kind: 'category'; categoryId: string }
  | { kind: 'item'; categoryId: string; itemId: string }
  | { kind: 'updates' }
  | { kind: 'tips' }
  | { kind: 'audit' };

interface KnowledgeCenterViewProps {
  currentUser: AppUser;
  onNavigateHome: () => void;
  onNavigateIssues: () => void;
}

function loadCachedStore(): KcStore {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KC_LOCAL_CACHE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.items)) {
        return {
          categories: parsed.categories,
          subcategories: Array.isArray(parsed.subcategories) ? parsed.subcategories : [],
          items: parsed.items,
          tips: Array.isArray(parsed.tips) ? parsed.tips : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // fall back to default empty schema
  }
  return createDefaultKnowledgeCenterStore();
}

function persistCachedStore(store: KcStore) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KC_LOCAL_CACHE_KEY, JSON.stringify(store));
    }
  } catch {
    // ignore quota errors
  }
}

export const KnowledgeCenterView: React.FC<KnowledgeCenterViewProps> = ({
  currentUser,
  onNavigateHome,
  onNavigateIssues,
}) => {
  const { language, setLanguage } = useLanguage();
  const isEn = language === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const NavArrow = isEn ? ArrowRight : ArrowLeft;
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const CrumbChevron = isEn ? ChevronRight : ChevronLeft;

  const kcRole = useMemo(() => resolveKcRole(currentUser), [currentUser]);
  const isAdmin = canManageCategories(kcRole);
  const isApprover = canApproveContent(kcRole);
  const canEdit = canAddOrEditContent(kcRole);
  const currentUserName = currentUser.name || currentUser.username || 'User';

  const [store, setStore] = useState<KcStore>(() => loadCachedStore());
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasLoadedRemote, setHasLoadedRemote] = useState(false);
  const [activeView, setActiveView] = useState<KcActiveView>({ kind: 'home' });

  // Search & category filter state
  const [globalQuery, setGlobalQuery] = useState('');
  const [catQuery, setCatQuery] = useState('');
  const [activeSubId, setActiveSubId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'draft'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'review'>('updated');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<KcCategory | null>(null);

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<KcSubcategory | null>(null);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KcItem | null>(null);

  const [tipModalOpen, setTipModalOpen] = useState(false);
  const [editingTip, setEditingTip] = useState<KcTip | null>(null);

  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelLockedCategoryId, setExcelLockedCategoryId] = useState<string | undefined>(undefined);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  // Initial fetch from server API (backed by Supabase system_cloud_store)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/knowledge-center', { headers: withAuthHeaders() });
        if (!res.ok) {
          setHasLoadedRemote(true);
          return;
        }
        const json = await res.json();
        if (cancelled) return;
        if (json?.data && Array.isArray(json.data.categories) && json.data.categories.length > 0) {
          const hydrated: KcStore = {
            categories: json.data.categories,
            subcategories: Array.isArray(json.data.subcategories) ? json.data.subcategories : [],
            items: Array.isArray(json.data.items) ? json.data.items : [],
            tips: Array.isArray(json.data.tips) ? json.data.tips : [],
            auditLogs: Array.isArray(json.data.auditLogs) ? json.data.auditLogs : [],
            updatedAt: json.data.updatedAt || new Date().toISOString(),
          };
          setStore(hydrated);
          persistCachedStore(hydrated);
        }
      } catch {
        // Keep local cache if offline
      } finally {
        if (!cancelled) setHasLoadedRemote(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const commitStore = useCallback(
    async (updater: (prev: KcStore) => KcStore, audit?: { action: string; targetTitle: string; details?: string }) => {
      let nextSnapshot: KcStore | null = null;
      setStore((prev) => {
        const updated = updater(prev);
        const now = new Date().toISOString();
        const auditLogs = audit
          ? [
              {
                id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                time: now,
                actor: currentUserName,
                action: audit.action,
                targetTitle: audit.targetTitle,
                details: audit.details,
              },
              ...(updated.auditLogs || []),
            ].slice(0, 500)
          : updated.auditLogs || [];
        nextSnapshot = { ...updated, auditLogs, updatedAt: now };
        persistCachedStore(nextSnapshot);
        return nextSnapshot;
      });

      if (!nextSnapshot) return;
      setIsSyncing(true);
      try {
        const res = await fetch('/api/knowledge-center', {
          method: 'PUT',
          headers: withAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ data: nextSnapshot }),
        });
        if (!res.ok) {
          showToast(isEn ? 'Saved locally (server sync failed)' : 'تم الحفظ محلياً (تعذر المزامنة مع الخادم)', 'warning');
        }
      } catch {
        showToast(isEn ? 'Saved locally (offline)' : 'تم الحفظ محلياً (غير متصل)', 'warning');
      } finally {
        setIsSyncing(false);
      }
    },
    [currentUserName, isEn]
  );

  const visibleCategories = useMemo(() => {
    return [...store.categories]
      .filter((c) => {
        if (isAdmin) return true;
        if (!c.active) return false;
        return !c.visibilityRoles?.length || c.visibilityRoles.includes(kcRole);
      })
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [store.categories, isAdmin, kcRole]);

  const categoryById = useMemo(() => {
    const map = new Map<string, KcCategory>();
    for (const c of store.categories) map.set(c.id, c);
    return map;
  }, [store.categories]);

  const itemCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of store.items) {
      if (!item.active) continue;
      if (!isApprover && item.approvalStatus !== 'approved') continue;
      counts.set(item.categoryId, (counts.get(item.categoryId) || 0) + 1);
    }
    return counts;
  }, [store.items, isApprover]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return store.items
      .filter((item) => {
        if (!item.active) return false;
        if (!isApprover && item.approvalStatus !== 'approved') return false;
        const cat = categoryById.get(item.categoryId);
        if (!cat) return false;
        if (!isAdmin && (!cat.active || (cat.visibilityRoles?.length && !cat.visibilityRoles.includes(kcRole)))) {
          return false;
        }
        const blob = buildItemSearchBlob(item, cat);
        return tokens.every((t) => blob.includes(t));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [globalQuery, store.items, categoryById, isAdmin, isApprover, kcRole]);

  const latestUpdates = useMemo(() => {
    return store.items
      .filter((item) => {
        if (!item.active) return false;
        if (!isApprover && item.approvalStatus !== 'approved') return false;
        const cat = categoryById.get(item.categoryId);
        if (!cat) return false;
        if (!isAdmin && (!cat.active || (cat.visibilityRoles?.length && !cat.visibilityRoles.includes(kcRole)))) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.details?.publicationDate || a.updatedAt).getTime();
        const dateB = new Date(b.details?.publicationDate || b.updatedAt).getTime();
        return dateB - dateA;
      });
  }, [store.items, categoryById, isAdmin, isApprover, kcRole]);

  const activeTips = useMemo(() => {
    return [...store.tips].filter((t) => t.active).sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [store.tips]);

  const openCategory = (categoryId: string) => {
    setActiveView({ kind: 'category', categoryId });
    setCatQuery('');
    setActiveSubId('all');
    setStatusFilter('all');
    setTypeFilter('all');
    setSortBy('updated');
  };

  const openItem = (categoryId: string, itemId: string) => {
    setActiveView({ kind: 'item', categoryId, itemId });
  };

  const openExcelImport = (categoryId?: string) => {
    setExcelLockedCategoryId(categoryId);
    setExcelModalOpen(true);
  };

  const openContactsDirectory = () => {
    const contactsCat = store.categories.find((c) => c.type === 'contacts' || c.id === 'cat-contacts');
    if (contactsCat) {
      openCategory(contactsCat.id);
    } else {
      showToast(isEn ? 'Contacts Directory is not available' : 'دليل جهات الاتصال غير متاح حالياً', 'warning');
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedId(id);
        showToast(isEn ? 'Copied to clipboard' : 'تم النسخ بنجاح', 'success');
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      },
      () => showToast(isEn ? 'Copy failed' : 'تعذر النسخ', 'error')
    );
  };

  // Excel Bulk Import handler (Append or Upsert by Title)
  const handleExcelImport = (
    categoryId: string,
    importedItems: KcItem[],
    mode: 'append' | 'upsert',
    fileName: string
  ) => {
    const cat = categoryById.get(categoryId);
    let updatedCount = 0;
    let addedCount = 0;

    commitStore(
      (prev) => {
        if (mode === 'append') {
          addedCount = importedItems.length;
          return { ...prev, items: [...importedItems, ...prev.items] };
        }
        const nextItems = [...prev.items];
        for (const incoming of importedItems) {
          const matchIdx = nextItems.findIndex(
            (existing) =>
              existing.categoryId === categoryId &&
              existing.title.trim().toLowerCase() === incoming.title.trim().toLowerCase()
          );
          if (matchIdx !== -1) {
            updatedCount += 1;
            const prevItem = nextItems[matchIdx];
            nextItems[matchIdx] = {
              ...prevItem,
              ...incoming,
              id: prevItem.id,
              createdBy: prevItem.createdBy,
              createdAt: prevItem.createdAt,
              attachments: prevItem.attachments || [],
              relatedLinks: prevItem.relatedLinks || [],
              versionHistory: [
                {
                  version: incoming.version || prevItem.version || '1.0',
                  updatedAt: new Date().toISOString(),
                  updatedBy: currentUserName,
                  note: `Updated via Excel (${fileName})`,
                },
                ...(prevItem.versionHistory || []),
              ].slice(0, 20),
            };
          } else {
            addedCount += 1;
            nextItems.unshift(incoming);
          }
        }
        return { ...prev, items: nextItems };
      },
      {
        action: 'excel.import',
        targetTitle: cat ? (isEn ? cat.nameEn : cat.nameAr) : categoryId,
        details: `${fileName} · +${addedCount} new${updatedCount ? `, ${updatedCount} updated` : ''}`,
      }
    );

    showToast(
      isEn
        ? `Imported ${importedItems.length} rows into ${cat?.nameEn || 'section'}`
        : `تم استيراد ${importedItems.length} سجل إلى ${cat?.nameAr || 'القسم'} بنجاح`,
      'success'
    );
    setActiveView({ kind: 'category', categoryId });
  };

  // CRUD handlers
  const handleSaveCategory = (category: KcCategory, isEdit: boolean) => {
    commitStore(
      (prev) => ({
        ...prev,
        categories: isEdit
          ? prev.categories.map((c) => (c.id === category.id ? category : c))
          : [...prev.categories, category],
      }),
      {
        action: isEdit ? 'category.update' : 'category.create',
        targetTitle: isEn ? category.nameEn : category.nameAr,
      }
    );
    showToast(
      isEdit ? (isEn ? 'Section updated' : 'تم تحديث القسم') : isEn ? 'New section created' : 'تم إنشاء القسم الجديد',
      'success'
    );
  };

  const handleToggleCategoryActive = (cat: KcCategory) => {
    commitStore(
      (prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === cat.id ? { ...c, active: !c.active, updatedAt: new Date().toISOString() } : c
        ),
      }),
      {
        action: cat.active ? 'category.hide' : 'category.activate',
        targetTitle: isEn ? cat.nameEn : cat.nameAr,
      }
    );
  };

  const handleMoveCategoryOrder = (cat: KcCategory, direction: 'up' | 'down') => {
    const sorted = [...store.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    const idx = sorted.findIndex((c) => c.id === cat.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const temp = sorted[idx];
    sorted[idx] = sorted[swapIdx];
    sorted[swapIdx] = temp;
    const reordered = sorted.map((c, i) => ({ ...c, order: i + 1 }));
    commitStore((prev) => ({ ...prev, categories: reordered }), {
      action: 'category.reorder',
      targetTitle: isEn ? cat.nameEn : cat.nameAr,
    });
  };

  const handleDeleteCategory = (cat: KcCategory) => {
    setConfirmState({
      isOpen: true,
      title: isEn ? 'Delete Section' : 'حذف القسم',
      message: isEn
        ? `Are you sure you want to delete "${cat.nameEn}" and its subcategories/items? This action cannot be undone.`
        : `هل أنت متأكد من حذف قسم "${cat.nameAr}" مع جميع الأقسام الفرعية والسجلات داخله؟ لا يمكن التراجع عن هذا الإجراء.`,
      onConfirm: () => {
        commitStore(
          (prev) => ({
            ...prev,
            categories: prev.categories.filter((c) => c.id !== cat.id),
            subcategories: prev.subcategories.filter((s) => s.categoryId !== cat.id),
            items: prev.items.filter((i) => i.categoryId !== cat.id),
          }),
          { action: 'category.delete', targetTitle: isEn ? cat.nameEn : cat.nameAr }
        );
        if (activeView.kind === 'category' && activeView.categoryId === cat.id) {
          setActiveView({ kind: 'home' });
        }
        showToast(isEn ? 'Section deleted' : 'تم حذف القسم', 'success');
      },
    });
  };

  const handleSaveSubcategory = (sub: KcSubcategory, isEdit: boolean) => {
    commitStore(
      (prev) => ({
        ...prev,
        subcategories: isEdit
          ? prev.subcategories.map((s) => (s.id === sub.id ? sub : s))
          : [...prev.subcategories, sub],
      }),
      {
        action: isEdit ? 'subcategory.update' : 'subcategory.create',
        targetTitle: isEn ? sub.nameEn : sub.nameAr,
      }
    );
    showToast(isEn ? 'Subcategory saved' : 'تم حفظ القسم الفرعي', 'success');
  };

  const handleDeleteSubcategory = (sub: KcSubcategory) => {
    setConfirmState({
      isOpen: true,
      title: isEn ? 'Delete Subcategory' : 'حذف القسم الفرعي',
      message: isEn
        ? `Delete subcategory "${sub.nameEn}"? Items inside will stay in the main category.`
        : `هل تريد حذف القسم الفرعي "${sub.nameAr}"؟ ستبقى العناصر داخله في القسم الرئيسي.`,
      onConfirm: () => {
        commitStore(
          (prev) => ({
            ...prev,
            subcategories: prev.subcategories.filter((s) => s.id !== sub.id),
            items: prev.items.map((i) => (i.subcategoryId === sub.id ? { ...i, subcategoryId: undefined } : i)),
          }),
          { action: 'subcategory.delete', targetTitle: isEn ? sub.nameEn : sub.nameAr }
        );
        if (activeSubId === sub.id) setActiveSubId('all');
        showToast(isEn ? 'Subcategory deleted' : 'تم حذف القسم الفرعي', 'success');
      },
    });
  };

  const handleSaveItem = (item: KcItem, isEdit: boolean) => {
    commitStore(
      (prev) => ({
        ...prev,
        items: isEdit ? prev.items.map((i) => (i.id === item.id ? item : i)) : [item, ...prev.items],
      }),
      {
        action: isEdit ? 'item.update' : 'item.create',
        targetTitle: item.title,
        details: `v${item.version || '1.0'} · ${item.approvalStatus}`,
      }
    );
    showToast(
      isEdit ? (isEn ? 'Item updated' : 'تم تحديث السجل') : isEn ? 'Item added' : 'تمت إضافة السجل بنجاح',
      'success'
    );
  };

  const handleApproveItem = (item: KcItem) => {
    commitStore(
      (prev) => ({
        ...prev,
        items: prev.items.map((i) =>
          i.id === item.id
            ? { ...i, approvalStatus: 'approved', updatedAt: new Date().toISOString(), updatedBy: currentUserName }
            : i
        ),
      }),
      { action: 'item.approve', targetTitle: item.title }
    );
    showToast(isEn ? 'Content approved & published' : 'تم اعتماد المحتوى ونشره', 'success');
  };

  const handleDeleteItem = (item: KcItem) => {
    setConfirmState({
      isOpen: true,
      title: isEn ? 'Delete Entry' : 'حذف السجل',
      message: isEn
        ? `Are you sure you want to permanently delete "${item.title}"?`
        : `هل أنت متأكد من حذف "${item.title}" نهائياً؟`,
      onConfirm: () => {
        commitStore(
          (prev) => ({
            ...prev,
            items: prev.items.filter((i) => i.id !== item.id),
          }),
          { action: 'item.delete', targetTitle: item.title }
        );
        if (activeView.kind === 'item' && activeView.itemId === item.id) {
          setActiveView({ kind: 'category', categoryId: item.categoryId });
        }
        showToast(isEn ? 'Entry deleted' : 'تم حذف السجل', 'success');
      },
    });
  };

  const handleSaveTip = (tip: KcTip, isEdit: boolean) => {
    commitStore(
      (prev) => ({
        ...prev,
        tips: isEdit ? prev.tips.map((t) => (t.id === tip.id ? tip : t)) : [...prev.tips, tip],
      }),
      { action: isEdit ? 'tip.update' : 'tip.create', targetTitle: isEn ? tip.textEn : tip.textAr }
    );
    showToast(isEn ? 'Tip saved' : 'تم حفظ النصيحة', 'success');
  };

  const handleDeleteTip = (tip: KcTip) => {
    setConfirmState({
      isOpen: true,
      title: isEn ? 'Delete Tip' : 'حذف النصيحة',
      message: isEn ? 'Remove this helpful tip from the portal?' : 'هل تريد حذف هذه النصيحة التشغيلية؟',
      onConfirm: () => {
        commitStore(
          (prev) => ({
            ...prev,
            tips: prev.tips.filter((t) => t.id !== tip.id),
          }),
          { action: 'tip.delete', targetTitle: isEn ? tip.textEn : tip.textAr }
        );
        showToast(isEn ? 'Tip removed' : 'تم حذف النصيحة', 'success');
      },
    });
  };

  const activeCategory =
    activeView.kind === 'category' || activeView.kind === 'item'
      ? categoryById.get(activeView.categoryId) || null
      : null;

  const activeCategorySubs = useMemo(() => {
    if (!activeCategory) return [];
    return store.subcategories
      .filter((s) => s.categoryId === activeCategory.id && s.active)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [store.subcategories, activeCategory]);

  const activeCategoryItems = useMemo(() => {
    if (!activeCategory) return [];
    const q = catQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const filtered = store.items.filter((item) => {
      if (item.categoryId !== activeCategory.id || !item.active) return false;
      if (!isApprover && item.approvalStatus !== 'approved') return false;
      if (statusFilter !== 'all' && item.approvalStatus !== statusFilter) return false;
      if (activeSubId !== 'all' && item.subcategoryId !== activeSubId) return false;
      if (typeFilter !== 'all') {
        if (activeCategory.type === 'references' && item.details?.referenceType !== typeFilter) return false;
        if (activeCategory.type === 'templates' && item.details?.templateType !== typeFilter) return false;
        if (activeCategory.type === 'announcements' && item.details?.announcementType !== typeFilter) return false;
      }
      if (tokens.length > 0) {
        const blob = buildItemSearchBlob(item, activeCategory);
        if (!tokens.every((t) => blob.includes(t))) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'review') {
        const ra = a.reviewDate ? new Date(a.reviewDate).getTime() : Number.MAX_SAFE_INTEGER;
        const rb = b.reviewDate ? new Date(b.reviewDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ra - rb;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [activeCategory, store.items, isApprover, statusFilter, activeSubId, typeFilter, catQuery, sortBy]);

  const activeItem =
    activeView.kind === 'item' ? store.items.find((i) => i.id === activeView.itemId) || null : null;

  const approvalBadge = (status: KcItem['approvalStatus']) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-[10px] font-semibold">
          <CheckCircle2 className="w-3 h-3" />
          {isEn ? 'Approved' : 'معتمد'}
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-400/30 text-[10px] font-semibold">
          <Clock className="w-3 h-3" />
          {isEn ? 'Pending' : 'قيد المراجعة'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-500/20 text-slate-300 border border-slate-400/25 text-[10px] font-semibold">
        {isEn ? 'Draft' : 'مسودة'}
      </span>
    );
  };

  // Shared oceanic navy-glass surface tokens matching the rest of the portal
  const glassCard =
    'rounded-2xl bg-gradient-to-br from-[#073A5B]/82 via-[#062E4B]/82 to-[#042238]/88 border border-[#38BDF8]/25 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(186,230,253,0.12)] backdrop-blur-xl';

  return (
    <div
      dir={dir}
      className="min-h-[calc(100vh-5rem)] rounded-2xl bg-gradient-to-br from-[#052942]/92 via-[#042036]/92 to-[#03192B]/95 border border-[#38BDF8]/28 overflow-hidden shadow-[0_18px_48px_-14px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(186,230,253,0.12)] backdrop-blur-xl text-slate-100"
    >
      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* =============================================================== */}
        {/* HOME VIEW                                                       */}
        {/* =============================================================== */}
        {activeView.kind === 'home' && (
          <>
            {/* Hero Welcome Banner */}
            <section className={`relative ${glassCard} overflow-hidden`}>
              <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#00AEC7] via-[#38BDF8] to-emerald-400" />
              <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-6 p-6 sm:p-8 lg:p-10">
                <div className="lg:col-span-7 space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs sm:text-sm font-semibold text-cyan-300 tracking-wide">
                      {isEn ? 'Welcome to' : 'مرحباً بك في'}
                    </p>
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight leading-tight">
                      {isEn ? 'Support & Systems Hub' : 'دليل الأنظمة والدعم'}
                    </h1>
                    <p className="text-sm font-medium text-sky-200/75 pt-1">
                      {isEn ? 'Find  •  Learn  •  Get Help' : 'ابحث  •  تعلّم  •  احصل على المساعدة'}
                    </p>
                  </div>

                  {/* Prominent Centralized Search Bar */}
                  <div className="relative max-w-2xl pt-2">
                    <Search
                      className={`w-5 h-5 text-cyan-300/80 absolute top-1/2 -translate-y-1/2 mt-1 ${
                        isEn ? 'left-4' : 'right-4'
                      }`}
                    />
                    <input
                      type="text"
                      value={globalQuery}
                      onChange={(e) => setGlobalQuery(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search for systems, contacts, procedures...'
                          : 'ابحث عن الأنظمة، جهات الاتصال، الإجراءات، الأكواد...'
                      }
                      className={`w-full h-12 sm:h-13 rounded-xl border border-[#38BDF8]/35 bg-[#031B2E]/85 focus:bg-[#021526] text-sm text-white placeholder:text-sky-200/45 focus:outline-none focus:ring-2 focus:ring-cyan-400/40 focus:border-cyan-400 shadow-inner transition-all ${
                        isEn ? 'pl-12 pr-10' : 'pr-12 pl-10'
                      }`}
                    />
                    {globalQuery && (
                      <button
                        type="button"
                        onClick={() => setGlobalQuery('')}
                        className={`w-7 h-7 rounded-lg hover:bg-white/10 text-sky-200 flex items-center justify-center absolute top-1/2 -translate-y-1/2 mt-1 cursor-pointer ${
                          isEn ? 'right-3' : 'left-3'
                        }`}
                        aria-label={isEn ? 'Clear search' : 'مسح البحث'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 3D Animated System Logo & AMAN Showcase */}
                <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
                  <div className="group relative [perspective:1400px] py-4">
                    {/* Breathing ambient glow & floor shadow */}
                    <div
                      aria-hidden="true"
                      className="kc-logo-glow-pulse pointer-events-none absolute -inset-4 rounded-[36px] bg-[radial-gradient(circle_at_50%_45%,rgba(0,213,229,0.42),rgba(8,102,255,0.24)_50%,transparent_78%)] blur-2xl"
                    />
                    <div
                      aria-hidden="true"
                      className="kc-logo-shadow-breathe pointer-events-none absolute -bottom-2 inset-x-8 h-5 rounded-full bg-black/75 blur-xl"
                    />

                    {/* Continuously floating & tilting 3D Extruded Glass Emblem Card */}
                    <div className="kc-logo-3d-float relative hover:scale-[1.03] transition-transform duration-300">
                      {/* Extruded back depth layers */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[28px] bg-[#011322] border border-cyan-400/35 shadow-2xl"
                        style={{ transform: 'translateZ(-16px) translateY(7px)' }}
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-[#006A9E]/90 to-[#03243E]/95 border border-cyan-300/45"
                        style={{ transform: 'translateZ(-8px) translateY(3.5px)' }}
                      />

                      {/* Front glossy 3D glass face — razor sharp vectors & typography */}
                      <div className="relative rounded-[28px] px-7 py-6 sm:px-9 sm:py-7 bg-gradient-to-br from-[#083B5E] via-[#042642] to-[#02172B] border-2 border-cyan-300/55 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.4),inset_0_-10px_24px_rgba(0,181,197,0.2)] flex flex-col items-center gap-4 overflow-hidden [backface-visibility:hidden]">
                        {/* Sweeping glass light sheen */}
                        <div
                          aria-hidden="true"
                          className="kc-logo-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/22 to-transparent"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-6 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-200 to-transparent"
                        />

                        {/* High-contrast Medallion for crisp TOOL Emblem */}
                        <div className="relative w-28 h-24 sm:w-32 sm:h-26 rounded-2xl bg-[#021323]/90 border border-cyan-300/45 shadow-[inset_0_2px_10px_rgba(0,213,229,0.22),0_10px_24px_-6px_rgba(0,0,0,0.65)] flex items-center justify-center">
                          <div
                            aria-hidden="true"
                            className="kc-logo-glow-pulse absolute inset-2 rounded-full bg-cyan-400/25 blur-lg"
                          />
                          <ToolLogoMark className="relative w-22 h-18 sm:w-24 sm:h-20" />
                        </div>

                        {/* Crisp Official AMAN | TOOL Lockup */}
                        <div className="relative pt-0.5 flex flex-col items-center">
                          <AmanToolLogo
                            variant="dark"
                            size="md"
                            systemName="TOOL"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Live Global Search Results */}
            {globalQuery.trim().length > 0 && (
              <section className={`${glassCard} p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-2 border-b border-[#38BDF8]/15 pb-3">
                  <h2 className="text-sm font-bold text-white">
                    {isEn ? 'Search Results' : 'نتائج البحث'}{' '}
                    <span className="text-cyan-300 font-medium tabular-nums">({searchResults.length})</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGlobalQuery('')}
                    className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Clear' : 'مسح'}
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <Search className="w-8 h-8 text-sky-300/35 mx-auto" />
                    <p className="text-sm font-bold text-white">
                      {isEn ? 'No verified information found.' : 'لم يتم العثور على معلومات موثّقة.'}
                    </p>
                    <p className="text-xs text-sky-200/65">
                      {isEn
                        ? 'Try different keywords, or import verified records via Excel.'
                        : 'جرّب كلمات بحث أخرى، أو ارفع البيانات الموثّقة عبر شيت إكسيل داخل القسم المختص.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#38BDF8]/12">
                    {searchResults.map((item) => {
                      const cat = categoryById.get(item.categoryId);
                      const accent = KC_ACCENT_STYLES[cat?.accent || 'navy'];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openItem(item.categoryId, item.id)}
                          className="w-full py-3 px-2.5 -mx-2.5 rounded-xl hover:bg-white/6 text-start flex items-start justify-between gap-4 cursor-pointer transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-white">{item.title}</span>
                              {cat && (
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${accent.softBadge}`}>
                                  {isEn ? cat.nameEn : cat.nameAr}
                                </span>
                              )}
                              {item.details?.code && (
                                <span className="px-2 py-0.5 rounded-md bg-white/10 text-cyan-200 font-mono text-[10px]">
                                  {item.details.code}
                                </span>
                              )}
                            </div>
                            {item.summary && <p className="text-xs text-sky-100/75 line-clamp-2">{item.summary}</p>}
                            <div className="text-[11px] text-sky-200/50">
                              {isEn ? 'Last updated:' : 'آخر تحديث:'} {formatKcDate(item.updatedAt, isEn)}
                            </div>
                          </div>
                          <NavArrow className="w-4 h-4 text-cyan-300 shrink-0 mt-1" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Dynamic Knowledge Categories Grid */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    {isEn ? 'Knowledge Categories' : 'أقسام مركز المعرفة'}
                  </h2>
                  <p className="text-xs text-sky-200/70">
                    {isEn
                      ? 'Browse verified systems, contacts, operational guides, references, templates, and updates.'
                      : 'تصفح الأنظمة المعتمدة وجهات الاتصال وإجراءات التشغيل والمراجع والنماذج والتحديثات.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openExcelImport(undefined)}
                      className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>{isEn ? 'Import Excel Sheet' : 'رفع شيت إكسيل'}</span>
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setActiveView({ kind: 'audit' })}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/30 bg-white/5 hover:bg-white/10 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Audit Log' : 'سجل التغييرات'}</span>
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(null);
                        setCatModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-cyan-900/40 cursor-pointer transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isEn ? 'Add New Section' : 'إضافة قسم جديد'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleCategories.map((cat, idx) => {
                  const Icon = KC_ICON_MAP[cat.icon] || BookOpen;
                  const style = KC_ACCENT_STYLES[cat.accent] || KC_ACCENT_STYLES.navy;
                  const count = itemCountByCategory.get(cat.id) || 0;
                  return (
                    <div
                      key={cat.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openCategory(cat.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openCategory(cat.id);
                        }
                      }}
                      className={`group relative ${glassCard} ${style.hoverBorder} hover:translate-y-[-2px] transition-all cursor-pointer overflow-hidden flex flex-col ${
                        !cat.active ? 'opacity-60' : ''
                      }`}
                    >
                      <div className={`h-1 w-full ${style.topBorder}`} />
                      <div className="p-5 flex-1 flex flex-col gap-4">
                        <div className="flex items-start justify-between gap-3">
                          {cat.imageUrl ? (
                            <img
                              src={cat.imageUrl}
                              alt={isEn ? cat.nameEn : cat.nameAr}
                              className="w-12 h-12 rounded-xl object-cover border border-[#38BDF8]/30 shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-12 h-12 rounded-xl ${style.iconBg} ${style.iconText} flex items-center justify-center shrink-0`}
                            >
                              <Icon className="w-6 h-6" />
                            </div>
                          )}

                          <div
                            className="flex items-center gap-0.5 opacity-85 group-hover:opacity-100"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openExcelImport(cat.id)}
                                title={isEn ? 'Upload Excel into this section' : 'رفع إكسيل داخل هذا القسم'}
                                className="p-1.5 rounded-lg hover:bg-emerald-500/20 text-emerald-300 cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleMoveCategoryOrder(cat, 'up')}
                                  disabled={idx === 0}
                                  title={isEn ? 'Move up' : 'تحريك لأعلى'}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200/75 disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveCategoryOrder(cat, 'down')}
                                  disabled={idx === visibleCategories.length - 1}
                                  title={isEn ? 'Move down' : 'تحريك لأسفل'}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200/75 disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleCategoryActive(cat)}
                                  title={
                                    cat.active
                                      ? isEn
                                        ? 'Hide section'
                                        : 'إخفاء القسم'
                                      : isEn
                                      ? 'Activate section'
                                      : 'تفعيل القسم'
                                  }
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200/75 cursor-pointer"
                                >
                                  {cat.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCat(cat);
                                    setCatModalOpen(true);
                                  }}
                                  title={isEn ? 'Edit section' : 'تعديل القسم'}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-300 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat)}
                                  title={isEn ? 'Delete section' : 'حذف القسم'}
                                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-white group-hover:text-cyan-200 transition-colors">
                              {isEn ? cat.nameEn : cat.nameAr}
                            </h3>
                            {!cat.active && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-500/30 text-slate-200 text-[10px] font-semibold">
                                {isEn ? 'Hidden' : 'مخفي'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-sky-100/70 leading-relaxed">
                            {isEn ? cat.descriptionEn : cat.descriptionAr}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-[#38BDF8]/15">
                          <span className="text-[11px] font-semibold text-sky-200/75 tabular-nums">
                            {count}{' '}
                            {isEn ? (count === 1 ? 'item' : 'items') : count === 1 ? 'عنصر' : 'عناصر'}
                          </span>
                          <span className="w-8 h-8 rounded-lg bg-white/8 group-hover:bg-[#00AEC7] text-cyan-300 group-hover:text-white flex items-center justify-center transition-colors">
                            <NavArrow className="w-4 h-4" />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Three Bottom Dashboard Panels */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
              {/* Panel 1: Latest Updates */}
              <div className={`${glassCard} p-5 flex flex-col`}>
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#38BDF8]/15">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                      <Bell className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      {isEn ? 'Latest Updates' : 'آخر التحديثات'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView({ kind: 'updates' })}
                    className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
                  >
                    {isEn ? 'View All' : 'عرض الكل'}
                  </button>
                </div>

                <div className="flex-1 space-y-2.5">
                  {latestUpdates.length === 0 ? (
                    <div className="py-6 text-center text-xs text-sky-200/60">
                      {isEn ? 'No updates or announcements published yet.' : 'لم يتم نشر تحديثات أو إعلانات بعد.'}
                    </div>
                  ) : (
                    latestUpdates.slice(0, 4).map((u) => {
                      const cat = categoryById.get(u.categoryId);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => openItem(u.categoryId, u.id)}
                          className="w-full text-start p-2.5 rounded-xl hover:bg-white/7 border border-transparent hover:border-[#38BDF8]/25 transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-bold text-white line-clamp-1">{u.title}</div>
                          <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-sky-200/65">
                            <span className="truncate">{cat ? (isEn ? cat.nameEn : cat.nameAr) : ''}</span>
                            <span className="shrink-0 tabular-nums">
                              {formatKcDate(u.details?.publicationDate || u.updatedAt, isEn)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Panel 2: Helpful Tips */}
              <div className={`${glassCard} p-5 flex flex-col`}>
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#38BDF8]/15">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center">
                      <Lightbulb className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      {isEn ? 'Helpful Tips' : 'نصائح وإرشادات سريعة'}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTip(null);
                          setTipModalOpen(true);
                        }}
                        className="p-1 rounded-md hover:bg-white/10 text-cyan-300 cursor-pointer"
                        title={isEn ? 'Add Tip' : 'إضافة نصيحة'}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveView({ kind: 'tips' })}
                      className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
                    >
                      {isEn ? 'View All' : 'عرض الكل'}
                    </button>
                  </div>
                </div>

                <ul className="flex-1 space-y-2.5">
                  {activeTips.slice(0, 3).map((tip) => (
                    <li
                      key={tip.id}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/18"
                    >
                      <span className="text-xs text-sky-100/85 leading-relaxed">
                        {isEn ? tip.textEn : tip.textAr}
                      </span>
                      {isAdmin && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTip(tip);
                              setTipModalOpen(true);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-sky-200 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTip(tip)}
                            className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                  {activeTips.length === 0 && (
                    <li className="py-6 text-center text-xs text-sky-200/60">
                      {isEn ? 'No tips configured yet.' : 'لا توجد نصائح مضافة حالياً.'}
                    </li>
                  )}
                </ul>
              </div>

              {/* Panel 3: Quick Contact */}
              <div className="rounded-2xl bg-gradient-to-br from-[#007B9A]/65 via-[#073A5B]/90 to-[#042138]/95 border border-cyan-400/35 shadow-[0_12px_32px_-12px_rgba(0,174,199,0.4)] p-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-cyan-400/20 border border-cyan-300/35 flex items-center justify-center">
                      <Headphones className="w-5 h-5 text-cyan-200" />
                    </div>
                    <button
                      type="button"
                      onClick={openContactsDirectory}
                      className="text-xs font-semibold text-cyan-200 hover:text-white hover:underline cursor-pointer"
                    >
                      {isEn ? 'View All' : 'عرض الكل'}
                    </button>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {isEn ? 'Need assistance?' : 'هل تحتاج إلى مساعدة؟'}
                    </h3>
                    <p className="text-xs text-sky-100/80 leading-relaxed mt-1">
                      {isEn
                        ? 'Find the responsible support team, phone number, email, and escalation contacts in our directory.'
                        : 'اعثر بسرعة على الفريق المسؤول وأرقام التواصل والبريد الإلكتروني وجهات التصعيد من خلال الدليل.'}
                    </p>
                  </div>
                </div>

                <div className="pt-5">
                  <button
                    type="button"
                    onClick={openContactsDirectory}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-500 hover:from-[#00C4E0] hover:to-sky-400 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md shadow-cyan-950/50"
                  >
                    <span>{isEn ? 'Contact Support' : 'التواصل مع الدعم'}</span>
                    <NavArrow className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* =============================================================== */}
        {/* CATEGORY DETAILS VIEW                                           */}
        {/* =============================================================== */}
        {activeView.kind === 'category' &&
          activeCategory &&
          (() => {
            const CatIcon = KC_ICON_MAP[activeCategory.icon] || BookOpen;
            const accent = KC_ACCENT_STYLES[activeCategory.accent] || KC_ACCENT_STYLES.navy;
            return (
              <div className="space-y-5">
                {/* Breadcrumb */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-sky-200/75">
                    <button
                      type="button"
                      onClick={() => setActiveView({ kind: 'home' })}
                      className="font-semibold text-cyan-300 hover:underline cursor-pointer"
                    >
                      {isEn ? 'Home' : 'مركز المعرفة'}
                    </button>
                    <CrumbChevron className="w-3.5 h-3.5 text-sky-200/40" />
                    <span className="font-bold text-white">
                      {isEn ? activeCategory.nameEn : activeCategory.nameAr}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveView({ kind: 'home' })}
                    className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <BackArrow className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Back' : 'رجوع'}</span>
                  </button>
                </div>

                {/* Category Banner with Excel Upload / Template / Export */}
                <section className={`${glassCard} overflow-hidden`}>
                  <div className={`h-1 ${accent.topBorder}`} />
                  <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      {activeCategory.imageUrl ? (
                        <img
                          src={activeCategory.imageUrl}
                          alt={isEn ? activeCategory.nameEn : activeCategory.nameAr}
                          className="w-14 h-14 rounded-xl object-cover border border-[#38BDF8]/30 shrink-0"
                        />
                      ) : (
                        <div
                          className={`w-14 h-14 rounded-xl ${accent.iconBg} ${accent.iconText} flex items-center justify-center shrink-0`}
                        >
                          <CatIcon className="w-7 h-7" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-white">
                          {isEn ? activeCategory.nameEn : activeCategory.nameAr}
                        </h1>
                        <p className="text-xs sm:text-sm text-sky-100/75 mt-0.5">
                          {isEn ? activeCategory.descriptionEn : activeCategory.descriptionAr}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => downloadCategoryExcelTemplate(activeCategory, isEn)}
                            className="px-3 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-sky-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            title={isEn ? 'Download ready Excel template' : 'تحميل نموذج Excel جاهز'}
                          >
                            <Download className="w-3.5 h-3.5 text-cyan-300" />
                            <span>{isEn ? 'Excel Template' : 'نموذج Excel'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openExcelImport(activeCategory.id)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                            <span>{isEn ? 'Import Excel' : 'رفع Excel'}</span>
                          </button>
                        </>
                      )}

                      {activeCategoryItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            exportCategoryItemsToExcel(
                              activeCategory,
                              activeCategoryItems,
                              activeCategorySubs,
                              isEn
                            )
                          }
                          className="px-3 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-sky-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-300" />
                          <span>{isEn ? 'Export' : 'تصدير'}</span>
                        </button>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSub(null);
                              setSubModalOpen(true);
                            }}
                            className="px-3 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Add Subcategory' : 'قسم فرعي'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCat(activeCategory);
                              setCatModalOpen(true);
                            }}
                            className="px-3 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-sky-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit' : 'تعديل القسم'}</span>
                          </button>
                        </>
                      )}

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(null);
                            setItemModalOpen(true);
                          }}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-cyan-950/40 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{isEn ? 'Add New' : 'إضافة جديد'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Subcategory Filter Tabs */}
                  {activeCategorySubs.length > 0 && (
                    <div className="px-5 sm:px-6 pb-4 flex flex-wrap items-center gap-2 border-t border-[#38BDF8]/15 pt-3">
                      <button
                        type="button"
                        onClick={() => setActiveSubId('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          activeSubId === 'all'
                            ? 'bg-[#00AEC7] text-white'
                            : 'bg-[#031B2E]/70 text-sky-200/80 hover:bg-white/10'
                        }`}
                      >
                        {isEn ? 'All' : 'الكل'}
                      </button>
                      {activeCategorySubs.map((sub) => (
                        <div
                          key={sub.id}
                          className="inline-flex items-center rounded-lg overflow-hidden border border-[#38BDF8]/25"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveSubId(sub.id)}
                            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                              activeSubId === sub.id
                                ? 'bg-[#00AEC7] text-white'
                                : 'bg-[#031B2E]/70 text-sky-100 hover:bg-white/10'
                            }`}
                          >
                            {isEn ? sub.nameEn : sub.nameAr}
                          </button>
                          {isAdmin && (
                            <div className="flex items-center bg-[#021424] border-s border-[#38BDF8]/20 px-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSub(sub);
                                  setSubModalOpen(true);
                                }}
                                className="p-1 text-sky-200/75 hover:text-cyan-300 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubcategory(sub)}
                                className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Category Search, Filter & Sort Toolbar */}
                <section className="rounded-xl bg-[#042138]/85 border border-[#38BDF8]/22 p-3.5 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search
                      className={`w-4 h-4 text-cyan-300/70 absolute top-1/2 -translate-y-1/2 ${
                        isEn ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="text"
                      value={catQuery}
                      onChange={(e) => setCatQuery(e.target.value)}
                      placeholder={
                        activeCategory.type === 'contacts'
                          ? isEn
                            ? 'Search by team, name, responsibility, or request type...'
                            : 'ابحث بالاسم أو الفريق أو المسؤولية أو نوع الطلب...'
                          : isEn
                          ? 'Search within this category...'
                          : 'ابحث داخل هذا القسم...'
                      }
                      className={`w-full h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 focus:bg-[#021424] text-xs text-white placeholder-sky-200/45 focus:outline-none focus:ring-2 focus:ring-cyan-400/35 ${
                        isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                      }`}
                    />
                  </div>

                  {activeCategory.type === 'references' && (
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 text-xs text-sky-100"
                    >
                      <option value="all" className="bg-[#042036]">{isEn ? 'All Reference Types' : 'كل أنواع المراجع'}</option>
                      {KC_REFERENCE_TYPES.map((rt) => (
                        <option key={rt} value={rt} className="bg-[#042036]">{rt}</option>
                      ))}
                    </select>
                  )}

                  {activeCategory.type === 'templates' && (
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 text-xs text-sky-100"
                    >
                      <option value="all" className="bg-[#042036]">{isEn ? 'All Template Types' : 'كل أنواع النماذج'}</option>
                      {KC_TEMPLATE_TYPES.map((tt) => (
                        <option key={tt} value={tt} className="bg-[#042036]">{tt}</option>
                      ))}
                    </select>
                  )}

                  {activeCategory.type === 'announcements' && (
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 text-xs text-sky-100"
                    >
                      <option value="all" className="bg-[#042036]">{isEn ? 'All Types' : 'كل الأنواع'}</option>
                      {KC_ANNOUNCEMENT_TYPES.map((at) => (
                        <option key={at} value={at} className="bg-[#042036]">{at}</option>
                      ))}
                    </select>
                  )}

                  {isApprover && (
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 text-xs text-sky-100"
                    >
                      <option value="all" className="bg-[#042036]">{isEn ? 'All Statuses' : 'كل الحالات'}</option>
                      <option value="approved" className="bg-[#042036]">{isEn ? 'Approved' : 'معتمد'}</option>
                      <option value="pending" className="bg-[#042036]">{isEn ? 'Pending' : 'قيد المراجعة'}</option>
                      <option value="draft" className="bg-[#042036]">{isEn ? 'Draft' : 'مسودة'}</option>
                    </select>
                  )}

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="h-9 rounded-lg border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 text-xs text-sky-100"
                  >
                    <option value="updated" className="bg-[#042036]">{isEn ? 'Sort: Last Updated' : 'الترتيب: الأحدث'}</option>
                    <option value="title" className="bg-[#042036]">{isEn ? 'Sort: Title' : 'الترتيب: الاسم'}</option>
                    <option value="review" className="bg-[#042036]">{isEn ? 'Sort: Review Date' : 'الترتيب: تاريخ المراجعة'}</option>
                  </select>
                </section>

                {/* Category Content List */}
                {activeCategoryItems.length === 0 ? (
                  <div className={`${glassCard} p-12 text-center space-y-3`}>
                    <CatIcon className="w-10 h-10 text-sky-300/35 mx-auto" />
                    <h3 className="text-sm font-bold text-white">
                      {catQuery.trim()
                        ? isEn
                          ? 'No verified information found.'
                          : 'لم يتم العثور على معلومات موثّقة.'
                        : isEn
                        ? 'No entries added yet.'
                        : 'لا توجد بيانات مضافة في هذا القسم حتى الآن.'}
                    </h3>
                    <p className="text-xs text-sky-200/70 max-w-md mx-auto">
                      {isEn
                        ? 'Add entries manually or import an Excel sheet (.xlsx, .xls, .csv) to populate this section quickly.'
                        : 'أضف السجلات يدوياً أو ارفع شيت إكسيل (.xlsx / .xls / .csv) لإضافة كافة بيانات القسم دفعة واحدة.'}
                    </p>
                    {canEdit && !catQuery.trim() && (
                      <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => openExcelImport(activeCategory.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          <span>{isEn ? 'Upload Excel Sheet' : 'رفع شيت إكسيل'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(null);
                            setItemModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 text-white text-xs font-bold hover:from-[#00C4E0] hover:to-sky-500 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{isEn ? 'Add First Entry' : 'إضافة أول سجل'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeCategoryItems.map((item) => {
                      const expired = isReviewExpired(item.reviewDate);
                      const d = item.details || {};
                      const launchUrl = isSafeHttpUrl(d.systemUrl)
                        ? d.systemUrl
                        : isSafeHttpUrl(d.prodUrl)
                        ? d.prodUrl
                        : undefined;

                      return (
                        <div
                          key={item.id}
                          className={`${glassCard} hover:border-cyan-400/50 transition-all p-5 flex flex-col gap-3`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openItem(activeCategory.id, item.id)}
                                  className="text-sm sm:text-base font-bold text-white hover:text-cyan-300 text-start cursor-pointer"
                                >
                                  {item.title}
                                </button>
                                {item.priority === 'Urgent' && (
                                  <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-400/35 text-[10px] font-bold">
                                    {isEn ? 'Urgent' : 'عاجل'}
                                  </span>
                                )}
                                {item.priority === 'Important' && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[10px] font-bold">
                                    {isEn ? 'Important' : 'مهم'}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {approvalBadge(item.approvalStatus)}
                                {d.referenceType && (
                                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-200 border border-indigo-400/25 text-[10px] font-semibold">
                                    {d.referenceType}
                                  </span>
                                )}
                                {d.templateType && (
                                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-sky-100 text-[10px] font-semibold">
                                    {d.templateType}
                                  </span>
                                )}
                                {d.announcementType && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-200 border border-amber-400/25 text-[10px] font-semibold">
                                    {d.announcementType}
                                  </span>
                                )}
                                {expired && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                                    <AlertTriangle className="w-3 h-3" />
                                    {isEn ? 'Review Due' : 'يستحق المراجعة'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {canEdit && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItem(item);
                                    setItemModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-300 cursor-pointer"
                                  title={isEn ? 'Edit' : 'تعديل'}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item)}
                                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                                  title={isEn ? 'Delete' : 'حذف'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {item.summary && (
                            <p className="text-xs text-sky-100/75 leading-relaxed line-clamp-2">{item.summary}</p>
                          )}

                          {activeCategory.type === 'systems' && (d.systemOwner || d.responsibleTeam || d.supportContact) && (
                            <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#031B2E]/65 border border-[#38BDF8]/18 rounded-xl p-3">
                              {d.systemOwner && (
                                <div>
                                  <span className="text-sky-200/55 block">{isEn ? 'Owner' : 'المالك'}</span>
                                  <span className="font-semibold text-white">{d.systemOwner}</span>
                                </div>
                              )}
                              {d.responsibleTeam && (
                                <div>
                                  <span className="text-sky-200/55 block">{isEn ? 'Team' : 'الفريق'}</span>
                                  <span className="font-semibold text-white">{d.responsibleTeam}</span>
                                </div>
                              )}
                              {d.supportContact && (
                                <div className="col-span-2">
                                  <span className="text-sky-200/55">{isEn ? 'Support: ' : 'الدعم: '}</span>
                                  <span className="font-semibold text-cyan-200">{d.supportContact}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {activeCategory.type === 'contacts' && (
                            <div className="space-y-1.5 text-xs bg-[#031B2E]/65 border border-[#38BDF8]/18 rounded-xl p-3">
                              {(d.jobTitle || d.department) && (
                                <div className="font-semibold text-cyan-200">
                                  {[d.jobTitle, d.department].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {d.areaOfResponsibility && (
                                <div className="text-[11px] text-sky-100/75">{d.areaOfResponsibility}</div>
                              )}
                              <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                                {d.phone && (
                                  <a
                                    href={`tel:${d.phone}`}
                                    className="inline-flex items-center gap-1 font-mono text-sky-100 hover:text-cyan-300"
                                  >
                                    <Phone className="w-3 h-3" /> {d.phone}
                                  </a>
                                )}
                                {d.email && (
                                  <a
                                    href={`mailto:${d.email}`}
                                    className="inline-flex items-center gap-1 text-sky-100 hover:text-cyan-300"
                                  >
                                    <Mail className="w-3 h-3" /> {d.email}
                                  </a>
                                )}
                              </div>
                            </div>
                          )}

                          {activeCategory.type === 'references' && (d.code || d.meaning) && (
                            <div className="bg-[#031B2E]/65 border border-[#38BDF8]/18 rounded-xl p-3 space-y-1">
                              {d.code && <div className="font-mono text-xs font-bold text-cyan-300">{d.code}</div>}
                              {d.meaning && <div className="text-xs text-sky-100/80 line-clamp-2">{d.meaning}</div>}
                            </div>
                          )}

                          {activeCategory.type === 'procedures' && d.steps && d.steps.length > 0 && (
                            <div className="text-[11px] font-semibold text-cyan-200 bg-[#031B2E]/65 border border-[#38BDF8]/18 rounded-xl px-3 py-2">
                              {isEn ? `${d.steps.length} documented steps` : `${d.steps.length} خطوات موثّقة`}
                              {d.responsibleTeam ? ` · ${d.responsibleTeam}` : ''}
                            </div>
                          )}

                          <div className="mt-auto pt-3 border-t border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-sky-200/55">
                              {isEn ? 'Updated:' : 'آخر تحديث:'} {formatKcDate(item.updatedAt, isEn)}
                              {item.version ? ` · v${item.version}` : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              {launchUrl && (
                                <a
                                  href={launchUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>{isEn ? 'Open System' : 'فتح النظام'}</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openItem(activeCategory.id, item.id)}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-[#00AEC7] text-cyan-200 hover:text-white border border-cyan-400/30 font-semibold transition-colors cursor-pointer"
                              >
                                {isEn ? 'View Details' : 'عرض التفاصيل'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

        {/* =============================================================== */}
        {/* ITEM DETAILS VIEW                                               */}
        {/* =============================================================== */}
        {activeView.kind === 'item' &&
          activeCategory &&
          activeItem &&
          (() => {
            const d = activeItem.details || {};
            const expired = isReviewExpired(activeItem.reviewDate);
            const envLinks = [
              { label: isEn ? 'System URL' : 'الرابط الرئيسي', url: d.systemUrl },
              { label: isEn ? 'Production URL' : 'الإنتاج (Prod)', url: d.prodUrl },
              { label: isEn ? 'UAT URL' : 'الاختبار (UAT)', url: d.uatUrl },
              { label: isEn ? 'DR URL' : 'الطوارئ (DR)', url: d.drUrl },
            ].filter((l) => isSafeHttpUrl(l.url));

            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200/75">
                    <button
                      type="button"
                      onClick={() => setActiveView({ kind: 'home' })}
                      className="font-semibold text-cyan-300 hover:underline cursor-pointer"
                    >
                      {isEn ? 'Home' : 'مركز المعرفة'}
                    </button>
                    <CrumbChevron className="w-3.5 h-3.5 text-sky-200/40" />
                    <button
                      type="button"
                      onClick={() => openCategory(activeCategory.id)}
                      className="font-semibold text-cyan-300 hover:underline cursor-pointer"
                    >
                      {isEn ? activeCategory.nameEn : activeCategory.nameAr}
                    </button>
                    <CrumbChevron className="w-3.5 h-3.5 text-sky-200/40" />
                    <span className="font-bold text-white">{activeItem.title}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openCategory(activeCategory.id)}
                    className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <BackArrow className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Back' : 'رجوع'}</span>
                  </button>
                </div>

                {expired && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-rose-200">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {isEn
                        ? `This content passed its scheduled review date (${formatKcDate(activeItem.reviewDate, true)}). Please verify accuracy.`
                        : `تجاوز هذا المحتوى تاريخ المراجعة المجدول (${formatKcDate(activeItem.reviewDate, false)}). يرجى التحقق من تحديث البيانات.`}
                    </span>
                  </div>
                )}

                <div className={`${glassCard} overflow-hidden`}>
                  <div className="p-6 border-b border-[#38BDF8]/18 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        {approvalBadge(activeItem.approvalStatus)}
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-200 border border-cyan-400/25 text-[10px] font-bold">
                          {isEn ? activeCategory.nameEn : activeCategory.nameAr}
                        </span>
                        {activeItem.version && (
                          <span className="px-2 py-0.5 rounded-md bg-white/10 text-sky-100 font-mono text-[10px]">
                            v{activeItem.version}
                          </span>
                        )}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold text-white">{activeItem.title}</h1>
                      {activeItem.summary && (
                        <p className="text-sm text-sky-100/80 leading-relaxed">{activeItem.summary}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-sky-200/65 pt-1">
                        <span>
                          {isEn ? 'Owner:' : 'المالك:'}{' '}
                          <strong className="text-white">{activeItem.owner || '—'}</strong>
                        </span>
                        <span>
                          {isEn ? 'Last updated:' : 'آخر تحديث:'}{' '}
                          <strong className="text-white">{formatKcDate(activeItem.updatedAt, isEn)}</strong>
                        </span>
                        {activeItem.reviewDate && (
                          <span>
                            {isEn ? 'Review date:' : 'تاريخ المراجعة:'}{' '}
                            <strong className="text-white">{formatKcDate(activeItem.reviewDate, isEn)}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isApprover && activeItem.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleApproveItem(activeItem)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>{isEn ? 'Approve' : 'اعتماد'}</span>
                        </button>
                      )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(activeItem);
                              setItemModalOpen(true);
                            }}
                            className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/30 bg-white/5 hover:bg-white/10 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit' : 'تعديل'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(activeItem)}
                            className="px-3.5 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Delete' : 'حذف'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-6 space-y-6">
                    {envLinks.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                          {isEn ? 'System Access Links' : 'روابط الوصول إلى النظام'}
                        </h3>
                        <div className="flex flex-wrap gap-2.5">
                          {envLinks.map((lnk) => (
                            <a
                              key={lnk.label}
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 hover:from-[#00C4E0] hover:to-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{isEn ? `Open ${lnk.label}` : `فتح ${lnk.label}`}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {[
                        { label: isEn ? 'System Owner' : 'مالك النظام', value: d.systemOwner },
                        { label: isEn ? 'Responsible Team' : 'الفريق المسؤول', value: d.responsibleTeam },
                        { label: isEn ? 'Support Contact' : 'جهة الدعم', value: d.supportContact },
                        { label: isEn ? 'Escalation Contact' : 'جهة التصعيد', value: d.escalationContact },
                        { label: isEn ? 'Department / Team' : 'الإدارة / الفريق', value: d.department },
                        { label: isEn ? 'Job Title' : 'المسمى الوظيفي', value: d.jobTitle },
                        { label: isEn ? 'Email Address' : 'البريد الإلكتروني', value: d.email },
                        { label: isEn ? 'Phone Number' : 'رقم الهاتف', value: d.phone },
                        { label: isEn ? 'Area of Responsibility' : 'نطاق المسؤولية', value: d.areaOfResponsibility },
                        { label: isEn ? 'Requests Handled' : 'الطلبات المعالجة', value: d.requestTypesHandled },
                        { label: isEn ? 'Alternative Contact' : 'جهة اتصال بديلة', value: d.alternativeContact },
                        { label: isEn ? 'Reference Type' : 'نوع المرجع', value: d.referenceType },
                        { label: isEn ? 'Code / Key' : 'الكود / الرمز', value: d.code },
                        { label: isEn ? 'Template Type' : 'نوع القالب', value: d.templateType },
                        { label: isEn ? 'File Name' : 'اسم الملف', value: d.fileName },
                        { label: isEn ? 'Announcement Type' : 'نوع الإعلان', value: d.announcementType },
                        { label: isEn ? 'Publication Date' : 'تاريخ النشر', value: d.publicationDate },
                      ]
                        .filter((f) => f.value && String(f.value).trim())
                        .map((f) => (
                          <div key={f.label} className="rounded-xl bg-[#031B2E]/65 border border-[#38BDF8]/18 p-3">
                            <div className="text-[10px] font-semibold text-sky-200/60 mb-0.5">{f.label}</div>
                            <div className="text-xs font-bold text-white break-words">{f.value}</div>
                          </div>
                        ))}
                    </div>

                    {d.steps && d.steps.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-bold text-white">
                          {isEn ? 'Step-by-Step Procedure' : 'خطوات التنفيذ المعتمدة'}
                        </h3>
                        <ol className="space-y-2">
                          {d.steps.map((step, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-3 p-3 rounded-xl bg-[#031B2E]/65 border border-[#38BDF8]/18 text-xs text-sky-100"
                            >
                              <span className="w-6 h-6 rounded-lg bg-[#00AEC7] text-white font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                                {i + 1}
                              </span>
                              <span className="leading-relaxed pt-0.5">{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {(d.meaning || d.recommendedAction) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {d.meaning && (
                          <div className="rounded-xl bg-[#031B2E]/65 border border-[#38BDF8]/18 p-4 space-y-1">
                            <h4 className="text-xs font-bold text-cyan-300">
                              {isEn ? 'Meaning / Explanation' : 'المعنى / التفسير'}
                            </h4>
                            <p className="text-xs text-sky-100 leading-relaxed whitespace-pre-wrap">{d.meaning}</p>
                          </div>
                        )}
                        {d.recommendedAction && (
                          <div className="rounded-xl bg-[#031B2E]/65 border border-[#38BDF8]/18 p-4 space-y-1">
                            <h4 className="text-xs font-bold text-cyan-300">
                              {isEn ? 'Recommended Action' : 'الإجراء الموصى به'}
                            </h4>
                            <p className="text-xs text-sky-100 leading-relaxed whitespace-pre-wrap">
                              {d.recommendedAction}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {d.sqlQuery && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold text-cyan-300">
                            {isEn ? 'Approved SQL Query' : 'استعلام SQL المعتمد'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleCopy(d.sqlQuery || '', `sql-${activeItem.id}`)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === `sql-${activeItem.id}` ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{isEn ? 'Copy SQL' : 'نسخ الاستعلام'}</span>
                          </button>
                        </div>
                        <pre
                          dir="ltr"
                          className="rounded-xl bg-[#021221] border border-[#38BDF8]/25 text-cyan-100 p-4 text-xs font-mono overflow-x-auto"
                        >
                          {d.sqlQuery}
                        </pre>
                      </div>
                    )}

                    {[
                      { key: 'body', title: isEn ? 'Template Content' : 'نص القالب', content: d.bodyContent },
                      { key: 'notes', title: isEn ? 'Notes & Related Systems' : 'ملاحظات وأنظمة مرتبطة', content: d.notes },
                      { key: 'custom', title: isEn ? 'Detailed Content' : 'التفاصيل الكاملة', content: d.customBody },
                    ]
                      .filter((b) => b.content && b.content.trim())
                      .map((b) => (
                        <div
                          key={b.key}
                          className="rounded-xl bg-[#031B2E]/65 border border-[#38BDF8]/18 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold text-cyan-300">{b.title}</h3>
                            {b.key === 'body' && (
                              <button
                                type="button"
                                onClick={() => handleCopy(b.content || '', `tpl-${activeItem.id}`)}
                                className="px-2.5 py-1 rounded-lg bg-white/8 border border-[#38BDF8]/25 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedId === `tpl-${activeItem.id}` ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{isEn ? 'Copy' : 'نسخ'}</span>
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-sky-100 leading-relaxed whitespace-pre-wrap">{b.content}</p>
                        </div>
                      ))}

                    {activeItem.attachments && activeItem.attachments.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold text-cyan-300">{isEn ? 'Attachments' : 'المرفقات'}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {activeItem.attachments.map((att) => {
                            const isImage = att.mimeType?.startsWith('image/') || att.url.startsWith('data:image/');
                            return (
                              <div
                                key={att.id}
                                className="rounded-xl border border-[#38BDF8]/20 bg-[#031B2E]/65 p-3 space-y-2"
                              >
                                {isImage && (
                                  <img
                                    src={att.url}
                                    alt={att.name}
                                    className="w-full max-h-48 object-contain rounded-lg bg-[#021221] border border-[#38BDF8]/15"
                                  />
                                )}
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileText className="w-4 h-4 text-cyan-300 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-white truncate">{att.name}</div>
                                      <div className="text-[10px] text-sky-200/60">
                                        {[att.size, att.version ? `v${att.version}` : ''].filter(Boolean).join(' · ')}
                                      </div>
                                    </div>
                                  </div>
                                  <a
                                    href={att.url}
                                    download={att.name}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#00AEC7] hover:bg-cyan-400 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>{isEn ? 'Download' : 'تنزيل'}</span>
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {activeItem.relatedLinks && activeItem.relatedLinks.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold text-cyan-300">
                          {isEn ? 'Related Links' : 'روابط ذات صلة'}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {activeItem.relatedLinks
                            .filter((l) => isSafeHttpUrl(l.url))
                            .map((lnk, i) => (
                              <a
                                key={`${lnk.url}-${i}`}
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-cyan-200 text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>{lnk.label}</span>
                              </a>
                            ))}
                        </div>
                      </div>
                    )}

                    {activeItem.tags && activeItem.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {activeItem.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-1 rounded-md bg-white/8 border border-[#38BDF8]/18 text-sky-200 text-[11px] font-medium"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {activeItem.versionHistory && activeItem.versionHistory.length > 0 && (
                      <div className="pt-4 border-t border-[#38BDF8]/15 space-y-2.5">
                        <h3 className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Version History' : 'سجل الإصدارات والتعديلات'}</span>
                        </h3>
                        <div className="divide-y divide-[#38BDF8]/12 rounded-xl border border-[#38BDF8]/20 bg-[#031B2E]/60">
                          {activeItem.versionHistory.map((vh, i) => (
                            <div
                              key={i}
                              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-cyan-300">v{vh.version}</span>
                                <span className="text-sky-100">{vh.note}</span>
                              </div>
                              <span className="text-sky-200/60">
                                {vh.updatedBy} · {formatKcDate(vh.updatedAt, isEn)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* =============================================================== */}
        {/* ALL UPDATES VIEW                                                */}
        {/* =============================================================== */}
        {activeView.kind === 'updates' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-white">
                  {isEn ? 'All Updates & Announcements' : 'جميع التحديثات والإعلانات'}
                </h1>
                <p className="text-xs text-sky-200/70">
                  {isEn
                    ? 'Chronological feed of recent content updates and operational announcements.'
                    : 'سجل زمني لجميع التحديثات والإعلانات التشغيلية.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView({ kind: 'home' })}
                className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
              >
                <BackArrow className="w-3.5 h-3.5" /> {isEn ? 'Back' : 'رجوع'}
              </button>
            </div>
            <div className={`${glassCard} divide-y divide-[#38BDF8]/12 overflow-hidden`}>
              {latestUpdates.length === 0 ? (
                <div className="p-12 text-center text-xs text-sky-200/65">
                  {isEn ? 'No updates recorded yet.' : 'لا توجد تحديثات مسجلة بعد.'}
                </div>
              ) : (
                latestUpdates.map((u) => {
                  const cat = categoryById.get(u.categoryId);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => openItem(u.categoryId, u.id)}
                      className="w-full p-4 text-start hover:bg-white/6 flex items-center justify-between gap-4 cursor-pointer transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{u.title}</span>
                          {cat && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-200 border border-cyan-400/25 text-[10px] font-semibold">
                              {isEn ? cat.nameEn : cat.nameAr}
                            </span>
                          )}
                        </div>
                        {u.summary && <p className="text-xs text-sky-100/75 line-clamp-1">{u.summary}</p>}
                      </div>
                      <div className="text-[11px] text-sky-200/60 shrink-0 tabular-nums">
                        {formatKcDate(u.details?.publicationDate || u.updatedAt, isEn)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* ALL TIPS VIEW                                                   */}
        {/* =============================================================== */}
        {activeView.kind === 'tips' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-white">
                  {isEn ? 'Helpful Tips' : 'النصائح والإرشادات التشغيلية'}
                </h1>
                <p className="text-xs text-sky-200/70">
                  {isEn
                    ? 'Quick reminders for smoother Backoffice operations.'
                    : 'إرشادات يومية لتيسير عمل فريق العمليات الخلفية.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTip(null);
                      setTipModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-sky-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> {isEn ? 'Add Tip' : 'إضافة نصيحة'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveView({ kind: 'home' })}
                  className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <BackArrow className="w-3.5 h-3.5" /> {isEn ? 'Back' : 'رجوع'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeTips.map((tip) => (
                <div key={tip.id} className={`${glassCard} p-4 flex items-start justify-between gap-3`}>
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center shrink-0">
                      <Lightbulb className="w-4 h-4" />
                    </div>
                    <p className="text-xs text-sky-100/90 leading-relaxed pt-1">
                      {isEn ? tip.textEn : tip.textAr}
                    </p>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTip(tip);
                          setTipModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTip(tip)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* AUDIT LOG VIEW (Admins only)                                    */}
        {/* =============================================================== */}
        {activeView.kind === 'audit' && isAdmin && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-white">
                  {isEn ? 'Support & Systems Hub Audit Log' : 'سجل التغييرات والتدقيق'}
                </h1>
                <p className="text-xs text-sky-200/70">
                  {isEn
                    ? 'Tracks category, item, Excel import, approval, and tip changes.'
                    : 'تتبع كافة عمليات الإضافة والتعديل والحذف والاستيراد من إكسيل.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView({ kind: 'home' })}
                className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/25 bg-white/5 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
              >
                <BackArrow className="w-3.5 h-3.5" /> {isEn ? 'Back' : 'رجوع'}
              </button>
            </div>
            <div className={`${glassCard} overflow-hidden`}>
              {store.auditLogs.length === 0 ? (
                <div className="p-12 text-center text-xs text-sky-200/65">
                  {isEn ? 'No changes logged yet.' : 'لا توجد تغييرات مسجلة بعد.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#031B2E]/85 border-b border-[#38BDF8]/20 text-cyan-200">
                      <tr>
                        <th className="py-2.5 px-4 text-start font-bold">{isEn ? 'Date' : 'التاريخ'}</th>
                        <th className="py-2.5 px-4 text-start font-bold">{isEn ? 'User' : 'المستخدم'}</th>
                        <th className="py-2.5 px-4 text-start font-bold">{isEn ? 'Action' : 'الإجراء'}</th>
                        <th className="py-2.5 px-4 text-start font-bold">{isEn ? 'Target' : 'العنصر'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#38BDF8]/12">
                      {store.auditLogs.slice(0, 100).map((log) => (
                        <tr key={log.id} className="hover:bg-white/4">
                          <td className="py-2.5 px-4 text-sky-200/70 whitespace-nowrap tabular-nums">
                            {formatKcDate(log.time, isEn)}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-white">{log.actor}</td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-cyan-300">{log.action}</td>
                          <td className="py-2.5 px-4 text-sky-100">
                            {log.targetTitle}
                            {log.details ? ` — ${log.details}` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {!hasLoadedRemote && (
        <div className="sr-only" aria-live="polite">
          Loading Support &amp; Systems Hub
        </div>
      )}

      {/* Modals */}
      <KcCategoryModal
        isOpen={catModalOpen}
        isEn={isEn}
        initial={editingCat}
        nextOrder={store.categories.length + 1}
        onClose={() => {
          setCatModalOpen(false);
          setEditingCat(null);
        }}
        onSave={handleSaveCategory}
      />

      {activeCategory && (
        <>
          <KcSubcategoryModal
            isOpen={subModalOpen}
            isEn={isEn}
            categoryId={activeCategory.id}
            initial={editingSub}
            nextOrder={activeCategorySubs.length + 1}
            onClose={() => {
              setSubModalOpen(false);
              setEditingSub(null);
            }}
            onSave={handleSaveSubcategory}
          />
          <KcItemModal
            isOpen={itemModalOpen}
            isEn={isEn}
            category={activeCategory}
            subcategories={activeCategorySubs}
            defaultSubcategoryId={activeSubId !== 'all' ? activeSubId : undefined}
            initial={editingItem}
            currentUserName={currentUserName}
            canApprove={isApprover}
            onClose={() => {
              setItemModalOpen(false);
              setEditingItem(null);
            }}
            onSave={handleSaveItem}
          />
        </>
      )}

      <KcExcelImportModal
        isOpen={excelModalOpen}
        isEn={isEn}
        categories={visibleCategories}
        subcategories={store.subcategories}
        lockedCategoryId={excelLockedCategoryId}
        defaultSubcategoryId={activeView.kind === 'category' && activeSubId !== 'all' ? activeSubId : undefined}
        currentUserName={currentUserName}
        canApprove={isApprover}
        onClose={() => setExcelModalOpen(false)}
        onImport={handleExcelImport}
      />

      <KcTipModal
        isOpen={tipModalOpen}
        isEn={isEn}
        initial={editingTip}
        nextOrder={store.tips.length + 1}
        onClose={() => {
          setTipModalOpen(false);
          setEditingTip(null);
        }}
        onSave={handleSaveTip}
      />

      <ConfirmActionModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((p) => ({ ...p, isOpen: false }))}
        tone="danger"
      />
    </div>
  );
};
