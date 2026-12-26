export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'web-orders'
  | 'inventory'
  | 'stock-history'
  | 'finance'
  | 'reports'
  | 'categories';

export type PriceTier = 'Minorista' | 'Mayorista';
export type PaymentMethod = 'Efectivo' | 'Transf.' | 'Tarjeta' | 'MP';
export type OrderStatus = 'Entregado' | 'Pendiente' | 'Cancelado';
export type StockMovementType = 'ENTRADA' | 'SALIDA' | 'AJUSTE';
export type FinanceType = 'INGRESO' | 'EGRESO';

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  favorite?: boolean;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  brand: string;
  categoryId: string;
  categoryIds?: string[];
  costPrice: number;
  retailPrice: number;
  wholesalePrice: number;
  stock: number;
  minStock: number;
  imageUrl?: string;
  images?: string[];
  description?: string;
  createdAt?: string;
}

export function getProductCategoryIds(
  p: Pick<Product, 'categoryId' | 'categoryIds'>
): string[] {
  const raw = Array.isArray(p.categoryIds) ? p.categoryIds : [];
  const merged = p.categoryId ? [p.categoryId, ...raw] : raw;
  return Array.from(
    new Set(merged.filter((id) => typeof id === 'string' && id.trim().length > 0))
  );
}

export interface OrderItem {
  productId: string;
  productCode: string;
  productName: string;
  brand: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  subtotal: number;
}

export interface Order {
  id: string;
  date: string; // ISO string
  customerName: string;
  customerPhone: string;
  origin: 'POS';
  priceTier: PriceTier;
  paymentMethod: PaymentMethod;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  subtotal: number;
  total: number;
  totalCost: number;
  status: OrderStatus;
  items: OrderItem[];
}

export interface StockMovement {
  id: string;
  date: string; // ISO string
  productId: string;
  productCode: string;
  productName: string;
  type: StockMovementType;
  quantity: number; // positive for ENTRADA, negative for SALIDA
  resultingStock: number;
  reference: string;
}

export interface FinanceTransaction {
  id: string;
  date: string; // ISO string
  type: FinanceType;
  description: string;
  category: string;
  amount: number;
  notes: string;
  orderId?: string;
}

export interface ErpState {
  categories: Category[];
  products: Product[];
  orders: Order[];
  stockHistory: StockMovement[];
  transactions: FinanceTransaction[];
  darkMode: boolean;
}
