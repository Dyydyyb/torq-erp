import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Store,
  PackageCheck,
  Banknote,
  Landmark,
  CreditCard,
  Smartphone,
  Tag,
  X,
  Star,
  Calendar,
} from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { Modal } from '../components/Modal';
import { getProductCategoryIds, type Order, type PaymentMethod, type PriceTier, type Product } from '../types/erp';
import { formatARS, formatDateTime, toInputDate } from '../utils/format';
import { CategoryVectorIcon } from '../utils/categoryIcons';

interface CartItem {
  product: Product;
  quantity: number;
}

export const PosPage: React.FC = () => {
  const { products, categories, orders, completeSale } = useErp();

  const [priceTier, setPriceTier] = useState<PriceTier>('Minorista');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [cashTendered, setCashTendered] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountInput, setDiscountInput] = useState('');
  const [surchargeType, setSurchargeType] = useState<'fixed' | 'percent'>('fixed');
  const [surchargeInput, setSurchargeInput] = useState('');
  const [saleDateInput, setSaleDateInput] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [isSavingSale, setIsSavingSale] = useState(false);

  const categoryMap = useMemo(() => {
    const m = new Map<string, { name: string; icon: string }>();
    categories.forEach((c) => m.set(c.id, { name: c.name, icon: c.icon }));
    return m;
  }, [categories]);

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && !getProductCategoryIds(p).includes(selectedCategory)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find((p) => p.code.toLowerCase() === q && p.stock > 0);
    const target = exactMatch ?? (filteredProducts.length === 1 && filteredProducts[0].stock > 0 ? filteredProducts[0] : null);
    if (target) {
      e.preventDefault();
      addToCart(target);
      setSearch('');
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          if (next > item.product.stock) return item;
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const unitPrice =
        priceTier === 'Mayorista' && item.product.wholesalePrice > 0
          ? item.product.wholesalePrice
          : item.product.retailPrice;
      return sum + unitPrice * item.quantity;
    }, 0);
  }, [cart, priceTier]);

  const discountNumeric = Math.max(0, Number(discountInput) || 0);
  const effectiveDiscount =
    discountType === 'percent' ? Math.min(100, discountNumeric) : discountNumeric;
  const discountAmount =
    discountType === 'percent' ? (subtotal * effectiveDiscount) / 100 : effectiveDiscount;

  const surchargeNumeric = Math.max(0, Number(surchargeInput) || 0);
  const surchargeAmount =
    surchargeType === 'percent' ? (subtotal * surchargeNumeric) / 100 : surchargeNumeric;

  const total = Math.max(0, Math.round(subtotal - discountAmount + surchargeAmount));

  const cashNumeric = Number(cashTendered) || 0;
  const changeAmount = cashNumeric > 0 ? cashNumeric - total : 0;

  const totalItemsCount = cart.reduce((s, i) => s + i.quantity, 0);

  const handleConfirmSale = async () => {
    if (cart.length === 0 || isSavingSale) return;
    setIsSavingSale(true);
    try {
      const order = await completeSale({
        items: cart,
        priceTier,
        customerName,
        customerPhone,
        paymentMethod,
        discountType,
        discountValue: effectiveDiscount,
        surchargeType,
        surchargeValue: surchargeNumeric,
        saleDate: saleDateInput ? new Date(saleDateInput).toISOString() : undefined,
      });
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountInput('');
      setSurchargeInput('');
      setCashTendered('');
      setSaleDateInput('');
      setConfirmedOrder(order);
    } finally {
      setIsSavingSale(false);
    }
  };

  const todayLocal = toInputDate(new Date());
  const todaySales = useMemo(() => {
    return orders.filter((o) => toInputDate(new Date(o.date)) === todayLocal);
  }, [orders, todayLocal]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Punto de Venta (POS)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Carga de ventas presenciales en mostrador (sin impresión de tickets)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setPriceTier('Minorista')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                priceTier === 'Minorista'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Minorista
            </button>
            <button
              type="button"
              onClick={() => setPriceTier('Mayorista')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                priceTier === 'Mayorista'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5" />
              Mayorista
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Products Grid + Cart Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Product Picker */}
        <div className="xl:col-span-8 space-y-4">
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                id="pos-search"
                type="text"
                aria-label="Buscar producto por nombre, marca o código"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar por nombre, marca o código (Enter para agregar coincidencia exacta)..."
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 shadow-xs"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 dark:bg-sky-500 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Todas
              </button>
              {sortedCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-slate-900 dark:bg-sky-500 text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <CategoryVectorIcon icon={cat.icon} className="w-3.5 h-3.5" />
                  <span>{cat.name}</span>
                  {cat.favorite && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[620px] overflow-y-auto pr-1">
            {filteredProducts.map((p) => {
              const cat = categoryMap.get(p.categoryId);
              const outOfStock = p.stock <= 0;
              const lowStock = p.stock > 0 && p.stock <= p.minStock;
              const activePrice =
                priceTier === 'Mayorista' && p.wholesalePrice > 0 ? p.wholesalePrice : p.retailPrice;

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(p)}
                  className={`text-left bg-white dark:bg-slate-900 rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                    outOfStock
                      ? 'opacity-55 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-500 hover:shadow-md cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center mb-3 text-4xl">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="h-full w-full object-contain rounded-xl p-1"
                        />
                      ) : (
                        <CategoryVectorIcon
                          icon={cat?.icon}
                          className="w-9 h-9 text-sky-500 dark:text-sky-400"
                        />
                      )}
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {p.brand} · {p.code}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 line-clamp-2 min-h-[2rem]">
                      {p.name}
                    </div>
                  </div>

                  <div className="flex items-end justify-between mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="tabular-nums">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatARS(activePrice)}
                      </div>
                      {p.wholesalePrice > 0 && (
                        <div className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                          May: {formatARS(p.wholesalePrice)}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums ${
                        outOfStock
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                          : lowStock
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      Stock: {p.stock}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="col-span-full py-12 text-center text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                {products.length === 0
                  ? 'Todavía no hay productos cargados. Agregalos desde Inventario.'
                  : 'No se encontraron productos con ese filtro.'}
              </div>
            )}
          </div>
        </div>

        {/* Right: Resumen de Venta */}
        <div className="xl:col-span-4 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 sticky top-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
              <ShoppingBag className="w-4 h-4 text-sky-500" />
              Resumen de Venta
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                  priceTier === 'Mayorista'
                    ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                    : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                }`}
              >
                {priceTier}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {totalItemsCount} ítems
              </span>
            </div>
          </div>

          {/* Cart Items */}
          <div className="max-h-56 overflow-y-auto space-y-2.5">
            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Hacé clic en los productos de la izquierda o presioná Enter en el buscador para agregarlos.
              </div>
            ) : (
              cart.map(({ product, quantity }) => {
                const unitPrice =
                  priceTier === 'Mayorista' && product.wholesalePrice > 0
                    ? product.wholesalePrice
                    : product.retailPrice;
                return (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {product.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-mono text-sky-600 dark:text-sky-400 mr-1.5">
                          {product.code}
                        </span>
                        · {formatARS(unitPrice)} c/u · Sub: {formatARS(unitPrice * quantity)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Restar una unidad de ${product.name}`}
                        onClick={() => updateCartQty(product.id, -1)}
                        className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Sumar una unidad de ${product.name}`}
                        onClick={() => updateCartQty(product.id, 1)}
                        className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Quitar ${product.name} del carrito`}
                        onClick={() => removeFromCart(product.id)}
                        className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center ml-0.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Cliente */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cliente (Opcional)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="pos-customer-name"
                aria-label="Nombre del cliente"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nombre (Opcional)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                id="pos-customer-phone"
                aria-label="Teléfono del cliente"
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Teléfono (Opcional)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Fecha de Venta (opcional para cargar ventas anteriores) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pos-sale-date"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1"
              >
                <Calendar className="w-3 h-3" />
                Fecha de Venta (Opcional)
              </label>
              {saleDateInput && (
                <button
                  type="button"
                  onClick={() => setSaleDateInput('')}
                  className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  Usar ahora
                </button>
              )}
            </div>
            <input
              id="pos-sale-date"
              type="datetime-local"
              value={saleDateInput}
              onChange={(e) => setSaleDateInput(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {saleDateInput
                ? 'Se registrará con la fecha y hora elegida.'
                : 'Vacío = fecha y hora actual.'}
            </p>
          </div>

          {/* Método de Pago */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Método de Pago
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'Efectivo', Icon: Banknote },
                  { id: 'Transf.', Icon: Landmark },
                  { id: 'Tarjeta', Icon: CreditCard },
                  { id: 'MP', Icon: Smartphone },
                ] as const
              ).map(({ id, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                    paymentMethod === id
                      ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{id}</span>
                </button>
              ))}
            </div>

            {paymentMethod === 'Efectivo' && total > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <label htmlFor="pos-cash-tendered" className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
                  Paga con $:
                </label>
                <input
                  id="pos-cash-tendered"
                  type="number"
                  min="0"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={String(total)}
                  className="w-28 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-right tabular-nums text-slate-900 dark:text-white"
                />
                {cashNumeric > 0 && (
                  <span
                    className={`text-xs font-bold tabular-nums shrink-0 ${
                      changeAmount >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    Vuelto: {formatARS(changeAmount)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Descuento Manual */}
          <div className="space-y-2">
            <label
              htmlFor="pos-discount-input"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1"
            >
              <Tag className="w-3 h-3" />
              Descuento Manual (Opcional)
            </label>
            <div className="flex items-center gap-2">
              <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDiscountType('fixed')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    discountType === 'fixed'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  $ Fijo
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('percent')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    discountType === 'percent'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  % Porc.
                </button>
              </div>
              <input
                id="pos-discount-input"
                type="number"
                min="0"
                max={discountType === 'percent' ? 100 : undefined}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountType === 'fixed' ? '$ 0' : '0 %'}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>

          {/* Incremento / Recargo Manual */}
          <div className="space-y-2">
            <label
              htmlFor="pos-surcharge-input"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-emerald-500" />
              Incremento / Recargo Manual (Opcional)
            </label>
            <div className="flex items-center gap-2">
              <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSurchargeType('fixed')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    surchargeType === 'fixed'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  $ Fijo
                </button>
                <button
                  type="button"
                  onClick={() => setSurchargeType('percent')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    surchargeType === 'percent'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  % Porc.
                </button>
              </div>
              <input
                id="pos-surcharge-input"
                type="number"
                min="0"
                value={surchargeInput}
                onChange={(e) => setSurchargeInput(e.target.value)}
                placeholder={surchargeType === 'fixed' ? '$ 0' : '0 %'}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>

          {/* Totals & Confirm */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 tabular-nums">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Subtotal:</span>
              <span>{formatARS(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-rose-500">
                <span>Descuento:</span>
                <span>-{formatARS(discountAmount)}</span>
              </div>
            )}
            {surchargeAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                <span>Incremento:</span>
                <span>+{formatARS(surchargeAmount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-base font-extrabold text-slate-900 dark:text-white">
              <span>TOTAL VENTA:</span>
              <span className="text-xl">{formatARS(total)}</span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || isSavingSale}
              onClick={() => void handleConfirmSale()}
              className="w-full mt-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-600/20 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSavingSale ? 'Guardando venta...' : 'Confirmar y Cobrar'}
            </button>
          </div>
        </div>
      </div>

      {/* Mis Ventas del Día */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Mis Ventas del Día ({todaySales.length})
        </h2>
        {todaySales.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Todavía no se registraron ventas hoy.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="py-2 pr-4 font-semibold">Pedido</th>
                  <th className="py-2 pr-4 font-semibold">Hora</th>
                  <th className="py-2 pr-4 font-semibold">Cliente</th>
                  <th className="py-2 pr-4 font-semibold">Pago</th>
                  <th className="py-2 pr-4 font-semibold">Ítems</th>
                  <th className="py-2 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {todaySales.map((o) => (
                  <tr key={o.id} className="text-slate-700 dark:text-slate-300">
                    <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-white">{o.id}</td>
                    <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDateTime(o.date)}
                    </td>
                    <td className="py-2.5 pr-4">{o.customerName}</td>
                    <td className="py-2.5 pr-4">{o.paymentMethod}</td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {o.items.reduce((s, i) => s + i.quantity, 0)} un.
                    </td>
                    <td className="py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatARS(o.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Venta Confirmada Correctamente */}
      <Modal
        open={Boolean(confirmedOrder)}
        onClose={() => setConfirmedOrder(null)}
        titleId="pos-confirmed-title"
      >
        {confirmedOrder && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3
                    id="pos-confirmed-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    ¡Venta confirmada correctamente!
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pedido <strong>{confirmedOrder.id}</strong> · {confirmedOrder.paymentMethod} ·{' '}
                    {confirmedOrder.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar confirmación"
                onClick={() => setConfirmedOrder(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <th className="py-2 px-3 font-semibold">Producto</th>
                    <th className="py-2 px-3 font-semibold text-center">Cant.</th>
                    <th className="py-2 px-3 font-semibold text-right">Precio</th>
                    <th className="py-2 px-3 font-semibold text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {confirmedOrder.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                        <div>{item.productName}</div>
                        <div className="font-mono text-[10px] text-sky-600 dark:text-sky-400">
                          {item.productCode}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center text-slate-600 dark:text-slate-300 tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {formatARS(item.unitPrice)}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatARS(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
              {confirmedOrder.subtotal !== confirmedOrder.total && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Subtotal:</span>
                  <span>{formatARS(confirmedOrder.subtotal)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-base font-extrabold text-slate-900 dark:text-white">
                <span>TOTAL COBRADO:</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {formatARS(confirmedOrder.total)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmedOrder(null)}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
            >
              Listo / Nueva Venta
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
