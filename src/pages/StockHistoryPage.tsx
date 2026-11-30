import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownLeft, Sliders, Search } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { formatDateTime } from '../utils/format';

export const StockHistoryPage: React.FC = () => {
  const { stockHistory, products } = useErp();

  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockHistory.filter((m) => {
      if (productFilter !== 'all' && m.productId !== productFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      const day = m.date.slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      if (q && !m.productCode.toLowerCase().includes(q) && !m.productName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [stockHistory, search, productFilter, typeFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Historial de Stock
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Auditoría completa de entradas, salidas y ajustes de inventario
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Buscar por código o nombre de producto"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código o producto..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>
        <select
          aria-label="Filtrar movimientos por producto"
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todos los Productos</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar movimientos por tipo"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todos los Tipos</option>
          <option value="ENTRADA">ENTRADA</option>
          <option value="SALIDA">SALIDA</option>
          <option value="AJUSTE">AJUSTE</option>
        </select>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <input
            type="date"
            aria-label="Fecha desde"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
          />
          <span>a</span>
          <input
            type="date"
            aria-label="Fecha hasta"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-slate-800">
                <th className="py-3.5 px-4 font-semibold">Fecha y Hora</th>
                <th className="py-3.5 px-4 font-semibold">Producto / Código</th>
                <th className="py-3.5 px-4 font-semibold">Tipo</th>
                <th className="py-3.5 px-4 font-semibold">Cantidad</th>
                <th className="py-3.5 px-4 font-semibold">Stock Resultante</th>
                <th className="py-3.5 px-4 font-semibold">Referencia / Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMovements.map((m) => (
                <tr
                  key={m.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatDateTime(m.date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900 dark:text-white">{m.productName}</div>
                    <div className="text-[11px] text-slate-400">{m.productCode}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                        m.type === 'ENTRADA'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                          : m.type === 'SALIDA'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                            : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400'
                      }`}
                    >
                      {m.type === 'ENTRADA' && <ArrowDownLeft className="w-3 h-3" />}
                      {m.type === 'SALIDA' && <ArrowUpRight className="w-3 h-3" />}
                      {m.type === 'AJUSTE' && <Sliders className="w-3 h-3" />}
                      {m.type}
                    </span>
                  </td>
                  <td
                    className={`py-3.5 px-4 font-extrabold ${
                      m.quantity >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                    {m.resultingStock} un.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">{m.reference}</td>
                </tr>
              ))}
              {filteredMovements.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No hay movimientos de stock registrados con esos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
