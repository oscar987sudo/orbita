import { Calculator, CheckSquare, FileText, Globe, Package } from 'lucide-react';
import { OrbitaMark } from './OrbitaMark';

interface OrbitalVisualizerProps {
  activeToolName?: string;
  isRunning?: boolean;
  reduceMotion?: boolean;
  compact?: boolean;
}

const ORBIT_NODES = [
  { id: 'financial_calculator', label: 'Finanzas', angle: -90, icon: Calculator },
  { id: 'task_manager', label: 'Tareas', angle: -18, icon: CheckSquare },
  { id: 'document_generator', label: 'Docs', angle: 54, icon: FileText },
  { id: 'inventory_manager', label: 'Inventario', angle: 126, icon: Package },
  { id: 'google_search', label: 'Web', angle: 198, icon: Globe },
];

export function OrbitalVisualizer({
  activeToolName,
  isRunning = false,
  reduceMotion = false,
  compact = false,
}: OrbitalVisualizerProps) {
  const size = compact ? 188 : 244;
  const center = size / 2;
  const radius = compact ? 66 : 86;

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
        aria-label="Visualización orbital del agente y sus herramientas"
      >
        {/* Orbital rings */}
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="4 6"
            className={!reduceMotion && isRunning ? 'animate-[spin_18s_linear_infinite] origin-center' : ''}
          />
          <circle
            cx={center}
            cy={center}
            r={radius * 0.56}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="1"
          />
        </svg>

        {/* Central Órbita core */}
        <div
          className={`z-10 flex flex-col items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-lg transition-all duration-300 ${
            compact ? 'h-14 w-14' : 'h-18 w-18'
          } ${isRunning ? 'ring-4 ring-[var(--accent-soft)]' : ''}`}
        >
          <OrbitaMark size={compact ? 28 : 36} animate={!reduceMotion && isRunning} />
        </div>

        {/* Tool satellites */}
        {ORBIT_NODES.map((node) => {
          const Icon = node.icon;
          const active = activeToolName === node.id;
          const rad = (node.angle * Math.PI) / 180;
          const x = center + Math.cos(rad) * radius;
          const y = center + Math.sin(rad) * radius;
          return (
            <div
              key={node.id}
              style={{
                left: x,
                top: y,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute flex flex-col items-center gap-1"
            >
              <div
                className={`flex items-center justify-center rounded-full border transition-all duration-200 ${
                  compact ? 'h-9 w-9' : 'h-11 w-11'
                } ${
                  active
                    ? 'scale-110 border-[var(--accent)] bg-[var(--accent)] text-white shadow-md'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
                title={node.label}
              >
                <Icon className={compact ? 'h-4 w-4' : 'h-4.5 w-4.5'} />
              </div>
              <span
                className={`text-[10px] font-medium whitespace-nowrap ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {node.label}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
        {activeToolName
          ? `En uso: ${ORBIT_NODES.find((n) => n.id === activeToolName)?.label ?? activeToolName}`
          : isRunning
            ? 'Órbita planificando…'
            : 'Herramientas listas en órbita'}
      </p>
    </div>
  );
}
