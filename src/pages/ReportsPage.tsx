import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Calendar, CheckSquare, FileSpreadsheet, Download, CheckCircle2 } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { formatDateTime, toInputDate } from '../utils/format';
import { getProductCategoryIds } from '../types/erp';

export const ReportsPage: React.FC = () => {
  const { orders, products, categories, transactions, stockHistory } = useErp();

  const [dateFrom, setDateFrom] = useState(() => {
    const n = new Date();
    return toInputDate(new Date(n.getFullYear(), n.getMonth(), 1));
  });
  const [dateTo, setDateTo] = useState(() => toInputDate(new Date()));
  const [exportedFile, setExportedFile] = useState<string | null>(null);

  const [sheets, setSheets] = useState({
    dashboard: true,
    soldProducts: true,
    salesDetail: true,
    finance: true,
    stockMovements: true,
    inventory: true,
  });

  const toggleSheet = (key: keyof typeof sheets) => {
    setSheets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filename = `TORQ_Reporte_${dateFrom}_al_${dateTo}.xlsx`;
  const anySelected = Object.values(sheets).some(Boolean);

  const handleDownload = () => {
    if (!anySelected) return;
    const wb = XLSX.utils.book_new();

    const filteredOrders = orders.filter((o) => {
      if (o.status === 'Cancelado') return false;
      const d = o.date.slice(0, 10);
      return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
    });

    const filteredTx = transactions.filter((t) => {
      const d = t.date.slice(0, 10);
      return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
    });

    const filteredMovements = stockHistory.filter((m) => {
      const d = m.date.slice(0, 10);
      return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
    });

    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    if (sheets.dashboard) {
      const ventas = filteredOrders.reduce((s, o) => s + o.total, 0);
      const costos = filteredOrders.reduce((s, o) => s + o.totalCost, 0);
      const egresos = filteredTx.filter((t) => t.type === 'EGRESO').reduce((s, t) => s + t.amount, 0);
      const ingresosFin = filteredTx.filter((t) => t.type === 'INGRESO').reduce((s, t) => s + t.amount, 0);
      const gananciaBruta = ventas - costos;
      const gananciaNeta = gananciaBruta - egresos;
      const ticketPromedio = filteredOrders.length > 0 ? Math.round(ventas / filteredOrders.length) : 0;

      const rows = [
        { Métrica: 'Período Desde', Valor: dateFrom },
        { Métrica: 'Período Hasta', Valor: dateTo },
        { Métrica: 'Total Pedidos', Valor: filteredOrders.length },
        { Métrica: 'Ventas (Ingresos POS)', Valor: ventas },
        { Métrica: 'Costo de Ventas', Valor: costos },
        { Métrica: 'Ganancia Bruta', Valor: gananciaBruta },
        { Métrica: 'Egresos Operacionales', Valor: egresos },
        { Métrica: 'Ganancia Neta Real', Valor: gananciaNeta },
        { Métrica: 'Ingresos Totales (Finanzas)', Valor: ingresosFin },
        { Métrica: 'Ticket Promedio', Valor: ticketPromedio },
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Resumen Dashboard');
    }

    if (sheets.soldProducts) {
      const agg = new Map<
        string,
        {
          Código: string;
          Producto: string;
          Marca: string;
          Unidades_Vendidas: number;
          Ingresos_ARS: number;
          Costo_ARS: number;
          Ganancia_ARS: number;
        }
      >();
      for (const o of filteredOrders) {
        for (const item of o.items) {
          const prev = agg.get(item.productId) ?? {
            Código: item.productCode,
            Producto: item.productName,
            Marca: item.brand,
            Unidades_Vendidas: 0,
            Ingresos_ARS: 0,
            Costo_ARS: 0,
            Ganancia_ARS: 0,
          };
          prev.Unidades_Vendidas += item.quantity;
          prev.Ingresos_ARS += item.subtotal;
          prev.Costo_ARS += item.costPrice * item.quantity;
          prev.Ganancia_ARS = prev.Ingresos_ARS - prev.Costo_ARS;
          agg.set(item.productId, prev);
        }
      }
      const rows = Array.from(agg.values()).sort(
        (a, b) => b.Unidades_Vendidas - a.Unidades_Vendidas
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin productos vendidos en el período' }]),
        'Productos Vendidos'
      );
    }

    if (sheets.salesDetail) {
      const rows = filteredOrders.map((o) => ({
        Pedido: o.id,
        Fecha: formatDateTime(o.date),
        Cliente: o.customerName,
        Lista: o.priceTier,
        Pago: o.paymentMethod,
        Subtotal_ARS: o.subtotal,
        Total_ARS: o.total,
        Costo_ARS: o.totalCost,
        Ganancia_ARS: o.total - o.totalCost,
        Estado: o.status,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin ventas en el período' }]),
        'Ventas por Fecha'
      );
    }

    if (sheets.finance) {
      const rows = filteredTx.map((t) => ({
        Fecha: formatDateTime(t.date),
        Tipo: t.type,
        Descripción: t.description,
        Categoría: t.category,
        Monto_ARS: t.type === 'INGRESO' ? t.amount : -t.amount,
        Notas: t.notes,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin transacciones en el período' }]),
        'Ingresos y Egresos'
      );
    }

    if (sheets.stockMovements) {
      const rows = filteredMovements.map((m) => ({
        Fecha: formatDateTime(m.date),
        Código: m.productCode,
        Producto: m.productName,
        Tipo: m.type,
        Cantidad: m.quantity,
        Stock_Resultante: m.resultingStock,
        Referencia: m.reference,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Sin movimientos en el período' }]),
        'Movimientos de Stock'
      );
    }

    if (sheets.inventory) {
      const rows = products.map((p) => {
        const profit = p.retailPrice - p.costPrice;
        const marginPct = p.costPrice > 0 ? ((profit / p.costPrice) * 100).toFixed(1) + '%' : '0%';
        return {
          Código: p.code,
          Producto: p.name,
          Marca: p.brand,
          Categoría:
            getProductCategoryIds(p)
              .map((cid) => catMap.get(cid))
              .filter(Boolean)
              .join(', ') || '-',
          Precio_Compra: p.costPrice,
          Precio_Minorista: p.retailPrice,
          Precio_Mayorista: p.wholesalePrice,
          Ganancia_Minorista: profit,
          Margen: marginPct,
          Stock_Actual: p.stock,
          Stock_Minimo: p.minStock,
        };
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Inventario vacío' }]),
        'Inventario Actual'
      );
    }

    XLSX.writeFile(wb, filename);
    setExportedFile(filename);
    setTimeout(() => setExportedFile(null), 5000);
  };

  const sheetOptions: { key: keyof typeof sheets; title: string; desc: string }[] = [
    {
      key: 'dashboard',
      title: 'Resumen Dashboard (KPIs)',
      desc: 'Ventas, costos, egresos, ganancia neta y ticket promedio',
    },
    {
      key: 'soldProducts',
      title: 'Productos Vendidos',
      desc: 'Ranking por unidades vendidas, ingresos, costos y ganancia',
    },
    {
      key: 'salesDetail',
      title: 'Ventas con Detalle por Fecha',
      desc: 'Listado de pedidos, medios de pago, costos y márgenes',
    },
    {
      key: 'finance',
      title: 'Ingresos y Egresos (Finanzas)',
      desc: 'Control de gastos y flujo de caja del período',
    },
    {
      key: 'stockMovements',
      title: 'Movimientos de Stock',
      desc: 'Auditoría de entradas, salidas y reposiciones',
    },
    {
      key: 'inventory',
      title: 'Inventario Actual (Catálogo)',
      desc: 'Snapshot completo con precio compra, minorista y mayorista',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Centro de Reportes & Exportación
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Generación de planillas de cálculo Excel (.xlsx) con detalle de ventas, productos vendidos, dashboard y finanzas
        </p>
      </div>

      {exportedFile && (
        <div className="max-w-3xl flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Archivo <strong>{exportedFile}</strong> generado y descargado correctamente.</span>
        </div>
      )}

      <div className="max-w-3xl bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6">
        {/* Step 1 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <Calendar className="w-4 h-4" />
            Paso 1: Elegir período de exportación
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rep-from" className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Fecha Desde:
              </label>
              <input
                id="rep-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="rep-to" className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Fecha Hasta:
              </label>
              <input
                id="rep-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <CheckSquare className="w-4 h-4" />
            Paso 2: Elegir hojas a incluir en el libro Excel
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sheetOptions.map((opt) => {
              const checked = sheets[opt.key];
              const inputId = `sheet-${opt.key}`;
              return (
                <label
                  key={opt.key}
                  htmlFor={inputId}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    checked
                      ? 'bg-sky-50/70 dark:bg-sky-500/10 border-sky-300 dark:border-sky-500/40'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 opacity-75'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{opt.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {opt.desc}
                    </div>
                  </div>
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSheet(opt.key)}
                    className="w-4 h-4 accent-sky-600 rounded cursor-pointer shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* Download Footer */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                {filename}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Planilla Excel estructurada con múltiples hojas
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!anySelected}
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            Descargar Reporte .xlsx
          </button>
        </div>
      </div>
    </div>
  );
};
