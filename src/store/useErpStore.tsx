import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  getProductCategoryIds,
  type Category,
  type ErpState,
  type FinanceTransaction,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PriceTier,
  type Product,
  type StockMovement,
} from '../types/erp';
import { generateOrderId, slugify } from '../utils/format';

const STORAGE_KEY = 'torq_erp_clean_v1';
const PENDING_SALES_KEY = 'torq_erp_pending_sales_v1';

interface PendingSaleRecord {
  order: Order;
  stockUpdates: { id: string; stock: number }[];
  movements: StockMovement[];
  transaction: FinanceTransaction;
}

function loadPendingSales(): PendingSaleRecord[] {
  try {
    const raw = localStorage.getItem(PENDING_SALES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSaleRecord[]) : [];
  } catch {
    return [];
  }
}

function savePendingSales(records: PendingSaleRecord[]): void {
  try {
    if (records.length === 0) {
      localStorage.removeItem(PENDING_SALES_KEY);
    } else {
      localStorage.setItem(PENDING_SALES_KEY, JSON.stringify(records));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const EMPTY_STATE: ErpState = {
  categories: [],
  products: [],
  orders: [],
  stockHistory: [],
  transactions: [],
  darkMode: false,
};

export interface ExcelProductRow {
  code: string;
  name: string;
  brand?: string;
  categoryName?: string;
  costPrice: number;
  retailPrice: number;
  wholesalePrice?: number;
  stock: number;
  minStock?: number;
  imageUrl?: string;
  description?: string;
}

export interface ExcelImportResult {
  created: number;
  updated: number;
  skipped: number;
  createdCategories: number;
}

interface CompleteSaleInput {
  items: { product: Product; quantity: number }[];
  priceTier: PriceTier;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  surchargeType?: 'fixed' | 'percent';
  surchargeValue?: number;
  saleDate?: string;
}

function sortByDateDesc<T extends { date: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

interface ErpContextValue extends ErpState {
  dbMode: 'supabase' | 'local';
  isLoading: boolean;
  syncError: string | null;
  pendingSalesCount: number;
  retryPendingSales: () => Promise<void>;
  toggleDarkMode: () => void;
  completeSale: (input: CompleteSaleInput) => Promise<Order>;
  deleteOrder: (orderId: string) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrder: (orderId: string, updates: { date?: string; total?: number }) => void;
  addProduct: (product: Omit<Product, 'id'>) => void;
  importProductsFromExcel: (
    rows: ExcelProductRow[],
    options?: { updateExisting?: boolean }
  ) => Promise<ExcelImportResult>;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => Promise<void>;
  restockProduct: (id: string, delta: number, reference?: string) => void;
  bulkAdjustPrices: (params: {
    scope: 'all' | 'category' | 'specific';
    categoryId?: string;
    productIds?: string[];
    mode: 'percent' | 'amount';
    value: number;
    target: 'retail' | 'wholesale' | 'both' | 'cost';
  }) => void;
  addCategory: (name: string, icon: string) => void;
  updateCategory: (id: string, name: string, icon: string) => void;
  deleteCategory: (id: string) => void;
  toggleFavoriteCategory: (id: string) => void;
  addTransaction: (tx: Omit<FinanceTransaction, 'id'>) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<boolean>;
  clearLocalData: () => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

function loadLocalState(): ErpState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<ErpState>;
    return {
      categories: parsed.categories ?? [],
      products: parsed.products ?? [],
      orders: parsed.orders ?? [],
      stockHistory: parsed.stockHistory ?? [],
      transactions: parsed.transactions ?? [],
      darkMode: parsed.darkMode ?? false,
    };
  } catch {
    return EMPTY_STATE;
  }
}

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ErpState>(loadLocalState);
  const stateRef = React.useRef<ErpState>(state);
  stateRef.current = state;
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSalesCount, setPendingSalesCount] = useState<number>(() => loadPendingSales().length);

  const dbMode: 'supabase' | 'local' = isSupabaseConfigured ? 'supabase' : 'local';

  const syncOnePendingSale = async (record: PendingSaleRecord): Promise<void> => {
    if (!supabase) return;
    const { order, stockUpdates, movements, transaction } = record;

    const { error: ordErr } = await supabase.from('orders').upsert(
      {
        id: order.id,
        date: order.date,
        customer_name: order.customerName,
        customer_phone: order.customerPhone,
        origin: order.origin,
        price_tier: order.priceTier,
        payment_method: order.paymentMethod,
        discount_type: order.discountType,
        discount_value: order.discountValue,
        subtotal: order.subtotal,
        total: order.total,
        total_cost: order.totalCost,
        status: order.status,
      },
      { onConflict: 'id' }
    );
    if (ordErr) throw new Error(`Error al guardar pedido ${order.id}: ${ordErr.message}`);

    const { data: existingItems, error: checkItemsErr } = await supabase
      .from('order_items')
      .select('id')
      .eq('order_id', order.id)
      .limit(1);
    if (checkItemsErr) {
      throw new Error(`Error al verificar ítems de ${order.id}: ${checkItemsErr.message}`);
    }

    if (!existingItems || existingItems.length === 0) {
      const { error: itemsErr } = await supabase.from('order_items').insert(
        order.items.map((i) => ({
          order_id: order.id,
          product_id: i.productId,
          product_code: i.productCode,
          product_name: i.productName,
          brand: i.brand,
          quantity: i.quantity,
          unit_price: i.unitPrice,
          cost_price: i.costPrice,
          subtotal: i.subtotal,
        }))
      );
      if (itemsErr) throw new Error(`Error al guardar ítems de ${order.id}: ${itemsErr.message}`);
    }

    for (const u of stockUpdates) {
      const { error: stockErr } = await supabase
        .from('products')
        .update({ stock: u.stock })
        .eq('id', u.id);
      if (stockErr) throw new Error(`Error al actualizar stock: ${stockErr.message}`);
    }

    if (movements.length > 0) {
      const { error: movErr } = await supabase.from('stock_movements').upsert(
        movements.map((m) => ({
          id: m.id,
          date: m.date,
          product_id: m.productId,
          product_code: m.productCode,
          product_name: m.productName,
          type: m.type,
          quantity: m.quantity,
          resulting_stock: m.resultingStock,
          reference: m.reference,
        })),
        { onConflict: 'id' }
      );
      if (movErr) throw new Error(`Error al guardar historial de stock: ${movErr.message}`);
    }

    const { error: txErr } = await supabase.from('finance_transactions').upsert(
      {
        id: transaction.id,
        date: transaction.date,
        type: transaction.type,
        description: transaction.description,
        category: transaction.category,
        amount: transaction.amount,
        notes: transaction.notes,
        order_id: transaction.orderId ?? null,
      },
      { onConflict: 'id' }
    );
    if (txErr) throw new Error(`Error al guardar movimiento financiero: ${txErr.message}`);
  };

  const retryPendingSales = async () => {
    if (!supabase) return;
    const queue = loadPendingSales();
    if (queue.length === 0) {
      setPendingSalesCount(0);
      return;
    }

    const remaining: PendingSaleRecord[] = [];
    let lastErr: string | null = null;

    for (const rec of queue) {
      try {
        await syncOnePendingSale(rec);
      } catch (err) {
        remaining.push(rec);
        lastErr = err instanceof Error ? err.message : 'Error al sincronizar venta pendiente';
      }
    }

    savePendingSales(remaining);
    setPendingSalesCount(remaining.length);
    if (lastErr) {
      setSyncError(lastErr);
    } else {
      setSyncError(null);
    }
  };

  // Load initial data from Supabase when configured
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let cancelled = false;

    const fetchAll = async () => {
      setIsLoading(true);
      setSyncError(null);
      try {
        const [catRes, prodRes, ordRes, itemRes, movRes, txRes] = await Promise.all([
          client.from('categories').select('*').order('name'),
          client.from('products').select('*').order('name'),
          client.from('orders').select('*').order('date', { ascending: false }),
          client.from('order_items').select('*'),
          client.from('stock_movements').select('*').order('date', { ascending: false }),
          client.from('finance_transactions').select('*').order('date', { ascending: false }),
        ]);

        if (catRes.error) throw catRes.error;
        if (prodRes.error) throw prodRes.error;
        if (ordRes.error) throw ordRes.error;
        if (itemRes.error) throw itemRes.error;
        if (movRes.error) throw movRes.error;
        if (txRes.error) throw txRes.error;

        if (cancelled) return;

        const itemsByOrder = new Map<string, OrderItem[]>();
        for (const row of itemRes.data ?? []) {
          const list = itemsByOrder.get(row.order_id) ?? [];
          list.push({
            productId: row.product_id,
            productCode: row.product_code,
            productName: row.product_name,
            brand: row.brand,
            quantity: Number(row.quantity),
            unitPrice: Number(row.unit_price),
            costPrice: Number(row.cost_price),
            subtotal: Number(row.subtotal),
          });
          itemsByOrder.set(row.order_id, list);
        }

        const categories: Category[] = (catRes.data ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          icon: r.icon,
          favorite: Boolean(r.favorite),
        }));

        const products: Product[] = (prodRes.data ?? []).map((r) => {
          const rawImages = Array.isArray(r.images)
            ? (r.images as string[]).filter((u) => typeof u === 'string' && u.trim().length > 0)
            : [];
          const primaryImg = r.image_url ?? rawImages[0] ?? undefined;
          const mergedImages = primaryImg
            ? [primaryImg, ...rawImages.filter((u) => u !== primaryImg)]
            : rawImages;
          const rawCatIds = Array.isArray(r.category_ids)
            ? (r.category_ids as string[]).filter(
                (c) => typeof c === 'string' && c.trim().length > 0
              )
            : [];
          const primaryCatId = r.category_id ?? rawCatIds[0] ?? '';
          const mergedCatIds = primaryCatId
            ? [primaryCatId, ...rawCatIds.filter((c) => c !== primaryCatId)]
            : rawCatIds;
          return {
            id: r.id,
            code: r.code,
            name: r.name,
            brand: r.brand,
            categoryId: primaryCatId,
            categoryIds: mergedCatIds,
            costPrice: Number(r.cost_price),
            retailPrice: Number(r.retail_price),
            wholesalePrice: Number(r.wholesale_price),
            stock: Number(r.stock),
            minStock: Number(r.min_stock),
            imageUrl: primaryImg,
            images: mergedImages,
            description: r.description ?? undefined,
            createdAt: r.created_at ?? undefined,
          };
        });

        const orders: Order[] = (ordRes.data ?? []).map((r) => ({
          id: r.id,
          date: r.date,
          customerName: r.customer_name,
          customerPhone: r.customer_phone ?? '',
          origin: 'POS',
          priceTier: r.price_tier as PriceTier,
          paymentMethod: r.payment_method as PaymentMethod,
          discountType: r.discount_type as 'fixed' | 'percent',
          discountValue: Number(r.discount_value),
          subtotal: Number(r.subtotal),
          total: Number(r.total),
          totalCost: Number(r.total_cost),
          status: r.status as OrderStatus,
          items: itemsByOrder.get(r.id) ?? [],
        }));

        const stockHistory: StockMovement[] = (movRes.data ?? []).map((r) => ({
          id: r.id,
          date: r.date,
          productId: r.product_id,
          productCode: r.product_code,
          productName: r.product_name,
          type: r.type as StockMovement['type'],
          quantity: Number(r.quantity),
          resultingStock: Number(r.resulting_stock),
          reference: r.reference ?? '',
        }));

        const transactions: FinanceTransaction[] = (txRes.data ?? []).map((r) => ({
          id: r.id,
          date: r.date,
          type: r.type as FinanceTransaction['type'],
          description: r.description,
          category: r.category,
          amount: Number(r.amount),
          notes: r.notes ?? '-',
          orderId: r.order_id ?? undefined,
        }));

        const pending = loadPendingSales();
        const remoteOrderIds = new Set(orders.map((o) => o.id));
        const remoteTxIds = new Set(transactions.map((t) => t.id));
        const remoteMovIds = new Set(stockHistory.map((m) => m.id));

        const unsyncedPending = pending.filter((p) => !remoteOrderIds.has(p.order.id));
        if (unsyncedPending.length !== pending.length) {
          savePendingSales(unsyncedPending);
        }
        setPendingSalesCount(unsyncedPending.length);

        const mergedOrders = sortByDateDesc([
          ...unsyncedPending.map((p) => p.order),
          ...orders,
        ]);
        const mergedStockHistory = sortByDateDesc([
          ...unsyncedPending.flatMap((p) => p.movements).filter((m) => !remoteMovIds.has(m.id)),
          ...stockHistory,
        ]);
        const mergedTransactions = sortByDateDesc([
          ...unsyncedPending.map((p) => p.transaction).filter((t) => !remoteTxIds.has(t.id)),
          ...transactions,
        ]);

        setState((prev) => ({
          ...prev,
          categories,
          products,
          orders: mergedOrders,
          stockHistory: mergedStockHistory,
          transactions: mergedTransactions,
        }));

        if (unsyncedPending.length > 0) {
          void retryPendingSales();
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : 'Error al conectar con Supabase');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchAll();
    const handleOnline = () => {
      void retryPendingSales();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.darkMode]);

  const toggleDarkMode = () => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  };

  const completeSale = async (input: CompleteSaleInput): Promise<Order> => {
    const parsedDate = input.saleDate ? new Date(input.saleDate) : new Date();
    const saleDateObj = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const nowIso = saleDateObj.toISOString();
    const orderId = generateOrderId(saleDateObj);

    const orderItems: OrderItem[] = input.items.map(({ product, quantity }) => {
      const unitPrice =
        input.priceTier === 'Mayorista' && product.wholesalePrice > 0
          ? product.wholesalePrice
          : product.retailPrice;
      return {
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        brand: product.brand,
        quantity,
        unitPrice,
        costPrice: product.costPrice,
        subtotal: unitPrice * quantity,
      };
    });

    const subtotal = orderItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalCost = orderItems.reduce((sum, i) => sum + i.costPrice * i.quantity, 0);
    const discountAmount =
      input.discountType === 'percent'
        ? (subtotal * Math.min(100, Math.max(0, input.discountValue))) / 100
        : Math.max(0, input.discountValue);
    const surchargeVal = Math.max(0, input.surchargeValue ?? 0);
    const surchargeAmount =
      input.surchargeType === 'percent' ? (subtotal * surchargeVal) / 100 : surchargeVal;
    const total = Math.max(0, Math.round(subtotal - discountAmount + surchargeAmount));

    const customerName = input.customerName.trim() || 'Cliente Mostrador';
    const newOrder: Order = {
      id: orderId,
      date: nowIso,
      customerName,
      customerPhone: input.customerPhone.trim(),
      origin: 'POS',
      priceTier: input.priceTier,
      paymentMethod: input.paymentMethod,
      discountType: input.discountType,
      discountValue: input.discountValue,
      subtotal,
      total,
      totalCost,
      status: 'Entregado',
      items: orderItems,
    };

    const txId = `tx-${Date.now()}`;
    const newTx: FinanceTransaction = {
      id: txId,
      date: nowIso,
      type: 'INGRESO',
      description: `Venta POS ${orderId}`,
      category: input.priceTier === 'Mayorista' ? 'Ventas Mayoristas' : 'Ventas POS',
      amount: total,
      notes: `${input.paymentMethod} - ${customerName}${
        surchargeAmount > 0 ? ` · Incremento +$${Math.round(surchargeAmount)}` : ''
      }`,
      orderId,
    };

    const soldQtyByProduct = new Map<string, number>();
    for (const item of input.items) {
      soldQtyByProduct.set(
        item.product.id,
        (soldQtyByProduct.get(item.product.id) ?? 0) + item.quantity
      );
    }

    const stockUpdates: { id: string; stock: number }[] = [];
    const newMovements: StockMovement[] = [];
    const ts = Date.now();

    for (const p of stateRef.current.products) {
      const qty = soldQtyByProduct.get(p.id);
      if (!qty) continue;
      const nextStock = Math.max(0, p.stock - qty);
      stockUpdates.push({ id: p.id, stock: nextStock });
      newMovements.push({
        id: `mov-${ts}-${p.id}`,
        date: nowIso,
        productId: p.id,
        productCode: p.code,
        productName: p.name,
        type: 'SALIDA',
        quantity: -qty,
        resultingStock: nextStock,
        reference: `Venta POS ${orderId} - ${customerName}`,
      });
    }

    const stockById = new Map(stockUpdates.map((u) => [u.id, u.stock]));
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        const nextStock = stockById.get(p.id);
        return nextStock !== undefined ? { ...p, stock: nextStock } : p;
      }),
      orders: sortByDateDesc([newOrder, ...prev.orders]),
      stockHistory: sortByDateDesc([...newMovements, ...prev.stockHistory]),
      transactions: sortByDateDesc([newTx, ...prev.transactions]),
    }));

    if (supabase) {
      const pendingRecord: PendingSaleRecord = {
        order: newOrder,
        stockUpdates,
        movements: newMovements,
        transaction: newTx,
      };
      const updatedQueue = [pendingRecord, ...loadPendingSales()];
      savePendingSales(updatedQueue);

      try {
        await syncOnePendingSale(pendingRecord);
        const remaining = loadPendingSales().filter((r) => r.order.id !== newOrder.id);
        savePendingSales(remaining);
        setPendingSalesCount(remaining.length);
        setSyncError(null);
      } catch (err) {
        setPendingSalesCount(loadPendingSales().length);
        const msg =
          err instanceof Error ? err.message : 'No se pudo sincronizar la venta con Supabase';
        setSyncError(
          `Venta ${newOrder.id} guardada localmente, pero falló el envío a Supabase: ${msg}`
        );
      }
    }

    return newOrder;
  };

  const deleteOrder = (orderId: string) => {
    const nowIso = new Date().toISOString();
    const restoredMovements: StockMovement[] = [];
    const stockUpdates: { id: string; stock: number }[] = [];

    setState((prev) => {
      const orderToDelete = prev.orders.find((o) => o.id === orderId);
      if (!orderToDelete) return prev;

      const updatedProducts = prev.products.map((p) => {
        const item = orderToDelete.items.find((i) => i.productId === p.id);
        if (!item) return p;
        const nextStock = p.stock + item.quantity;
        stockUpdates.push({ id: p.id, stock: nextStock });
        restoredMovements.push({
          id: `mov-rev-${Date.now()}-${p.id}`,
          date: nowIso,
          productId: p.id,
          productCode: p.code,
          productName: p.name,
          type: 'ENTRADA',
          quantity: item.quantity,
          resultingStock: nextStock,
          reference: `Anulación Pedido ${orderId}`,
        });
        return { ...p, stock: nextStock };
      });

      return {
        ...prev,
        products: updatedProducts,
        orders: prev.orders.filter((o) => o.id !== orderId),
        stockHistory: [...restoredMovements, ...prev.stockHistory],
        transactions: prev.transactions.filter((t) => t.orderId !== orderId),
      };
    });

    if (supabase) {
      void (async () => {
        for (const u of stockUpdates) {
          await supabase.from('products').update({ stock: u.stock }).eq('id', u.id);
        }
        if (restoredMovements.length > 0) {
          await supabase.from('stock_movements').insert(
            restoredMovements.map((m) => ({
              id: m.id,
              date: m.date,
              product_id: m.productId,
              product_code: m.productCode,
              product_name: m.productName,
              type: m.type,
              quantity: m.quantity,
              resulting_stock: m.resultingStock,
              reference: m.reference,
            }))
          );
        }
        await supabase.from('orders').delete().eq('id', orderId);
      })();
    }
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }));
    if (supabase) {
      void supabase.from('orders').update({ status }).eq('id', orderId);
    }
  };

  const updateOrder = (orderId: string, updates: { date?: string; total?: number }) => {
    const dbOrderUpdates: Record<string, unknown> = {};
    const dbTxUpdates: Record<string, unknown> = {};
    if (updates.date !== undefined) {
      dbOrderUpdates.date = updates.date;
      dbTxUpdates.date = updates.date;
    }
    if (updates.total !== undefined) {
      dbOrderUpdates.total = updates.total;
      dbTxUpdates.amount = updates.total;
    }

    setState((prev) => ({
      ...prev,
      orders: sortByDateDesc(
        prev.orders.map((o) => (o.id === orderId ? { ...o, ...updates } : o))
      ),
      transactions: sortByDateDesc(
        prev.transactions.map((t) =>
          t.orderId === orderId
            ? {
                ...t,
                ...(updates.date !== undefined ? { date: updates.date } : {}),
                ...(updates.total !== undefined ? { amount: updates.total } : {}),
              }
            : t
        )
      ),
    }));

    if (supabase && Object.keys(dbOrderUpdates).length > 0) {
      void (async () => {
        const { error: ordErr } = await supabase
          .from('orders')
          .update(dbOrderUpdates)
          .eq('id', orderId);
        if (ordErr) {
          setSyncError(`No se pudo actualizar el pedido ${orderId}: ${ordErr.message}`);
          return;
        }
        await supabase.from('finance_transactions').update(dbTxUpdates).eq('order_id', orderId);
        setSyncError(null);
      })();
    }
  };

  const addProduct = (product: Omit<Product, 'id'>) => {
    const id = `prod-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const catIds = getProductCategoryIds(product);
    const newProduct: Product = {
      ...product,
      id,
      categoryId: catIds[0] ?? '',
      categoryIds: catIds,
    };
    const initialMov: StockMovement | null =
      newProduct.stock > 0
        ? {
          id: `mov-${Date.now()}`,
          date: nowIso,
          productId: id,
          productCode: newProduct.code,
          productName: newProduct.name,
          type: 'ENTRADA',
          quantity: newProduct.stock,
          resultingStock: newProduct.stock,
          reference: 'Alta de producto en inventario',
        }
        : null;

    setState((prev) => ({
      ...prev,
      products: [newProduct, ...prev.products],
      stockHistory: initialMov ? [initialMov, ...prev.stockHistory] : prev.stockHistory,
    }));

    if (supabase) {
      void (async () => {
        const baseInsert = {
          id: newProduct.id,
          code: newProduct.code,
          name: newProduct.name,
          brand: newProduct.brand,
          category_id: newProduct.categoryId || null,
          cost_price: newProduct.costPrice,
          retail_price: newProduct.retailPrice,
          wholesale_price: newProduct.wholesalePrice,
          stock: newProduct.stock,
          min_stock: newProduct.minStock,
          image_url: newProduct.imageUrl ?? null,
        };
        let prodInsertError = (
          await supabase.from('products').insert({
            ...baseInsert,
            category_ids: newProduct.categoryIds ?? [],
            images: newProduct.images ?? (newProduct.imageUrl ? [newProduct.imageUrl] : []),
            description: newProduct.description ?? null,
          })
        ).error;
        if (
          prodInsertError &&
          (prodInsertError.message?.includes('description') ||
            prodInsertError.message?.includes('images') ||
            prodInsertError.message?.includes('category_ids'))
        ) {
          prodInsertError = (await supabase.from('products').insert(baseInsert)).error;
        }
        if (prodInsertError) {
          setSyncError(
            `No se pudo guardar "${newProduct.name}" en Supabase: ${prodInsertError.message}`
          );
          return;
        }
        setSyncError(null);
        if (initialMov) {
          const { error: movErr } = await supabase.from('stock_movements').insert({
            id: initialMov.id,
            date: initialMov.date,
            product_id: initialMov.productId,
            product_code: initialMov.productCode,
            product_name: initialMov.productName,
            type: initialMov.type,
            quantity: initialMov.quantity,
            resulting_stock: initialMov.resultingStock,
            reference: initialMov.reference,
          });
          if (movErr) {
            setSyncError(`Producto creado, pero falló el movimiento inicial: ${movErr.message}`);
          }
        }
      })();
    }
  };

  const importProductsFromExcel = async (
    rows: ExcelProductRow[],
    options: { updateExisting?: boolean } = {}
  ): Promise<ExcelImportResult> => {
    const updateExisting = Boolean(options.updateExisting);
    const nowIso = new Date().toISOString();
    const baseTs = Date.now();

    const existingCats = [...stateRef.current.categories];
    const catByName = new Map<string, Category>();
    for (const c of existingCats) {
      catByName.set(c.name.trim().toUpperCase(), c);
    }

    const createdCategories: Category[] = [];
    let catIdx = 0;
    for (const r of rows) {
      const catName = (r.categoryName ?? '').trim().toUpperCase();
      if (!catName || catByName.has(catName)) continue;
      const newCat: Category = {
        id: `cat-${baseTs}-${catIdx++}`,
        name: catName,
        slug: slugify(catName),
        icon: '📦',
        favorite: false,
      };
      catByName.set(catName, newCat);
      createdCategories.push(newCat);
    }

    const existingByCode = new Map<string, Product>();
    for (const p of stateRef.current.products) {
      existingByCode.set(p.code.trim().toLowerCase(), p);
    }

    const createdProducts: Product[] = [];
    const updatedProductsMap = new Map<string, Product>();
    const newMovements: StockMovement[] = [];
    let skipped = 0;
    let prodIdx = 0;

    for (const r of rows) {
      const code = r.code.trim();
      const name = r.name.trim();
      if (!code || !name) {
        skipped++;
        continue;
      }

      const catName = (r.categoryName ?? '').trim().toUpperCase();
      const categoryId = catName ? (catByName.get(catName)?.id ?? '') : '';
      const codeKey = code.toLowerCase();
      const existing = existingByCode.get(codeKey);
      const imageUrl = r.imageUrl?.trim() || undefined;
      const stock = Math.max(0, Math.round(Number(r.stock) || 0));
      const costPrice = Math.max(0, Number(r.costPrice) || 0);
      const retailPrice = Math.max(0, Number(r.retailPrice) || 0);
      const wholesalePrice = Math.max(0, Number(r.wholesalePrice) || 0);

      if (existing) {
        if (!updateExisting) {
          skipped++;
          continue;
        }
        const mergedImages = imageUrl
          ? [imageUrl, ...(existing.images ?? []).filter((u) => u !== imageUrl)]
          : existing.images;
        const updated: Product = {
          ...existing,
          name,
          brand: r.brand?.trim() || existing.brand,
          categoryId: categoryId || existing.categoryId,
          costPrice,
          retailPrice,
          wholesalePrice: wholesalePrice > 0 ? wholesalePrice : existing.wholesalePrice,
          stock,
          imageUrl: imageUrl ?? existing.imageUrl,
          images: mergedImages,
          description: r.description?.trim() || existing.description,
        };
        updatedProductsMap.set(existing.id, updated);
        existingByCode.set(codeKey, updated);

        if (stock !== existing.stock) {
          newMovements.push({
            id: `mov-${baseTs}-${prodIdx++}`,
            date: nowIso,
            productId: existing.id,
            productCode: updated.code,
            productName: updated.name,
            type: 'AJUSTE',
            quantity: stock - existing.stock,
            resultingStock: stock,
            reference: 'Actualización por importación Excel',
          });
        }
        continue;
      }

      const newId = `prod-${baseTs}-${prodIdx++}`;
      const newProduct: Product = {
        id: newId,
        code,
        name,
        brand: r.brand?.trim() || 'S/M',
        categoryId,
        costPrice,
        retailPrice,
        wholesalePrice,
        stock,
        minStock: r.minStock ?? 5,
        imageUrl,
        images: imageUrl ? [imageUrl] : [],
        description: r.description?.trim() || undefined,
        createdAt: nowIso,
      };
      createdProducts.push(newProduct);
      existingByCode.set(codeKey, newProduct);

      if (stock > 0) {
        newMovements.push({
          id: `mov-${baseTs}-${prodIdx++}`,
          date: nowIso,
          productId: newId,
          productCode: code,
          productName: name,
          type: 'ENTRADA',
          quantity: stock,
          resultingStock: stock,
          reference: 'Importación masiva desde Excel',
        });
      }
    }

    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, ...createdCategories],
      products: [
        ...createdProducts,
        ...prev.products.map((p) => updatedProductsMap.get(p.id) ?? p),
      ],
      stockHistory: sortByDateDesc([...newMovements, ...prev.stockHistory]),
    }));

    if (supabase) {
      try {
        if (createdCategories.length > 0) {
          const { error: catErr } = await supabase.from('categories').insert(
            createdCategories.map((c) => ({
              id: c.id,
              name: c.name,
              slug: c.slug,
              icon: c.icon,
              favorite: c.favorite,
            }))
          );
          if (catErr) throw new Error(`Error al crear categorías: ${catErr.message}`);
        }

        if (createdProducts.length > 0) {
          const { error: prodErr } = await supabase.from('products').insert(
            createdProducts.map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              brand: p.brand,
              category_id: p.categoryId || null,
              cost_price: p.costPrice,
              retail_price: p.retailPrice,
              wholesale_price: p.wholesalePrice,
              stock: p.stock,
              min_stock: p.minStock,
              image_url: p.imageUrl ?? null,
              images: p.images ?? [],
              description: p.description ?? null,
            }))
          );
          if (prodErr) throw new Error(`Error al guardar productos: ${prodErr.message}`);
        }

        for (const up of updatedProductsMap.values()) {
          const { error: updErr } = await supabase
            .from('products')
            .update({
              name: up.name,
              brand: up.brand,
              category_id: up.categoryId || null,
              cost_price: up.costPrice,
              retail_price: up.retailPrice,
              wholesale_price: up.wholesalePrice,
              stock: up.stock,
              image_url: up.imageUrl ?? null,
              images: up.images ?? [],
              description: up.description ?? null,
            })
            .eq('id', up.id);
          if (updErr) throw new Error(`Error al actualizar ${up.code}: ${updErr.message}`);
        }

        if (newMovements.length > 0) {
          const { error: movErr } = await supabase.from('stock_movements').insert(
            newMovements.map((m) => ({
              id: m.id,
              date: m.date,
              product_id: m.productId,
              product_code: m.productCode,
              product_name: m.productName,
              type: m.type,
              quantity: m.quantity,
              resulting_stock: m.resultingStock,
              reference: m.reference,
            }))
          );
          if (movErr) throw new Error(`Error al guardar historial de stock: ${movErr.message}`);
        }

        setSyncError(null);
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Error al sincronizar importación con Supabase'
        );
      }
    }

    return {
      created: createdProducts.length,
      updated: updatedProductsMap.size,
      skipped,
      createdCategories: createdCategories.length,
    };
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    const nowIso = new Date().toISOString();
    let adjustMov: StockMovement | null = null;

    setState((prev) => {
      const existing = prev.products.find((p) => p.id === id);
      if (!existing) return prev;
      const syncedCatIds =
        updates.categoryIds !== undefined
          ? Array.from(new Set(updates.categoryIds.filter(Boolean)))
          : updates.categoryId !== undefined
            ? updates.categoryId
              ? [updates.categoryId]
              : []
            : undefined;
      const updated: Product = {
        ...existing,
        ...updates,
        ...(syncedCatIds !== undefined
          ? { categoryId: syncedCatIds[0] ?? '', categoryIds: syncedCatIds }
          : {}),
      };
      if (updates.stock !== undefined && updates.stock !== existing.stock) {
        const diff = updates.stock - existing.stock;
        adjustMov = {
          id: `mov-${Date.now()}`,
          date: nowIso,
          productId: id,
          productCode: updated.code,
          productName: updated.name,
          type: 'AJUSTE',
          quantity: diff,
          resultingStock: updates.stock,
          reference: 'Ajuste manual de stock',
        };
      }
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === id ? updated : p)),
        stockHistory: adjustMov ? [adjustMov, ...prev.stockHistory] : prev.stockHistory,
      };
    });

    if (supabase) {
      void (async () => {
        const nextCatIds =
          updates.categoryIds !== undefined
            ? Array.from(new Set(updates.categoryIds.filter(Boolean)))
            : updates.categoryId !== undefined
              ? updates.categoryId
                ? [updates.categoryId]
                : []
              : undefined;
        const dbUpdates: Record<string, unknown> = {};
        if (updates.code !== undefined) dbUpdates.code = updates.code;
        if (updates.name !== undefined) dbUpdates.name = updates.name;
        if (updates.brand !== undefined) dbUpdates.brand = updates.brand;
        if (nextCatIds !== undefined) {
          dbUpdates.category_id = nextCatIds[0] || null;
          dbUpdates.category_ids = nextCatIds;
        }
        if (updates.costPrice !== undefined) dbUpdates.cost_price = updates.costPrice;
        if (updates.retailPrice !== undefined) dbUpdates.retail_price = updates.retailPrice;
        if (updates.wholesalePrice !== undefined) dbUpdates.wholesale_price = updates.wholesalePrice;
        if (updates.stock !== undefined) dbUpdates.stock = updates.stock;
        if (updates.minStock !== undefined) dbUpdates.min_stock = updates.minStock;
        if (updates.imageUrl !== undefined) dbUpdates.image_url = updates.imageUrl || null;
        if (updates.images !== undefined) dbUpdates.images = updates.images;
        if (updates.description !== undefined) dbUpdates.description = updates.description || null;
        if (Object.keys(dbUpdates).length > 0) {
          const { error: updErr } = await supabase.from('products').update(dbUpdates).eq('id', id);
          if (
            updErr &&
            (updErr.message?.includes('description') ||
              updErr.message?.includes('images') ||
              updErr.message?.includes('category_ids'))
          ) {
            const {
              description: _omitD,
              images: _omitI,
              category_ids: _omitC,
              ...restUpdates
            } = dbUpdates;
            if (Object.keys(restUpdates).length > 0) {
              await supabase.from('products').update(restUpdates).eq('id', id);
            }
          }
        }
        if (adjustMov) {
          const m = adjustMov as StockMovement;
          await supabase.from('stock_movements').insert({
            id: m.id,
            date: m.date,
            product_id: m.productId,
            product_code: m.productCode,
            product_name: m.productName,
            type: m.type,
            quantity: m.quantity,
            resulting_stock: m.resultingStock,
            reference: m.reference,
          });
        }
      })();
    }
  };

  const deleteProduct = async (id: string): Promise<void> => {
    const target = stateRef.current.products.find((p) => p.id === id);
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
    if (!supabase) return;

    try {
      const { data, error } = await supabase
        .from('products')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw new Error(error.message);

      if ((!data || data.length === 0) && target?.code) {
        const { error: byCodeErr } = await supabase
          .from('products')
          .delete()
          .eq('code', target.code)
          .select('id');
        if (byCodeErr) throw new Error(byCodeErr.message);
      }
      setSyncError(null);
    } catch (err) {
      if (target) {
        setState((prev) => ({
          ...prev,
          products: prev.products.some((p) => p.id === target.id)
            ? prev.products
            : [target, ...prev.products],
        }));
      }
      setSyncError(
        err instanceof Error
          ? `No se pudo eliminar el producto en Supabase: ${err.message}`
          : 'No se pudo eliminar el producto en Supabase'
      );
    }
  };

  const restockProduct = (id: string, delta: number, reference = 'Reposición manual') => {
    if (delta === 0) return;
    const nowIso = new Date().toISOString();
    let createdMov: StockMovement | null = null;
    let nextStockVal: number | null = null;

    setState((prev) => {
      const existing = prev.products.find((p) => p.id === id);
      if (!existing) return prev;
      const nextStock = Math.max(0, existing.stock + delta);
      nextStockVal = nextStock;
      const actualDelta = nextStock - existing.stock;
      createdMov = {
        id: `mov-${Date.now()}-${id}`,
        date: nowIso,
        productId: id,
        productCode: existing.code,
        productName: existing.name,
        type: actualDelta >= 0 ? 'ENTRADA' : 'SALIDA',
        quantity: actualDelta,
        resultingStock: nextStock,
        reference,
      };
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === id ? { ...p, stock: nextStock } : p)),
        stockHistory: [createdMov, ...prev.stockHistory],
      };
    });

    if (supabase && nextStockVal !== null && createdMov) {
      const m = createdMov as StockMovement;
      void (async () => {
        await supabase.from('products').update({ stock: nextStockVal }).eq('id', id);
        await supabase.from('stock_movements').insert({
          id: m.id,
          date: m.date,
          product_id: m.productId,
          product_code: m.productCode,
          product_name: m.productName,
          type: m.type,
          quantity: m.quantity,
          resulting_stock: m.resultingStock,
          reference: m.reference,
        });
      })();
    }
  };

  const bulkAdjustPrices: ErpContextValue['bulkAdjustPrices'] = ({
    scope,
    categoryId,
    productIds,
    mode,
    value,
    target,
  }) => {
    const selectedSet = new Set(productIds ?? []);
    const applyAdjust = (current: number) => {
      if (mode === 'percent') {
        return Math.max(0, Math.round(current * (1 + value / 100)));
      }
      return Math.max(0, Math.round(current + value));
    };

    const changedProducts: Product[] = [];

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (scope === 'category' && categoryId && !getProductCategoryIds(p).includes(categoryId)) return p;
        if (scope === 'specific' && !selectedSet.has(p.id)) return p;
        const next: Product = {
          ...p,
          costPrice: target === 'cost' ? applyAdjust(p.costPrice) : p.costPrice,
          retailPrice:
            target === 'retail' || target === 'both' ? applyAdjust(p.retailPrice) : p.retailPrice,
          wholesalePrice:
            (target === 'wholesale' || target === 'both') && p.wholesalePrice > 0
              ? applyAdjust(p.wholesalePrice)
              : p.wholesalePrice,
        };
        changedProducts.push(next);
        return next;
      }),
    }));

    if (supabase) {
      void (async () => {
        for (const p of changedProducts) {
          await supabase
            .from('products')
            .update({
              cost_price: p.costPrice,
              retail_price: p.retailPrice,
              wholesale_price: p.wholesalePrice,
            })
            .eq('id', p.id);
        }
      })();
    }
  };

  const addCategory = (name: string, icon: string) => {
    const newCat: Category = {
      id: `cat-${Date.now()}`,
      name: name.trim().toUpperCase(),
      slug: slugify(name),
      icon: icon || '📦',
      favorite: false,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
    if (supabase) {
      void (async () => {
        const { error } = await supabase.from('categories').insert({
          id: newCat.id,
          name: newCat.name,
          slug: newCat.slug,
          icon: newCat.icon,
          favorite: newCat.favorite,
        });
        if (error) {
          setSyncError(`No se pudo guardar la categoría "${newCat.name}": ${error.message}`);
        } else {
          setSyncError(null);
        }
      })();
    }
  };

  const updateCategory = (id: string, name: string, icon: string) => {
    const updatedName = name.trim().toUpperCase();
    const updatedSlug = slugify(name);
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === id ? { ...c, name: updatedName, slug: updatedSlug, icon } : c
      ),
    }));
    if (supabase) {
      void (async () => {
        const { error } = await supabase
          .from('categories')
          .update({ name: updatedName, slug: updatedSlug, icon })
          .eq('id', id);
        if (error) {
          setSyncError(`No se pudo actualizar la categoría "${updatedName}": ${error.message}`);
        }
      })();
    }
  };

  const deleteCategory = (id: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
    if (supabase) {
      void supabase.from('categories').delete().eq('id', id);
    }
  };

  const toggleFavoriteCategory = (id: string) => {
    let nextFav = false;
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => {
        if (c.id !== id) return c;
        nextFav = !c.favorite;
        return { ...c, favorite: nextFav };
      }),
    }));
    if (supabase) {
      void supabase.from('categories').update({ favorite: nextFav }).eq('id', id);
    }
  };

  const addTransaction = async (tx: Omit<FinanceTransaction, 'id'>): Promise<boolean> => {
    const newTx: FinanceTransaction = {
      ...tx,
      id: `tx-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      transactions: sortByDateDesc([newTx, ...prev.transactions]),
    }));
    if (!supabase) return true;

    try {
      const { error } = await supabase.from('finance_transactions').insert({
        id: newTx.id,
        date: newTx.date,
        type: newTx.type,
        description: newTx.description,
        category: newTx.category,
        amount: newTx.amount,
        notes: newTx.notes,
        order_id: newTx.orderId ?? null,
      });
      if (error) throw new Error(error.message);
      setSyncError(null);
      return true;
    } catch (err) {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== newTx.id),
      }));
      setSyncError(
        err instanceof Error
          ? `No se pudo guardar la transacción en Supabase: ${err.message}`
          : 'No se pudo guardar la transacción en Supabase'
      );
      return false;
    }
  };

  const deleteTransaction = async (id: string): Promise<boolean> => {
    const target = stateRef.current.transactions.find((t) => t.id === id);
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    if (!supabase) return true;

    try {
      const { error } = await supabase
        .from('finance_transactions')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw new Error(error.message);
      setSyncError(null);
      return true;
    } catch (err) {
      if (target) {
        setState((prev) => ({
          ...prev,
          transactions: sortByDateDesc(
            prev.transactions.some((t) => t.id === target.id)
              ? prev.transactions
              : [target, ...prev.transactions]
          ),
        }));
      }
      setSyncError(
        err instanceof Error
          ? `No se pudo eliminar la transacción en Supabase: ${err.message}`
          : 'No se pudo eliminar la transacción en Supabase'
      );
      return false;
    }
  };

  const clearLocalData = () => {
    setState((prev) => ({ ...EMPTY_STATE, darkMode: prev.darkMode }));
  };

  return (
    <ErpContext.Provider
      value={{
        ...state,
        dbMode,
        isLoading,
        syncError,
        pendingSalesCount,
        retryPendingSales,
        toggleDarkMode,
        completeSale,
        deleteOrder,
        updateOrderStatus,
        updateOrder,
        addProduct,
        importProductsFromExcel,
        updateProduct,
        deleteProduct,
        restockProduct,
        bulkAdjustPrices,
        addCategory,
        updateCategory,
        deleteCategory,
        toggleFavoriteCategory,
        addTransaction,
        deleteTransaction,
        clearLocalData,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
};

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) {
    throw new Error('useErp must be used within ErpProvider');
  }
  return ctx;
}
