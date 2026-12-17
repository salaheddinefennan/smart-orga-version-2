import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/PWAControls';
import { PrivateQuoteModal } from './components/PrivateQuoteModal';
import { SiteProvider } from './context/SiteContext';
import { HomePage } from './pages/HomePage';
import { LegalPageView } from './pages/LegalPageView';
import { PrivateQuotePage } from './pages/PrivateQuotePage';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripsListPage } from './pages/TripsListPage';

// Lazy-load the administrative dashboard to keep public visitor bundles lightweight
const AdminDashboardPage = lazy(() => import('./admin/AdminDashboardPage'));

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col bg-white text-slate-900">
    <Header />
    <main className="flex-1">{children}</main>
    <Footer />
    <PrivateQuoteModal />
    <FloatingWhatsAppButton />
    <OfflineIndicator />
  </div>
);

export default function App() {
  return (
    <SiteProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <PublicLayout>
                <HomePage />
              </PublicLayout>
            }
          />
          <Route
            path="/sejours"
            element={
              <PublicLayout>
                <TripsListPage />
              </PublicLayout>
            }
          />
          <Route
            path="/sejours/:slug"
            element={
              <PublicLayout>
                <TripDetailPage />
              </PublicLayout>
            }
          />
          <Route
            path="/devis-prive"
            element={
              <PublicLayout>
                <PrivateQuotePage />
              </PublicLayout>
            }
          />
          <Route
            path="/a-propos"
            element={
              <PublicLayout>
                <LegalPageView slug="about" />
              </PublicLayout>
            }
          />
          <Route
            path="/conditions-generales"
            element={
              <PublicLayout>
                <LegalPageView slug="terms" />
              </PublicLayout>
            }
          />
          <Route
            path="/confidentialite"
            element={
              <PublicLayout>
                <LegalPageView slug="privacy" />
              </PublicLayout>
            }
          />
          <Route
            path="/annulation"
            element={
              <PublicLayout>
                <LegalPageView slug="cancellation" />
              </PublicLayout>
            }
          />
          <Route
            path="/contact"
            element={
              <PublicLayout>
                <LegalPageView slug="contact" />
              </PublicLayout>
            }
          />
          <Route
            path="/admin/*"
            element={
              <Suspense
                fallback={
                  <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
                    Chargement de l’espace administration...
                  </div>
                }
              >
                <AdminDashboardPage />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SiteProvider>
  );
}
