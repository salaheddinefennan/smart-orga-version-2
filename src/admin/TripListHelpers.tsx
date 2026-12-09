import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, Plus, Star, Trash2 } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import type { TripGalleryImage } from '../types/smartorga';

export const INCLUSION_TEMPLATES: Array<{ fr: string; ar: string }> = [
  { fr: 'Transport touristique climatisé aller-retour', ar: 'النقل السياحي المكيف ذهاباً وإياباً' },
  { fr: 'Hébergement selon la formule choisie', ar: 'الإقامة حسب الصيغة المختارة' },
  { fr: 'Petits-déjeuners inclus', ar: 'وجبات الإفطار مشمولة' },
  { fr: 'Accompagnement & encadrement professionnel', ar: 'مرافقة وتأطير احترافي طوال الرحلة' },
  { fr: 'Visites guidées mentionnées au programme', ar: 'الجولات والزيارات المذكورة في البرنامج' },
];

export const EXCLUSION_TEMPLATES: Array<{ fr: string; ar: string }> = [
  { fr: 'Déjeuners et boissons personnelles', ar: 'وجبات الغداء والمشروبات الشخصية' },
  { fr: 'Dépenses personnelles et pourboires', ar: 'المصاريف الشخصية والإكراميات' },
  { fr: 'Billets d’entrée aux monuments (optionnels)', ar: 'تذاكر الدخول إلى المعالم (اختيارية)' },
  { fr: 'Activités facultatives sur place', ar: 'الأنشطة الاختيارية في عين المكان' },
];

interface EditableStringListProps {
  title: string;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  addLabel?: string;
  dir?: 'ltr' | 'rtl';
}

export const EditableStringList: React.FC<EditableStringListProps> = ({
  title,
  items,
  onChange,
  placeholder = '',
  addLabel = '+ Ajouter',
  dir = 'ltr',
}) => {
  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    onChange(next);
  };

  return (
    <div className="space-y-2" dir={dir}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700">{title}</span>
        <button
          type="button"
          onClick={() => onChange([...items, ''])}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{addLabel}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic py-1">
          {dir === 'rtl' ? 'لا توجد عناصر مضافة.' : 'Aucun élément ajouté (section masquée si vide).'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input
                type="text"
                value={item}
                placeholder={placeholder}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = e.target.value;
                  onChange(next);
                }}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#2D73A5] focus:outline-none"
              />
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                title="Monter"
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === items.length - 1}
                onClick={() => moveItem(idx, 1)}
                title="Descendre"
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                title="Supprimer"
                className="p-1.5 rounded-lg border border-red-200 bg-white text-red-500 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface PhotoArrayManagerProps {
  title: string;
  photos: TripGalleryImage[];
  onChange: (next: TripGalleryImage[]) => void;
  onAddClick: () => void;
  coverImageUrl?: string;
  onSetCover?: (img: TripGalleryImage) => void;
  addLabel?: string;
  emptyLabel?: string;
}

export const PhotoArrayManager: React.FC<PhotoArrayManagerProps> = ({
  title,
  photos,
  onChange,
  onAddClick,
  coverImageUrl,
  onSetCover,
  addLabel = 'Ajouter des photos',
  emptyLabel = 'Aucune photo ajoutée.',
}) => {
  const movePhoto = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onChange(next);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800">{title}</span>
        <button
          type="button"
          onClick={onAddClick}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D73A5] bg-white px-3 py-1.5 text-xs font-semibold text-[#2D73A5] hover:bg-[#2D73A5]/5 cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{addLabel}</span>
        </button>
      </div>

      {photos.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">{emptyLabel}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {photos.map((photo, idx) => {
            const isCover = coverImageUrl && photo.url === coverImageUrl;
            return (
              <div
                key={photo.id || `${photo.url}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
              >
                <div className="relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-200">
                  <SmartImage
                    src={photo.thumbnailUrl || photo.url}
                    alt={photo.altFr || `Photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {isCover && (
                    <span className="absolute top-1.5 start-1.5 rounded bg-[#119C63] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Couverture
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <input
                    type="text"
                    placeholder="Légende / Alt FR"
                    value={photo.altFr}
                    onChange={(e) => {
                      const next = [...photos];
                      next[idx] = { ...photo, altFr: e.target.value };
                      onChange(next);
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="وصف الصورة بالعربية"
                    value={photo.altAr}
                    onChange={(e) => {
                      const next = [...photos];
                      next[idx] = { ...photo, altAr: e.target.value };
                      onChange(next);
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePhoto(idx, -1)}
                      title="Déplacer avant"
                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === photos.length - 1}
                      onClick={() => movePhoto(idx, 1)}
                      title="Déplacer après"
                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    {onSetCover && !isCover && (
                      <button
                        type="button"
                        onClick={() => onSetCover(photo)}
                        title="Définir comme image principale"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-semibold text-slate-700 hover:border-[#119C63] hover:text-[#119C63] cursor-pointer"
                      >
                        <Star className="w-3 h-3" />
                        <span>Couverture</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onChange(photos.filter((_, i) => i !== idx))}
                    title="Retirer"
                    className="p-1 rounded border border-red-200 bg-white text-red-500 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
