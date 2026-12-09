import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CalendarCheck,
  Camera,
  Compass,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquareQuote,
  Navigation,
  PhoneCall,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useSite } from '../context/SiteContext';
import type {
  ActivityLog,
  AdminUserRecord,
  BookingRequest,
  DepartureCityRecord,
  Destination,
  EmailTemplatesConfig,
  FaqItem,
  GalleryItem,
  HeaderNavConfig,
  HomepageConfig,
  HomepageTravelSection,
  ImageOptimizationSettings,
  IntegrationStatus,
  LegalPage,
  MediaAsset,
  MeetingPointRecord,
  PrivateTripRequest,
  SiteAnalytics,
  SiteSettings,
  TeamMember,
  Testimonial,
  Trip,
  TripCategory,
  TripRegion,
} from '../types/smartorga';
import { AdminAuthProvider, useAdminAuth } from './AdminAuthContext';
import { AdminBookingsTab } from './AdminBookingsTab';
import { AdminDepartureLibraryTab } from './AdminDepartureLibraryTab';
import {
  AdminCategoriesTab,
  AdminHomepageTab,
  AdminLegalTab,
  AdminSettingsTab,
  AdminTeamTab,
  AdminTestimonialsTab,
} from './AdminCmsTabs';
import {
  AdminAnalyticsTab,
  AdminEmailSettingsTab,
  AdminFaqsTab,
  AdminFooterContactTab,
  AdminHeaderNavTab,
  AdminImageOptimizationTab,
  AdminInstagramGalleryTab,
  AdminSeoTab,
  AdminSystemHealthTab,
  AdminUsersTab,
} from './AdminExtendedTabs';
import { AdminLoginView } from './AdminLoginView';
import { AdminMediaTab } from './AdminMediaTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminTravelSectionsTab } from './AdminTravelSectionsTab';
import { AdminTripsTab } from './AdminTripsTab';

