import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  ShoppingCart,
  Package,
  Boxes,
  History,
  DollarSign,
  FileSpreadsheet,
  Tags,
  Moon,
  Sun,
  UserCheck,
  Menu,
  X,
  Database,
  LogOut,
  Globe,
} from 'lucide-react';
import type { ModuleKey } from '../types/erp';
import { useErp } from '../store/useErpStore';

interface SidebarProps {
  activeModule: ModuleKey;
  onSelectModule: (m: ModuleKey) => void;
  onLogout: () => void;
}

const NAV_ITEMS: { key: ModuleKey; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { key: 'pos', label: 'Punto de Venta', icon: ShoppingCart },
  { key: 'orders', label: 'Pedidos', icon: Package },
  { key: 'web-orders', label: 'Pedidos Web', icon: Globe },
  { key: 'inventory', label: 'Inventario', icon: Boxes },
  { key: 'stock-history', label: 'Historial Stock', icon: History },
  { key: 'finance', label: 'Finanzas', icon: DollarSign },
  { key: 'reports', label: 'Reportes / Export', icon: FileSpreadsheet },
  { key: 'categories', label: 'Categorías', icon: Tags },
];

export const Sidebar: React.FC<SidebarProps> = ({ activeModule, onSelectModule, onLogout }) => {
  const { darkMode, toggleDarkMode, dbMode, isLoading } = useErp();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b1120] text-slate-200 border-r border-slate-800/80 select-none">
      {/* Brand Header + Dark Mode Toggle */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <img
            src="/torq-logo.jpg"
            alt="TORQ Logo"
            className="w-11 h-11 rounded-full object-cover ring-2 ring-sky-400/60 shadow-md shadow-sky-500/20"
          />
          <div>
            <div className="font-extrabold tracking-tight text-white text-base leading-none">
              TORQ <span className="text-sky-400">ERP</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Sistema de Gestión</div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleDarkMode}
          title={darkMode ? 'Activar Modo Día' : 'Activar Modo Noche'}
          aria-label={darkMode ? 'Activar Modo Día' : 'Activar Modo Noche'}
          className="p-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-sky-400 hover:text-sky-300 border border-slate-700/70 transition-all cursor-pointer"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const isActive = activeModule === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onSelectModule(key);
                setMobileOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/25 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Footer Info: Supabase Status + Admin Badge */}
      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/70 border border-slate-700/60 text-xs">
          <span className="flex items-center gap-2 text-slate-300">
            <Database className="w-3.5 h-3.5 text-sky-400" />
            <span>{dbMode === 'supabase' ? 'Supabase Cloud' : 'Base Local'}</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
              isLoading
                ? 'bg-amber-500/20 text-amber-300'
                : dbMode === 'supabase'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-700 text-slate-300'
            }`}
          >
            {isLoading ? 'Cargando...' : dbMode === 'supabase' ? 'Conectado' : 'Listo'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-800/50 border border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">TorqVarela</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Acceso Total</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700/50 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#0b1120] text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <img
            src="/torq-logo.jpg"
            alt="TORQ"
            className="w-8 h-8 rounded-full object-cover ring-1 ring-sky-400"
          />
          <span className="font-extrabold text-sm tracking-tight">
            TORQ <span className="text-sky-400">ERP</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Activar Modo Día' : 'Activar Modo Noche'}
            className="p-2 rounded-lg bg-slate-800 text-sky-400"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="p-2 rounded-lg bg-slate-800 text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Menú de navegación">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-black/50 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{sidebarContent}</aside>
    </>
  );
};
