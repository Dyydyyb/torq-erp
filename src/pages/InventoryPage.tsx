import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  SlidersHorizontal,
  AlertTriangle,
  Pencil,
  Trash2,
  PackagePlus,
  X,
  Star,
  FileSpreadsheet,
  Upload,
  ShoppingCart,
  Download,
  ImageOff,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useErp, type ExcelImportResult, type ExcelProductRow } from '../store/useErpStore';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { getProductCategoryIds, type Product } from '../types/erp';
import { formatARS, toInputDate } from '../utils/format';
import { normalizeImageUrl } from '../utils/media';

type PriceView = 'both' | 'retail' | 'wholesale';

interface PurchaseOrderItem {
  key: string;
  productId?: string;
  code: string;
  name: string;
  categoryName: string;
  currentStock: number | null;
  quantityToBuy: number;
  unitCost: number;
  isCustom: boolean;
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function parseNumberCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const raw = String(val ?? '').trim().replace(/[$\s]/g, '');
  if (!raw) return 0;
  // Handle Argentine format like 28.450 or 28.450,50 vs 28450.50
  const hasComma = raw.includes(',');
  const hasDot = raw.includes('.');
  let cleaned = raw;
  if (hasComma && hasDot) {
    cleaned = raw.replace(/\./g, '').replace(',', '.');
  } else if (hasComma) {
    cleaned = raw.replace(',', '.');
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(raw)) {
    cleaned = raw.replace(/\./g, '');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseExcelProductRows(buffer: ArrayBuffer): ExcelProductRow[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  let headerRowIdx = -1;
  const colMap: Record<string, number> = {};

  for (let r = 0; r < Math.min(10, matrix.length); r++) {
    const row = matrix[r] ?? [];
    const candidateMap: Record<string, number> = {};
    row.forEach((cell, idx) => {
      const h = normalizeHeader(cell);
      if (!h) return;
      if (['producto', 'productos', 'nombre', 'articulo', 'item'].includes(h)) {
        candidateMap.name = idx;
      } else if (['codigo', 'cod', 'sku'].includes(h)) {
        candidateMap.code = idx;
      } else if (['stock', 'cantidad', 'cant', 'existencia'].includes(h)) {
        candidateMap.stock = idx;
      } else if (['categoria', 'categorias', 'rubro', 'familia'].includes(h)) {
        candidateMap.categoryName = idx;
      } else if (['precio compra', 'costo', 'compra', 'p. compra', 'precio costo'].includes(h)) {
        candidateMap.costPrice = idx;
      } else if (['precio venta', 'venta', 'minorista', 'precio minorista', 'p. venta'].includes(h)) {
        candidateMap.retailPrice = idx;
      } else if (['precio mayorista', 'mayorista', 'p. mayorista'].includes(h)) {
        candidateMap.wholesalePrice = idx;
      } else if (['marca'].includes(h)) {
        candidateMap.brand = idx;
      } else if (['imagen', 'foto', 'url', 'image'].includes(h)) {
        candidateMap.imageUrl = idx;
      } else if (['descripcion', 'detalle'].includes(h)) {
        candidateMap.description = idx;
      }
    });

    if (candidateMap.name !== undefined && candidateMap.code !== undefined) {
      headerRowIdx = r;
      Object.assign(colMap, candidateMap);
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'No se encontraron las columnas requeridas ("producto" y "codigo") en las primeras filas del Excel.'
    );
  }

  const parsed: ExcelProductRow[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const name = String(row[colMap.name] ?? '').trim();
    const code = String(row[colMap.code] ?? '').trim();
    if (!name && !code) continue;
    if (!name || !code) continue;

    const imageRaw = colMap.imageUrl !== undefined ? String(row[colMap.imageUrl] ?? '').trim() : '';

    parsed.push({
      code,
      name,
      brand: colMap.brand !== undefined ? String(row[colMap.brand] ?? '').trim() || 'S/M' : 'S/M',
      categoryName:
        colMap.categoryName !== undefined
          ? String(row[colMap.categoryName] ?? '').trim().toUpperCase()
          : '',
      stock: colMap.stock !== undefined ? Math.max(0, Math.round(parseNumberCell(row[colMap.stock]))) : 0,
      costPrice: colMap.costPrice !== undefined ? Math.max(0, parseNumberCell(row[colMap.costPrice])) : 0,
      retailPrice:
        colMap.retailPrice !== undefined ? Math.max(0, parseNumberCell(row[colMap.retailPrice])) : 0,
      wholesalePrice:
        colMap.wholesalePrice !== undefined
          ? Math.max(0, parseNumberCell(row[colMap.wholesalePrice]))
          : 0,
      imageUrl: imageRaw ? normalizeImageUrl(imageRaw) : undefined,
      description:
        colMap.description !== undefined
          ? String(row[colMap.description] ?? '').trim() || undefined
          : undefined,
    });
  }

  return parsed;
}

export const InventoryPage: React.FC = () => {
  const {
    products,
    categories,
    addProduct,
    importProductsFromExcel,
    updateProduct,
    deleteProduct,
    restockProduct,
    bulkAdjustPrices,
  } = useErp();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [priceView, setPriceView] = useState<PriceView>('both');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyWithoutImage, setOnlyWithoutImage] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  // Modals
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [restockingProduct, setRestockingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Excel Import State
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelRows, setExcelRows] = useState<ExcelProductRow[]>([]);
  const [excelParseError, setExcelParseError] = useState<string | null>(null);
  const [excelUpdateExisting, setExcelUpdateExisting] = useState(false);
  const [excelImporting, setExcelImporting] = useState(false);
  const [excelResult, setExcelResult] = useState<ExcelImportResult | null>(null);

  // Purchase Order List State
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseOrderItem[]>([]);
  const [purchaseAddSearch, setPurchaseAddSearch] = useState('');
  const [customOrderName, setCustomOrderName] = useState('');
  const [customOrderCode, setCustomOrderCode] = useState('');
  const [customOrderCat, setCustomOrderCat] = useState('');
  const [customOrderQty, setCustomOrderQty] = useState('1');
  const [customOrderCost, setCustomOrderCost] = useState('');

  // Product Form State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formCatIds, setFormCatIds] = useState<string[]>(categories[0] ? [categories[0].id] : []);
  const [formCost, setFormCost] = useState('');
  const [formRetail, setFormRetail] = useState('');
  const [formWholesale, setFormWholesale] = useState('');
  const [formStock, setFormStock] = useState('0');
  const [formMinStock, setFormMinStock] = useState('5');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formImages, setFormImages] = useState<string[]>([]);
  const [formDescription, setFormDescription] = useState('');
  const [autoMarginEnabled, setAutoMarginEnabled] = useState(false);
  const [marginPercent, setMarginPercent] = useState('60');
  const [lastEditedPrice, setLastEditedPrice] = useState<'cost' | 'retail'>('cost');
  const [formError, setFormError] = useState<string | null>(null);

