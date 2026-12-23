import { Keyboard, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl / Cmd + K', 'Command palette: search everything'],
  ['/', 'Search anatomy'],
  ['?', 'This shortcuts list'],
  ['Esc', 'Close dialog, search or tour'],
  ['R', 'Reset view and selection'],
  ['← → ↑ ↓', 'Orbit the body'],
  ['Drag', 'Rotate the 3D body'],
  ['Pinch / scroll', 'Zoom'],
  ['Tap muscle or pin', 'Inspect structure or joint']
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
      <div className="modal-card panel-glass" ref={trapRef} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">KEYBOARD &amp; TOUCH</span>
            <h2 id="shortcuts-title"><Keyboard size={19} /> Shortcuts</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close shortcuts">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">
          <div className="shortcuts-table">
            {SHORTCUTS.map(([key, label]) => (
              <span key={key} style={{ display: 'contents' }}>
                <kbd>{key}</kbd>
                <span>{label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