interface AdminOverviewPayload {
  admin: { email: string; role: string; mode: string };
  integrations: IntegrationStatus;
  settings: SiteSettings;
  homepage: HomepageConfig;
  headerNav: HeaderNavConfig;
  travelSections: HomepageTravelSection[];
  emailTemplates: EmailTemplatesConfig;
  imageOptimization: ImageOptimizationSettings;
  adminUsers: AdminUserRecord[];
  analytics: SiteAnalytics;
  categories: TripCategory[];
  regions?: TripRegion[];
  destinations: Destination[];
  trips: Trip[];
  team: TeamMember[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  media: MediaAsset[];
  legalPages: LegalPage[];
  bookings: BookingRequest[];
  privateRequests: PrivateTripRequest[];
  departureCitiesLibrary?: DepartureCityRecord[];
  meetingPointsLibrary?: MeetingPointRecord[];
  activityLogs: ActivityLog[];
}

interface NavItem {
  key: string;
  labelFr: string;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface NavGroup {
  titleFr: string;
  titleAr: string;
  items: NavItem[];
}

const AdminShellInner: React.FC = () => {
  const { lang, setLang, t, refreshSite } = useSite();
  const isAr = lang === 'ar';
  const { token, adminEmail, checking, logout, adminFetch } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<string>('overview');
  const [contentSubTab, setContentSubTab] = useState<'homepage' | 'legal'>('homepage');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [payload, setPayload] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const resp = await adminFetch('/api/admin/overview');
      if (resp.ok) {
        const json = (await resp.json()) as AdminOverviewPayload;
        setPayload(json);
      }
    } finally {
      setLoading(false);
    }
  }, [token, adminFetch]);

  useEffect(() => {
    if (token) loadData();
  }, [token, loadData]);

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([loadData(), refreshSite()]);
  }, [loadData, refreshSite]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-7 h-7 text-[#2D73A5] animate-spin" />
      </div>
    );
  }

  if (!token) {
    return <AdminLoginView />;
  }

  const navGroups: NavGroup[] = [
    {
      titleFr: 'Tableau de bord & Offres',
      titleAr: 'لوحة التحكم والعروض',
      items: [
        { key: 'overview', labelFr: 'Vue d’ensemble', labelAr: 'نظرة عامة', icon: LayoutDashboard },
        { key: 'trips', labelFr: 'Programmes & Séjours', labelAr: 'برامج الرحلات', icon: Compass },
        {
          key: 'travel-sections',
          labelFr: 'Sections Accueil',
          labelAr: 'أقسام الصفحة الرئيسية',
          icon: Layers,
          badge: payload?.travelSections.filter((s) => s.isActive).length || 0,
        },
        { key: 'categories', labelFr: 'Catégories & Régions', labelAr: 'الفئات والمناطق', icon: FolderTree },
        {
          key: 'departure-library',
          labelFr: 'Villes & Points de rencontre',
          labelAr: 'مدن ونقاط التجمع',
          icon: MapPin,
        },
        {
          key: 'bookings',
          labelFr: 'Demandes de réservation',
          labelAr: 'طلبات الحجز',
          icon: CalendarCheck,
          badge: payload?.bookings.filter((b) => b.status === 'new').length || 0,
        },
      ],
    },
    {
      titleFr: 'Contenu & Vitrine',
      titleAr: 'المحتوى والواجهة',
      items: [
        {
          key: 'testimonials',
          labelFr: 'Avis clients',
          labelAr: 'آراء المسافرين',
          icon: MessageSquareQuote,
          badge: payload?.testimonials.filter((r) => !r.isApproved).length || 0,
        },
        { key: 'team', labelFr: 'Équipe Smart Orga', labelAr: 'فريق العمل', icon: Users },
        { key: 'instagram', labelFr: 'Galerie Instagram', labelAr: 'معرض إنستغرام', icon: Camera },
        { key: 'faqs', labelFr: 'Foire aux questions', labelAr: 'الأسئلة الشائعة', icon: HelpCircle },
        { key: 'content', labelFr: 'Contenu & Pages légales', labelAr: 'محتوى الموقع والقانون', icon: Home },
        { key: 'header-nav', labelFr: 'En-tête & Navigation', labelAr: 'الترويسة والقائمة', icon: Navigation },
        { key: 'footer-contact', labelFr: 'Pied de page & Contact', labelAr: 'التذييل والتواصل', icon: PhoneCall },
      ],
    },
    {
      titleFr: 'Médias, SEO & Performance',
      titleAr: 'الوسائط والسيو والأداء',
      items: [
        { key: 'media', labelFr: 'Médiathèque', labelAr: 'مكتبة الوسائط', icon: ImageIcon },
        { key: 'image-opt', labelFr: 'Optimisation images', labelAr: 'تحسين الصور', icon: Sparkles },
        { key: 'seo', labelFr: 'Gestion SEO', labelAr: 'تحسين محركات البحث', icon: Globe },
        { key: 'analytics', labelFr: 'Statistiques & Trafic', labelAr: 'الإحصائيات والتحليلات', icon: BarChart3 },
      ],
    },
    {
      titleFr: 'Système & Sécurité',
      titleAr: 'النظام والأمان',
      items: [
        { key: 'email', labelFr: 'Emails & Resend', labelAr: 'إعدادات البريد الإلكتروني', icon: Mail },
        { key: 'settings', labelFr: 'Paramètres du site', labelAr: 'إعدادات الموقع', icon: Settings },
        { key: 'users', labelFr: 'Utilisateurs & Rôles', labelAr: 'المستخدمون والصلاحيات', icon: Shield },
        { key: 'health', labelFr: 'Santé système & Logs', labelAr: 'صحة النظام والسجل', icon: Activity },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentNav = allNavItems.find((n) => n.key === activeTab);

  const navigateTab = (tab: string) => {
    if (tab === 'homepage') {
      setActiveTab('content');
      setContentSubTab('homepage');
    } else if (tab === 'legal') {
      setActiveTab('content');
      setContentSubTab('legal');
    } else if (tab === 'logs') {
      setActiveTab('health');
    } else if (tab === 'faq') {
      setActiveTab('faqs');
    } else {
      setActiveTab(tab);
    }
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Sidebar (Desktop sticky, Mobile slide-over) */}
      <aside
        className={`fixed lg:sticky top-0 inset-y-0 start-0 z-40 w-68 max-w-[85vw] h-screen bg-white border-e border-slate-200 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full lg:rtl:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <BrandLogo className="h-8" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 cursor-pointer"
            aria-label={isAr ? 'إغلاق القائمة' : 'Fermer le menu'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.titleFr} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isAr ? group.titleAr : group.titleFr}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateTab(item.key)}
                    className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2D73A5]/10 text-[#2D73A5]'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{isAr ? item.labelAr : item.labelFr}</span>
                    </span>
                    {item.badge ? (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          item.key === 'travel-sections'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-[#119C63] text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 shrink-0">
          <div className="px-3 py-1 text-[11px] text-slate-500 truncate">{adminEmail}</div>
          <Link
            to="/"
            className="w-full inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t.admin.backToSite}</span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.admin.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={isAr ? 'قائمة الإدارة' : 'Menu administration'}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold text-slate-900 truncate">
              <span className="text-slate-400 font-medium hidden sm:inline">Smart Orga / </span>
              {currentNav ? (isAr ? currentNav.labelAr : currentNav.labelFr) : ''}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer ${
                  lang === 'fr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer ${
                  lang === 'ar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                AR
              </button>
            </div>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isAr ? 'تحديث' : 'Actualiser'}</span>
            </button>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto flex-1">
          {!payload ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="w-6 h-6 text-[#2D73A5] animate-spin" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  trips={payload.trips}
                  bookings={payload.bookings}
                  privateRequests={payload.privateRequests}
                  activityLogs={payload.activityLogs}
                  integrations={payload.integrations}
                  onNavigateTab={navigateTab}
                />
              )}

              {activeTab === 'trips' && (
                <AdminTripsTab
                  trips={payload.trips}
                  categories={payload.categories}
                  regions={payload.regions || []}
                  destinations={payload.destinations}
                  media={payload.media}
                  travelSections={payload.travelSections}
                  settings={payload.settings}
                  bookings={payload.bookings}
                  departureCitiesLibrary={payload.departureCitiesLibrary || []}
                  meetingPointsLibrary={payload.meetingPointsLibrary || []}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'travel-sections' && (
                <AdminTravelSectionsTab
                  sections={payload.travelSections}
                  trips={payload.trips}
                  categories={payload.categories}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'categories' && (
                <AdminCategoriesTab
                  categories={payload.categories}
                  regions={payload.regions || []}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'departure-library' && (
                <AdminDepartureLibraryTab
                  cities={payload.departureCitiesLibrary || []}
                  meetingPoints={payload.meetingPointsLibrary || []}
                  trips={payload.trips}
                  bookings={payload.bookings}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'bookings' && (
                <AdminBookingsTab
                  bookings={payload.bookings}
                  privateRequests={payload.privateRequests}
                  trips={payload.trips}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'testimonials' && (
                <AdminTestimonialsTab
                  testimonials={payload.testimonials}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'team' && (
                <AdminTeamTab
                  team={payload.team}
                  media={payload.media}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'instagram' && (
                <AdminInstagramGalleryTab
                  gallery={payload.gallery}
                  media={payload.media}
                  settings={payload.settings}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'faqs' && (
                <AdminFaqsTab
                  faqs={payload.faqs}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'content' && (
                <div className="space-y-5">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setContentSubTab('homepage')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        contentSubTab === 'homepage'
                          ? 'bg-[#2D73A5] text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Home className="w-3.5 h-3.5" />
                      <span>{isAr ? 'محتوى الصفحة الرئيسية' : 'Contenu page d’accueil'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setContentSubTab('legal')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        contentSubTab === 'legal'
                          ? 'bg-[#2D73A5] text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{isAr ? 'الصفحات القانونية' : 'Pages légales'}</span>
                    </button>
                  </div>
                  {contentSubTab === 'homepage' ? (
                    <AdminHomepageTab
                      homepage={payload.homepage}
                      media={payload.media}
                      onRefresh={handleRefreshAll}
                      onNotify={notify}
                    />
                  ) : (
                    <AdminLegalTab
                      legalPages={payload.legalPages}
                      onRefresh={handleRefreshAll}
                      onNotify={notify}
                    />
                  )}
                </div>
              )}

              {activeTab === 'header-nav' && (
                <AdminHeaderNavTab
                  headerNav={payload.headerNav}
                  settings={payload.settings}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'footer-contact' && (
                <AdminFooterContactTab
                  settings={payload.settings}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'media' && (
                <AdminMediaTab
                  media={payload.media}
                  optimizationConfig={payload.imageOptimization}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'image-opt' && (
                <AdminImageOptimizationTab
                  config={payload.imageOptimization}
                  media={payload.media}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'seo' && (
                <AdminSeoTab
                  settings={payload.settings}
                  trips={payload.trips}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'analytics' && (
                <AdminAnalyticsTab
                  analytics={payload.analytics}
                  trips={payload.trips}
                  regions={payload.regions || []}
                  destinations={payload.destinations}
                  travelSections={payload.travelSections}
                  bookings={payload.bookings}
                  privateRequests={payload.privateRequests}
                />
              )}

              {activeTab === 'email' && (
                <AdminEmailSettingsTab
                  settings={payload.settings}
                  templates={payload.emailTemplates}
                  integrations={payload.integrations}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'settings' && (
                <AdminSettingsTab
                  settings={payload.settings}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab
                  users={payload.adminUsers}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}

              {activeTab === 'health' && (
                <AdminSystemHealthTab
                  integrations={payload.integrations}
                  logs={payload.activityLogs}
                  tripsCount={payload.trips.length}
                  sectionsCount={payload.travelSections.length}
                  bookingsCount={payload.bookings.length}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Notification Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 end-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export const AdminDashboardPage: React.FC = () => (
  <AdminAuthProvider>
    <AdminShellInner />
  </AdminAuthProvider>
);

export default AdminDashboardPage;
