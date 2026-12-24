import React, { useMemo, useState } from 'react';
import { Plus, TrendingUp, TrendingDown, DollarSign, Trash2, X } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import type { FinanceTransaction, FinanceType } from '../types/erp';
import { formatARS, formatDateTime, toInputDate } from '../utils/format';

const FINANCE_CATEGORIES = [
  'Ventas POS',
  'Ventas Mayoristas',
  'Mercadería',
  'Alquiler y Servicios',
  'Sueldos',
  'Impuestos',
  'Otro',
];

export const FinancePage: React.FC = () => {
  const { transactions, addTransaction, deleteTransaction } = useErp();

  const [typeFilter, setTypeFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [deletingTx, setDeletingTx] = useState<FinanceTransaction | null>(null);
  const [txType, setTxType] = useState<FinanceType>('EGRESO');
  const [txDesc, setTxDesc] = useState('');
  const [txCat, setTxCat] = useState('Alquiler y Servicios');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(toInputDate(new Date()));
  const [txNotes, setTxNotes] = useState('');
  const [isSavingTx, setIsSavingTx] = useState(false);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      const day = t.date.slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      return true;
    });
  }, [transactions, typeFilter, catFilter, dateFrom, dateTo]);

  const totals = useMemo(() => {
    const ingresos = filteredTx
      .filter((t) => t.type === 'INGRESO')
      .reduce((s, t) => s + t.amount, 0);
    const egresos = filteredTx
      .filter((t) => t.type === 'EGRESO')
      .reduce((s, t) => s + t.amount, 0);
    return {
      ingresos,
      egresos,
      balance: ingresos - egresos,
    };
  }, [filteredTx]);

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingTx) return;
    const amount = Math.max(0, Number(txAmount) || 0);
    if (!txDesc.trim() || amount <= 0) return;
    const now = new Date();
    const timePart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`;
    const iso = new Date(`${txDate}T${timePart}`).toISOString();
    setIsSavingTx(true);
    try {
      const ok = await addTransaction({
        date: iso,
        type: txType,
        description: txDesc.trim(),
        category: txCat,
        amount,
        notes: txNotes.trim() || '-',
      });
      if (ok) {
        setTxDesc('');
        setTxAmount('');
        setTxNotes('');
        setModalOpen(false);
      }
    } finally {
      setIsSavingTx(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Finanzas & Caja
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control de ingresos, egresos y flujo de dinero en tiempo real
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Cargar Transacción
        </button>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Ingresos Registrados
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3 tabular-nums">
            {formatARS(totals.ingresos)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ventas POS e ingresos manuales
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Egresos Registrados
            </span>
            <span className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3 tabular-nums">
            {formatARS(totals.egresos)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Gastos operacionales y pagos
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Balance Neto
            </span>
            <span className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-2xl font-extrabold mt-3 tabular-nums ${
              totals.balance >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatARS(totals.balance)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Flujo de caja filtrado
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <select
          aria-label="Filtrar por tipo de transacción"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todos los Tipos</option>
          <option value="INGRESO">INGRESO</option>
          <option value="EGRESO">EGRESO</option>
        </select>

        <select
          aria-label="Filtrar por categoría financiera"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas las Categorías</option>
          {FINANCE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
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
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-slate-800">
                <th className="py-3.5 px-4 font-semibold">Fecha</th>
                <th className="py-3.5 px-4 font-semibold">Tipo</th>
                <th className="py-3.5 px-4 font-semibold">Descripción</th>
                <th className="py-3.5 px-4 font-semibold">Categoría</th>
                <th className="py-3.5 px-4 font-semibold text-right">Monto ARS</th>
                <th className="py-3.5 px-4 font-semibold">Notas</th>
                <th className="py-3.5 px-4 font-semibold text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTx.map((t) => (
                <tr
                  key={t.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {formatDateTime(t.date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                        t.type === 'INGRESO'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {t.type}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                    {t.description}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium">
                      {t.category}
                    </span>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-extrabold whitespace-nowrap tabular-nums ${
                      t.type === 'INGRESO'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {t.type === 'INGRESO' ? '+' : '-'}
                    {formatARS(t.amount)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">{t.notes}</td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      aria-label={`Eliminar transacción ${t.description}`}
                      onClick={() => setDeletingTx(t)}
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    No hay transacciones registradas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Cargar Transacción */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        titleId="fin-tx-modal-title"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddTx} className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 id="fin-tx-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              Cargar Transacción
            </h3>
            <button
              type="button"
              aria-label="Cerrar modal"
              onClick={() => setModalOpen(false)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              {(['INGRESO', 'EGRESO'] as FinanceType[]).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setTxType(tp)}
                  className={`py-2 rounded-xl font-bold border cursor-pointer ${
                    txType === tp
                      ? tp === 'INGRESO'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tx-desc" className="font-semibold text-slate-600 dark:text-slate-300">
                Descripción
              </label>
              <input
                id="tx-desc"
                type="text"
                required
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="Ej: Pago luz, Compra mercadería..."
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="tx-cat" className="font-semibold text-slate-600 dark:text-slate-300">
                  Categoría
                </label>
                <select
                  id="tx-cat"
                  value={txCat}
                  onChange={(e) => setTxCat(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {FINANCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tx-date" className="font-semibold text-slate-600 dark:text-slate-300">
                  Fecha
                </label>
                <input
                  id="tx-date"
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tx-amount" className="font-semibold text-slate-600 dark:text-slate-300">
                Monto ARS ($)
              </label>
              <input
                id="tx-amount"
                type="number"
                min="1"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="tx-notes" className="font-semibold text-slate-600 dark:text-slate-300">
                Notas (Opcional)
              </label>
              <input
                id="tx-notes"
                type="text"
                value={txNotes}
                onChange={(e) => setTxNotes(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSavingTx}
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSavingTx}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white cursor-pointer disabled:cursor-not-allowed"
            >
              {isSavingTx ? 'Guardando...' : 'Guardar Transacción'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingTx)}
        title="¿Eliminar transacción?"
        description={`Se eliminará "${deletingTx?.description ?? ''}" del registro de Finanzas.`}
        confirmLabel="Sí, eliminar"
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => {
          if (deletingTx) void deleteTransaction(deletingTx.id);
          setDeletingTx(null);
        }}
      />
    </div>
  );
};
