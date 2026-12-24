import React, { useMemo, useState } from 'react';
import { Plus, Star, Pencil, Trash2, X } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { getProductCategoryIds } from '../types/erp';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import type { Category } from '../types/erp';
import { CategoryVectorIcon, VECTOR_CATEGORY_ICONS } from '../utils/categoryIcons';

export const CategoriesPage: React.FC = () => {
  const {
    categories,
    products,
    addCategory,
    updateCategory,
    deleteCategory,
    toggleFavoriteCategory,
  } = useErp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('vec:package');

  const productCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      getProductCategoryIds(p).forEach((cid) => {
        map.set(cid, (map.get(cid) ?? 0) + 1);
      });
    });
    return map;
  }, [products]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setIcon('vec:package');
    setModalOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setName(c.name);
    setIcon(c.icon);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateCategory(editing.id, name, icon);
    } else {
      addCategory(name, icon);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Categorías
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Gestioná las categorías del inventario y punto de venta de TORQ
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nueva Categoría
        </button>
      </div>

      <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        <Star className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          Marcá categorías con estrella para fijarlas primero en los filtros rápidos del Punto de Venta.
        </span>
      </div>

      {categories.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
          No hay categorías cargadas. Creá tu primera categoría con el botón "+ Nueva Categoría".
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c) => {
            const count = productCountByCat.get(c.id) ?? 0;
            return (
              <div
                key={c.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <CategoryVectorIcon icon={c.icon} className="w-6 h-6" />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={c.favorite ? `Quitar ${c.name} de favoritas` : `Destacar ${c.name}`}
                      onClick={() => toggleFavoriteCategory(c.id)}
                      title="Destacar categoría"
                      className={`p-2 rounded-xl transition-colors cursor-pointer ${
                        c.favorite
                          ? 'text-amber-400 bg-amber-50 dark:bg-amber-500/10'
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${c.favorite ? 'fill-amber-400' : ''}`} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Editar categoría ${c.name}`}
                      onClick={() => openEdit(c)}
                      title="Editar categoría"
                      className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar categoría ${c.name}`}
                      onClick={() => setDeletingCat(c)}
                      title="Eliminar categoría"
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{c.name}</h3>
                  <div className="flex items-center justify-between mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{c.slug}</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                      {count} {count === 1 ? 'producto' : 'productos'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Nueva / Editar Categoría */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        titleId="cat-modal-title"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 id="cat-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              {editing ? 'Editar Categoría' : 'Nueva Categoría'}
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
            <div>
              <label htmlFor="cat-name" className="font-semibold text-slate-600 dark:text-slate-300">
                Nombre
              </label>
              <input
                id="cat-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: PARLANTES, AUDIO..."
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Logo Vectorizado (visible en el slider de la web)
              </span>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {VECTOR_CATEGORY_ICONS.map((preset) => {
                  const { Icon } = preset;
                  const active = icon === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      title={preset.label}
                      aria-label={`Elegir logo ${preset.label}`}
                      onClick={() => setIcon(preset.key)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-[9px] font-bold truncate max-w-full">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingCat)}
        title={`¿Eliminar la categoría ${deletingCat?.name ?? ''}?`}
        description="Los productos asociados quedarán sin categoría asignada."
        confirmLabel="Sí, eliminar"
        onCancel={() => setDeletingCat(null)}
        onConfirm={() => {
          if (deletingCat) deleteCategory(deletingCat.id);
          setDeletingCat(null);
        }}
      />
    </div>
  );
};
