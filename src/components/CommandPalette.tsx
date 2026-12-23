import { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  kind: 'Structure' | 'Joint' | 'Exercise' | 'Action';
  run: () => void;
}

function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().trim();
  const t = text.toLowerCase();
  if (!q) return 1;
  if (t.includes(q)) return 100 - t.indexOf(q);
  let score = 0;
  let ti = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    score += found === ti ? 3 : 1;
    ti = found + 1;
  }
  return score;
}

export function CommandPalette({
  open,
  items,
  onClose
}: {
  open: boolean;
  items: PaletteItem[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const trapRef = useFocusTrap<HTMLDivElement>(open);

  const results = useMemo(
    () =>
      items
        .map((item) => ({ item, score: fuzzyScore(query, `${item.title} ${item.subtitle}`) }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 30)
        .map((x) => x.item),
    [items, query]
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open ]);

  useEffect(() => setActive(0), [query]);

  if (!open) return null;

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div className="modal-backdrop palette-backdrop" role="dialog" aria-modal="true" aria-label="Command palette">
      <div className="modal-card panel-glass palette-card" ref={trapRef} tabIndex={-1}>
        <input
          ref={inputRef}
          className="palette-input"
          type="search"
          maxLength={80}
          value={query}
          placeholder="Search structures, joints, exercises, actions…"
          aria-label="Command palette search"
          onChange={(e) => setQuery(e.target.value.slice(0, 80))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === 'Escape') {
              onClose();
            }
          }}
        />
        <div className="palette-list" role="listbox" aria-label="Results">
          {results.length === 0 ? (
            <div className="palette-item"><span>No matches. Try “pec”, “knee” or “squat”.</span></div>
          ) : (
            results.map((item, i) => (
              <button
                key={`${item.kind}-${item.id}`}
                type="button"
                role="option"
                aria-selected={i === active}
                className={`palette-item ${i === active ? 'is-active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span>
                  <strong>{item.title}</strong>
                  <span>{item.subtitle}</span>
                </span>
                <span className="palette-kind">{item.kind}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
