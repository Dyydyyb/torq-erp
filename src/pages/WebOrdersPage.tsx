import React from 'react';
import { Globe, Clock, Users, ShoppingBag, BellRing } from 'lucide-react';

export const WebOrdersPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Pedidos por la Web
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Recepción de pedidos online enviados desde el catálogo público de Torq Varela
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 sm:p-12 text-center shadow-xs space-y-6 max-w-3xl mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
          <Globe className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-extrabold uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5" />
            Próximamente...
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight pt-1">
            Módulo de Pedidos Web — Próximamente
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            Cuando habilitemos las compras y consultas desde la tienda web, acá vas a recibir cada
            pedido en tiempo real con todos los datos del cliente y el detalle de productos.
          </p>
        </div>

        <div className="w-full overflow-hidden rounded-2xl bg-slate-950 text-sky-400 border border-slate-800 py-2.5">
          <div className="animate-torq-marquee text-xs sm:text-sm font-extrabold tracking-widest uppercase">
            {Array.from({ length: 10 }).map((_, idx) => (
              <span key={idx} className="mx-6 whitespace-nowrap">
                ALELOL NOVIO DE ROJU
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-left text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
            <Users className="w-4 h-4 text-sky-500" />
            <div className="font-bold text-slate-900 dark:text-white">Datos del Cliente</div>
            <p className="text-slate-500 dark:text-slate-400">
              Nombre, teléfono/WhatsApp, dirección o retiro en local.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
            <ShoppingBag className="w-4 h-4 text-emerald-500" />
            <div className="font-bold text-slate-900 dark:text-white">Detalle del Pedido</div>
            <p className="text-slate-500 dark:text-slate-400">
              Productos elegidos, cantidades, totales y estado de entrega.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
            <BellRing className="w-4 h-4 text-purple-500" />
            <div className="font-bold text-slate-900 dark:text-white">Sincronización ERP</div>
            <p className="text-slate-500 dark:text-slate-400">
              Descuento automático de stock y registro en Finanzas.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