  // Restock Form
  const [restockDelta, setRestockDelta] = useState('10');
  const [restockNote, setRestockNote] = useState('Reposición de stock');

  // Bulk Price Form
  const [bulkScope, setBulkScope] = useState<'all' | 'category' | 'specific'>('all');
  const [bulkCategory, setBulkCategory] = useState(categories[0]?.id ?? '');
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);
  const [bulkProductSearch, setBulkProductSearch] = useState('');
  const [bulkMode, setBulkMode] = useState<'percent' | 'amount'>('percent');
  const [bulkValue, setBulkValue] = useState('10');
  const [bulkTarget, setBulkTarget] = useState<'retail' | 'wholesale' | 'both' | 'cost'>('both');

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const uncategorizedCount = useMemo(
    () =>
      products.filter(
        (p) => getProductCategoryIds(p).filter((id) => categoryMap.has(id)).length === 0
      ).length,
    [products, categoryMap]
  );

  const withoutImageCount = useMemo(
    () => products.filter((p) => !(p.imageUrl || p.images?.[0])).length,
    [products]
  );

  const brands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.brand));
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (catFilter === 'uncategorized') {
          if (getProductCategoryIds(p).some((id) => categoryMap.has(id))) return false;
        } else if (catFilter !== 'all' && !getProductCategoryIds(p).includes(catFilter)) {
          return false;
        }
        if (brandFilter !== 'all' && p.brand !== brandFilter) return false;
        if (onlyLowStock && p.stock > p.minStock) return false;
        if (onlyWithoutImage && (p.imageUrl || p.images?.[0])) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const outA = a.stock <= 0 ? 1 : 0;
        const outB = b.stock <= 0 ? 1 : 0;
        return outA - outB;
      });
  }, [products, search, catFilter, brandFilter, onlyLowStock, onlyWithoutImage, categoryMap]);

  // Live preview for Bulk Price Adjustment
  const bulkAffectedProducts = useMemo(() => {
    if (bulkScope === 'all') return products;
    if (bulkScope === 'category') {
      return products.filter((p) => getProductCategoryIds(p).includes(bulkCategory));
    }
    const set = new Set(bulkSelectedIds);
    return products.filter((p) => set.has(p.id));
  }, [products, bulkScope, bulkCategory, bulkSelectedIds]);

  const previewAdjusted = (current: number) => {
    const val = Number(bulkValue) || 0;
    if (bulkMode === 'percent') return Math.max(0, Math.round(current * (1 + val / 100)));
    return Math.max(0, Math.round(current + val));
  };

  const openCreateModal = () => {
    setFormError(null);
    setFormCode(`TRQ-${Math.floor(1000 + Math.random() * 9000)}`);
    setFormName('');
    setFormBrand('');
    setFormCatIds(categories[0] ? [categories[0].id] : []);
    setFormCost('');
    setFormRetail('');
    setFormWholesale('');
    setFormStock('0');
    setFormMinStock('5');
    setFormImageUrl('');
    setFormImages([]);
    setFormDescription('');
    setCreatingProduct(true);
  };

  const openEditModal = (p: Product) => {
    setFormError(null);
    setFormCode(p.code);
    setFormName(p.name);
    setFormBrand(p.brand);
    setFormCatIds(getProductCategoryIds(p));
    setFormCost(String(p.costPrice));
    setFormRetail(String(p.retailPrice));
    setFormWholesale(String(p.wholesalePrice));
    setFormStock(String(p.stock));
    setFormMinStock(String(p.minStock));
    const initialImgs =
      p.images && p.images.length > 0 ? p.images : p.imageUrl ? [p.imageUrl] : [];
    setFormImages(initialImgs);
    setFormImageUrl('');
    setFormDescription(p.description ?? '');
    setEditingProduct(p);
  };

  const handleAddImageToGallery = () => {
    const normalized = normalizeImageUrl(formImageUrl);
    if (!normalized) return;
    setFormImages((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    setFormImageUrl('');
  };

  const handleSetPrimaryImage = (url: string) => {
    setFormImages((prev) => [url, ...prev.filter((u) => u !== url)]);
  };

  const handleRemoveImage = (url: string) => {
    setFormImages((prev) => prev.filter((u) => u !== url));
  };

  const handleCostInputChange = (val: string) => {
    setFormCost(val);
    setLastEditedPrice('cost');
    if (autoMarginEnabled) {
      const costNum = Number(val);
      const pctNum = Number(marginPercent) || 0;
      if (val !== '' && !Number.isNaN(costNum) && costNum >= 0) {
        setFormRetail(String(Math.round(costNum * (1 + pctNum / 100))));
      }
    }
  };

  const handleRetailInputChange = (val: string) => {
    setFormRetail(val);
    setLastEditedPrice('retail');
    if (autoMarginEnabled) {
      const retailNum = Number(val);
      const pctNum = Number(marginPercent) || 0;
      if (val !== '' && !Number.isNaN(retailNum) && retailNum >= 0 && 1 + pctNum / 100 > 0) {
        setFormCost(String(Math.round(retailNum / (1 + pctNum / 100))));
      }
    }
  };

  const handleMarginPercentChange = (pctStr: string) => {
    setMarginPercent(pctStr);
    if (!autoMarginEnabled) return;
    const pctNum = Number(pctStr) || 0;
    if (lastEditedPrice === 'retail' && formRetail !== '') {
      const retailNum = Number(formRetail);
      if (!Number.isNaN(retailNum) && 1 + pctNum / 100 > 0) {
        setFormCost(String(Math.round(retailNum / (1 + pctNum / 100))));
      }
    } else if (formCost !== '') {
      const costNum = Number(formCost);
      if (!Number.isNaN(costNum)) {
        setFormRetail(String(Math.round(costNum * (1 + pctNum / 100))));
      }
    }
  };

  const handleToggleAutoMargin = (enabled: boolean) => {
    setAutoMarginEnabled(enabled);
    if (!enabled) return;
    const pctNum = Number(marginPercent) || 0;
    if (lastEditedPrice === 'retail' && formRetail !== '' && Number(formRetail) > 0) {
      setFormCost(String(Math.round(Number(formRetail) / (1 + pctNum / 100))));
    } else if (formCost !== '' && Number(formCost) > 0) {
      setFormRetail(String(Math.round(Number(formCost) * (1 + pctNum / 100))));
    }
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = (formCode.trim() || `TRQ-${Date.now().toString().slice(-4)}`).toUpperCase();
    const duplicate = products.find(
      (p) => p.code.toUpperCase() === normalizedCode && p.id !== editingProduct?.id
    );
    if (duplicate) {
      setFormError(`Ya existe un producto con el código "${normalizedCode}" (${duplicate.name}).`);
      return;
    }

    const pendingUrl = normalizeImageUrl(formImageUrl);
    const finalImages = pendingUrl && !formImages.includes(pendingUrl)
      ? [...formImages, pendingUrl]
      : formImages;

    const payload = {
      code: normalizedCode,
      name: formName.trim().toUpperCase(),
      brand: formBrand.trim().toUpperCase() || 'S/M',
      categoryId: formCatIds[0] ?? '',
      categoryIds: formCatIds,
      costPrice: Math.max(0, Number(formCost) || 0),
      retailPrice: Math.max(0, Number(formRetail) || 0),
      wholesalePrice: Math.max(0, Number(formWholesale) || 0),
      stock: Math.max(0, Number(formStock) || 0),
      minStock: Math.max(0, Number(formMinStock) || 0),
      imageUrl: finalImages[0],
      images: finalImages,
      description: formDescription.trim() || undefined,
    };
    if (!payload.name) return;

    setFormError(null);
    if (editingProduct) {
      updateProduct(editingProduct.id, payload);
      setEditingProduct(null);
    } else {
      addProduct(payload);
      setCreatingProduct(false);
    }
  };

  const handleRestockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockingProduct) return;
    const delta = Number(restockDelta) || 0;
    if (delta !== 0) {
      restockProduct(restockingProduct.id, delta, restockNote.trim() || 'Reposición manual');
    }
    setRestockingProduct(null);
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(bulkValue);
    if (Number.isNaN(val) || val === 0) return;
    if (bulkAffectedProducts.length === 0) return;

    bulkAdjustPrices({
      scope: bulkScope,
      categoryId: bulkCategory,
      productIds: bulkSelectedIds,
      mode: bulkMode,
      value: val,
      target: bulkTarget,
    });
    setBulkModalOpen(false);
  };

  const toggleBulkProduct = (id: string) => {
    setBulkSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Inventario de Productos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Control de stock, precios, márgenes y reposición masiva
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPurchaseModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Pedido Compra{purchaseItems.length > 0 ? ` (${purchaseItems.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              setExcelModalOpen(true);
              setExcelParseError(null);
              setExcelResult(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Importar Excel
          </button>
          <button
            type="button"
            disabled={products.length === 0}
            onClick={() => {
              if (!bulkCategory && categories[0]) setBulkCategory(categories[0].id);
              setBulkModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Ajuste Masivo de Precios
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo Producto
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Buscar producto por código, nombre o marca"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, nombre o marca..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>

        <select
          aria-label="Filtrar por categoría"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas las Categorías</option>
          <option value="uncategorized">Sin categoría ({uncategorizedCount})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por marca"
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Todas las Marcas</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
          {(
            [
              { k: 'both', label: 'Ambos Precios' },
              { k: 'retail', label: 'Minorista' },
              { k: 'wholesale', label: 'Mayorista' },
            ] as const
          ).map(({ k, label }) => (
            <button
              key={k}
              type="button"
              onClick={() => setPriceView(k)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                priceView === k
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOnlyLowStock(!onlyLowStock)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
            onlyLowStock
              ? 'bg-amber-500 text-white border-amber-500'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          Stock Bajo
        </button>

        <button
          type="button"
          onClick={() => setCatFilter(catFilter === 'uncategorized' ? 'all' : 'uncategorized')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
            catFilter === 'uncategorized'
              ? 'bg-rose-500 text-white border-rose-500'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          Sin Categoría ({uncategorizedCount})
        </button>

        <button
          type="button"
          onClick={() => setOnlyWithoutImage(!onlyWithoutImage)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
            onlyWithoutImage
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <ImageOff className="w-3.5 h-3.5" />
          Sin Imagen ({withoutImageCount})
        </button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-slate-800">
                <th className="py-3.5 pl-4 pr-2 w-8">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos los productos visibles para pedido"
                    checked={
                      filteredProducts.length > 0 &&
                      filteredProducts.every((p) =>
                        purchaseItems.some((item) => item.productId === p.id)
                      )
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPurchaseItems((prev) => {
                          const existingIds = new Set(prev.map((i) => i.productId).filter(Boolean));
                          const toAdd: PurchaseOrderItem[] = filteredProducts
                            .filter((p) => !existingIds.has(p.id))
                            .map((p) => ({
                              key: `inv-${p.id}`,
                              productId: p.id,
                              code: p.code,
                              name: p.name,
                              categoryName: categoryMap.get(p.categoryId) ?? '-',
                              currentStock: p.stock,
                              quantityToBuy: Math.max(1, p.minStock > p.stock ? p.minStock - p.stock : 1),
                              unitCost: p.costPrice,
                              isCustom: false,
                            }));
                          return [...prev, ...toAdd];
                        });
                      } else {
                        const visibleIds = new Set(filteredProducts.map((p) => p.id));
                        setPurchaseItems((prev) =>
                          prev.filter((i) => !i.productId || !visibleIds.has(i.productId))
                        );
                      }
                    }}
                    className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4 font-semibold">Código / Producto</th>
                <th className="py-3.5 px-3 font-semibold">Marca</th>
                <th className="py-3.5 px-3 font-semibold">Categoría</th>
                <th className="py-3.5 px-3 font-semibold text-right">P. Compra</th>
                {(priceView === 'both' || priceView === 'retail') && (
                  <th className="py-3.5 px-3 font-semibold text-right text-sky-600 dark:text-sky-400">
                    P. Minorista
                  </th>
                )}
                {(priceView === 'both' || priceView === 'wholesale') && (
                  <th className="py-3.5 px-3 font-semibold text-right text-purple-600 dark:text-purple-400">
                    P. Mayorista
                  </th>
                )}
                <th className="py-3.5 px-3 font-semibold text-right">Ganancia / Margen</th>
                <th className="py-3.5 px-3 font-semibold text-center">Stock Actual</th>
                <th className="py-3.5 px-3 font-semibold text-center">Mínimo</th>
                <th className="py-3.5 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.map((p) => {
                const profit = p.retailPrice - p.costPrice;
                const margin = p.costPrice > 0 ? (profit / p.costPrice) * 100 : 0;
                const isZero = p.stock <= 0;
                const isLow = p.stock > 0 && p.stock <= p.minStock;

                return (
                  <tr
                    key={p.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                      isZero ? 'bg-rose-50/30 dark:bg-rose-500/5' : ''
                    }`}
                  >
                    <td className="py-3.5 pl-4 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${p.name} para pedido`}
                        checked={purchaseItems.some((item) => item.productId === p.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setPurchaseItems((prev) => [
                              ...prev,
                              {
                                key: `inv-${p.id}`,
                                productId: p.id,
                                code: p.code,
                                name: p.name,
                                categoryName: categoryMap.get(p.categoryId) ?? '-',
                                currentStock: p.stock,
                                quantityToBuy: Math.max(
                                  1,
                                  p.minStock > p.stock ? p.minStock - p.stock : 1
                                ),
                                unitCost: p.costPrice,
                                isCustom: false,
                              },
                            ]);
                          } else {
                            setPurchaseItems((prev) =>
                              prev.filter((item) => item.productId !== p.id)
                            );
                          }
                        }}
                        className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      {(() => {
                        const rawThumb = p.imageUrl || p.images?.[0];
                        const thumbUrl = rawThumb ? normalizeImageUrl(rawThumb) : '';
                        const hasValidThumb = Boolean(thumbUrl) && !failedImageIds[p.id];
                        const extraCount = Math.max(0, (p.images?.length ?? 0) - 1);
                        return (
                          <div className="flex items-center gap-3">
                            <div className="relative shrink-0">
                              {hasValidThumb ? (
                                <img
                                  src={thumbUrl}
                                  alt={p.name}
                                  loading="lazy"
                                  onError={() =>
                                    setFailedImageIds((prev) => ({ ...prev, [p.id]: true }))
                                  }
                                  className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white"
                                />
                              ) : (
                                <div
                                  title="Sin imagen"
                                  className="w-10 h-10 rounded-xl border border-dashed border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-500/10 flex items-center justify-center text-rose-400"
                                >
                                  <ImageOff className="w-4 h-4" />
                                </div>
                              )}
                              {hasValidThumb && extraCount > 0 && (
                                <span className="absolute -bottom-1 -right-1 px-1 rounded-md bg-slate-900/85 text-white text-[9px] font-bold leading-4">
                                  +{extraCount}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                                {p.code}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-3 font-medium text-slate-600 dark:text-slate-300">
                      {p.brand}
                    </td>
                    <td className="py-3.5 px-3">
                      {(() => {
                        const assignedIds = getProductCategoryIds(p).filter((cid) =>
                          categoryMap.has(cid)
                        );
                        const availableCats = categories.filter((c) => !assignedIds.includes(c.id));
                        return (
                          <div className="flex flex-col gap-1.5 min-w-[140px] max-w-[200px]">
                            {assignedIds.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {assignedIds.map((cid) => (
                                  <span
                                    key={cid}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    <span>{categoryMap.get(cid)}</span>
                                    <button
                                      type="button"
                                      aria-label={`Quitar categoría ${categoryMap.get(cid)} de ${p.name}`}
                                      onClick={() => {
                                        const next = assignedIds.filter((id) => id !== cid);
                                        updateProduct(p.id, {
                                          categoryId: next[0] ?? '',
                                          categoryIds: next,
                                        });
                                      }}
                                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                            {availableCats.length > 0 && (
                              <select
                                aria-label={`Agregar categoría a ${p.name}`}
                                value=""
                                onChange={(e) => {
                                  const picked = e.target.value;
                                  if (!picked) return;
                                  const next = [...assignedIds, picked];
                                  updateProduct(p.id, {
                                    categoryId: next[0] ?? '',
                                    categoryIds: next,
                                  });
                                }}
                                className={`px-2 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                  assignedIds.length > 0
                                    ? 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                    : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 font-semibold'
                                }`}
                              >
                                <option value="">
                                  {assignedIds.length > 0 ? '+ Agregar categoría' : 'Sin categoría'}
                                </option>
                                {availableCats.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {formatARS(p.costPrice)}
                    </td>
                    {(priceView === 'both' || priceView === 'retail') && (
                      <td className="py-3.5 px-3 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatARS(p.retailPrice)}
                      </td>
                    )}
                    {(priceView === 'both' || priceView === 'wholesale') && (
                      <td className="py-3.5 px-3 text-right font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap tabular-nums">
                        {p.wholesalePrice > 0 ? (
                          formatARS(p.wholesalePrice)
                        ) : (
                          <span className="text-slate-400 italic font-normal">Sin definir</span>
                        )}
                      </td>
                    )}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                      <div
                        className={`font-bold ${
                          profit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {profit >= 0 ? '+' : ''}
                        {formatARS(profit)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({margin.toFixed(1)}%)
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center whitespace-nowrap tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold ${
                          isZero
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400'
                            : isLow
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                              : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {p.stock} un.
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {p.minStock} un.
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRestockDelta('10');
                            setRestockNote('Reposición de stock');
                            setRestockingProduct(p);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-500/25 font-bold cursor-pointer"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          +Stock
                        </button>
                        <button
                          type="button"
                          aria-label={`Editar ${p.name}`}
                          onClick={() => openEditModal(p)}
                          title="Editar producto"
                          className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar ${p.name}`}
                          onClick={() => setDeletingProduct(p)}
                          title="Eliminar producto"
                          className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    {products.length === 0
                      ? 'Inventario vacío. Hacé clic en "+ Nuevo Producto" para cargar tu catálogo.'
                      : 'No se encontraron productos con los filtros actuales.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nuevo / Editar Producto */}
      <Modal
        open={creatingProduct || Boolean(editingProduct)}
        onClose={() => {
          setCreatingProduct(false);
          setEditingProduct(null);
        }}
        titleId="inv-product-modal-title"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 id="inv-product-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              {editingProduct ? 'Editar Producto' : 'Nuevo Producto'}
            </h3>
            <button
              type="button"
              aria-label="Cerrar modal"
              onClick={() => {
                setCreatingProduct(false);
                setEditingProduct(null);
              }}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {formError && (
              <div className="sm:col-span-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold">
                {formError}
              </div>
            )}
            <div>
              <label htmlFor="prod-code" className="font-semibold text-slate-600 dark:text-slate-300">
                Código / SKU
              </label>
              <input
                id="prod-code"
                type="text"
                required
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="prod-brand" className="font-semibold text-slate-600 dark:text-slate-300">
                Marca
              </label>
              <input
                id="prod-brand"
                type="text"
                value={formBrand}
                onChange={(e) => setFormBrand(e.target.value)}
                placeholder="Ej: TORQ, TIME, S/M"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="font-semibold text-slate-600 dark:text-slate-300">
                Nombre del Producto
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Categorías ({formCatIds.length} seleccionada{formCatIds.length === 1 ? '' : 's'})
                </span>
                {formCatIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormCatIds([])}
                    className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
              {categories.length === 0 ? (
                <div className="text-xs text-slate-400 py-2">Sin categorías creadas</div>
              ) : (
                <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {categories.map((c) => {
                    const selected = formCatIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setFormCatIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                          selected
                            ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                      >
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="sm:col-span-2 rounded-2xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/30 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoMarginEnabled}
                    onChange={(e) => handleToggleAutoMargin(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600 cursor-pointer"
                  />
                  <span>Cálculo automático Compra ↔ Venta (%)</span>
                </label>
                {autoMarginEnabled && (
                  <div className="flex items-center gap-1.5">
                    {[30, 50, 60, 80, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleMarginPercentChange(String(pct))}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                          Number(marginPercent) === pct
                            ? 'bg-sky-600 text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        +{pct}%
                      </button>
                    ))}
                    <div className="flex items-center gap-1 ml-1">
                      <input
                        type="number"
                        min="0"
                        value={marginPercent}
                        onChange={(e) => handleMarginPercentChange(e.target.value)}
                        aria-label="Porcentaje de margen"
                        className="w-14 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-bold tabular-nums"
                      />
                      <span className="font-bold text-slate-500">%</span>
                    </div>
                  </div>
                )}
              </div>
              {autoMarginEnabled && (
                <p className="text-[11px] text-sky-800 dark:text-sky-200">
                  Cargá el <strong>Precio Compra</strong> para calcular el Precio Minorista (+{marginPercent || 0}%), o cargá el <strong>Precio Minorista</strong> para calcular el Precio de Compra original.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="prod-cost" className="font-semibold text-slate-600 dark:text-slate-300">
                Precio Compra ($)
              </label>
              <input
                id="prod-cost"
                type="number"
                min="0"
                required
                value={formCost}
                onChange={(e) => handleCostInputChange(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="prod-retail" className="font-semibold text-slate-600 dark:text-slate-300">
                Precio Minorista ($)
              </label>
              <input
                id="prod-retail"
                type="number"
                min="0"
                required
                value={formRetail}
                onChange={(e) => handleRetailInputChange(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="prod-wholesale" className="font-semibold text-slate-600 dark:text-slate-300">
                Precio Mayorista ($)
              </label>
              <input
                id="prod-wholesale"
                type="number"
                min="0"
                value={formWholesale}
                onChange={(e) => setFormWholesale(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="prod-stock" className="font-semibold text-slate-600 dark:text-slate-300">
                  Stock
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  required
                  value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prod-minstock" className="font-semibold text-slate-600 dark:text-slate-300">
                  Mínimo
                </label>
                <input
                  id="prod-minstock"
                  type="number"
                  min="0"
                  required
                  value={formMinStock}
                  onChange={(e) => setFormMinStock(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
            <div className="sm:col-span-2 space-y-2">
              <label htmlFor="prod-image" className="font-semibold text-slate-600 dark:text-slate-300">
                Imágenes del Producto (Google Drive o link directo · la 1ra es la principal)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="prod-image"
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageToGallery();
                    }
                  }}
                  placeholder="https://drive.google.com/file/d/... o https://..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddImageToGallery}
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer shrink-0"
                >
                  + Agregar
                </button>
              </div>
              {formImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                  {formImages.map((url, idx) => (
                    <div
                      key={url}
                      className={`relative rounded-xl overflow-hidden border-2 bg-slate-100 dark:bg-slate-800 ${
                        idx === 0
                          ? 'border-amber-400 ring-2 ring-amber-400/30'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <img src={url} alt={`Img ${idx + 1}`} className="w-full h-16 object-cover" />
                      <div className="flex items-center justify-between px-1.5 py-1 bg-white/90 dark:bg-slate-900/90 text-[10px]">
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(url)}
                          title="Marcar como principal"
                          className={`inline-flex items-center gap-0.5 font-bold cursor-pointer ${
                            idx === 0 ? 'text-amber-500' : 'text-slate-500 hover:text-amber-500'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${idx === 0 ? 'fill-amber-400' : ''}`} />
                          {idx === 0 ? 'Principal' : 'Usar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(url)}
                          title="Quitar imagen"
                          className="text-rose-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prod-desc" className="font-semibold text-slate-600 dark:text-slate-300">
                Descripción (visible en el catálogo web)
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Características, medidas, compatibilidad o detalles del producto..."
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCreatingProduct(false);
                setEditingProduct(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
            >
              Guardar Producto
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Reposición Rápida (+Stock) */}
      <Modal
        open={Boolean(restockingProduct)}
        onClose={() => setRestockingProduct(null)}
        titleId="inv-restock-title"
        maxWidthClass="max-w-sm"
      >
        {restockingProduct && (
          <form onSubmit={handleRestockSubmit} className="space-y-4">
            <h3 id="inv-restock-title" className="text-base font-bold text-slate-900 dark:text-white">
              Reposición de Stock
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {restockingProduct.name} (Stock actual: <strong>{restockingProduct.stock} un.</strong>)
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="restock-delta" className="font-semibold text-slate-600 dark:text-slate-300">
                  Cantidad a sumar (o restar con negativo)
                </label>
                <input
                  id="restock-delta"
                  type="number"
                  required
                  value={restockDelta}
                  onChange={(e) => setRestockDelta(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="restock-note" className="font-semibold text-slate-600 dark:text-slate-300">
                  Motivo / Referencia
                </label>
                <input
                  id="restock-note"
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRestockingProduct(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Ajuste Masivo de Precios con Vista Previa */}
      <Modal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        titleId="inv-bulk-title"
      >
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 id="inv-bulk-title" className="text-base font-bold text-slate-900 dark:text-white">
              Ajuste Masivo de Precios
            </h3>
            <button
              type="button"
              aria-label="Cerrar ajuste masivo"
              onClick={() => setBulkModalOpen(false)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Alcance del ajuste
              </span>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'category', label: 'Por Categoría' },
                    { id: 'specific', label: 'Específicos' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBulkScope(opt.id)}
                    className={`py-2 px-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      bulkScope === opt.id
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {bulkScope === 'category' && (
              <div>
                <label htmlFor="bulk-cat" className="font-semibold text-slate-600 dark:text-slate-300">
                  Categoría
                </label>
                <select
                  id="bulk-cat"
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {bulkScope === 'specific' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="bulk-search" className="font-semibold text-slate-600 dark:text-slate-300">
                    Elegir productos ({bulkSelectedIds.length} seleccionados)
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkSelectedIds(products.map((p) => p.id))}
                      className="text-sky-600 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkSelectedIds([])}
                      className="text-slate-500 font-semibold hover:underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>
                <input
                  id="bulk-search"
                  type="text"
                  value={bulkProductSearch}
                  onChange={(e) => setBulkProductSearch(e.target.value)}
                  placeholder="Filtrar producto por nombre o código..."
                  className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {products
                    .filter((p) => {
                      const q = bulkProductSearch.trim().toLowerCase();
                      if (!q) return true;
                      return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);
                    })
                    .map((p) => {
                      const checked = bulkSelectedIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBulkProduct(p.id)}
                              className="accent-sky-600 rounded cursor-pointer"
                            />
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {p.name}
                            </span>
                          </div>
                          <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                            {formatARS(p.retailPrice)}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="bulk-target" className="font-semibold text-slate-600 dark:text-slate-300">
                Aplicar a
              </label>
              <select
                id="bulk-target"
                value={bulkTarget}
                onChange={(e) => setBulkTarget(e.target.value as typeof bulkTarget)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                <option value="both">Minorista y Mayorista</option>
                <option value="retail">Solo Minorista</option>
                <option value="wholesale">Solo Mayorista</option>
                <option value="cost">Solo Precio Compra</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Tipo de ajuste
                </span>
                <div className="mt-1 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setBulkMode('percent')}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                      bulkMode === 'percent'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    % Porc.
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkMode('amount')}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                      bulkMode === 'amount'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    $ Monto
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="bulk-value" className="font-semibold text-slate-600 dark:text-slate-300">
                  {bulkMode === 'percent' ? 'Porcentaje (+ o -)' : 'Monto ARS (+ o -)'}
                </label>
                <input
                  id="bulk-value"
                  type="number"
                  required
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  placeholder={bulkMode === 'percent' ? 'Ej: 10 o -5' : 'Ej: 1500 o -500'}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            {/* Vista Previa de Impacto */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200">
                <span>Vista previa del impacto</span>
                <span className="text-sky-600 dark:text-sky-400 tabular-nums">
                  {bulkAffectedProducts.length}{' '}
                  {bulkAffectedProducts.length === 1 ? 'producto afectado' : 'productos afectados'}
                </span>
              </div>
              {bulkAffectedProducts.slice(0, 3).map((p) => {
                const base =
                  bulkTarget === 'cost'
                    ? p.costPrice
                    : bulkTarget === 'wholesale'
                      ? p.wholesalePrice
                      : p.retailPrice;
                const next = previewAdjusted(base);
                return (
                  <div key={p.id} className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="truncate text-slate-600 dark:text-slate-300 pr-2">{p.name}</span>
                    <span className="shrink-0 font-semibold">
                      <span className="text-slate-400 line-through mr-1.5">{formatARS(base)}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">{formatARS(next)}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBulkModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={bulkAffectedProducts.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white cursor-pointer disabled:cursor-not-allowed"
            >
              Confirmar y Aplicar ({bulkAffectedProducts.length})
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmación de eliminación */}
      <ConfirmModal
        open={Boolean(deletingProduct)}
        title={`¿Eliminar ${deletingProduct?.name ?? ''}?`}
        description="Esta acción quitará el producto del inventario. El historial de movimientos previos se conservará."
        confirmLabel="Sí, eliminar"
        onCancel={() => setDeletingProduct(null)}
        onConfirm={() => {
          if (deletingProduct) deleteProduct(deletingProduct.id);
          setDeletingProduct(null);
        }}
      />

      {/* Modal Importar desde Excel */}
      <Modal
        open={excelModalOpen}
        onClose={() => {
          if (!excelImporting) setExcelModalOpen(false);
        }}
        titleId="excel-import-title"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="excel-import-title"
                className="text-lg font-bold text-slate-900 dark:text-white"
              >
                Importar Productos desde Excel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Columnas soportadas: producto, codigo, stock, categoria, precio compra, precio venta (y opcionales: precio mayorista, marca, imagen)
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              disabled={excelImporting}
              onClick={() => setExcelModalOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-indigo-400 transition-colors cursor-pointer">
            <Upload className="w-6 h-6 text-indigo-500" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {excelFileName ? `Archivo cargado: ${excelFileName}` : 'Seleccionar archivo .xlsx, .xls o .csv'}
            </span>
            <span className="text-[11px] text-slate-400">
              Si una categoría no existe en el ERP, se creará automáticamente
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setExcelFileName(file.name);
                setExcelParseError(null);
                setExcelResult(null);
                try {
                  const buf = await file.arrayBuffer();
                  const rows = parseExcelProductRows(buf);
                  if (rows.length === 0) {
                    setExcelRows([]);
                    setExcelParseError('No se encontraron filas de productos válidas en el archivo.');
                  } else {
                    setExcelRows(rows);
                  }
                } catch (err) {
                  setExcelRows([]);
                  setExcelParseError(
                    err instanceof Error ? err.message : 'No se pudo leer el archivo Excel.'
                  );
                }
              }}
            />
          </label>

          {excelParseError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {excelParseError}
            </div>
          )}

          {excelResult && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Importación completada: {excelResult.created} producto(s) creado(s), {excelResult.updated} actualizado(s), {excelResult.skipped} omitido(s), {excelResult.createdCategories} categoría(s) nueva(s).
            </div>
          )}

          {excelRows.length > 0 && (() => {
            const existingCodesSet = new Set(products.map((p) => p.code.trim().toLowerCase()));
            const existingCatNames = new Set(categories.map((c) => c.name.trim().toUpperCase()));
            const newCats = Array.from(
              new Set(
                excelRows
                  .map((r) => (r.categoryName ?? '').trim().toUpperCase())
                  .filter((c) => c && !existingCatNames.has(c))
              )
            );
            const existingCount = excelRows.filter((r) =>
              existingCodesSet.has(r.code.trim().toLowerCase())
            ).length;
            const newCount = excelRows.length - existingCount;

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                      {excelRows.length} filas leídas
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300">
                      {newCount} nuevos
                    </span>
                    {existingCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300">
                        {existingCount} código(s) ya existente(s)
                      </span>
                    )}
                    {newCats.length > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 font-semibold text-indigo-700 dark:text-indigo-300">
                        {newCats.length} categoría(s) nueva(s): {newCats.join(', ')}
                      </span>
                    )}
                  </div>

                  {existingCount > 0 && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={excelUpdateExisting}
                        onChange={(e) => setExcelUpdateExisting(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Actualizar productos existentes por código
                    </label>
                  )}
                </div>

                <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Código</th>
                        <th className="py-2 px-3">Producto</th>
                        <th className="py-2 px-3">Categoría</th>
                        <th className="py-2 px-3 text-right">Stock</th>
                        <th className="py-2 px-3 text-right">P. Compra</th>
                        <th className="py-2 px-3 text-right">P. Venta</th>
                        <th className="py-2 px-3">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {excelRows.map((r, i) => {
                        const isExisting = existingCodesSet.has(r.code.trim().toLowerCase());
                        return (
                          <tr key={`${r.code}-${i}`} className="text-slate-700 dark:text-slate-300">
                            <td className="py-1.5 px-3 font-mono font-semibold">{r.code}</td>
                            <td className="py-1.5 px-3 font-medium text-slate-900 dark:text-white">
                              {r.name}
                            </td>
                            <td className="py-1.5 px-3">{r.categoryName || '-'}</td>
                            <td className="py-1.5 px-3 text-right tabular-nums">{r.stock}</td>
                            <td className="py-1.5 px-3 text-right tabular-nums">
                              {formatARS(r.costPrice)}
                            </td>
                            <td className="py-1.5 px-3 text-right tabular-nums font-semibold">
                              {formatARS(r.retailPrice)}
                            </td>
                            <td className="py-1.5 px-3">
                              {isExisting ? (
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                  {excelUpdateExisting ? 'Actualizar' : 'Omitir'}
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Nuevo
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={excelImporting}
              onClick={() => setExcelModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={excelRows.length === 0 || excelImporting}
              onClick={async () => {
                if (excelRows.length === 0 || excelImporting) return;
                setExcelImporting(true);
                try {
                  const res = await importProductsFromExcel(excelRows, {
                    updateExisting: excelUpdateExisting,
                  });
                  setExcelResult(res);
                } finally {
                  setExcelImporting(false);
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white cursor-pointer disabled:cursor-not-allowed"
            >
              {excelImporting ? 'Importando...' : `Importar (${excelRows.length})`}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Pedido de Compra (Excel) */}
      <Modal
        open={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        titleId="purchase-order-modal-title"
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="purchase-order-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-white"
              >
                Armar Pedido de Compra (Excel)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Seleccioná productos del inventario, agregá productos particulares y descargá la lista en Excel
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setPurchaseModalOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Acciones rápidas: stock bajo + buscador de inventario */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Buscar producto del inventario para agregar al pedido"
                value={purchaseAddSearch}
                onChange={(e) => setPurchaseAddSearch(e.target.value)}
                placeholder="Buscar producto del inventario para agregar..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              {purchaseAddSearch.trim() && (
                <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {products
                    .filter((p) => {
                      const q = purchaseAddSearch.trim().toLowerCase();
                      return (
                        p.name.toLowerCase().includes(q) ||
                        p.code.toLowerCase().includes(q) ||
                        p.brand.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 12)
                    .map((p) => {
                      const already = purchaseItems.some((i) => i.productId === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            if (!already) {
                              setPurchaseItems((prev) => [
                                ...prev,
                                {
                                  key: `inv-${p.id}`,
                                  productId: p.id,
                                  code: p.code,
                                  name: p.name,
                                  categoryName: categoryMap.get(p.categoryId) ?? '-',
                                  currentStock: p.stock,
                                  quantityToBuy: Math.max(
                                    1,
                                    p.minStock > p.stock ? p.minStock - p.stock : 1
                                  ),
                                  unitCost: p.costPrice,
                                  isCustom: false,
                                },
                              ]);
                            }
                            setPurchaseAddSearch('');
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                            <span className="font-mono text-sky-600 dark:text-sky-400 mr-1.5">
                              {p.code}
                            </span>
                            {p.name}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {already ? 'Ya agregado' : `Stock: ${p.stock}`}
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPurchaseItems((prev) => {
                  const existingIds = new Set(prev.map((i) => i.productId).filter(Boolean));
                  const lowItems: PurchaseOrderItem[] = products
                    .filter((p) => p.stock <= p.minStock && !existingIds.has(p.id))
                    .map((p) => ({
                      key: `inv-${p.id}`,
                      productId: p.id,
                      code: p.code,
                      name: p.name,
                      categoryName: categoryMap.get(p.categoryId) ?? '-',
                      currentStock: p.stock,
                      quantityToBuy: Math.max(1, p.minStock * 2 - p.stock),
                      unitCost: p.costPrice,
                      isCustom: false,
                    }));
                  return [...prev, ...lowItems];
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-500/25 cursor-pointer shrink-0"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Agregar Stock Bajo
            </button>
          </div>

          {/* Agregar producto particular */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanName = customOrderName.trim();
              if (!cleanName) return;
              const qty = Math.max(1, Math.round(Number(customOrderQty) || 1));
              const cost = Math.max(0, Number(customOrderCost) || 0);
              setPurchaseItems((prev) => [
                ...prev,
                {
                  key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  code: customOrderCode.trim() || '-',
                  name: cleanName,
                  categoryName: customOrderCat.trim().toUpperCase() || 'PARTICULAR',
                  currentStock: null,
                  quantityToBuy: qty,
                  unitCost: cost,
                  isCustom: true,
                },
              ]);
              setCustomOrderName('');
              setCustomOrderCode('');
              setCustomOrderCat('');
              setCustomOrderQty('1');
              setCustomOrderCost('');
            }}
            className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Agregar Producto Particular (manual)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={customOrderName}
                onChange={(e) => setCustomOrderName(e.target.value)}
                placeholder="Nombre del producto *"
                className="sm:col-span-4 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={customOrderCode}
                onChange={(e) => setCustomOrderCode(e.target.value)}
                placeholder="Código (opc.)"
                className="sm:col-span-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={customOrderCat}
                onChange={(e) => setCustomOrderCat(e.target.value)}
                placeholder="Categoría (opc.)"
                className="sm:col-span-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min="1"
                required
                value={customOrderQty}
                onChange={(e) => setCustomOrderQty(e.target.value)}
                placeholder="Cant."
                className="sm:col-span-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
              />
              <input
                type="number"
                min="0"
                value={customOrderCost}
                onChange={(e) => setCustomOrderCost(e.target.value)}
                placeholder="Costo $"
                className="sm:col-span-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
              />
              <button
                type="submit"
                className="sm:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {/* Tabla de lista de compra */}
          {purchaseItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              Todavía no hay productos en el pedido. Seleccionalos desde la tabla de inventario, usá el buscador o agregá uno particular arriba.
            </div>
          ) : (
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Código</th>
                    <th className="py-2 px-3">Producto</th>
                    <th className="py-2 px-3">Categoría</th>
                    <th className="py-2 px-3 text-center">Stock</th>
                    <th className="py-2 px-3 text-center">Cantidad</th>
                    <th className="py-2 px-3 text-right">Costo Unit.</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                    <th className="py-2 px-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {purchaseItems.map((item) => (
                    <tr key={item.key} className="text-slate-700 dark:text-slate-300">
                      <td className="py-2 px-3 font-mono font-semibold">{item.code}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{item.name}</div>
                        {item.isCustom && (
                          <span className="text-[10px] font-semibold text-indigo-500">
                            Particular
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3">{item.categoryName}</td>
                      <td className="py-2 px-3 text-center tabular-nums">
                        {item.currentStock === null ? '-' : item.currentStock}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="number"
                          min="1"
                          aria-label={`Cantidad a comprar de ${item.name}`}
                          value={item.quantityToBuy}
                          onChange={(e) => {
                            const val = Math.max(1, Math.round(Number(e.target.value) || 1));
                            setPurchaseItems((prev) =>
                              prev.map((x) =>
                                x.key === item.key ? { ...x, quantityToBuy: val } : x
                              )
                            );
                          }}
                          className="w-16 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-bold tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Costo unitario de ${item.name}`}
                          value={item.unitCost}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setPurchaseItems((prev) =>
                              prev.map((x) => (x.key === item.key ? { ...x, unitCost: val } : x))
                            );
                          }}
                          className="w-24 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums">
                        {formatARS(item.quantityToBuy * item.unitCost)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <button
                          type="button"
                          aria-label={`Quitar ${item.name}`}
                          onClick={() =>
                            setPurchaseItems((prev) => prev.filter((x) => x.key !== item.key))
                          }
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Totales y descarga */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="font-bold">{purchaseItems.length}</span> producto(s) ·{' '}
              <span className="font-bold">
                {purchaseItems.reduce((s, i) => s + i.quantityToBuy, 0)}
              </span>{' '}
              unidades · Costo estimado:{' '}
              <span className="font-extrabold text-slate-900 dark:text-white">
                {formatARS(purchaseItems.reduce((s, i) => s + i.quantityToBuy * i.unitCost, 0))}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {purchaseItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPurchaseItems([])}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                >
                  Vaciar lista
                </button>
              )}
              <button
                type="button"
                onClick={() => setPurchaseModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={purchaseItems.length === 0}
                onClick={() => {
                  if (purchaseItems.length === 0) return;
                  const rowsForExcel = purchaseItems.map((item) => ({
                    Código: item.code,
                    Producto: item.name,
                    Categoría: item.categoryName,
                    'Stock Actual': item.currentStock === null ? '-' : item.currentStock,
                    'Cantidad a Comprar': item.quantityToBuy,
                    'Precio Compra Unit.': item.unitCost,
                    'Subtotal Estimado': item.quantityToBuy * item.unitCost,
                    Origen: item.isCustom ? 'Particular' : 'Inventario',
                  }));
                  const ws = XLSX.utils.json_to_sheet(rowsForExcel);
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, ws, 'Pedido Compra');
                  XLSX.writeFile(wb, `pedido-compra-torq-${toInputDate(new Date())}.xlsx`);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                Descargar Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
