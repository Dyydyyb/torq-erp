import React, { Suspense, lazy, useState } from 'react';
import { ErpProvider, useErp } from './store/useErpStore';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './pages/LoginPage';
import type { ModuleKey } from './types/erp';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const PosPage = lazy(() => import('./pages/PosPage').then((m) => ({ default: m.PosPage })));
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const StockHistoryPage = lazy(() =>
  import('./pages/StockHistoryPage').then((m) => ({ default: m.StockHistoryPage }))
);
const FinancePage = lazy(() =>
  import('./pages/FinancePage').then((m) => ({ default: m.FinancePage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const CatalogWebsitePage = lazy(() =>
  import('./pages/CatalogWebsitePage').then((m) => ({ default: m.CatalogWebsitePage }))
);

const AUTH_STORAGE_KEY = 'torq_erp_auth_v1';

const MainShell: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const { syncError } = useErp();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar activeModule={activeModule} onSelectModule={setActiveModule} onLogout={onLogout} />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full">
        {syncError && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
            Error de sincronización con Supabase: {syncError}
          </div>
        )}
        <Suspense
          fallback={
            <div className="py-16 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              Cargando módulo...
            </div>
          }
        >
          {activeModule === 'dashboard' && <DashboardPage />}
          {activeModule === 'pos' && <PosPage />}
          {activeModule === 'orders' && <OrdersPage />}
          {activeModule === 'inventory' && <InventoryPage />}
          {activeModule === 'stock-history' && <StockHistoryPage />}
          {activeModule === 'finance' && <FinancePage />}
          {activeModule === 'reports' && <ReportsPage />}
          {activeModule === 'categories' && <CategoriesPage />}
        </Suspense>
      </main>
    </div>
  );
};

export function App() {
  const isAdminRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

  const [authenticated, setAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTH_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const handleLogin = () => {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
    } catch {
      // Ignore
    }
    setAuthenticated(true);
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setAuthenticated(false);
  };

  return (
    <ErpProvider>
      {!isAdminRoute ? (
        <Suspense
          fallback={
            <div className="min-h-screen bg-white flex items-center justify-center text-xs font-semibold text-slate-500">
              Cargando catálogo...
            </div>
          }
        >
          <CatalogWebsitePage />
        </Suspense>
      ) : authenticated ? (
        <MainShell onLogout={handleLogout} />
      ) : (
        <LoginPage onSuccess={handleLogin} />
      )}
    </ErpProvider>
  );
}

export default App;
