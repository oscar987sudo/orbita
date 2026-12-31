import React from 'react';
import { FileText, Package, X } from 'lucide-react';
import type { GeneratedDocument, ProductItem } from '../types';
import { InventoryPanel } from './InventoryPanel';
import { DocumentsPanel } from './DocumentsPanel';

export type WorkspaceModalSection = 'inventory' | 'documents';

interface WorkspaceModalProps {
  section: WorkspaceModalSection | null;
  onClose: () => void;
  onChangeSection: (section: WorkspaceModalSection) => void;
  inventory: ProductItem[];
  documents: GeneratedDocument[];
  onChangeInventory: (inventory: ProductItem[]) => void;
  onChangeDocuments: (documents: GeneratedDocument[]) => void;
}

export function WorkspaceModal({
  section,
  onClose,
  onChangeSection,
  inventory,
  documents,
  onChangeInventory,
  onChangeDocuments,
}: WorkspaceModalProps) {
  if (!section) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Espacio de trabajo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-float-window flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0F1624] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0C131F] px-4 py-2.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => onChangeSection('documents')}
              className={`press-pop inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                section === 'documents'
                  ? 'bg-[#2563EB]/20 text-[#DBEAFE] ring-1 ring-[#3B82F6]/30'
                  : 'text-[#8799B3] hover:bg-white/[0.05] hover:text-[#E8EEF7]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Biblioteca ({documents.length})
            </button>
            <button
              type="button"
              onClick={() => onChangeSection('inventory')}
              className={`press-pop inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                section === 'inventory'
                  ? 'bg-[#2563EB]/20 text-[#DBEAFE] ring-1 ring-[#3B82F6]/30'
                  : 'text-[#8799B3] hover:bg-white/[0.05] hover:text-[#E8EEF7]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Inventario ({inventory.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="press-pop rounded-lg p-1.5 text-[#788BA6] hover:bg-white/[0.06] hover:text-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1">
          {section === 'documents' && (
            <DocumentsPanel documents={documents} onChangeDocuments={onChangeDocuments} />
          )}
          {section === 'inventory' && (
            <InventoryPanel inventory={inventory} onChangeInventory={onChangeInventory} />
          )}
        </div>
      </div>
    </div>
  );
}
