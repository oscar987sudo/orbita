import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Download,
  Minus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CurrencyCode, InventoryMovement, ProductItem } from '../types';
import { downloadTextFile, escapeCsvCell, formatCurrency, formatShortDate, makeClientId } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';

interface InventoryWorkspaceProps {
  inventory: ProductItem[];
  movements: InventoryMovement[];
  currency: CurrencyCode;
  readOnly?: boolean;
  onChangeInventory: (items: ProductItem[], nextMovements?: InventoryMovement[]) => void;
}

export function InventoryWorkspace({
  inventory,
  movements,
  currency,
  readOnly = false,
  onChangeInventory,
}: InventoryWorkspaceProps) {
  const [subTab, setSubTab] = useState<'productos' | 'movimientos' | 'rotacion'>('productos');
  const [query, setQuery] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [draft, setDraft] = useState({
    sku: '',
    name: '',
    category: 'General',
    supplier: '',
    location: '',
    cost: '',
    price: '',
    stock: '0',
    minStock: '5',
    barcode: '',
    photoUrl: '',
  });
  const [csvPreview, setCsvPreview] = useState<{
    rows: ProductItem[];
    duplicates: string[];
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProductItem | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanMsg, setScanMsg] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const metrics = useMemo(() => {
    let units = 0;
    let costValue = 0;
    let retailValue = 0;
    let lowCount = 0;
    for (const p of inventory) {
      units += p.stock;
      costValue += p.stock * p.cost;
      retailValue += p.stock * p.price;
      if (p.stock <= p.minStock) lowCount += 1;
    }
    const margin = retailValue > 0 ? ((retailValue - costValue) / retailValue) * 100 : 0;
    return { skus: inventory.length, units, costValue, retailValue, margin, lowCount };
  }, [inventory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inventory.filter((p) => {
      if (lowOnly && p.stock > p.minStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q)
      );
    });
  }, [inventory, query, lowOnly]);

  const slowMovers = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return inventory.filter((p) => {
      const refTime = new Date(p.lastSoldAt || p.updatedAt).getTime();
      return p.stock > 0 && refTime < cutoff;
    });
  }, [inventory]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setFormErr('');
    const sku = (draft.sku.trim() || `PRD-${String(inventory.length + 101).padStart(3, '0')}`).toUpperCase();
    if (inventory.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      setFormErr(`El SKU "${sku}" ya existe. Usa uno único.`);
      return;
    }
    const cost = Math.max(0, Number(draft.cost) || 0);
    const price = Math.max(0, Number(draft.price) || 0);
    const stock = Math.max(0, Math.round(Number(draft.stock) || 0));
    const minStock = Math.max(0, Math.round(Number(draft.minStock) || 5));
    const now = new Date().toISOString();
    const item: ProductItem = {
      id: makeClientId('prd'),
      sku,
      name: draft.name.trim(),
      category: draft.category.trim() || 'General',
      supplier: draft.supplier.trim() || 'Proveedor directo',
      location: draft.location.trim() || undefined,
      cost,
      price,
      stock,
      minStock,
      barcode: draft.barcode.trim() || undefined,
      photoUrl: draft.photoUrl || undefined,
      updatedAt: now,
    };
    const mv: InventoryMovement[] =
      stock > 0
        ? [
            {
              id: makeClientId('mov'),
              productId: item.id,
              sku: item.sku,
              productName: item.name,
              type: 'entrada',
              delta: stock,
              previousStock: 0,
              newStock: stock,
              reason: 'Alta inicial',
              createdAt: now,
            },
            ...movements,
          ]
        : movements;
    onChangeInventory([item, ...inventory], mv);
    setDraft({
      sku: '',
      name: '',
      category: 'General',
      supplier: '',
      location: '',
      cost: '',
      price: '',
      stock: '0',
      minStock: '5',
      barcode: '',
      photoUrl: '',
    });
    setShowAdd(false);
  };

  const adjustStock = (item: ProductItem, delta: number, reason = 'Ajuste manual') => {
    if (readOnly) return;
    const nextStock = Math.max(0, item.stock + delta);
    const realDelta = nextStock - item.stock;
    if (realDelta === 0) return;
    const now = new Date().toISOString();
    const mv: InventoryMovement = {
      id: makeClientId('mov'),
      productId: item.id,
      sku: item.sku,
      productName: item.name,
      type: realDelta > 0 ? 'entrada' : 'salida',
      delta: realDelta,
      previousStock: item.stock,
      newStock: nextStock,
      reason,
      createdAt: now,
    };
    onChangeInventory(
      inventory.map((p) =>
        p.id === item.id
          ? {
              ...p,
              stock: nextStock,
              updatedAt: now,
              lastSoldAt: realDelta < 0 ? now : p.lastSoldAt,
            }
          : p
      ),
      [mv, ...movements].slice(0, 200)
    );
  };

  const exportCsv = () => {
    const header = ['SKU', 'Nombre', 'Categoría', 'Proveedor', 'Ubicación', 'Costo', 'Precio', 'Stock', 'StockMinimo', 'CodigoBarras'];
    const lines = [
      header.join(','),
      ...inventory.map((p) =>
        [
          p.sku,
          p.name,
          p.category,
          p.supplier,
          p.location ?? '',
          p.cost,
          p.price,
          p.stock,
          p.minStock,
          p.barcode ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    downloadTextFile('inventario-orbita.csv', lines.join('\n'), 'text/csv;charset=utf-8');
  };

  const handleCsvUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const rawLines = text.split(/\r?\n/).filter((l) => l.trim());
      if (rawLines.length < 2) return;
      const existingSkus = new Set(inventory.map((p) => p.sku.toLowerCase()));
      const seenNew = new Set<string>();
      const rows: ProductItem[] = [];
      const duplicates: string[] = [];
      for (const line of rawLines.slice(1)) {
        const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (!cols[0] && !cols[1]) continue;
        const sku = (cols[0] || `IMP-${rows.length + 1}`).toUpperCase();
        if (existingSkus.has(sku.toLowerCase()) || seenNew.has(sku.toLowerCase())) {
          duplicates.push(sku);
          continue;
        }
        seenNew.add(sku.toLowerCase());
        rows.push({
          id: makeClientId('prd'),
          sku,
          name: cols[1] || sku,
          category: cols[2] || 'General',
          supplier: cols[3] || 'Importado',
          location: cols[4] || undefined,
          cost: Math.max(0, Number(cols[5]) || 0),
          price: Math.max(0, Number(cols[6]) || 0),
          stock: Math.max(0, Math.round(Number(cols[7]) || 0)),
          minStock: Math.max(0, Math.round(Number(cols[8]) || 5)),
          barcode: cols[9] || undefined,
          updatedAt: new Date().toISOString(),
        });
      }
      setCsvPreview({ rows, duplicates });
    };
    reader.readAsText(file);
  };

  const stopScanner = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScannerOpen(false);
  };

  const startScanner = async () => {
    setScanMsg('');
    setScannerOpen(true);
    try {
      const Detector = (window as unknown as {
        BarcodeDetector?: new () => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
      }).BarcodeDetector;
      if (!navigator.mediaDevices?.getUserMedia) {
        setScanMsg('Tu navegador no permite acceso a cámara. Escribe el código o SKU manualmente.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!Detector) {
        setScanMsg('Cámara activa. Este navegador no incluye lector nativo BarcodeDetector; escribe el código en el buscador.');
        return;
      }
      const detector = new Detector();
      const poll = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            setQuery(codes[0].rawValue);
            setScanMsg(`Código detectado: ${codes[0].rawValue}`);
            stopScanner();
            return;
          }
        } catch {
          // continue polling
        }
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    } catch {
      setScanMsg('No se pudo abrir la cámara. Verifica permisos o busca por SKU manualmente.');
    }
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 overflow-hidden px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">Inventario</h1>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {metrics.skus} SKUs · {metrics.units} uds · Margen ponderado {metrics.margin.toFixed(1)}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg bg-[var(--bg-inset)] p-0.5 text-xs">
            {([
              ['productos', 'Productos'],
              ['movimientos', 'Movimientos'],
              ['rotacion', 'Sin rotación'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`rounded-md px-3 py-1 font-medium whitespace-nowrap ${
                  subTab === id ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          {!readOnly && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvUpload(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Upload className="h-3.5 w-3.5" /> Importar
              </button>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="press-pop inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)]"
              >
                <Plus className="h-3.5 w-3.5" /> Nuevo SKU
              </button>
            </>
          )}
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Valor costo</p>
          <p className="mt-1 truncate font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(metrics.costValue, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Valor venta</p>
          <p className="mt-1 truncate font-mono text-sm font-semibold text-[var(--ok)] tabular-nums">
            {formatCurrency(metrics.retailValue, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Margen ponderado</p>
          <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            {metrics.margin.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">Stock bajo</p>
          <p className={`mt-1 font-mono text-sm font-semibold tabular-nums ${metrics.lowCount > 0 ? 'text-[var(--warn)]' : 'text-[var(--ok)]'}`}>
            {metrics.lowCount} SKU(s)
          </p>
        </div>
      </div>

      {csvPreview && (
        <div className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-[var(--text-primary)]">
              Vista previa CSV: {csvPreview.rows.length} producto(s) nuevos
              {csvPreview.duplicates.length > 0 ? ` · ${csvPreview.duplicates.length} duplicado(s) omitidos` : ''}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCsvPreview(null)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-[var(--text-primary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeInventory([...csvPreview.rows, ...inventory]);
                  setCsvPreview(null);
                }}
                className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-[var(--accent-fg)]"
              >
                Confirmar importación
              </button>
            </div>
          </div>
        </div>
      )}

      {showAdd && !readOnly && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-4"
        >
          <input
            type="text"
            placeholder="SKU (único)"
            value={draft.sku}
            onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            required
            placeholder="Nombre del producto"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="Categoría"
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="Proveedor"
            value={draft.supplier}
            onChange={(e) => setDraft({ ...draft, supplier: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="0"
            placeholder={`Costo (${currency})`}
            value={draft.cost}
            onChange={(e) => setDraft({ ...draft, cost: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="0"
            placeholder={`Precio (${currency})`}
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="0"
            placeholder="Stock"
            value={draft.stock}
            onChange={(e) => setDraft({ ...draft, stock: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min="0"
            placeholder="Stock mín."
            value={draft.minStock}
            onChange={(e) => setDraft({ ...draft, minStock: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="Ubicación (bodega/estante)"
            value={draft.location}
            onChange={(e) => setDraft({ ...draft, location: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            placeholder="Código barras / QR"
            value={draft.barcode}
            onChange={(e) => setDraft({ ...draft, barcode: e.target.value })}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
          <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] px-2.5 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            {draft.photoUrl ? 'Foto lista ✓' : 'Subir foto'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const r = new FileReader();
                r.onload = () => setDraft((prev) => ({ ...prev, photoUrl: String(r.result ?? '') }));
                r.readAsDataURL(file);
              }}
            />
          </label>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
          >
            Guardar producto
          </button>
          {formErr && <p className="col-span-full text-xs text-[var(--danger)]">{formErr}</p>}
        </form>
      )}

      {subTab === 'productos' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                aria-label="Buscar producto o SKU"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar SKU, nombre, proveedor o código…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
              />
            </div>
            <button
              type="button"
              onClick={startScanner}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <Camera className="h-3.5 w-3.5" /> Escanear
            </button>
            <button
              type="button"
              onClick={() => setLowOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                lowOnly
                  ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Stock bajo
            </button>
          </div>

          {scannerOpen && (
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span>{scanMsg || 'Apunta la cámara al código de barras o QR…'}</span>
                <button type="button" onClick={stopScanner} aria-label="Cerrar cámara">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <video ref={videoRef} className="max-h-48 w-full rounded-lg bg-black object-cover" muted playsInline />
            </div>
          )}

          {/* Responsive: Cards on mobile, clean table on desktop */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {filtered.map((item) => {
                const isLow = item.stock <= item.minStock;
                return (
                  <div key={item.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{item.name}</p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)]">
                          {item.sku} · {item.category}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatCurrency(item.price, currency)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className={isLow ? 'font-medium text-[var(--warn)]' : 'text-[var(--text-muted)]'}>
                        Stock: {item.stock} (mín. {item.minStock})
                      </span>
                      {!readOnly && (
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => adjustStock(item, -1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)]">
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => adjustStock(item, 1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)]">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => setPendingDelete(item)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--danger)]">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5">Producto</th>
                    <th className="px-3 py-2.5">Ubicación</th>
                    <th className="px-3 py-2.5 text-right">Costo</th>
                    <th className="px-3 py-2.5 text-right">Precio</th>
                    <th className="px-3 py-2.5 text-right">Margen</th>
                    <th className="px-3 py-2.5 text-center">Stock</th>
                    <th className="px-3 py-2.5 text-right">Acc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filtered.map((item) => {
                    const isLow = item.stock <= item.minStock;
                    const margin = item.price > 0 ? ((item.price - item.cost) / item.price) * 100 : 0;
                    return (
                      <tr key={item.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {item.photoUrl && (
                              <img src={item.photoUrl} alt={item.name} className="h-8 w-8 rounded object-cover" />
                            )}
                            <div>
                              <p className="font-medium text-[var(--text-primary)]">{item.name}</p>
                              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                                {item.sku} · {item.supplier}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[var(--text-muted)]">{item.location || '—'}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {formatCurrency(item.cost, currency)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-medium tabular-nums text-[var(--text-primary)]">
                          {formatCurrency(item.price, currency)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <span className={margin < 25 ? 'text-[var(--warn)]' : 'text-[var(--ok)]'}>
                            {margin.toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            {!readOnly && (
                              <button type="button" onClick={() => adjustStock(item, -1)} aria-label="Restar 1" className="rounded border border-[var(--border-subtle)] p-1">
                                <Minus className="h-3 w-3" />
                              </button>
                            )}
                            <span className={`w-8 font-mono font-semibold tabular-nums ${isLow ? 'text-[var(--warn)]' : 'text-[var(--text-primary)]'}`}>
                              {item.stock}
                            </span>
                            {!readOnly && (
                              <button type="button" onClick={() => adjustStock(item, 1)} aria-label="Sumar 1" className="rounded border border-[var(--border-subtle)] p-1">
                                <Plus className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              aria-label={`Eliminar ${item.sku}`}
                              className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === 'movimientos' && (
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {movements.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--text-muted)]">
              Aún no hay movimientos registrados.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] text-xs">
              {movements.map((mv) => (
                <li key={mv.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">
                      {mv.productName} <span className="font-mono text-[var(--text-muted)]">({mv.sku})</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {mv.type} · {mv.reason} · {formatShortDate(mv.createdAt)}
                    </p>
                  </div>
                  <span className={`font-mono font-semibold tabular-nums ${mv.delta >= 0 ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
                    {mv.delta >= 0 ? `+${mv.delta}` : mv.delta} ({mv.previousStock} → {mv.newStock})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {subTab === 'rotacion' && (
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Productos sin rotación (últimos 30 días)
          </h2>
          {slowMovers.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">
              Todos tus productos han tenido actividad reciente.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
              {slowMovers.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5">
                  <span>{p.name} ({p.sku})</span>
                  <span className="font-mono tabular-nums text-[var(--warn)]">
                    {p.stock} uds inmovilizadas
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="¿Eliminar producto?"
        description={`Se eliminará "${pendingDelete?.name ?? ''}" (${pendingDelete?.sku ?? ''}).`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onChangeInventory(inventory.filter((p) => p.id !== pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
