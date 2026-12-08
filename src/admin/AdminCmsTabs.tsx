import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import type {
  ActivityLog,
  Destination,
  FaqItem,
  GalleryItem,
  HomepageConfig,
  LegalPage,
  SiteSettings,
  TeamMember,
  Testimonial,
  TripCategory,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface SaveableProps {
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

/* =========================== 1. HOMEPAGE TAB =========================== */
export const AdminHomepageTab: React.FC<SaveableProps & { homepage: HomepageConfig }> = ({
  homepage,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState<HomepageConfig>(homepage);
  const [saving, setSaving] = useState(false);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const next = [...draft.sectionOrder];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, sectionOrder: next });
  };

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/homepage', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Configuration de la page d’accueil enregistrée.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Hero (Bannière principale FR & AR)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <input
              type="text"
              value={draft.hero.headlineFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineFr: e.target.value } })}
              placeholder="Titre principal FR"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={draft.hero.headlineAccentFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAccentFr: e.target.value } })}
              placeholder="Partie accentuée bleue FR"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={draft.hero.descriptionFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, descriptionFr: e.target.value } })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-2.5" dir="rtl">
            <input
              type="text"
              value={draft.hero.headlineAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAr: e.target.value } })}
              placeholder="العنوان الرئيسي بالعربية"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={draft.hero.headlineAccentAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAccentAr: e.target.value } })}
              placeholder="الجزء المبرز بالعربية"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={draft.hero.descriptionAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, descriptionAr: e.target.value } })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Trust Indicators */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Indicateurs de confiance</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {draft.trustStats.map((st, idx) => (
            <div key={st.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <input
                type="text"
                value={st.value}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, value: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-bold"
              />
              <input
                type="text"
                value={st.labelFr}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, labelFr: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                dir="rtl"
                value={st.labelAr}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, labelAr: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Section Ordering & Visibility */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Ordre et visibilité des sections</h2>
        <div className="divide-y divide-slate-100">
          {draft.sectionOrder.map((key, idx) => {
            const visible = draft.sectionVisibility[key] !== false;
            return (
              <div key={key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="font-mono-tabular font-semibold text-slate-800">{key}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        sectionVisibility: { ...draft.sectionVisibility, [key]: !visible },
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-semibold cursor-pointer ${
                      visible ? 'bg-emerald-50 text-[#119C63]' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {visible ? 'Visible' : 'Masquée'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer la page d’accueil'}</span>
        </button>
      </div>
    </div>
  );
};

/* =================== 2. CATEGORIES & DESTINATIONS TAB =================== */
export const AdminCategoriesTab: React.FC<
  SaveableProps & { categories: TripCategory[]; destinations: Destination[] }
> = ({ categories, destinations, onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [cats, setCats] = useState<TripCategory[]>(categories);
  const [dests, setDests] = useState<Destination[]>(destinations);
  const [saving, setSaving] = useState(false);

  const saveAll = async () => {
    setSaving(true);
    try {
      await adminFetch('/api/admin/categories', { method: 'PUT', body: JSON.stringify({ categories: cats }) });
      await adminFetch('/api/admin/destinations', { method: 'PUT', body: JSON.stringify({ destinations: dests }) });
      await onRefresh();
      onNotify('Catégories et destinations enregistrées.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Catégories de voyage</h2>
          <button
            type="button"
            onClick={() =>
              setCats([
                ...cats,
                {
                  id: `cat-${Date.now()}`,
                  slug: `categorie-${cats.length + 1}`,
                  nameFr: 'Nouvelle catégorie',
                  nameAr: 'فئة جديدة',
                  icon: 'compass',
                  sortOrder: cats.length + 1,
                  isVisible: true,
                },
              ])
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter
          </button>
        </div>
        {cats.map((c, idx) => (
          <div key={c.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <input
              type="text"
              value={c.slug}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, slug: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono-tabular"
            />
            <input
              type="text"
              value={c.nameFr}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, nameFr: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={c.nameAr}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, nameAr: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = [...cats];
                  next[idx] = { ...c, isVisible: !c.isVisible };
                  setCats(next);
                }}
                className="text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {c.isVisible ? 'Visible' : 'Masquée'}
              </button>
              <button
                type="button"
                onClick={() => setCats(cats.filter((_, i) => i !== idx))}
                className="text-red-500 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Destinations</h2>
          <button
            type="button"
            onClick={() =>
              setDests([
                ...dests,
                {
                  id: `dest-${Date.now()}`,
                  slug: `destination-${dests.length + 1}`,
                  regionKey: 'atlas',
                  nameFr: 'Nouvelle destination',
                  nameAr: 'وجهة جديدة',
                  descriptionFr: '',
                  descriptionAr: '',
                  coverImageUrl: '',
                  isPublished: true,
                  sortOrder: dests.length + 1,
                },
              ])
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter
          </button>
        </div>
        {dests.map((d, idx) => (
          <div key={d.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <input
              type="text"
              value={d.slug}
              onChange={(e) => {
                const next = [...dests];
                next[idx] = { ...d, slug: e.target.value };
                setDests(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono-tabular"
            />
            <input
              type="text"
              value={d.nameFr}
              onChange={(e) => {
                const next = [...dests];
                next[idx] = { ...d, nameFr: e.target.value };
                setDests(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={d.nameAr}
              onChange={(e) => {
                const next = [...dests];
                next[idx] = { ...d, nameAr: e.target.value };
                setDests(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDests(dests.filter((_, i) => i !== idx))}
                className="text-red-500 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={saveAll}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================ 3. TEAM TAB ============================= */
export const AdminTeamTab: React.FC<SaveableProps & { team: TeamMember[] }> = ({
  team,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [members, setMembers] = useState<TeamMember[]>(team);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/team', {
        method: 'PUT',
        body: JSON.stringify({ team: members }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Équipe mise à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-xs text-slate-500">Gérez les membres affichés dans la section « L’Équipe Smart Orga ».</p>
        <button
          type="button"
          onClick={() =>
            setMembers([
              ...members,
              {
                id: `team-${Date.now()}`,
                fullName: 'Nouveau membre',
                roleFr: 'Accompagnateur',
                roleAr: 'مرافق رحلات',
                bioFr: '',
                bioAr: '',
                photoUrl: '',
                instagramUrl: '',
                isPublished: true,
                sortOrder: members.length + 1,
              },
            ])
          }
          className="inline-flex items-center gap-1 rounded-lg bg-[#2D73A5] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Ajouter un membre
        </button>
      </div>

      {members.map((m, idx) => (
        <div key={m.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={m.fullName}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, fullName: e.target.value };
                setMembers(next);
              }}
              placeholder="Nom complet"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
            />
            <input
              type="text"
              value={m.roleFr}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, roleFr: e.target.value };
                setMembers(next);
              }}
              placeholder="Poste FR"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={m.roleAr}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, roleAr: e.target.value };
                setMembers(next);
              }}
              placeholder="المنصب بالعربية"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              rows={2}
              value={m.bioFr}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, bioFr: e.target.value };
                setMembers(next);
              }}
              placeholder="Biographie FR"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              dir="rtl"
              value={m.bioAr}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, bioAr: e.target.value };
                setMembers(next);
              }}
              placeholder="نبذة بالعربية"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={m.photoUrl}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, photoUrl: e.target.value };
                setMembers(next);
              }}
              placeholder="URL photo (optionnel)"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs flex-1 min-w-[200px]"
            />
            <input
              type="text"
              value={m.instagramUrl}
              onChange={(e) => {
                const next = [...members];
                next[idx] = { ...m, instagramUrl: e.target.value };
                setMembers(next);
              }}
              placeholder="Lien Instagram"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs flex-1 min-w-[200px]"
            />
            <button
              type="button"
              onClick={() => setMembers(members.filter((_, i) => i !== idx))}
              className="text-xs font-semibold text-red-600 px-2 cursor-pointer"
            >
              Supprimer
            </button>
          </div>
        </div>
      ))}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" /> Enregistrer l’équipe
        </button>
      </div>
    </div>
  );
};

/* ======================== 4. TESTIMONIALS TAB ======================== */
export const AdminTestimonialsTab: React.FC<SaveableProps & { testimonials: Testimonial[] }> = ({
  testimonials,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [items, setItems] = useState<Testimonial[]>(testimonials);
  const [saving, setSaving] = useState(false);

  const save = async (nextItems = items) => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/testimonials', {
        method: 'PUT',
        body: JSON.stringify({ testimonials: nextItems }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Avis clients mis à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        {items.map((rev, idx) => (
          <div key={rev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 text-xs">
                <strong className="text-slate-900">{rev.customerName}</strong>
                <span className="text-slate-400">· {rev.city} · {rev.tripReference} · {rev.rating}/5</span>
                {!rev.isApproved && (
                  <span className="text-amber-700 font-semibold">· En attente d’approbation</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{rev.reviewText}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = [...items];
                  const nextPub = !(rev.isApproved && rev.isPublished);
                  next[idx] = { ...rev, isApproved: nextPub, isPublished: nextPub, isVerified: true };
                  setItems(next);
                  save(next);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  rev.isApproved && rev.isPublished
                    ? 'bg-emerald-50 text-[#119C63]'
                    : 'bg-[#2D73A5] text-white'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {rev.isApproved && rev.isPublished ? 'Publié' : 'Approuver & Publier'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = items.filter((_, i) => i !== idx);
                  setItems(next);
                  save(next);
                }}
                className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      {saving && <p className="text-xs text-slate-500">Synchronisation...</p>}
    </div>
  );
};

/* ======================== 5. FAQ & GALLERY TAB ======================== */
export const AdminFaqGalleryTab: React.FC<
  SaveableProps & { faqs: FaqItem[]; gallery: GalleryItem[] }
> = ({ faqs, gallery, onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [faqList, setFaqList] = useState<FaqItem[]>(faqs);
  const [galList, setGalList] = useState<GalleryItem[]>(gallery);
  const [saving, setSaving] = useState(false);

  const saveAll = async () => {
    setSaving(true);
    try {
      await adminFetch('/api/admin/faqs', { method: 'PUT', body: JSON.stringify({ faqs: faqList }) });
      await adminFetch('/api/admin/gallery', { method: 'PUT', body: JSON.stringify({ gallery: galList }) });
      await onRefresh();
      onNotify('FAQ et galerie Instagram enregistrées.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Questions Fréquentes (FAQ)</h2>
          <button
            type="button"
            onClick={() =>
              setFaqList([
                ...faqList,
                {
                  id: `faq-${Date.now()}`,
                  questionFr: 'Nouvelle question ?',
                  questionAr: 'سؤال جديد؟',
                  answerFr: '',
                  answerAr: '',
                  isPublished: true,
                  sortOrder: faqList.length + 1,
                },
              ])
            }
            className="text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            + Ajouter une question
          </button>
        </div>
        {faqList.map((f, idx) => (
          <div key={f.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                type="text"
                value={f.questionFr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, questionFr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="Question FR"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
              />
              <input
                type="text"
                dir="rtl"
                value={f.questionAr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, questionAr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="السؤال بالعربية"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
              />
              <textarea
                rows={2}
                value={f.answerFr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, answerFr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="Réponse FR"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                dir="rtl"
                value={f.answerAr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, answerAr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="الجواب بالعربية"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFaqList(faqList.filter((_, i) => i !== idx))}
                className="text-xs text-red-600 cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Galerie Instagram manuelle</h2>
          <button
            type="button"
            onClick={() =>
              setGalList([
                ...galList,
                {
                  id: `gal-${Date.now()}`,
                  imageUrl: '',
                  thumbnailUrl: '',
                  captionFr: '',
                  captionAr: '',
                  instagramLink: 'https://www.instagram.com/smart_orga/',
                  isPublished: true,
                  sortOrder: galList.length + 1,
                },
              ])
            }
            className="text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            + Ajouter une photo
          </button>
        </div>
        {galList.map((g, idx) => (
          <div key={g.id} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
            <input
              type="text"
              value={g.imageUrl}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, imageUrl: e.target.value, thumbnailUrl: e.target.value };
                setGalList(next);
              }}
              placeholder="URL image"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={g.captionFr}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, captionFr: e.target.value };
                setGalList(next);
              }}
              placeholder="Légende FR"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={g.captionAr}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, captionAr: e.target.value };
                setGalList(next);
              }}
              placeholder="الوصف بالعربية"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGalList(galList.filter((_, i) => i !== idx))}
                className="text-xs text-red-600 cursor-pointer"
              >
                Retirer
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={saveAll}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" /> Enregistrer FAQ & Galerie
        </button>
      </div>
    </div>
  );
};

/* ======================= 6. SETTINGS & SEO TAB ======================= */
export const AdminSettingsTab: React.FC<SaveableProps & { settings: SiteSettings }> = ({
  settings,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Paramètres globaux et SEO enregistrés.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Identité, Contacts & WhatsApp</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nom de l’agence</label>
            <input
              type="text"
              value={draft.companyName}
              onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">URL du Logo personnalisé (optionnel)</label>
            <input
              type="text"
              value={draft.logoUrl}
              onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
              placeholder="/uploads/branding/..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">WhatsApp Principal</label>
            <input
              type="text"
              value={draft.primaryWhatsapp}
              onChange={(e) => setDraft({ ...draft, primaryWhatsapp: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">WhatsApp Secondaire</label>
            <input
              type="text"
              value={draft.secondaryWhatsapp}
              onChange={(e) => setDraft({ ...draft, secondaryWhatsapp: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">E-mail de contact public</label>
            <input
              type="email"
              value={draft.contactEmail}
              onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">E-mail notifications Resend (Agence)</label>
            <input
              type="email"
              value={draft.notificationEmail}
              onChange={(e) => setDraft({ ...draft, notificationEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Instagram officiel</label>
            <input
              type="url"
              value={draft.instagramUrl}
              onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="flex items-center pt-5">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.sendCustomerConfirmation}
                onChange={(e) => setDraft({ ...draft, sendCustomerConfirmation: e.target.checked })}
              />
              <span className="font-semibold text-slate-700">
                Envoyer aussi un e-mail de confirmation au client (Resend)
              </span>
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Barre supérieure & SEO par défaut</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <input
            type="text"
            value={draft.topBarDepartureFr}
            onChange={(e) => setDraft({ ...draft, topBarDepartureFr: e.target.value })}
            placeholder="Top bar départs FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            dir="rtl"
            value={draft.topBarDepartureAr}
            onChange={(e) => setDraft({ ...draft, topBarDepartureAr: e.target.value })}
            placeholder="شريط الانطلاقات بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            value={draft.seoTitleFr}
            onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
            placeholder="Titre SEO FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            dir="rtl"
            value={draft.seoTitleAr}
            onChange={(e) => setDraft({ ...draft, seoTitleAr: e.target.value })}
            placeholder="عنوان SEO بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <textarea
            rows={2}
            value={draft.seoDescriptionFr}
            onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
            placeholder="Description SEO FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <textarea
            rows={2}
            dir="rtl"
            value={draft.seoDescriptionAr}
            onChange={(e) => setDraft({ ...draft, seoDescriptionAr: e.target.value })}
            placeholder="وصف SEO بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" /> Enregistrer les paramètres
        </button>
      </div>
    </form>
  );
};

/* ======================== 7. LEGAL PAGES TAB ======================== */
export const AdminLegalTab: React.FC<SaveableProps & { legalPages: LegalPage[] }> = ({
  legalPages,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [pages, setPages] = useState<LegalPage[]>(legalPages);
  const [activeSlug, setActiveSlug] = useState<LegalPage['slug']>(legalPages[0]?.slug || 'about');
  const [saving, setSaving] = useState(false);

  const currentIdx = pages.findIndex((p) => p.slug === activeSlug);
  const current = pages[currentIdx];

  const save = async () => {
    setSaving(true);
    try {
      const updated = pages.map((p) =>
        p.slug === activeSlug ? { ...p, updatedAt: new Date().toISOString() } : p,
      );
      const resp = await adminFetch('/api/admin/legal-pages', {
        method: 'PUT',
        body: JSON.stringify({ legalPages: updated }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Page légale mise à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {pages.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => setActiveSlug(p.slug)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeSlug === p.slug ? 'bg-[#2D73A5] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {p.titleFr}
          </button>
        ))}
      </div>

      {current && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">Français (FR)</label>
              <input
                type="text"
                value={current.titleFr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, titleFr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"
              />
              <textarea
                rows={10}
                value={current.contentFr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, contentFr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
            <div className="space-y-2" dir="rtl">
              <label className="text-xs font-semibold text-slate-700">العربية (AR)</label>
              <input
                type="text"
                value={current.titleAr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, titleAr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"
              />
              <textarea
                rows={10}
                value={current.contentAr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, contentAr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" /> Enregistrer cette page
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ======================= 8. ACTIVITY LOGS TAB ======================= */
export const AdminLogsTab: React.FC<{ logs: ActivityLog[] }> = ({ logs }) => (
  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-start text-xs">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
          <tr>
            <th className="px-4 py-3 font-semibold text-start">Horodatage</th>
            <th className="px-4 py-3 font-semibold text-start">Administrateur</th>
            <th className="px-4 py-3 font-semibold text-start">Action</th>
            <th className="px-4 py-3 font-semibold text-start">Détails</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((log) => (
            <tr key={log.id}>
              <td className="px-4 py-2.5 font-mono-tabular text-slate-500 whitespace-nowrap">
                {new Date(log.createdAt).toLocaleString('fr-FR')}
              </td>
              <td className="px-4 py-2.5 font-medium text-slate-800">{log.actorEmail}</td>
              <td className="px-4 py-2.5 font-mono-tabular text-[#2D73A5] font-semibold">
                {log.action}
              </td>
              <td className="px-4 py-2.5 text-slate-700">{log.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
