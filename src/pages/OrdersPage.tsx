import React, { useMemo, useState } from 'react';
import { Search, Filter, Eye, Trash2, X, Calendar, Pencil } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import type { Order, OrderStatus } from '../types/erp';
import { formatARS, formatDateTime } from '../utils/format';

export const OrdersPage: React.FC = () => {
  const { orders, updateOrderStatus, updateOrder, deleteOrder } = useErp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editDateInput, setEditDateInput] = useState('');
  const [editTotalInput, setEditTotalInput] = useState('');
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState<Order | null>(null);

  const toDatetimeLocal = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  };

  const openEditOrder = (o: Order) => {
    setEditingOrder(o);
    setEditDateInput(toDatetimeLocal(o.date));
    setEditTotalInput(String(o.total));
  };

  const handleSaveEditOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    const nextDate = editDateInput ? new Date(editDateInput).toISOString() : editingOrder.date;
    const nextTotal = Math.max(0, Math.round(Number(editTotalInput) || 0));
    updateOrder(editingOrder.id, { date: nextDate, total: nextTotal });
    setEditingOrder(null);
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (dateFrom || dateTo) {
          const d = new Date(o.date);
          const localIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;
          if (dateFrom && localIso < dateFrom) return false;
          if (dateTo && localIso > dateTo) return false;
        }
        if (!q) return true;
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          o.items.some(
            (i) => i.productCode.toLowerCase().includes(q) || i.productName.toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [orders, search, statusFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Gestión de Pedidos
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Control de ventas de mostrador — usá Borrar para anular un pedido por error y restaurar su stock
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Buscar por orden, cliente o teléfono"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por orden, cliente, teléfono o código de producto..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="date"
            aria-label="Fecha desde"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">→</span>
          <input
            type="date"
            aria-label="Fecha hasta"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-500/10 cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            aria-label="Filtrar por estado de pedido"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos los Estados</option>
            <option value="Entregado">Entregado</option>
            <option value="Pendiente">Pendiente</option>
            <option value="Cancelado">Cancelado</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-slate-800">
                <th className="py-3.5 px-4 font-semibold">Pedido</th>
                <th className="py-3.5 px-4 font-semibold">Fecha</th>
                <th className="py-3.5 px-4 font-semibold">Cliente</th>
                <th className="py-3.5 px-4 font-semibold">Origen</th>
                <th className="py-3.5 px-4 font-semibold text-right">Total</th>
                <th className="py-3.5 px-4 font-semibold">Estado</th>
                <th className="py-3.5 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.map((o) => (
                <tr
                  key={o.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {o.id}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {formatDateTime(o.date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {o.customerName}
                    </div>
                    {o.customerPhone && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {o.customerPhone}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300">
                      {o.origin} · {o.paymentMethod}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                    {formatARS(o.total)}
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      aria-label={`Estado del pedido ${o.id}`}
                      value={o.status}
                      onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                      className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="Entregado">Entregado</option>
                      <option value="Pendiente">Pendiente</option>
                      <option value="Cancelado">Cancelado</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailOrder(o)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditOrder(o)}
                        title="Editar fecha o valor"
                        aria-label={`Editar pedido ${o.id}`}
                        className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Borrar pedido ${o.id} y restaurar stock`}
                        onClick={() => setConfirmDeleteOrder(o)}
                        title="Borrar pedido y restaurar stock"
                        className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    {orders.length === 0
                      ? 'Todavía no hay pedidos registrados.'
                      : 'No hay pedidos que coincidan con la búsqueda.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Detalle del Pedido */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        titleId="order-detail-title"
      >
        {detailOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 id="order-detail-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Detalle de Pedido {detailOrder.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDateTime(detailOrder.date)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar detalle"
                onClick={() => setDetailOrder(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Cliente:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{detailOrder.customerName}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Lista:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{detailOrder.priceTier}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Pago:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{detailOrder.paymentMethod}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Estado:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{detailOrder.status}</strong>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {detailOrder.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{item.productName}</div>
                    <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.quantity} un. × {formatARS(item.unitPrice)}
                    </div>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatARS(item.subtotal)}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-600 dark:text-slate-300">Total Cobrado</span>
              <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatARS(detailOrder.total)}
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Confirmar Eliminación */}
      {/* Modal: Editar Fecha / Valor del Pedido */}
      <Modal
        open={Boolean(editingOrder)}
        onClose={() => setEditingOrder(null)}
        titleId="order-edit-title"
        maxWidthClass="max-w-sm"
      >
        {editingOrder && (
          <form onSubmit={handleSaveEditOrder} className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 id="order-edit-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Editar Pedido {editingOrder.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Actualiza fecha y valor (también impacta en Finanzas)
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar edición"
                onClick={() => setEditingOrder(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="edit-order-date" className="font-semibold text-slate-600 dark:text-slate-300">
                  Fecha y Hora
                </label>
                <input
                  id="edit-order-date"
                  type="datetime-local"
                  required
                  value={editDateInput}
                  onChange={(e) => setEditDateInput(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="edit-order-total" className="font-semibold text-slate-600 dark:text-slate-300">
                  Valor Total ($)
                </label>
                <input
                  id="edit-order-total"
                  type="number"
                  min="0"
                  required
                  value={editTotalInput}
                  onChange={(e) => setEditTotalInput(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
              >
                Guardar Cambios
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(confirmDeleteOrder)}
        title={`¿Borrar pedido ${confirmDeleteOrder?.id ?? ''}?`}
        description={
          <>
            Esta acción eliminará el pedido, <strong>restaurará el stock</strong> de los productos vendidos en el inventario y quitará el ingreso de Finanzas.
          </>
        }
        confirmLabel="Sí, borrar y restaurar stock"
        onCancel={() => setConfirmDeleteOrder(null)}
        onConfirm={() => {
          if (confirmDeleteOrder) deleteOrder(confirmDeleteOrder.id);
          setConfirmDeleteOrder(null);
        }}
      />
    </div>
  );
};
