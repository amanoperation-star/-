import React, { useState } from 'react';
import { 
  Sliders, 
  Sparkles, 
  Check, 
  RotateCcw, 
  Headset, 
  ShieldCheck, 
  Briefcase, 
  Cpu, 
  LifeBuoy, 
  Layers, 
  Palette, 
  Building2, 
  FileText, 
  Eye,
  Tag,
  Compass,
  Grid,
  Sun,
  Sparkles as SparklesIcon
} from 'lucide-react';
import { GeneralSettings, BadgeStyleType, Priority, IssueStatus } from '../types';
import { INITIAL_GENERAL_SETTINGS } from '../utils/mockData';
import { PriorityBadge, StatusBadge } from './Badges';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ToolLogoMark } from './ToolLogoMark';

interface GeneralSettingsTabProps {
  generalSettings: GeneralSettings;
  onUpdateGeneralSettings: (settings: GeneralSettings) => void;
}

const AVAILABLE_ICONS = [
  { id: 'ToolLogo', label: 'شعار AMAN TOOL الرسمي', icon: ToolLogoMark },
  { id: 'Headset', label: 'دعم فني (سماعة)', icon: Headset },
  { id: 'ShieldCheck', label: 'أمان وتدقيق', icon: ShieldCheck },
  { id: 'Briefcase', label: 'أعمال ومؤسسي', icon: Briefcase },
  { id: 'Cpu', label: 'تقني ومعالجة', icon: Cpu },
  { id: 'LifeBuoy', label: 'إنقاذ وطوارئ', icon: LifeBuoy },
  { id: 'Layers', label: 'منظومات وطبقات', icon: Layers },
];

const COLOR_PRESETS = [
  { id: 'indigo-emerald', label: 'نيلي مع زمردي (افتراضي)', preview: 'from-indigo-600 via-indigo-500 to-emerald-500' },
  { id: 'blue-cyan', label: 'أزرق محيطي مع سماوي', preview: 'from-blue-600 via-sky-500 to-cyan-400' },
  { id: 'violet-fuchsia', label: 'بنفسجي مع فوشيا ملكي', preview: 'from-purple-600 via-violet-500 to-fuchsia-400' },
  { id: 'emerald-teal', label: 'أخضر زمردي مع تركواز', preview: 'from-emerald-600 via-teal-500 to-cyan-500' },
  { id: 'rose-orange', label: 'وردي مع برتقالي دافئ', preview: 'from-rose-600 via-pink-500 to-amber-500' },
  { id: 'amber-yellow', label: 'ذهبي مع كهرماني', preview: 'from-amber-600 via-amber-500 to-yellow-400' },
];

const BADGE_STYLES: {
  id: BadgeStyleType;
  title: string;
  subtitle: string;
  badgeLabel: string;
  tagColor: string;
  description: string;
  features: string[];
}[] = [
  {
    id: 'clean-arabic',
    title: 'عربي أنيق فقط (Clean Arabic)',
    subtitle: 'نص عربي صريح ومختصر مع نقطة أو أيقونة دقيقة بدون نصوص إنجليزية مزدحمة',
    badgeLabel: 'الأكثر طلباً للوضوح',
    tagColor: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    description: 'يقضي على الازدحام اللغوي والتكرار؛ يكتفي باللغة العربية بحجم متناسق ومؤشر بصري نابض وأنيق.',
    features: ['مساحة مدمجة غير مزدحمة', 'نص عربي واضح بدون تشتيت', 'مؤشرات نابضة ومرئية فوراً'],
  },
  {
    id: 'bilingual',
    title: 'ثنائي اللغة الاحترافي (Bilingual Pro)',
    subtitle: 'عربي أساسي مع مسمى إنجليزي فرعي مصغر ومنظم لفرق العمل المشتركة',
    badgeLabel: 'عربي + English',
    tagColor: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    description: 'تنسيق رسمي ثنائي اللغة متناسق وموزون، مع خط متقن ومحدد يمنع التداخل اللغوي.',
    features: ['تسمية باللغتين العربية والإنجليزية', 'فاصل دقيق وتنسيق خطي موحد', 'ملائم للمؤسسات العالمية المشتركة'],
  },
  {
    id: 'modern-pill',
    title: 'كبسولة عصرية ناعمة (Modern Rounded Pill)',
    subtitle: 'كبسولة دائرية كاملة (Rounded Full Pill) مستوحاة من أحدث واجهات SaaS',
    badgeLabel: 'تصميم كبسولي حديث',
    tagColor: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    description: 'استدارة كاملة بحواف ناعمة وخلفية ملونة هادئة مع حلقة Ring دقيقة، تمنح الواجهة مظهراً عصرياً جذاباً.',
    features: ['استدارة كاملة Rounded Full Pill', 'ألوان باستيل ناعمة ومريحة للعين', 'حلقة حدودية خفيفة بنظام Ring'],
  },
];

