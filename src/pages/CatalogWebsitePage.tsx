import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  MapPin,
  Sparkles,
  Tag,
  Package,
  X,
  Info,
} from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { getProductCategoryIds, type Product } from '../types/erp';
import { formatARS } from '../utils/format';
import { normalizeImageUrl } from '../utils/media';
import { CategoryVectorIcon } from '../utils/categoryIcons';

const HERO_SLIDES = [
  {
    id: 'fiestas',
    image: '/hero/holiday-banner.jpg',
    badge: 'Especial Fiestas · Torq Varela',
    title: '¡Se vienen las Fiestas!',
    subtitle:
      'Descubrí regalos tecnológicos, audio inalámbrico, smartwatches y accesorios pensados para sorprender.',
  },
  {
    id: 'precios',
    image: '/hero/best-prices-banner.jpg',
    badge: 'Catálogo Oficial · Florencio Varela',
    title: 'Los Mejores Precios en Tecnología',
    subtitle:
      'Cargadores rápidos, parlantes, gaming, iluminación LED y mucho más en un solo lugar.',
  },
];

const MAPS_URL =
  'https://www.google.com/maps/@-34.7903857,-58.280377,23a,75y,351.68h,69.11t/data=!3m7!1e1!3m5!1syxz8_paa76N9TUwz0qnfeg!2e0!6shttps:%2F%2Fstreetviewpixels-pa.clients6.google.com%2Fv1%2Fthumbnail%3Fcb_client%3Dmaps_sv.tactile%26w%3D900%26h%3D600%26pitch%3D20.887726667158574%26panoid%3Dyxz8_paa76N9TUwz0qnfeg%26yaw%3D351.68412271607195!7i16384!8i8192?entry=ttu';

const SantaHatLogo: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const imgCls = size === 'sm' ? 'w-10 h-10' : 'w-11 h-11';
  const hatCls = size === 'sm' ? 'w-7 h-7 -top-3.5 -right-2' : 'w-8 h-8 -top-4 -right-2';
  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <img
        src="/torq-logo.jpg"
        alt="Torq Varela Logo"
        className={`${imgCls} rounded-full object-cover ring-2 ring-sky-400/70 shadow-md shadow-sky-500/20`}
      />
      {/* Gorro navideño SVG */}
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className={`absolute ${hatCls} pointer-events-none drop-shadow-md rotate-12`}
      >
        <path
          d="M12 40 C14 20, 32 8, 50 18 C44 26, 44 34, 46 40 Z"
          fill="#e11d48"
          stroke="#9f1239"
          strokeWidth="2"
        />
        <rect x="9" y="37" width="40" height="10" rx="5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
        <circle cx="52" cy="19" r="6" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
      </svg>
    </div>
  );
};

