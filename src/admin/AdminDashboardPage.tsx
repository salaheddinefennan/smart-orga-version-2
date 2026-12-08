import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CalendarCheck,
  Compass,
  ExternalLink,
  FileText,
  FolderTree,
  HelpCircle,
  Home,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareQuote,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useSite } from '../context/SiteContext';
import type {
  ActivityLog,
  BookingRequest,
  Destination,
  FaqItem,
  GalleryItem,
  HomepageConfig,
  IntegrationStatus,
  LegalPage,
  MediaAsset,
  PrivateTripRequest,
  SiteSettings,
  TeamMember,
  Testimonial,
  Trip,
  TripCategory,
} from '../types/smartorga';
import { AdminAuthProvider, useAdminAuth } from './AdminAuthContext';
import { AdminBookingsTab } from './AdminBookingsTab';
import {
  AdminCategoriesTab,
  AdminFaqGalleryTab,
  AdminHomepageTab,
  AdminLegalTab,
  AdminLogsTab,
  AdminSettingsTab,
  AdminTeamTab,
  AdminTestimonialsTab,
} from './AdminCmsTabs';
import { AdminLoginView } from './AdminLoginView';
import { AdminMediaTab } from './AdminMediaTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminTripsTab } from './AdminTripsTab';

interface AdminOverviewPayload {
  admin: { email: string; role: string; mode: string };
  integrations: IntegrationStatus;
  settings: SiteSettings;
  homepage: HomepageConfig;
  categories: TripCategory[];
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
  activityLogs: ActivityLog[];
}

const AdminShellInner: React.FC = () => {
  const { lang, setLang, t, refreshSite } = useSite();
  const { token, adminEmail, checking, logout, adminFetch } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<string>('overview');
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

  const navItems = [
    { key: 'overview', label: t.admin.nav.overview, icon: LayoutDashboard },
    { key: 'trips', label: t.admin.nav.trips, icon: Compass },
    {
      key: 'bookings',
      label: t.admin.nav.bookings,
      icon: CalendarCheck,
      badge: payload?.bookings.filter((b) => b.status === 'new').length || 0,
    },
    { key: 'homepage', label: t.admin.nav.homepage, icon: Home },
    { key: 'categories', label: t.admin.nav.categories, icon: FolderTree },
    { key: 'team', label: t.admin.nav.team, icon: Users },
    {
      key: 'testimonials',
      label: t.admin.nav.testimonials,
      icon: MessageSquareQuote,
      badge: payload?.testimonials.filter((r) => !r.isApproved).length || 0,
    },
    { key: 'faq', label: t.admin.nav.faq, icon: HelpCircle },
    { key: 'media', label: t.admin.nav.media, icon: ImageIcon },
    { key: 'settings', label: t.admin.nav.settings, icon: Settings },
    { key: 'legal', label: t.admin.nav.legal, icon: FileText },
    { key: 'logs', label: t.admin.nav.logs, icon: Activity },
  ];

  const currentNav = navItems.find((n) => n.key === activeTab);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar (Desktop fixed, Mobile slide-over) */}
      <aside
        className={`fixed lg:sticky top-0 inset-y-0 start-0 z-40 w-64 bg-white border-e border-slate-200 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full lg:rtl:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <BrandLogo className="h-8" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2D73A5]/10 text-[#2D73A5]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="bg-[#119C63] text-white text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-3 py-1.5 text-[11px] text-slate-500 truncate">
            {adminEmail}
          </div>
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
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Menu administration"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold text-slate-900 truncate">
              <span className="text-slate-400 font-medium hidden sm:inline">Smart Orga / </span>
              {currentNav?.label}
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
              <span className="hidden sm:inline">Actualiser</span>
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
                  onNavigateTab={setActiveTab}
                />
              )}
              {activeTab === 'trips' && (
                <AdminTripsTab
                  trips={payload.trips}
                  categories={payload.categories}
                  destinations={payload.destinations}
                  media={payload.media}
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
              {activeTab === 'homepage' && (
                <AdminHomepageTab
                  homepage={payload.homepage}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}
              {activeTab === 'categories' && (
                <AdminCategoriesTab
                  categories={payload.categories}
                  destinations={payload.destinations}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}
              {activeTab === 'team' && (
                <AdminTeamTab
                  team={payload.team}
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
              {activeTab === 'faq' && (
                <AdminFaqGalleryTab
                  faqs={payload.faqs}
                  gallery={payload.gallery}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}
              {activeTab === 'media' && (
                <AdminMediaTab
                  media={payload.media}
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
              {activeTab === 'legal' && (
                <AdminLegalTab
                  legalPages={payload.legalPages}
                  onRefresh={handleRefreshAll}
                  onNotify={notify}
                />
              )}
              {activeTab === 'logs' && <AdminLogsTab logs={payload.activityLogs} />}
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