export const GeneralSettingsTab: React.FC<GeneralSettingsTabProps> = ({
  generalSettings,
  onUpdateGeneralSettings,
}) => {
  const [formData, setFormData] = useState<GeneralSettings>(() => ({
    ...generalSettings,
    badgeStyle: generalSettings.badgeStyle || 'clean-arabic',
  }));
  const [savedSuccess, setSavedSuccess] = useState(false);
  const isEditingRef = React.useRef(false);
  const lastPropRef = React.useRef(JSON.stringify(generalSettings));

  // Sync if prop updates externally and user is not actively typing
  React.useEffect(() => {
    const serialized = JSON.stringify(generalSettings);
    if (serialized !== lastPropRef.current) {
      lastPropRef.current = serialized;
      if (!isEditingRef.current) {
        setFormData({
          ...generalSettings,
          badgeStyle: generalSettings.badgeStyle || 'clean-arabic',
        });
      }
    }
  }, [generalSettings]);

  const handleFieldChange = (updates: Partial<GeneralSettings>) => {
    isEditingRef.current = true;
    setFormData((prev) => ({ ...prev, ...updates }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    isEditingRef.current = false;
    lastPropRef.current = JSON.stringify(formData);
    onUpdateGeneralSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const handleResetToDefault = () => {
    setShowResetConfirm(true);
  };

  const confirmResetToDefault = () => {
    setFormData(INITIAL_GENERAL_SETTINGS);
    onUpdateGeneralSettings(INITIAL_GENERAL_SETTINGS);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const isToolLogo = (formData.appLogoIcon || 'ToolLogo') === 'ToolLogo';
  const SelectedIconComponent = AVAILABLE_ICONS.find(i => i.id === formData.appLogoIcon)?.icon || ToolLogoMark;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900/40 via-slate-900 to-slate-900 p-5 rounded-3xl border border-indigo-500/20 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold mb-1">
            <Sliders className="w-4 h-4" />
            <span>تخصيص الهوية البصرية والنصوص العامة</span>
          </div>
          <h3 className="text-lg font-black">الإعدادات العامة وهوية المنظومة (General & Branding)</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            يمكنك من هنا تعديل اسم المنظومة في الشريط العلوي، شعار المنظومة، نصوص الترويسة، جملة الحقوق المحفوظة بالأسفل، واسم المؤسسة. يتم الحفظ فورياً وتطبيق التغييرات في كامل التطبيق.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetToDefault}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 rounded-2xl text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-500" />
            <span>تم حفظ الإعدادات وتحديث هوية المنظومة وحقوق النشر بنجاح!</span>
          </div>
        </div>
      )}

      {/* Live Preview Card */}
      <div className="p-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800 pb-2">
          <div className="flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-indigo-500" />
            <span>معاينة حية فورية (Live Preview):</span>
          </div>
          <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full font-bold">
            شكل الشريط العلوي المباشر
          </span>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shrink-0 ${
              isToolLogo
                ? 'bg-[#00243A] border border-[#00B4C7]/35'
                : `bg-gradient-to-tr ${COLOR_PRESETS.find(c => c.id === formData.headerColorPreset)?.preview || 'from-indigo-600 to-emerald-500'} text-white`
            }`}>
              <SelectedIconComponent className={isToolLogo ? 'w-8 h-7' : 'w-5 h-5'} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-wide text-slate-900 dark:text-white">
                  {formData.appName || 'TOOL'}
                </span>
                {formData.showBadge && formData.appBadge && (
                  <span className="bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {formData.appBadge}
                  </span>
                )}
              </div>
              {formData.showSubtitle && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  {formData.appSubtitle || 'Track • Optimize • Operate • Lead'}
                </p>
              )}
            </div>
          </div>

          <div className="text-left text-[11px] text-slate-400 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-300">{formData.companyName || 'اسم المنشأة / الشركة'}</div>
            <div className="text-[10px] text-slate-500">{formData.copyrightText || 'جميع الحقوق محفوظة'}</div>
          </div>
        </div>
      </div>

      {/* Main Settings Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* System Brightness / Illumination Control Card */}
        {(() => {
          const currentBrightness = Math.min(145, Math.max(85, formData.systemBrightness ?? 118));
          const applyBrightnessLive = (value: number) => {
            const clamped = Math.min(145, Math.max(85, Math.round(value)));
            const nextSettings = { ...formData, systemBrightness: clamped };
            setFormData(nextSettings);
            lastPropRef.current = JSON.stringify(nextSettings);
            onUpdateGeneralSettings(nextSettings);
          };

          const presets = [
            { label: 'هادئ', value: 95 },
            { label: 'عادي', value: 108 },
            { label: 'ساطع', value: 120 },
            { label: 'إضاءة عالية', value: 135 },
          ];

          return (
            <div className="p-5 bg-white dark:bg-[#083F62]/90 rounded-3xl border border-sky-200 dark:border-[#38BDF8]/36 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-400/20 text-amber-600 dark:text-amber-300 flex items-center justify-center border border-amber-200 dark:border-amber-400/30 shrink-0">
                    <Sun className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      مستوى إضاءة النظام (System Brightness)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-sky-100/75 mt-0.5">
                      تحكم في سطوع وإضاءة خلفية النظام بالكامل فورياً في الوضع الليلي والنهاري.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-sky-50 dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/30 text-sm font-black text-sky-700 dark:text-cyan-300 tabular-nums">
                    {currentBrightness}%
                  </span>
                  <button
                    type="button"
                    onClick={() => applyBrightnessLive(118)}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0A4E78] dark:hover:bg-[#0E6091] dark:text-sky-100 transition cursor-pointer"
                  >
                    افتراضي (118%)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="range"
                  min={85}
                  max={145}
                  step={1}
                  value={currentBrightness}
                  onChange={(e) => applyBrightnessLive(Number(e.target.value))}
                  aria-label="مستوى إضاءة النظام"
                  className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-sky-100 dark:bg-[#06324E] accent-sky-600 dark:accent-cyan-400"
                />
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-sky-200/60 tabular-nums">
                  <span>85% (هادئ)</span>
                  <span>115%</span>
                  <span>145% (أقصى إضاءة)</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {presets.map((preset) => {
                  const active = Math.abs(currentBrightness - preset.value) <= 2;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => applyBrightnessLive(preset.value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer tabular-nums ${
                        active
                          ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-slate-950 border-sky-600 dark:border-cyan-400 shadow-xs'
                          : 'bg-sky-50/70 hover:bg-sky-100 text-slate-700 border-sky-200 dark:bg-[#06324E] dark:hover:bg-[#0A4E78] dark:text-sky-100 dark:border-[#38BDF8]/25'
                      }`}
                    >
                      {preset.label} ({preset.value}%)
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Section 1: App Titles & Branding */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">اسم المنظومة وعناوين الترويسة</h4>
                <p className="text-[11px] text-slate-400">النصوص البارزة في أعلى الصفحة والشريط الرئيسي</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                اسم المنظومة الرئيسي (Header Title)
              </label>
              <input
                type="text"
                value={formData.appName}
                onChange={(e) => setFormData({ ...formData, appName: e.target.value })}
                placeholder="مثال: TOOL"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                required
              />
              <span className="text-[10px] text-slate-400 block mt-1">يظهر كعنوان رئيسي عريض في شريط الترويسة.</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                شارة الإصدار أو النسخة (Badge Tag)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formData.appBadge}
                  onChange={(e) => setFormData({ ...formData, appBadge: e.target.value })}
                  placeholder="مثال: Enterprise Pro أو V2.0 أو رسمي"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                />
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, showBadge: !formData.showBadge })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                    formData.showBadge
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {formData.showBadge ? 'ظاهر' : 'مخفي'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                الوصف التعريفي المصغر (Subtitle)
              </label>
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={formData.appSubtitle}
                  onChange={(e) => setFormData({ ...formData, appSubtitle: e.target.value })}
                  placeholder="مثال: SLA Watcher • CSAT Metrics • Accurate Work Timer"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                />
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>يظهر بخط رمادي ناعم تحت اسم المنظومة.</span>
                  <label className="flex items-center gap-1 cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={formData.showSubtitle}
                      onChange={(e) => setFormData({ ...formData, showSubtitle: e.target.checked })}
                      className="rounded text-indigo-600 focus:ring-0"
                    />
                    <span>إظهار الوصف</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Logo Icon & Color Themes */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                <Palette className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">أيقونة الشعار والتدرج اللوني</h4>
                <p className="text-[11px] text-slate-400">تخصيص شكل ولون الشعار البصري للمنظومة</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                اختر أيقونة الشعار:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AVAILABLE_ICONS.map((item) => {
                  const Icon = item.icon;
                  const isSelected = formData.appLogoIcon === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setFormData({ ...formData, appLogoIcon: item.id })}
                      className={`p-2.5 rounded-2xl border text-right transition flex items-center gap-2.5 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-white ring-2 ring-indigo-500/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className={`p-1.5 rounded-xl ${
                        item.id === 'ToolLogo'
                          ? 'bg-[#00243A] border border-[#00B4C7]/35'
                          : isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}>
                        <Icon className={item.id === 'ToolLogo' ? 'w-5 h-4' : 'w-4 h-4'} />
                      </div>
                      <span className="text-[11px] font-bold truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                التدرج اللوني لخلفية الشعار (Gradient):
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {COLOR_PRESETS.map((preset) => {
                  const isSelected = formData.headerColorPreset === preset.id;
                  return (
                    <button
                      type="button"
                      key={preset.id}
                      onClick={() => setFormData({ ...formData, headerColorPreset: preset.id })}
                      className={`p-2 rounded-2xl border transition text-right flex items-center gap-2 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 ring-1 ring-indigo-500'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-lg bg-gradient-to-tr ${preset.preview} shrink-0 shadow-xs`}></span>
                      <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 truncate">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 2.5: Light Theme Color Customizer (تعديل وتخصيص اللون الأبيض وألواح الخلفيات) */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                <Palette className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">تعديل وتخصيص اللون الأبيض وألوان المظهر (Light Theme Colors)</h4>
                <p className="text-[11px] text-slate-400">تحكم باللون الأبيض والخلفيات بالوضع النهاري لتحقيق الراحة البصرية</p>
              </div>
            </div>

            {/* Main App Background Control */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                1. لون خلفية المنظومة الرئيسي (Main Background):
              </label>
              <select
                value={formData.lightThemeBgColor || 'default'}
                onChange={(e) => setFormData({ ...formData, lightThemeBgColor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden cursor-pointer"
              >
                <option value="default">الرمادي المريح الافتراضي (#f8fafc)</option>
                <option value="pure_white">الأبيض الناصع الشفاف (#ffffff)</option>
                <option value="soft_gray">رمادي ناعم هادئ (#f1f5f9)</option>
                <option value="warm_beige">البيج الدافئ الكلاسيكي (#fafaf9)</option>
                <option value="ice_blue">الأزرق الثلجي الخفيف (#f0f9ff)</option>
                <option value="soft_mint">الأخضر الهادئ الطازج (#f0fdf4)</option>
                <option value="custom">إدخال لون مخصص يدوياً (Hex Color)</option>
              </select>

              {formData.lightThemeBgColor === 'custom' && (
                <div className="flex gap-2 items-center pt-1.5 animate-fadeIn">
                  <input
                    type="color"
                    value={formData.customLightBgHex || '#f8fafc'}
                    onChange={(e) => setFormData({ ...formData, customLightBgHex: e.target.value })}
                    className="w-10 h-10 p-0.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={formData.customLightBgHex || '#f8fafc'}
                    onChange={(e) => setFormData({ ...formData, customLightBgHex: e.target.value })}
                    placeholder="#f8fafc"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              )}
            </div>

            {/* Card Background Control */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                2. لون خلفية البطاقات والصناديق (Cards & Panels Background):
              </label>
              <select
                value={formData.lightCardBgColor || 'default'}
                onChange={(e) => setFormData({ ...formData, lightCardBgColor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden cursor-pointer"
              >
                <option value="default">الأبيض الافتراضي الناصع (#ffffff) ⬜</option>
                <option value="custom">تعديل اللون الأبيض إلى لون مخصص (Hex Color)</option>
              </select>

              {formData.lightCardBgColor === 'custom' && (
                <div className="flex gap-2 items-center pt-1.5 animate-fadeIn">
                  <input
                    type="color"
                    value={formData.customCardBgHex || '#ffffff'}
                    onChange={(e) => setFormData({ ...formData, customCardBgHex: e.target.value })}
                    className="w-10 h-10 p-0.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={formData.customCardBgHex || '#ffffff'}
                    onChange={(e) => setFormData({ ...formData, customCardBgHex: e.target.value })}
                    placeholder="#ffffff"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              )}
            </div>

            {/* Header Background Control */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                3. لون خلفية شريط العنوان العلوي (Header Background):
              </label>
              <select
                value={formData.lightHeaderBgColor || 'default'}
                onChange={(e) => setFormData({ ...formData, lightHeaderBgColor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden cursor-pointer"
              >
                <option value="default">الأبيض الافتراضي مع تأثير زجاجي</option>
                <option value="custom">تعديل اللون إلى لون مخصص (Hex Color)</option>
              </select>

              {formData.lightHeaderBgColor === 'custom' && (
                <div className="flex gap-2 items-center pt-1.5 animate-fadeIn">
                  <input
                    type="color"
                    value={formData.customHeaderBgHex || '#ffffff'}
                    onChange={(e) => setFormData({ ...formData, customHeaderBgHex: e.target.value })}
                    className="w-10 h-10 p-0.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={formData.customHeaderBgHex || '#ffffff'}
                    onChange={(e) => setFormData({ ...formData, customHeaderBgHex: e.target.value })}
                    placeholder="#ffffff"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Copyright & Footer Customization */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 md:col-span-2">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">حقوق النشر، اسم الشركة، والتذييل السفلي (Footer)</h4>
                <p className="text-[11px] text-slate-400">تخصيص نص "جميع الحقوق محفوظة" وتفاصيل أسفل الصفحة والتقارير</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نص جميع الحقوق محفوظة (Copyright Text)
                </label>
                <input
                  type="text"
                  value={formData.copyrightText}
                  onChange={(e) => setFormData({ ...formData, copyrightText: e.target.value })}
                  placeholder="مثال: جميع الحقوق محفوظة © 2026 أو خاص بشركة كذا"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                  required
                />
                <span className="text-[10px] text-slate-400 block mt-1">يظهر في أسفل الصفحة كحقوق ملكية رسمية.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم الشركة / المنشأة الرسمية (Company Name)
                </label>
                <input
                  type="text"
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  placeholder="مثال: شركة الحلول المتقدمة لتقنية المعلومات"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                />
                <span className="text-[10px] text-slate-400 block mt-1">يُعتمد في ملفات التصدير وتقارير التدقيق.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  ملاحظة إضافية في الفوتر السفلي (Footer Note)
                </label>
                <input
                  type="text"
                  value={formData.customFooterNote}
                  onChange={(e) => setFormData({ ...formData, customFooterNote: e.target.value })}
                  placeholder="مثال: نظام إدارة البلاغات والتذاكر المؤسسي الموحد"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-hidden transition"
                />
                <span className="text-[10px] text-slate-400 block mt-1">عبارة ترويجية أو إرشادية للمستخدمين.</span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={formData.showFooterCopyright}
                  onChange={(e) => setFormData({ ...formData, showFooterCopyright: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-0"
                />
                <span>تفعيل وإظهار شريط الفوتر مع حقوق النشر في أسفل الشاشة</span>
              </label>

              <span className="text-[10px] text-slate-400">
                التعديلات تُحفظ في الذاكرة التخزينية للمتصفح وتُطبّق فورياً
              </span>
            </div>
          </div>

          {/* Section 4: Badge Style Switcher (مبدل نمط الشارات) */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>مبدل نمط الشارات (Badge Style Switcher)</span>
                    <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                      3 أنماط مخصصة
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    اختر الشكل البصري المفضل لشارات الحالات والأولويات في جميع أرجاء المنظومة (الجداول، اللوحة، النوافذ)
                  </p>
                </div>
              </div>

              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">النمط المعتمد:</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-black">
                  {BADGE_STYLES.find(s => s.id === (formData.badgeStyle || 'clean-arabic'))?.title.split('(')[0].trim()}
                </span>
              </div>
            </div>

            {/* 3 Interactive Selectable Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {BADGE_STYLES.map((style) => {
                const isSelected = (formData.badgeStyle || 'clean-arabic') === style.id;
                return (
                  <div
                    key={style.id}
                    onClick={() => setFormData({ ...formData, badgeStyle: style.id })}
                    className={`cursor-pointer rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between relative text-right group ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500 shadow-md scale-[1.01]'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-white dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <div>
                      {/* Card Header & Radio */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <h5 className="text-xs font-black text-slate-900 dark:text-white">
                            {style.title}
                          </h5>
                        </div>

                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${style.tagColor}`}>
                          {style.badgeLabel}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                        {style.description}
                      </p>

                      {/* Features Bullet Points */}
                      <div className="space-y-1 mb-4">
                        {style.features.map((feat, idx) => (
                          <div key={idx} className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Live Sample Badges Box Inside Card */}
                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-2.5 rounded-xl space-y-2">
                      <div className="text-[10px] font-bold text-slate-400 flex items-center justify-between">
                        <span>معاينة نموذجية للشكل:</span>
                        {isSelected && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> نشط ومفعل
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <PriorityBadge priority="Critical" style={style.id} size="sm" />
                        <PriorityBadge priority="High" style={style.id} size="sm" />
                        <StatusBadge status="In Progress" style={style.id} size="sm" />
                        <StatusBadge status="Resolved" style={style.id} size="sm" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Comprehensive Live Preview Showcase with Selected Style */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/20 dark:from-slate-950 dark:via-slate-950 dark:to-indigo-950/20 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-1.5">
                  <SparklesIcon className="w-4 h-4 text-indigo-500" />
                  <span>معاينة حية شاملة لكافة الأولويات والحالات بالنمط المختار:</span>
                </div>
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                  تُطبق فورياً على كامل المنظومة عند الضغط على حفظ
                </span>
              </div>

              {/* Priority Badges Showcase */}
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-3">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 min-w-[80px]">
                  شارات الأولوية:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority="Critical" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <PriorityBadge priority="High" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <PriorityBadge priority="Medium" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <PriorityBadge priority="Low" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                </div>
              </div>

              {/* Status Badges Showcase */}
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-3">
                <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 min-w-[80px]">
                  شارات الحالة:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="Open" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <StatusBadge status="In Progress" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <StatusBadge status="Pending" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <StatusBadge status="Resolved" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                  <StatusBadge status="Closed" style={formData.badgeStyle || 'clean-arabic'} size="sm" />
                </div>
              </div>
            </div>
          </div>
          {/* Section 4.5: Navigation Cards Size & Density Settings */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>حجم وتنسيق بطاقات التنقل والخريطة الرئيسية (Navigation Cards Display)</span>
                    <span className="text-[10px] bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                      4 أنماط كثافة
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    التحكم الكامل بحجم وشكل بطاقات التنقل الخمسة/السبعة لضمان وضوح الأيقونات والعناوين ومطابقتها للصفحة الرئيسية
                  </p>
                </div>
              </div>

              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">التنسيق النشط:</span>
                <span className="text-blue-600 dark:text-blue-400 font-black">
                  {(formData.navCardDensity || 'compact') === 'compact'
                    ? 'المدمج الأنيق (Smart Compact)'
                    : (formData.navCardDensity || 'compact') === 'micro'
                    ? 'المصغر الفائق (Micro Cards)'
                    : (formData.navCardDensity || 'compact') === 'horizontal_bar'
                    ? '↔ الشريط الأفقي (Horizontal Strip)'
                    : 'المفصل الشامل (Standard Detailed)'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  id: 'compact' as const,
                  title: 'مدمج أنيق (Smart)',
                  badgeLabel: 'الموصى به للوضوح',
                  desc: 'شبكة 4 أعمدة مدمجة وأنيقة تناسب شاشة الصفحة الرئيسية بدون أي قص للأيقونات',
                },
                {
                  id: 'micro' as const,
                  title: 'مصغر فائق (Micro)',
                  badgeLabel: 'أقصى توفير للمساحة',
                  desc: 'صفوف مصغرة في سطر واحد تجمع الأيقونة والاسم والشارة بكثافة عالية جداً',
                },
                {
                  id: 'horizontal_bar' as const,
                  title: '↔ شريط أفقي',
                  badgeLabel: 'تنسيق قراءة متسلسل ↔',
                  desc: 'شريط متكامل يعرض الأقسام بترتيب أفقي مع تفاصيل سريعة وسهم انتقال',
                },
                {
                  id: 'standard' as const,
                  title: 'مفصل كامل',
                  badgeLabel: 'بطاقات عريضة',
                  desc: 'بطاقات تقليدية بحجم قياسي تحوي شرحاً تفصيلياً مع قائمة مميزات كل قسم',
                },
              ].map((item) => {
                const isSelected = (formData.navCardDensity || 'compact') === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setFormData({ ...formData, navCardDensity: item.id })}
                    className={`cursor-pointer rounded-2xl p-3.5 border transition-all duration-200 flex flex-col justify-between text-right relative group ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500 shadow-md scale-[1.01]'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-white dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center border transition ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          {item.badgeLabel}
                        </span>
                      </div>
                      <h5 className="text-xs font-black text-slate-900 dark:text-white mb-1">
                        {item.title}
                      </h5>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        {item.desc}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-blue-600 dark:text-blue-400 font-bold flex items-center justify-between">
                      <span>النمط: {item.id}</span>
                      {isSelected && <span>النمط المطبق</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 5: CAB Design Style Switcher (مبدل نمط وتصميم لوحة اعتماد التغييرات الفنية) */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>نمط وتصميم شاشة اعتماد التغييرات الفنية (CAB View Style)</span>
                    <span className="text-[10px] bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 font-bold px-2 py-0.5 rounded-full border border-cyan-200 dark:border-cyan-800">
                      تصميمين متكاملين (2 Designs)
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    حدد طريقة العرض الافتراضية للأنشطة: إما جدول ديناميكي بسيط وقابل للفرز التلقائي، أو نمط البطاقات الموثقة المفصلة
                  </p>
                </div>
              </div>

              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">النمط المختار:</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-black">
                  {(formData.cabDesignStyle || 'dynamic_table') === 'dynamic_table' ? 'الجدول الديناميكي القابل للفرز 📊' : 'قالب بطاقات ITIL المفصلة 🗂️'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Option 1: Dynamic Sortable Table */}
              <div
                onClick={() => setFormData({ ...formData, cabDesignStyle: 'dynamic_table' })}
                className={`cursor-pointer rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between text-right ${
                  (formData.cabDesignStyle || 'dynamic_table') === 'dynamic_table'
                    ? 'border-cyan-600 bg-cyan-50/50 dark:bg-cyan-950/30 ring-2 ring-cyan-500 shadow-md scale-[1.01]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-white dark:hover:bg-slate-900/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                          (formData.cabDesignStyle || 'dynamic_table') === 'dynamic_table'
                            ? 'border-cyan-600 bg-cyan-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {(formData.cabDesignStyle || 'dynamic_table') === 'dynamic_table' && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <h5 className="text-xs font-black text-slate-900 dark:text-white">
جدول ديناميكي بسيط وقابل للفرز (Dynamic Sortable Table)
                      </h5>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                      موصى به للسرعة
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                    عرض الأنشطة في صفوف جدول ديناميكي انسيابي وبسيط جداً بدون زحام بصري، مع إمكانية الفرز التفاعلي الفوري حسب تاريخ الإنشاء، تاريخ الصيانة، الحالة، والخطورة.
                  </p>

                  <div className="space-y-1 mb-3">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0"></span>
                      <span>فرز فوري بنقرة واحدة (تاريخ الإنشاء، الحالة، والخطورة)</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0"></span>
                      <span>عرض مضغوط ومريح لقراءة العشرات من طلبات التغيير بسرعة</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0"></span>
                      <span>إجراءات سريعة وشارة حالة تفاعلية في نفس السطر</span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-100 dark:bg-slate-950/80 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] text-cyan-700 dark:text-cyan-400 font-mono font-bold flex items-center justify-between">
                  <span>نمط: Dynamic Clean Table</span>
                  {(formData.cabDesignStyle || 'dynamic_table') === 'dynamic_table' && <span>النمط المطبق</span>}
                </div>
              </div>

              {/* Option 2: Standard ITIL Cards */}
              <div
                onClick={() => setFormData({ ...formData, cabDesignStyle: 'itil_cards' })}
                className={`cursor-pointer rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between text-right ${
                  formData.cabDesignStyle === 'itil_cards'
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500 shadow-md scale-[1.01]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-950/40 hover:bg-white dark:hover:bg-slate-900/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                          formData.cabDesignStyle === 'itil_cards'
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {formData.cabDesignStyle === 'itil_cards' && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <h5 className="text-xs font-black text-slate-900 dark:text-white">
نمط بطاقات ITIL المفصلة (Standard ITIL Cards)
                      </h5>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      نموذج التوثيق الكامل
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                    عرض كل نشاط تغيير في بطاقة موثقة كاملة ومقسمة إلى الأقسام الأربعة (Activity Details, Schedule, Ownership, Risk & Rollback) مع سجل التعليقات المباشر.
                  </p>

                  <div className="space-y-1 mb-3">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                      <span>بطاقات تفصيلية تحاكي نماذج الـ ITIL القياسية لاجتماعات الـ CAB</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                      <span>مربع تعليقات فنية مباشر لكل نشاط مع إمكانية الرد الفوري</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                      <span>عرض شامل للأنظمة المتوقفة وخطط التراجع الكاملة</span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-100 dark:bg-slate-950/80 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] text-indigo-700 dark:text-indigo-400 font-mono font-bold flex items-center justify-between">
                  <span>نمط: ITIL Detailed Cards</span>
                  {formData.cabDesignStyle === 'itil_cards' && <span>النمط المطبق</span>}
                </div>
              </div>
            </div>
          </div>

          {/* Section 6: Welcome Banner Text Customization (تخصيص نصوص شاشة الترحيب) */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>تخصيص نصوص بانر الترحيب الاحترافي (Welcome Banner Settings)</span>
                    <span className="text-[10px] bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 font-bold px-2 py-0.5 rounded-full border border-cyan-200 dark:border-cyan-800">
                      الصفحة الرئيسية
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    تحكم بجميع الكلمات والعبارات الظاهرة في شاشة الترحيب الرئيسية: الشارة العلوية، نص الترحيب، الفقرة التعريفية، ونصوص أزرار الإجراءات
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFormData((prev) => ({
                    ...prev,
                    welcomeBannerBadge: 'TOOL • T.O.O.L',
                    welcomeBannerTitlePrefix: 'مرحباً بك مجدداً، أ.',
                    welcomeBannerDesc: INITIAL_GENERAL_SETTINGS.welcomeBannerDesc,
                    welcomeBannerPrimaryBtnText: 'تقارير وسجل المشاكل',
                    welcomeBannerSecondaryBtnText: 'فتح سجل البلاغات فوراً',
                    welcomeBannerShowSecondaryBtn: true,
                  }));
                }}
                className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>استعادة نصوص البانر الافتراضية</span>
              </button>
            </div>

            {/* Input Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نص شارة البانر العلوية (Badge Text)
                </label>
                <input
                  type="text"
                  value={formData.welcomeBannerBadge ?? 'TOOL • T.O.O.L'}
                  onChange={(e) => setFormData({ ...formData, welcomeBannerBadge: e.target.value })}
                  placeholder="مثال: TOOL • T.O.O.L"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-cyan-500 outline-hidden transition"
                />
                <span className="text-[10px] text-slate-400 block mt-1">تظهر في أعلى البانر ككبسولة متوهجة ومميزة.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  بادئة الترحيب قبل اسم المستخدم (Greeting Prefix)
                </label>
                <input
                  type="text"
                  value={formData.welcomeBannerTitlePrefix ?? 'مرحباً بك مجدداً، أ.'}
                  onChange={(e) => setFormData({ ...formData, welcomeBannerTitlePrefix: e.target.value })}
                  placeholder="مثال: مرحباً بك مجدداً، أ. أو أهلاً وسهلاً بك"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-cyan-500 outline-hidden transition"
                />
                <span className="text-[10px] text-slate-400 block mt-1">يتبعها اسم المستخدم الحالي مع حركة تلويح اليد.</span>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نص الفقرة التعريفية للبانر (Banner Description)
                </label>
                <textarea
                  rows={3}
                  value={formData.welcomeBannerDesc ?? INITIAL_GENERAL_SETTINGS.welcomeBannerDesc}
                  onChange={(e) => setFormData({ ...formData, welcomeBannerDesc: e.target.value })}
                  placeholder="اكتب هنا النص التعريفي والرسالة الترحيبية..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-cyan-500 outline-hidden transition leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نص الزر الرئيسي المتوهج (Primary Button Text)
                </label>
                <input
                  type="text"
                  value={formData.welcomeBannerPrimaryBtnText ?? 'تقارير وسجل المشاكل'}
                  onChange={(e) => setFormData({ ...formData, welcomeBannerPrimaryBtnText: e.target.value })}
                  placeholder="مثال: تقارير وسجل المشاكل"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-cyan-500 outline-hidden transition"
                />
                <span className="text-[10px] text-slate-400 block mt-1">الزر السيان النيون الذي ينقل المستخدم لسجل التذاكر.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  نص الزر الثانوي (Secondary Button Text)
                </label>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={formData.welcomeBannerSecondaryBtnText ?? 'فتح سجل البلاغات فوراً'}
                    onChange={(e) => setFormData({ ...formData, welcomeBannerSecondaryBtnText: e.target.value })}
                    placeholder="مثال: فتح سجل البلاغات فوراً"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:ring-2 focus:ring-cyan-500 outline-hidden transition"
                  />
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">الزر الداكن بجانب الزر الأساسي</span>
                    <label className="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.welcomeBannerShowSecondaryBtn !== false}
                        onChange={(e) => setFormData({ ...formData, welcomeBannerShowSecondaryBtn: e.target.checked })}
                        className="rounded text-cyan-600 focus:ring-0"
                      />
                      <span>إظهار الزر الثانوي</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Preview of the Welcome Banner inside Settings */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-400 block mb-2">معاينة حية لشاشة وبانر الترحيب بالتعديلات الحالية:</span>
              <div className="relative overflow-hidden rounded-2xl bg-[#060c1d] border border-cyan-950/70 p-5 text-white shadow-md">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#08152e] border border-cyan-500/40 text-cyan-400 mb-2">
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                  <span>{formData.welcomeBannerBadge || 'TOOL • T.O.O.L'}</span>
                </span>
                <h3 className="text-base font-black text-white flex items-center gap-1.5">
                  <span>{formData.welcomeBannerTitlePrefix || 'مرحباً بك مجدداً، أ.'} أحمد العتيبي</span>
                </h3>
                <p className="text-[11px] text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  {formData.welcomeBannerDesc || INITIAL_GENERAL_SETTINGS.welcomeBannerDesc}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="px-4 py-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white font-black text-[11px] shadow-[0_4px_16px_rgba(37,99,235,0.45)] border border-blue-400/40">
{formData.welcomeBannerPrimaryBtnText || 'تقارير وسجل المشاكل'}
                  </span>
                  {formData.welcomeBannerShowSecondaryBtn !== false && (
                    <span className="px-4 py-2 rounded-2xl bg-[#091124] text-slate-200 border border-slate-700/80 font-bold text-[11px]">
{formData.welcomeBannerSecondaryBtnText || 'فتح سجل البلاغات فوراً'} ⬅
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={handleResetToDefault}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-2xl font-bold text-xs transition"
          >
            إلغاء التغييرات
          </button>
          <button
            type="submit"
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold text-xs shadow-lg shadow-indigo-600/30 transition flex items-center gap-2 active:scale-95"
          >
            <Check className="w-4 h-4" />
            <span>حفظ وتطبيق الإعدادات العامة</span>
          </button>
        </div>
      </form>
      <ConfirmActionModal
        isOpen={showResetConfirm}
        tone="warning"
        title="استعادة الإعدادات الافتراضية"
        message="هل أنت متأكد من استعادة الإعدادات العامة الافتراضية للنظام؟"
        confirmLabel="استعادة الافتراضي"
        onConfirm={confirmResetToDefault}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
};