export const CatalogWebsitePage: React.FC = () => {
  const { products, categories, isLoading } = useErp();

  const [slideIdx, setSlideIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');
  const [visibleCount, setVisibleCount] = useState(24);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const m = window.location.pathname.match(/^\/producto\/([^/]+)/);
    return m?.[1] ? decodeURIComponent(m[1]) : null;
  });
  const [activeModalImgIdx, setActiveModalImgIdx] = useState(0);
  const catSliderRef = useRef<HTMLDivElement | null>(null);

  const selectedProduct = useMemo(
    () => (selectedProductId ? products.find((p) => p.id === selectedProductId) ?? null : null),
    [products, selectedProductId]
  );

  const openProductPage = (p: Product) => {
    setSelectedProductId(p.id);
    setActiveModalImgIdx(0);
    if (typeof window !== 'undefined') {
      window.history.pushState({ productId: p.id }, '', `/producto/${encodeURIComponent(p.id)}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const closeProductPage = () => {
    setSelectedProductId(null);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onPop = () => {
      const m = window.location.pathname.match(/^\/producto\/([^/]+)/);
      setSelectedProductId(m?.[1] ? decodeURIComponent(m[1]) : null);
      setActiveModalImgIdx(0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    setActiveModalImgIdx(0);
  }, [selectedProductId]);

  const recommendedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    const others = products
      .filter((p) => p.id !== selectedProduct.id)
      .sort((a, b) => (a.stock <= 0 ? 1 : 0) - (b.stock <= 0 ? 1 : 0));
    const selCats = getProductCategoryIds(selectedProduct);
    const sameCat = others.filter((p) =>
      getProductCategoryIds(p).some((cid) => selCats.includes(cid))
    );
    const diffCat = others.filter(
      (p) => !getProductCategoryIds(p).some((cid) => selCats.includes(cid))
    );
    return [...sameCat, ...diffCat].slice(0, 4);
  }, [products, selectedProduct]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(24);
  }, [search, selectedCat, sortBy]);

  // Auto-advance hero slider
  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  const categoryMap = useMemo(() => {
    const map = new Map<string, { name: string; icon: string }>();
    categories.forEach((c) => map.set(c.id, { name: c.name, icon: c.icon }));
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCat !== 'all' && !getProductCategoryIds(p).includes(selectedCat)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      const outA = a.stock <= 0 ? 1 : 0;
      const outB = b.stock <= 0 ? 1 : 0;
      if (outA !== outB) return outA - outB;
      if (sortBy === 'price_asc') return a.retailPrice - b.retailPrice;
      if (sortBy === 'price_desc') return b.retailPrice - a.retailPrice;
      // 'newest'
      const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return db - da;
    });
  }, [products, search, selectedCat, sortBy]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const currentSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* HEADER (ERP Dark Palette #0b1120 + Logo + Gorro Navideño + Buscador) */}
      <header className="sticky top-0 z-30 bg-[#0b1120] text-white border-b border-slate-800/80 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              closeProductPage();
            }}
            className="flex items-center gap-3 pt-1"
          >
            <SantaHatLogo size="md" />
            <div>
              <div className="font-extrabold tracking-tight text-white text-lg leading-none">
                TORQ <span className="text-sky-400">VARELA</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Catálogo Oficial · Fiestas</div>
            </div>
          </a>

          {/* Buscador en Header */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (selectedProductId) closeProductPage();
              }}
              placeholder="Buscar auriculares, cargadores, parlantes..."
              aria-label="Buscar en catálogo"
              className="w-full pl-10 pr-8 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 text-xs text-white placeholder-slate-400 focus:border-sky-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {selectedProduct ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 animate-torq-fade-up">
          {/* Breadcrumb & Volver */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={closeProductPage}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver al catálogo
            </button>
            <div className="text-xs text-slate-400 font-medium truncate">
              Catálogo / {categoryMap.get(selectedProduct.categoryId)?.name ?? 'General'} /{' '}
              <span className="text-slate-700 font-bold">{selectedProduct.name}</span>
            </div>
          </div>

          {/* Ficha Completa del Producto */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Galería de Imágenes */}
            <div className="lg:col-span-6 space-y-3">
              {(() => {
                const rawList =
                  selectedProduct.images && selectedProduct.images.length > 0
                    ? selectedProduct.images
                    : selectedProduct.imageUrl
                      ? [selectedProduct.imageUrl]
                      : [];
                const galleryImages = rawList
                  .map((u) => normalizeImageUrl(u))
                  .filter((u): u is string => Boolean(u));
                const currentImg = galleryImages[activeModalImgIdx] ?? galleryImages[0];

                return (
                  <>
                    <div className="relative aspect-square w-full rounded-3xl bg-slate-50 border border-slate-200/90 flex items-center justify-center overflow-hidden shadow-xs">
                      {currentImg ? (
                        <img
                          src={currentImg}
                          alt={selectedProduct.name}
                          className="w-full h-full object-contain bg-white p-4"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-400 p-8">
                          <Package className="w-16 h-16 text-slate-300 mb-2" />
                          <span className="text-xs font-bold uppercase tracking-wider">
                            {selectedProduct.brand}
                          </span>
                        </div>
                      )}
                      {galleryImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveModalImgIdx(
                                (prev) => (prev - 1 + galleryImages.length) % galleryImages.length
                              )
                            }
                            aria-label="Imagen anterior"
                            className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md cursor-pointer"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveModalImgIdx((prev) => (prev + 1) % galleryImages.length)
                            }
                            aria-label="Imagen siguiente"
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md cursor-pointer"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}
                    </div>

                    {galleryImages.length > 1 && (
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {galleryImages.map((img, i) => (
                          <button
                            key={img + i}
                            type="button"
                            onClick={() => setActiveModalImgIdx(i)}
                            className={`w-16 h-16 rounded-2xl overflow-hidden border-2 shrink-0 cursor-pointer transition ${i === activeModalImgIdx
                              ? 'border-sky-500 ring-2 ring-sky-500/20'
                              : 'border-slate-200 opacity-70 hover:opacity-100'
                              }`}
                          >
                            <img src={img} alt={`Miniatura ${i + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Detalle Técnico & Descripción */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-700 text-xs font-bold">
                  <CategoryVectorIcon
                    icon={categoryMap.get(selectedProduct.categoryId)?.icon}
                    className="w-3.5 h-3.5"
                  />
                  {categoryMap.get(selectedProduct.categoryId)?.name ?? 'General'}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${selectedProduct.stock > 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                    }`}
                >
                  {selectedProduct.stock > 0 ? 'Disponible en local' : 'Sin stock actual'}
                </span>
              </div>

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {selectedProduct.brand} · SKU #{selectedProduct.code}
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mt-1 leading-tight">
                  {selectedProduct.name}
                </h1>
              </div>

              {selectedProduct.retailPrice > 0 ? (
                <div className="text-3xl font-extrabold text-sky-600 tabular-nums">
                  {formatARS(selectedProduct.retailPrice)}
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-100 text-slate-600 text-xs font-bold">
                  <Tag className="w-3.5 h-3.5 text-sky-600" />
                  Consultar precio en local
                </div>
              )}

              <div className="rounded-3xl bg-slate-50 border border-slate-200/80 p-5 space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                  <Info className="w-4 h-4 text-sky-600" />
                  Descripción del Producto
                </div>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {selectedProduct.description?.trim() ||
                    'Producto disponible en el catálogo oficial de Torq Varela. Acercate a nuestro local en Florencio Varela para verlo en persona.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white">
                  <div className="text-slate-400 font-semibold">Marca</div>
                  <div className="font-extrabold text-slate-900 mt-0.5">{selectedProduct.brand}</div>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white">
                  <div className="text-slate-400 font-semibold">Código SKU</div>
                  <div className="font-extrabold text-slate-900 mt-0.5 font-mono">
                    {selectedProduct.code}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Productos Recomendados */}
          {recommendedProducts.length > 0 && (
            <section className="pt-6 border-t border-slate-200 space-y-5">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-sky-600">
                  También te puede interesar
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                  Productos Recomendados
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5">
                {recommendedProducts.map((rec) => {
                  const recImg = normalizeImageUrl(rec.imageUrl);
                  const recCat = categoryMap.get(rec.categoryId);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => openProductPage(rec)}
                      className="group text-left bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                    >
                      <div className="relative aspect-square w-full bg-slate-50 overflow-hidden flex items-center justify-center">
                        {recImg ? (
                          <img
                            src={recImg}
                            alt={rec.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-300 p-4 text-center">
                            <Package className="w-9 h-9 mb-1 text-slate-300 group-hover:text-sky-400 transition-colors" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {rec.brand}
                            </span>
                          </div>
                        )}
                        {recCat && (
                          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-[10px] font-bold text-slate-700 shadow-xs">
                            <CategoryVectorIcon icon={recCat.icon} className="w-3 h-3 text-sky-600" />
                            {recCat.name}
                          </span>
                        )}
                      </div>
                      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {rec.brand} · #{rec.code}
                          </div>
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 line-clamp-2 group-hover:text-sky-600 transition-colors">
                            {rec.name}
                          </h3>
                        </div>
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                          {rec.retailPrice > 0 ? (
                            <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                              {formatARS(rec.retailPrice)}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-sky-600">Ver ficha</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      ) : (
        <>
          {/* FULL-WIDTH HERO SLIDER */}
          <section
            id="top"
            className="relative w-full h-[420px] sm:h-[520px] lg:h-[600px] overflow-hidden bg-[#0b1120]"
          >
            {HERO_SLIDES.map((slide, idx) => (
              <div
                key={slide.id}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${idx === slideIdx ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                  }`}
              >
                <img
                  src={slide.image}
                  alt={slide.title}
                  className={`w-full h-full object-cover transition-transform duration-[6000ms] ease-out ${idx === slideIdx ? 'scale-105' : 'scale-100'
                    }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b1120]/90 via-[#0b1120]/45 to-transparent" />
              </div>
            ))}

            {/* Hero Copy (Positioned higher for immediate visibility) */}
            <div className="relative z-20 max-w-7xl mx-auto h-full px-4 sm:px-6 flex flex-col justify-center pb-8">
              <div key={currentSlide.id} className="max-w-2xl space-y-3 animate-torq-fade-up">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold backdrop-blur-xs">
                  <Sparkles className="w-3.5 h-3.5" />
                  {currentSlide.badge}
                </span>
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight">
                  {currentSlide.title}
                </h1>
                <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                  {currentSlide.subtitle}
                </p>
                <div className="pt-2">
                  <a
                    href="#catalogo"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-bold shadow-lg shadow-sky-500/30 transition-all"
                  >
                    Ver Catálogo Completo
                  </a>
                </div>
              </div>
            </div>

            {/* Slider Controls */}
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              aria-label="Slide anterior"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/65 text-white items-center justify-center backdrop-blur-xs transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
              aria-label="Slide siguiente"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/65 text-white items-center justify-center backdrop-blur-xs transition cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Slider Dots */}
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Ir a slide ${idx + 1}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${idx === slideIdx ? 'w-8 bg-sky-400' : 'w-2 bg-white/50 hover:bg-white/80'
                    }`}
                />
              ))}
            </div>
          </section>

          {/* SLIDER DE CATEGORÍAS CON LOGOS VECTORIZADOS */}
          {categories.length > 0 && (
            <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-10">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-sky-600">
                    Explorar por rubro
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    Categorías Destacadas
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Categorías anteriores"
                    onClick={() => catSliderRef.current?.scrollBy({ left: -280, behavior: 'smooth' })}
                    className="p-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Siguientes categorías"
                    onClick={() => catSliderRef.current?.scrollBy({ left: 280, behavior: 'smooth' })}
                    className="p-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={catSliderRef}
                className="flex gap-3 overflow-x-auto pb-2 scroll-smooth snap-x"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCat('all');
                    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`snap-start shrink-0 w-32 sm:w-36 p-4 rounded-2xl border flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${selectedCat === 'all'
                    ? 'bg-[#0b1120] text-white border-[#0b1120] shadow-md'
                    : 'bg-slate-50 hover:bg-white text-slate-800 border-slate-200 hover:border-sky-300'
                    }`}
                >
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${selectedCat === 'all' ? 'bg-sky-500/20 text-sky-400' : 'bg-white text-sky-600 shadow-xs'
                      }`}
                  >
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-bold truncate max-w-full">Todos</span>
                </button>

                {categories.map((c) => {
                  const active = selectedCat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCat(c.id);
                        document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`snap-start shrink-0 w-32 sm:w-36 p-4 rounded-2xl border flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${active
                        ? 'bg-[#0b1120] text-white border-[#0b1120] shadow-md'
                        : 'bg-slate-50 hover:bg-white text-slate-800 border-slate-200 hover:border-sky-300'
                        }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center ${active ? 'bg-sky-500/20 text-sky-400' : 'bg-white text-sky-600 shadow-xs'
                          }`}
                      >
                        <CategoryVectorIcon icon={c.icon} className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold truncate max-w-full">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* CATALOGO SECTION (Fondo blanco, grillas redondeadas, 2 cols en móvil) */}
          <main id="catalogo" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-sky-600">
                  Catálogo en Vivo
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                  Nuestros Productos
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Tocá cualquier producto para ver su ficha completa y descripción.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Ordenar productos"
                  className="px-3.5 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="newest">Más recientes</option>
                  <option value="price_asc">Precio: Menor a mayor</option>
                  <option value="price_desc">Precio: Mayor a menor</option>
                </select>
                <div className="text-xs font-semibold text-slate-500 tabular-nums">
                  Mostrando {visibleProducts.length} de {filteredProducts.length}
                </div>
              </div>
            </div>

            {/* Filtrador de Categorías */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`px-4 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${selectedCat === 'all'
                  ? 'bg-[#0b1120] text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
              >
                Todos ({products.length})
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCat(c.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${selectedCat === c.id
                    ? 'bg-[#0b1120] text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                >
                  <span>
                    <CategoryVectorIcon icon={c.icon} className="w-3.5 h-3.5" />
                  </span>
                  <span>{c.name}</span>
                </button>
              ))}
            </div>

            {/* Grilla de Productos: 2 columnas en celulares, 3-4 en escritorio */}
            {isLoading && products.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-3xl bg-slate-50 border border-slate-200 p-12 text-center space-y-2">
                <Package className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-bold text-slate-700">No encontramos productos</div>
                <p className="text-xs text-slate-500">
                  Probá limpiar la búsqueda o seleccionar otra categoría.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {visibleProducts.map((p, idx) => {
                    const imgUrl = normalizeImageUrl(p.imageUrl);
                    const prodCats = getProductCategoryIds(p)
                      .map((cid) => categoryMap.get(cid))
                      .filter((c): c is { name: string; icon: string } => Boolean(c));
                    const isOutOfStock = p.stock <= 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openProductPage(p)}
                        style={{ animationDelay: `${Math.min(idx * 35, 350)}ms` }}
                        className={`group text-left bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col animate-torq-fade-up cursor-pointer ${isOutOfStock ? 'opacity-80' : ''}`}
                      >
                        {/* Imagen del Producto */}
                        <div className="relative aspect-square w-full bg-slate-50 overflow-hidden flex items-center justify-center">
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={p.name}
                              loading="lazy"
                              className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${isOutOfStock ? 'grayscale-[45%] opacity-75' : ''}`}
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-300 p-4 text-center">
                              <Package className="w-10 h-10 mb-1.5 text-slate-300 group-hover:text-sky-400 transition-colors" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                {p.brand}
                              </span>
                            </div>
                          )}
                          {prodCats.length > 0 && (
                            <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1 max-w-[75%]">
                              {prodCats.map((cat) => (
                                <span
                                  key={cat.name}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-xs text-[10px] font-bold text-slate-700 shadow-xs"
                                >
                                  <CategoryVectorIcon icon={cat.icon} className="w-3 h-3 text-sky-600" />
                                  {cat.name}
                                </span>
                              ))}
                            </div>
                          )}
                          {isOutOfStock && (
                            <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-rose-600/95 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-sm">
                              Sin stock
                            </span>
                          )}
                        </div>

                        {/* Info */}
                        <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {p.brand} · #{p.code}
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 line-clamp-2 group-hover:text-sky-600 transition-colors">
                              {p.name}
                            </h3>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                            {p.retailPrice > 0 ? (
                              <span className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums">
                                {formatARS(p.retailPrice)}
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-sky-600">
                                Ver ficha
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${!isOutOfStock
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                            >
                              {!isOutOfStock ? 'Disponible' : 'Sin stock'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {visibleCount < filteredProducts.length && (
                  <div className="pt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 24)}
                      className="px-6 py-3 rounded-2xl bg-[#0b1120] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer"
                    >
                      Ver más productos ({Math.min(24, filteredProducts.length - visibleCount)} más · quedan{' '}
                      {filteredProducts.length - visibleCount})
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}

      {/* FOOTER (ERP Dark Palette + Logo con Gorro Navideño + Instagram + Google Maps) */}
      <footer className="bg-[#0b1120] text-slate-300 border-t border-slate-800/80 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-3 pt-1">
              <SantaHatLogo size="md" />
              <div>
                <div className="font-extrabold tracking-tight text-white text-lg leading-none">
                  TORQ <span className="text-sky-400">VARELA</span>
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Tecnología & Accesorios · Florencio Varela
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed max-w-md">
              Catálogo oficial de productos. Visitá nuestro local en Florencio Varela para conocer las novedades de estas Fiestas.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="https://www.instagram.com/torq.ba/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 transition"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-pink-400">
                  <rect x="2" y="2" width="20" height="20" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
                @torq.ba
              </a>
              <a
                href={MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 text-xs font-bold border border-sky-500/30 transition"
              >
                <MapPin className="w-4 h-4 text-sky-400" />
                Abrir ubicación en Google Maps
              </a>
            </div>
          </div>

          {/* Ubicación Google Maps Embed */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl overflow-hidden border border-slate-800 shadow-xl bg-slate-900 h-56 sm:h-64">
              <iframe
                title="Ubicación Torq Varela"
                src="https://maps.google.com/maps?q=-34.7903857,-58.280377&z=17&output=embed"
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800/80 py-4 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} Torq Varela · Catálogo Web
        </div>
      </footer>
    </div>
            );
};
