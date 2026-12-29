import React, { Suspense, lazy, useState } from 'react';
import { ErpProvider, useErp } from './store/useErpStore';
import { Sidebar } from './components/Sidebar';
import { ErpAssistantWidget } from './components/ErpAssistantWidget';
import { LoginPage } from './pages/LoginPage';
import type { ModuleKey } from './types/erp';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const PosPage = lazy(() => import('./pages/PosPage').then((m) => ({ default: m.PosPage })));
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const WebOrdersPage = lazy(() =>
  import('./pages/WebOrdersPage').then((m) => ({ default: m.WebOrdersPage }))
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
  const { syncError, pendingSalesCount, retryPendingSales } = useErp();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar activeModule={activeModule} onSelectModule={setActiveModule} onLogout={onLogout} />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full">
        {(syncError || pendingSalesCount > 0) && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
            <div>
              {syncError
                ? `Error de sincronización con Supabase: ${syncError}`
                : `Hay ${pendingSalesCount} venta(s) guardada(s) localmente pendiente(s) de sincronizar con Supabase.`}
            </div>
            {pendingSalesCount > 0 && (
              <button
                type="button"
                onClick={() => void retryPendingSales()}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
              >
                Reintentar sincronización ({pendingSalesCount})
              </button>
            )}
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
          {activeModule === 'web-orders' && <WebOrdersPage />}
          {activeModule === 'inventory' && <InventoryPage />}
          {activeModule === 'stock-history' && <StockHistoryPage />}
          {activeModule === 'finance' && <FinancePage />}
          {activeModule === 'reports' && <ReportsPage />}
          {activeModule === 'categories' && <CategoriesPage />}
        </Suspense>
      </main>
      <ErpAssistantWidget />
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
