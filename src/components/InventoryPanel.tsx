import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Edit3, Minus, Plus, Search, Trash2, X } from 'lucide-react';
import type { ProductItem } from '../types';
import { formatCurrency, makeClientId } from '../lib/utils';

interface InventoryPanelProps {
  inventory: ProductItem[];
  onChangeInventory: (items: ProductItem[]) => void;
}

interface DraftProduct {
  sku: string;
  name: string;
  category: string;
  cost: string;
  price: string;
  stock: string;
  minStock: string;
  supplier: string;
}

const EMPTY_DRAFT: DraftProduct = {
  sku: '',
  name: '',
  category: 'Periféricos',
  cost: '',
  price: '',
  stock: '0',
  minStock: '5',
  supplier: '',
};

export function InventoryPanel({ inventory, onChangeInventory }: InventoryPanelProps) {
  const [query, setQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDraft, setNewDraft] = useState<DraftProduct>(EMPTY_DRAFT);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    cost: string;
    price: string;
    stock: string;
    minStock: string;
  } | null>(null);

  const metrics = useMemo(() => {
    let units = 0;
    let retailValue = 0;
    let lowCount = 0;
    for (const p of inventory) {
      units += p.stock;
      retailValue += p.stock * p.price;
      if (p.stock <= p.minStock) lowCount += 1;
    }
    return { skus: inventory.length, units, retailValue, lowCount };
  }, [inventory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inventory.filter((p) => {
      if (lowStockOnly && p.stock > p.minStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q)
      );
    });
  }, [inventory, query, lowStockOnly]);

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newDraft.name.trim();
    if (!name) return;
    const sku =
      newDraft.sku.trim().toUpperCase() ||
      `PRD-${String(inventory.length + 101).padStart(3, '0')}`;
    const item: ProductItem = {
      id: makeClientId('prd'),
      sku,
      name,
      category: newDraft.category.trim() || 'General',
      cost: Math.max(0, Number(newDraft.cost) || 0),
      price: Math.max(0, Number(newDraft.price) || 0),
      stock: Math.max(0, Math.round(Number(newDraft.stock) || 0)),
      minStock: Math.max(0, Math.round(Number(newDraft.minStock) || 5)),
      supplier: newDraft.supplier.trim() || 'Proveedor directo',
      updatedAt: new Date().toISOString(),
    };
    onChangeInventory([item, ...inventory]);
    setNewDraft(EMPTY_DRAFT);
    setShowAddForm(false);
  };

  const adjustStock = (id: string, delta: number) => {
    onChangeInventory(
      inventory.map((p) =>
        p.id === id
          ? { ...p, stock: Math.max(0, p.stock + delta), updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const startEdit = (product: ProductItem) => {
    setEditingId(product.id);
    setEditDraft({
      name: product.name,
      cost: String(product.cost),
      price: String(product.price),
      stock: String(product.stock),
      minStock: String(product.minStock),
    });
  };

  const saveEdit = (id: string) => {
    if (!editDraft) return;
    onChangeInventory(
      inventory.map((p) =>
        p.id === id
          ? {
              ...p,
              name: editDraft.name.trim() || p.name,
              cost: Math.max(0, Number(editDraft.cost) || 0),
              price: Math.max(0, Number(editDraft.price) || 0),
              stock: Math.max(0, Math.round(Number(editDraft.stock) || 0)),
              minStock: Math.max(0, Math.round(Number(editDraft.minStock) || 0)),
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
    setEditingId(null);
    setEditDraft(null);
  };

  const deleteProduct = (id: string) => {
    onChangeInventory(inventory.filter((p) => p.id !== id));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid grid-cols-4 gap-2 border-b border-white/[0.07] bg-[#0B121D] px-4 py-3">
        <div>
          <p className="text-[11px] text-[#657994]">SKUs</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
            {metrics.skus}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#657994]">Unidades</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
            {metrics.units}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#657994]">Valor venta</p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
            {formatCurrency(metrics.retailValue)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#657994]">Stock bajo</p>
          <p
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              metrics.lowCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {metrics.lowCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5">
        <div className="relative min-w-[140px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#657994]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar SKU o producto..."
            className="w-full rounded-lg border border-white/[0.10] bg-[#162135] py-1.5 pl-8 pr-3 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setLowStockOnly((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            lowStockOnly
              ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
              : 'border-white/[0.10] text-[#94A6BF] hover:text-[#F1F5F9]'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Bajo
        </button>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuevo
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddProduct}
          className="grid grid-cols-2 gap-2 border-b border-white/[0.07] bg-[#0B121D] px-4 py-3"
        >
          <input
            type="text"
            value={newDraft.sku}
            onChange={(e) => setNewDraft({ ...newDraft, sku: e.target.value })}
            placeholder="SKU (auto)"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <input
            type="text"
            required
            value={newDraft.name}
            onChange={(e) => setNewDraft({ ...newDraft, name: e.target.value })}
            placeholder="Nombre del producto"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <input
            type="text"
            value={newDraft.category}
            onChange={(e) => setNewDraft({ ...newDraft, category: e.target.value })}
            placeholder="Categoría"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            value={newDraft.stock}
            onChange={(e) => setNewDraft({ ...newDraft, stock: e.target.value })}
            placeholder="Stock"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={newDraft.cost}
            onChange={(e) => setNewDraft({ ...newDraft, cost: e.target.value })}
            placeholder="Costo USD"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={newDraft.price}
            onChange={(e) => setNewDraft({ ...newDraft, price: e.target.value })}
            placeholder="Precio USD"
            className="rounded-lg border border-white/[0.10] bg-[#162135] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] placeholder-[#657994] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <div className="col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-[#94A6BF] hover:text-white"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#3B82F6] px-3 py-1 text-xs font-semibold text-[#F8FAFC] hover:bg-[#3B82F6]"
            >
              Guardar producto
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-auto">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#657994]">
            No se encontraron productos con ese filtro.
          </div>
        ) : (
          <table className="w-full min-w-[440px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#0B121D] text-[11px] font-medium text-[#788BA6]">
              <tr className="border-b border-white/[0.07]">
                <th className="px-4 py-2.5">Producto</th>
                <th className="px-2 py-2.5 text-right">Precio</th>
                <th className="px-2 py-2.5 text-right">Margen</th>
                <th className="px-2 py-2.5 text-center">Stock</th>
                <th className="px-3 py-2.5 text-right">Acc.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((item) => {
                const isEditing = editingId === item.id && editDraft !== null;
                const isLow = item.stock <= item.minStock;
                const margin =
                  item.price > 0 ? ((item.price - item.cost) / item.price) * 100 : 0;

                return (
                  <tr key={item.id} className="group transition-colors hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5">
                      {isEditing ? (
                        <div className="flex flex-col gap-1">
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                            className="w-full rounded border border-[#3B82F6]/50 bg-[#162135] px-2 py-1 text-xs text-white focus:outline-none"
                          />
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="0.01"
                              value={editDraft.cost}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, cost: e.target.value })
                              }
                              placeholder="Costo"
                              className="w-20 rounded border border-white/[0.12] bg-[#162135] px-1.5 py-0.5 font-mono text-[11px] text-white focus:outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#E8EEF7]">{item.name}</p>
                          <p className="mt-0.5 text-[11px] text-[#657994]">
                            <span className="font-mono">{item.sku}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{formatCurrency(item.cost)} costo</span>
                            {isLow && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="font-medium text-amber-400">Stock bajo</span>
                              </>
                            )}
                          </p>
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-2.5 text-right font-mono font-medium text-[#E8EEF7] tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          value={editDraft.price}
                          onChange={(e) => setEditDraft({ ...editDraft, price: e.target.value })}
                          className="w-16 rounded border border-[#3B82F6]/50 bg-[#162135] px-1.5 py-1 text-right text-xs text-white focus:outline-none"
                        />
                      ) : (
                        formatCurrency(item.price)
                      )}
                    </td>

                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                      <span className={margin < 25 ? 'text-amber-400' : 'text-emerald-400'}>
                        {margin.toFixed(1)}%
                      </span>
                    </td>

                    <td className="px-2 py-2.5 text-center">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editDraft.stock}
                          onChange={(e) => setEditDraft({ ...editDraft, stock: e.target.value })}
                          className="w-12 rounded border border-[#3B82F6]/50 bg-[#162135] px-1.5 py-1 text-center font-mono text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => adjustStock(item.id, -1)}
                            aria-label="Restar 1 unidad"
                            className="flex h-5 w-5 items-center justify-center rounded border border-white/[0.10] text-[#8799B3] hover:border-white/[0.22] hover:text-white"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span
                            className={`w-6 text-center font-mono font-semibold tabular-nums ${
                              isLow ? 'text-amber-400' : 'text-[#E8EEF7]'
                            }`}
                          >
                            {item.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustStock(item.id, 1)}
                            aria-label="Sumar 1 unidad"
                            className="flex h-5 w-5 items-center justify-center rounded border border-white/[0.10] text-[#8799B3] hover:border-white/[0.22] hover:text-white"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEdit(item.id)}
                            aria-label="Guardar cambios"
                            className="rounded p-1 text-emerald-400 hover:bg-emerald-500/15"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft(null);
                            }}
                            aria-label="Cancelar"
                            className="rounded p-1 text-[#8799B3] hover:bg-white/[0.08]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label="Editar producto"
                            className="rounded p-1 text-[#657994] transition-colors hover:bg-white/[0.08] hover:text-[#60A5FA]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteProduct(item.id)}
                            aria-label="Eliminar producto"
                            className="rounded p-1 text-[#657994] transition-colors hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
