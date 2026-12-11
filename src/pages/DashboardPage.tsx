import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Percent,
  BarChart3,
  LineChart as LineChartIcon,
  AreaChart as AreaChartIcon,
  PieChart as PieChartIcon,
  CircleDot,
  Scale,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useErp } from '../store/useErpStore';
import { formatARS, formatShortARS } from '../utils/format';

type PeriodMode = 'diario' | 'semanal' | 'mensual';
type ChartKind = 'bar' | 'line' | 'area' | 'donut' | 'pie';
type ChartGranularity = 'day' | 'week' | 'month';

const PIE_COLORS = [
  '#0ea5e9',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#f43f5e',
  '#06b6d4',
  '#ec4899',
  '#6366f1',
  '#84cc16',
  '#14b8a6',
];

const ChartSwitcher: React.FC<{ value: ChartKind; onChange: (v: ChartKind) => void }> = ({
  value,
  onChange,
}) => (
  <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
    {(
      [
        { k: 'bar', title: 'Barras', Icon: BarChart3 },
        { k: 'line', title: 'Líneas', Icon: LineChartIcon },
        { k: 'area', title: 'Área', Icon: AreaChartIcon },
        { k: 'donut', title: 'Dona', Icon: CircleDot },
        { k: 'pie', title: 'Círculo', Icon: PieChartIcon },
      ] as const
    ).map(({ k, title, Icon }) => (
      <button
        key={k}
        type="button"
        title={title}
        aria-label={title}
        onClick={() => onChange(k)}
        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
          value === k
            ? 'bg-sky-500 text-white shadow-sm'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
        }`}
      >
        <Icon className="w-3.5 h-3.5" />
      </button>
    ))}
  </div>
);

export const DashboardPage: React.FC = () => {
  const { orders, transactions, products, categories, darkMode } = useErp();
  const [period, setPeriod] = useState<PeriodMode>('mensual');
  const [percentMode, setPercentMode] = useState(false);

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );

  const [salesChartType, setSalesChartType] = useState<ChartKind>('bar');
  const [inOutChartType, setInOutChartType] = useState<ChartKind>('bar');
  const [topChartType, setTopChartType] = useState<ChartKind>('bar');
  const [balanceChartType, setBalanceChartType] = useState<ChartKind>('line');
  const [catChartType, setCatChartType] = useState<ChartKind>('bar');
  const [chartGranularity, setChartGranularity] = useState<ChartGranularity>('day');
  const [chartPeriodCount, setChartPeriodCount] = useState<number>(6);

  const dateRange = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date();

    if (period === 'diario') {
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (period === 'semanal') {
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    const [y, m] = selectedMonth.split('-').map(Number);
    const mStart = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const mEnd = new Date(y, m, 0, 23, 59, 59, 999);
    return { start: mStart, end: mEnd };
  }, [period, selectedMonth]);

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (o.status === 'Cancelado') return false;
        const d = new Date(o.date);
        return d >= dateRange.start && d <= dateRange.end;
      }),
    [orders, dateRange]
  );

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((t) => {
        const d = new Date(t.date);
        return d >= dateRange.start && d <= dateRange.end;
      }),
    [transactions, dateRange]
  );

  const kpis = useMemo(() => {
    const ventasIngresos = filteredOrders.reduce((s, o) => s + o.total, 0);
    const costoVentas = filteredOrders.reduce((s, o) => s + o.totalCost, 0);
    const egresos = filteredTransactions
      .filter((t) => t.type === 'EGRESO')
      .reduce((s, t) => s + t.amount, 0);
    const ingresosTotales = filteredTransactions
      .filter((t) => t.type === 'INGRESO')
      .reduce((s, t) => s + t.amount, 0);
    const gananciaBruta = ventasIngresos - costoVentas;
    const gananciaNeta = gananciaBruta - egresos;
    const totalPedidos = filteredOrders.length;

    return {
      ventasIngresos,
      costoVentas,
      egresos,
      ingresosTotales,
      gananciaBruta,
      gananciaNeta,
      totalPedidos,
    };
  }, [filteredOrders, filteredTransactions]);

  const dailySeries = useMemo(() => {
    const map = new Map<
      string,
      {
        label: string;
        sortKey: number;
        ventas: number;
        cantidad: number;
        costos: number;
        ingresos: number;
        egresos: number;
        balance: number;
      }
    >();

    const getBucketKeyAndLabel = (d: Date): { key: string; label: string; sortKey: number } => {
      if (chartGranularity === 'month') {
        const y = d.getFullYear();
        const m = d.getMonth();
        const key = `${y}-${String(m + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
        return { key, label, sortKey: new Date(y, m, 1).getTime() };
      }
      if (chartGranularity === 'week') {
        const startOfWeek = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const day = startOfWeek.getDay();
        const diff = day === 0 ? -6 : 1 - day; // Monday start
        startOfWeek.setDate(startOfWeek.getDate() + diff);
        const key = `${startOfWeek.getFullYear()}-${String(startOfWeek.getMonth() + 1).padStart(2, '0')}-${String(
          startOfWeek.getDate()
        ).padStart(2, '0')}`;
        const label = `Sem ${startOfWeek.getDate()}/${startOfWeek.getMonth() + 1}`;
        return { key, label, sortKey: startOfWeek.getTime() };
      }
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = `${d.getDate()}/${d.getMonth() + 1}`;
      return { key, label, sortKey: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() };
    };

    const refEnd = new Date();
    if (chartGranularity === 'month') {
      for (let i = chartPeriodCount - 1; i >= 0; i--) {
        const d = new Date(refEnd.getFullYear(), refEnd.getMonth() - i, 1);
        const b = getBucketKeyAndLabel(d);
        map.set(b.key, { ...b, ventas: 0, cantidad: 0, costos: 0, ingresos: 0, egresos: 0, balance: 0 });
      }
    } else if (chartGranularity === 'week') {
      for (let i = chartPeriodCount - 1; i >= 0; i--) {
        const d = new Date(refEnd.getFullYear(), refEnd.getMonth(), refEnd.getDate() - i * 7);
        const b = getBucketKeyAndLabel(d);
        map.set(b.key, { ...b, ventas: 0, cantidad: 0, costos: 0, ingresos: 0, egresos: 0, balance: 0 });
      }
    } else {
      const cursor = new Date(dateRange.start);
      const limit = new Date(dateRange.end);
      let guard = 0;
      while (cursor <= limit && guard < 35) {
        guard++;
        const b = getBucketKeyAndLabel(cursor);
        map.set(b.key, { ...b, ventas: 0, cantidad: 0, costos: 0, ingresos: 0, egresos: 0, balance: 0 });
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const sourceOrders = chartGranularity === 'day' ? filteredOrders : orders;
    const sourceTx = chartGranularity === 'day' ? filteredTransactions : transactions;

    for (const o of sourceOrders) {
      const b = getBucketKeyAndLabel(new Date(o.date));
      const entry = map.get(b.key);
      if (entry) {
        entry.ventas += o.total;
        entry.cantidad += 1;
        entry.costos += o.totalCost;
      }
    }

    for (const t of sourceTx) {
      const b = getBucketKeyAndLabel(new Date(t.date));
      const entry = map.get(b.key);
      if (entry) {
        if (t.type === 'INGRESO') entry.ingresos += t.amount;
        else entry.egresos += t.amount;
      }
    }

    const raw = Array.from(map.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map((d) => ({
        ...d,
        balance: d.ventas - d.costos - d.egresos,
      }));

    if (!percentMode) return raw;

    const totalVentas = raw.reduce((s, d) => s + d.ventas, 0);
    const totalCantidad = raw.reduce((s, d) => s + d.cantidad, 0);
    const totalFlujo = raw.reduce((s, d) => s + d.ingresos + d.egresos, 0);

    return raw.map((d) => ({
      ...d,
      ventas: totalVentas > 0 ? Number(((d.ventas / totalVentas) * 100).toFixed(2)) : 0,
      cantidad: totalCantidad > 0 ? Number(((d.cantidad / totalCantidad) * 100).toFixed(2)) : 0,
      ingresos: totalFlujo > 0 ? Number(((d.ingresos / totalFlujo) * 100).toFixed(2)) : 0,
      egresos: totalFlujo > 0 ? Number(((d.egresos / totalFlujo) * 100).toFixed(2)) : 0,
      balance: d.ventas > 0 ? Number(((d.balance / d.ventas) * 100).toFixed(2)) : 0,
    }));
  }, [dateRange, filteredOrders, filteredTransactions, orders, transactions, percentMode, chartGranularity, chartPeriodCount]);

  const topProducts = useMemo(() => {
    const counts = new Map<string, { name: string; unidades: number; monto: number }>();
    for (const o of filteredOrders) {
      for (const item of o.items) {
        const prev = counts.get(item.productId) ?? {
          name: item.productName.length > 18 ? item.productName.slice(0, 18) + '…' : item.productName,
          unidades: 0,
          monto: 0,
        };
        prev.unidades += item.quantity;
        prev.monto += item.subtotal;
        counts.set(item.productId, prev);
      }
    }
    const list = Array.from(counts.values())
      .sort((a, b) => b.unidades - a.unidades)
      .slice(0, 10);

    if (!percentMode) return list;

    const totalUnits = list.reduce((s, i) => s + i.unidades, 0);
    return list.map((i) => ({
      ...i,
      unidades: totalUnits > 0 ? Number(((i.unidades / totalUnits) * 100).toFixed(2)) : 0,
    }));
  }, [filteredOrders, percentMode]);

  const topCategories = useMemo(() => {
    const prodCatMap = new Map<string, string>();
    products.forEach((p) => prodCatMap.set(p.id, p.categoryId));
    const catNameMap = new Map<string, string>();
    categories.forEach((c) => catNameMap.set(c.id, c.name));

    const counts = new Map<string, { name: string; unidades: number; monto: number }>();
    for (const o of filteredOrders) {
      for (const item of o.items) {
        const catId = prodCatMap.get(item.productId) ?? '';
        const catName = catNameMap.get(catId) ?? 'Sin categoría';
        const prev = counts.get(catName) ?? { name: catName, unidades: 0, monto: 0 };
        prev.unidades += item.quantity;
        prev.monto += item.subtotal;
        counts.set(catName, prev);
      }
    }
    const list = Array.from(counts.values())
      .sort((a, b) => b.unidades - a.unidades)
      .slice(0, 10);

    if (!percentMode) return list;
    const totalUnits = list.reduce((s, i) => s + i.unidades, 0);
    return list.map((i) => ({
      ...i,
      unidades: totalUnits > 0 ? Number(((i.unidades / totalUnits) * 100).toFixed(2)) : 0,
    }));
  }, [filteredOrders, products, categories, percentMode]);

  // Pie / Donut datasets
  const salesPieData = useMemo(
    () => dailySeries.filter((d) => d.ventas > 0).map((d) => ({ name: d.label, value: d.ventas })),
    [dailySeries]
  );

  const inOutPieData = useMemo(() => {
    const total = kpis.ingresosTotales + kpis.egresos;
    if (percentMode) {
      return [
        {
          name: 'Ingresos',
          value: total > 0 ? Number(((kpis.ingresosTotales / total) * 100).toFixed(1)) : 0,
        },
        {
          name: 'Egresos',
          value: total > 0 ? Number(((kpis.egresos / total) * 100).toFixed(1)) : 0,
        },
      ].filter((x) => x.value > 0);
    }
    return [
      { name: 'Ingresos', value: kpis.ingresosTotales },
      { name: 'Egresos', value: kpis.egresos },
    ].filter((x) => x.value > 0);
  }, [kpis, percentMode]);

  const balancePieData = useMemo(() => {
    const items = [
      { name: 'Costo de Ventas', value: Math.max(0, kpis.costoVentas) },
      { name: 'Egresos', value: Math.max(0, kpis.egresos) },
      { name: 'Ganancia Neta', value: Math.max(0, kpis.gananciaNeta) },
    ].filter((x) => x.value > 0);

    if (!percentMode) return items;
    const sum = items.reduce((s, i) => s + i.value, 0);
    return items.map((i) => ({
      ...i,
      value: sum > 0 ? Number(((i.value / sum) * 100).toFixed(1)) : 0,
    }));
  }, [kpis, percentMode]);

  const pct = (val: number) => {
    if (kpis.ventasIngresos <= 0) return '0.0%';
    return `${((val / kpis.ventasIngresos) * 100).toFixed(1)}%`;
  };

  const formatMetricValue = (v: number) =>
    percentMode ? `${Number(v).toFixed(1)}%` : formatARS(Number(v));

  const formatAxisValue = (v: number) =>
    percentMode ? `${Number(v).toFixed(0)}%` : formatShortARS(Number(v));

  const axisColor = darkMode ? '#94a3b8' : '#64748b';
  const gridColor = darkMode ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  const renderPieOrDonut = (
    data: { name: string; value: number }[],
    isDonut: boolean,
    isUnits = false
  ) => {
    if (data.length === 0) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-400">
          Sin datos para mostrar
        </div>
      );
    }
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(v) =>
              percentMode
                ? `${Number(v).toFixed(1)}%`
                : isUnits
                  ? `${v} un.`
                  : formatARS(Number(v))
            }
          />
          <Legend wrapperStyle={{ fontSize: '11px' }} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={isDonut ? 48 : 0}
            outerRadius={84}
            paddingAngle={isDonut ? 3 : 1}
          >
            {data.map((_, idx) => (
              <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Dashboard ERP
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Panel general de control de negocio — TORQ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPercentMode(!percentMode)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              percentMode
                ? 'bg-sky-500 text-white border-sky-500 shadow-md shadow-sky-500/20'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            Modo Porcentajes
          </button>

          <div className="inline-flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-xs">
            {(['diario', 'semanal', 'mensual'] as PeriodMode[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                  period === p
                    ? 'bg-slate-900 dark:bg-sky-500 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
            {period === 'mensual' && (
              <input
                type="month"
                aria-label="Seleccionar mes"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="ml-1.5 px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg border border-slate-200 dark:border-slate-700"
              />
            )}
          </div>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ventas (Ingresos)
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            {percentMode ? '100.0%' : formatARS(kpis.ventasIngresos)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {percentMode ? formatARS(kpis.ventasIngresos) : 'Facturación del período'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Costo de Ventas
            </span>
            <span className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            {percentMode ? pct(kpis.costoVentas) : formatARS(kpis.costoVentas)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Costo de compra acumulado</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Egresos</span>
            <span className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            {percentMode ? pct(kpis.egresos) : formatARS(kpis.egresos)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Gastos operacionales</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ganancia Neta
            </span>
            <span className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-2xl font-extrabold mt-3 ${
              kpis.gananciaNeta >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {percentMode ? pct(kpis.gananciaNeta) : formatARS(kpis.gananciaNeta)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Ganancia real después de costos</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Ventas
            </span>
            <span className="p-2 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <ShoppingCart className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            {kpis.totalPedidos}
          </div>
          <div className="text-xs text-slate-400 mt-1">{kpis.totalPedidos} pedidos totales</div>
        </div>
      </div>

      {/* 2x2 Charts Grid + Granularity Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Agrupar gráficos por:
          </span>
          {(
            [
              { id: 'day', label: 'Por Día' },
              { id: 'week', label: 'Por Semana' },
              { id: 'month', label: 'Por Mes' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setChartGranularity(g.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                chartGranularity === g.id
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {(chartGranularity === 'week' || chartGranularity === 'month') && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
              Últimos:
            </span>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setChartPeriodCount(n)}
                className={`w-7 h-7 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                  chartPeriodCount === n
                    ? 'bg-slate-900 dark:bg-sky-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {n}
              </button>
            ))}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">
              {chartGranularity === 'week' ? 'semanas' : 'meses'}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Ventas del Período */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Ventas del Período {percentMode && '(%)'}
              </h2>
              <p className="text-xs text-slate-400">
                {percentMode
                  ? `Participación porcentual por ${chartGranularity === 'day' ? 'día' : chartGranularity === 'week' ? 'semana' : 'mes'}`
                  : `Monto y cantidad de ventas ${chartGranularity === 'day' ? 'diario' : chartGranularity === 'week' ? 'semanal' : 'mensual'}${
                      !percentMode ? ` · Total: ${dailySeries.reduce((s, d) => s + d.cantidad, 0)} ventas` : ''
                    }`}
              </p>
            </div>
            <ChartSwitcher value={salesChartType} onChange={setSalesChartType} />
          </div>
          <div className="h-64">
            {salesChartType === 'donut' || salesChartType === 'pie' ? (
              renderPieOrDonut(salesPieData, salesChartType === 'donut')
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {salesChartType === 'bar' ? (
                  <BarChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" allowDecimals={percentMode} tickFormatter={(v) => (percentMode ? `${v}%` : String(v))} tick={{ fill: '#8b5cf6', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v, name) =>
                        name === 'Cantidad Ventas'
                          ? [percentMode ? `${Number(v).toFixed(1)}%` : `${v} ventas`, 'Cantidad Ventas']
                          : [formatMetricValue(Number(v)), 'Monto Venta']
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="left" dataKey="ventas" name="Monto Venta" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                    <Bar yAxisId="right" dataKey="cantidad" name="Cantidad Ventas" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                ) : salesChartType === 'line' ? (
                  <LineChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" allowDecimals={percentMode} tickFormatter={(v) => (percentMode ? `${v}%` : String(v))} tick={{ fill: '#8b5cf6', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v, name) =>
                        name === 'Cantidad Ventas'
                          ? [percentMode ? `${Number(v).toFixed(1)}%` : `${v} ventas`, 'Cantidad Ventas']
                          : [formatMetricValue(Number(v)), 'Monto Venta']
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line yAxisId="left" type="monotone" dataKey="ventas" name="Monto Venta" stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line yAxisId="right" type="monotone" dataKey="cantidad" name="Cantidad Ventas" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                ) : (
                  <AreaChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" allowDecimals={percentMode} tickFormatter={(v) => (percentMode ? `${v}%` : String(v))} tick={{ fill: '#8b5cf6', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v, name) =>
                        name === 'Cantidad Ventas'
                          ? [percentMode ? `${Number(v).toFixed(1)}%` : `${v} ventas`, 'Cantidad Ventas']
                          : [formatMetricValue(Number(v)), 'Monto Venta']
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area yAxisId="left" type="monotone" dataKey="ventas" name="Monto Venta" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.2} />
                    <Area yAxisId="right" type="monotone" dataKey="cantidad" name="Cantidad Ventas" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.15} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Ingresos vs Egresos */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Ingresos vs Egresos {percentMode && '(%)'}
              </h2>
              <p className="text-xs text-slate-400">
                {percentMode ? 'Distribución porcentual del flujo' : 'Comparativa de flujo'}
              </p>
            </div>
            <ChartSwitcher value={inOutChartType} onChange={setInOutChartType} />
          </div>
          <div className="h-64">
            {inOutChartType === 'donut' || inOutChartType === 'pie' ? (
              renderPieOrDonut(inOutPieData, inOutChartType === 'donut')
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {inOutChartType === 'bar' ? (
                  <BarChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="ingresos" name="Ingresos" fill="#10b981" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="egresos" name="Egresos" fill="#f43f5e" radius={[5, 5, 0, 0]} />
                  </BarChart>
                ) : inOutChartType === 'line' ? (
                  <LineChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="ingresos" name="Ingresos" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="egresos" name="Egresos" stroke="#f43f5e" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                ) : (
                  <AreaChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area type="monotone" dataKey="ingresos" name="Ingresos" stroke="#10b981" fill="#10b981" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="egresos" name="Egresos" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.18} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 3: Top 10 Productos Más Vendidos */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Top 10 Productos Más Vendidos {percentMode && '(%)'}
              </h2>
              <p className="text-xs text-slate-400">
                {percentMode ? 'Participación % sobre unidades vendidas' : 'Por unidades totales'}
              </p>
            </div>
            <ChartSwitcher value={topChartType} onChange={setTopChartType} />
          </div>
          <div className="h-64">
            {topProducts.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sin ventas registradas en este período
              </div>
            ) : topChartType === 'donut' || topChartType === 'pie' ? (
              renderPieOrDonut(
                topProducts.map((p) => ({ name: p.name, value: p.unidades })),
                topChartType === 'donut',
                true
              )
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {topChartType === 'bar' ? (
                  <BarChart data={topProducts}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => (percentMode ? `${Number(v).toFixed(0)}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={percentMode}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} un.`)}
                    />
                    <Bar dataKey="unidades" name={percentMode ? '% Unidades' : 'Unidades'} fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                ) : topChartType === 'line' ? (
                  <LineChart data={topProducts}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => (percentMode ? `${Number(v).toFixed(0)}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={percentMode}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} un.`)}
                    />
                    <Line type="monotone" dataKey="unidades" name={percentMode ? '% Unidades' : 'Unidades'} stroke="#8b5cf6" strokeWidth={2.5} />
                  </LineChart>
                ) : (
                  <AreaChart data={topProducts}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => (percentMode ? `${Number(v).toFixed(0)}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={percentMode}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} un.`)}
                    />
                    <Area type="monotone" dataKey="unidades" name={percentMode ? '% Unidades' : 'Unidades'} stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.2} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 4: Balance Neto */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-emerald-500" />
                Balance Neto {percentMode && '(%)'}
              </h2>
              <p className="text-xs text-slate-400">
                {percentMode
                  ? 'Margen neto % diario sobre ventas'
                  : 'Ganancia Neta Real (Ganancia Ventas - Egresos)'}
              </p>
            </div>
            <ChartSwitcher value={balanceChartType} onChange={setBalanceChartType} />
          </div>
          <div className="h-64">
            {balanceChartType === 'donut' || balanceChartType === 'pie' ? (
              renderPieOrDonut(balancePieData, balanceChartType === 'donut')
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {balanceChartType === 'line' ? (
                  <LineChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="balance" name="Balance Neto" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                    {!percentMode && (
                      <Line type="monotone" dataKey="ventas" name="Ventas" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    )}
                  </LineChart>
                ) : balanceChartType === 'bar' ? (
                  <BarChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Bar dataKey="balance" name="Balance Neto" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                ) : (
                  <AreaChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={formatAxisValue} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMetricValue(Number(v))} />
                    <Area type="monotone" dataKey="balance" name="Balance Neto" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 5: Categorías Más Vendidas */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Categorías Más Vendidas {percentMode && '(%)'}
              </h2>
              <p className="text-xs text-slate-400">
                {percentMode
                  ? 'Participación porcentual por categoría'
                  : 'Unidades vendidas por categoría en el período seleccionado'}
              </p>
            </div>
            <ChartSwitcher value={catChartType} onChange={setCatChartType} />
          </div>
          <div className="h-64">
            {topCategories.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sin ventas de categorías registradas en este período.
              </div>
            ) : catChartType === 'donut' || catChartType === 'pie' ? (
              renderPieOrDonut(
                topCategories.map((c) => ({ name: c.name, value: c.unidades })),
                catChartType === 'donut',
                true
              )
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {catChartType === 'bar' ? (
                  <BarChart data={topCategories}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      allowDecimals={percentMode}
                      tickFormatter={(v) => (percentMode ? `${v}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} u.`)}
                    />
                    <Bar dataKey="unidades" name={percentMode ? 'Participación %' : 'Unidades'} fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                ) : catChartType === 'line' ? (
                  <LineChart data={topCategories}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      allowDecimals={percentMode}
                      tickFormatter={(v) => (percentMode ? `${v}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} u.`)}
                    />
                    <Line type="monotone" dataKey="unidades" name={percentMode ? 'Participación %' : 'Unidades'} stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                ) : (
                  <AreaChart data={topCategories}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      allowDecimals={percentMode}
                      tickFormatter={(v) => (percentMode ? `${v}%` : String(v))}
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => (percentMode ? `${Number(v).toFixed(1)}%` : `${v} u.`)}
                    />
                    <Area type="monotone" dataKey="unidades" name={percentMode ? 'Participación %' : 'Unidades'} stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.2} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
