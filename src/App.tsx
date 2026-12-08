import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { LayoutShell, type NavKey } from './components/LayoutShell.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { SPLASH_PREVIEW_EVENT } from './lib/brand.ts';
import { AiAssistantPage } from './pages/AiAssistantPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DayBookPage } from './pages/DayBookPage.tsx';
import { GstTaxPage } from './pages/GstTaxPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { NearbyCompaniesPage } from './pages/NearbyCompaniesPage.tsx';
import { PartiesPage } from './pages/PartiesPage.tsx';
import { PaymentsFinancePage } from './pages/PaymentsFinancePage.tsx';
import { ProductsServicesPage } from './pages/ProductsServicesPage.tsx';
import { PurchasesPage } from './pages/PurchasesPage.tsx';
import { QuotationsPage } from './pages/QuotationsPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SalesInvoicesPage } from './pages/SalesInvoicesPage.tsx';
import { TeamAndSettingsPage } from './pages/TeamAndSettingsPage.tsx';

function WorkspaceApp() {
  const { token, activeBusiness } = useAuth();
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [subAction, setSubAction] = useState<string | undefined>(undefined);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const onReplay = () => setShowSplash(true);
    window.addEventListener(SPLASH_PREVIEW_EVENT, onReplay);
    return () => window.removeEventListener(SPLASH_PREVIEW_EVENT, onReplay);
  }, []);

  const handleNavigate = (key: NavKey, action?: string) => {
    setActiveNav(key);
    setSubAction(action);
  };

  return (
    <>
      <AnimatePresence>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} durationMs={2500} />}
      </AnimatePresence>

      {!token || !activeBusiness ? (
        <motion.div
          key="auth-view"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35 }}
        >
          <AuthScreen />
        </motion.div>
      ) : (
        <motion.div
          key="dashboard-view"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35 }}
        >
          <LayoutShell activeNav={activeNav} onNavigate={handleNavigate}>
            {activeNav === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
            {activeNav === 'sales' && <SalesInvoicesPage initialAction={subAction} />}
            {activeNav === 'quotations' && <QuotationsPage initialAction={subAction} />}
            {activeNav === 'purchases' && <PurchasesPage initialAction={subAction} />}
            {activeNav === 'parties' && <PartiesPage />}
            {activeNav === 'products' && <ProductsServicesPage />}
            {activeNav === 'inventory' && <InventoryPage />}
            {activeNav === 'daybook' && <DayBookPage />}
            {activeNav === 'finance' && <PaymentsFinancePage initialAction={subAction} />}
            {activeNav === 'gst' && <GstTaxPage />}
            {activeNav === 'reports' && <ReportsPage />}
            {activeNav === 'nearby' && <NearbyCompaniesPage />}
            {activeNav === 'ai' && <AiAssistantPage />}
            {activeNav === 'settings' && <TeamAndSettingsPage initialAction={subAction} />}
          </LayoutShell>
        </motion.div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceApp />
    </AuthProvider>
  );
}
