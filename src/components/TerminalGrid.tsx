import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { Plus } from 'lucide-react';
import { TerminalPane } from './TerminalPane';
import type { LayoutMode, ResizeState, TerminalSession } from '../types';

type TerminalGridProps = {
  sessions: TerminalSession[];
  activeId: string | null;
  layout: LayoutMode;
  resize: ResizeState;
  buffers: Record<string, string>;
  onResize: (resize: ResizeState) => void;
  onFocus: (id: string) => void;
  onCreate: () => void;
};

const MIN_SPLIT = 22;
const MAX_SPLIT = 78;

function clampSplit(value: number) {
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, value));
}

export function TerminalGrid({
  sessions,
  activeId,
  layout,
  resize,
  buffers,
  onResize,
  onFocus,
  onCreate
}: TerminalGridProps) {
  const showColumns = layout > 1;
  const showRows = layout === 4;

  function startResize(axis: 'column' | 'row') {
    return (event: ReactPointerEvent<HTMLDivElement>) => {
      const container = event.currentTarget.parentElement;
      if (!container) {
        return;
      }

      event.currentTarget.setPointerCapture(event.pointerId);
      const rect = container.getBoundingClientRect();

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (axis === 'column') {
          const next = ((moveEvent.clientX - rect.left) / rect.width) * 100;
          onResize({ ...resize, colSplit: clampSplit(next) });
          return;
        }

        const next = ((moveEvent.clientY - rect.top) / rect.height) * 100;
        onResize({ ...resize, rowSplit: clampSplit(next) });
      };

      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    };
  }

  const gridStyle: CSSProperties =
    layout === 1
      ? {
          gridTemplateColumns: '1fr',
          gridTemplateRows: '1fr'
        }
      : layout === 2
        ? {
            gridTemplateColumns: `${resize.colSplit}% 1fr`,
            gridTemplateRows: '1fr'
          }
        : {
            gridTemplateColumns: `${resize.colSplit}% 1fr`,
            gridTemplateRows: `${resize.rowSplit}% 1fr`
          };

  const panelSlots = Array.from({ length: layout }, (_, index) => sessions[index] || null);

  return (
    <section className={`terminal-grid-shell layout-${layout}`}>
      <div className="terminal-grid" style={gridStyle}>
        {panelSlots.map((session, index) => {
          if (!session) {
            return (
              <button key={`empty-${index}`} className="empty-panel" onClick={onCreate}>
                <Plus size={22} />
                <span>Ajouter un terminal</span>
              </button>
            );
          }

          return (
            <TerminalPane
              key={session.id}
              session={session}
              buffer={buffers[session.id] || ''}
              isActive={activeId === session.id}
              onFocus={onFocus}
            />
          );
        })}
      </div>

      {showColumns && (
        <div
          className="resize-handle resize-handle-column"
          style={{ left: `${resize.colSplit}%` }}
          onPointerDown={startResize('column')}
        />
      )}

      {showRows && (
        <div
          className="resize-handle resize-handle-row"
          style={{ top: `${resize.rowSplit}%` }}
          onPointerDown={startResize('row')}
        />
      )}
    </section>
  );
}
