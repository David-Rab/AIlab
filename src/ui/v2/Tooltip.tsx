// Nested tooltips (CK3 / Victoria 3 style).
// - Hover a trigger: the tooltip appears after OPEN_MS (500 ms; 200 ms for a tip nested in a tip), so a pointer
//   passing over things does not flash cards or block clicks.
// - Keep hovering: after LOCK_MS (counted from open) the tooltip "locks" (thin bar fills) and you can move the mouse
//   into it. Unlocked tooltips ignore the pointer; locked ones take it.
// - Inside a locked tooltip, hover further <Tip>/<Term> triggers to open child tooltips (unlimited depth).
// - Leaving a locked tooltip (and its children) closes it. Unlocked tooltips close as soon as you leave the trigger.
// - Pressing the mouse on a trigger closes its tip and keeps it closed until the pointer leaves and re-enters.
// - A tip never outlives its trigger: when the trigger unmounts (a click switched the panel, a popup closed) its tip
//   closes. As a safety net the provider watches the pointer on the document: an entry whose trigger is gone or
//   not under the pointer (and whose box and deeper entries are not either) is dropped; a press elsewhere, any scroll
//   outside a tip, a window blur and Escape close tips too.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

const OPEN_MS = 500;
const OPEN_NESTED_MS = 200;
const LOCK_MS = 700;
const CLOSE_GRACE_MS = 120;

interface TipEntry {
  id: number;
  depth: number;
  rect: DOMRect;
  content: () => ReactNode;
  locked: boolean;
  place?: "below" | "right";
  triggerHover: boolean;
  /** The element the tip belongs to (the safety net checks it is still on screen and under the pointer). */
  trigger: HTMLElement;
}

interface TipApi {
  open: (depth: number, trigger: HTMLElement, content: () => ReactNode, place?: "below" | "right") => number;
  lock: (id: number) => void;
  triggerLeft: (id: number) => void;
  setHover: (id: number, inside: boolean) => void;
}

const TipCtx = createContext<TipApi | null>(null);
const DepthCtx = createContext(0);

let nextId = 1;

/** `useLive` re-renders open tooltips on game-state changes (the app passes its store hook). */
export function TooltipProvider({ children, useLive }: { children: ReactNode; useLive: () => unknown }) {
  const [stack, setStack] = useState<TipEntry[]>([]);
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const hoverInside = useRef(new Set<number>());
  const closeTimer = useRef<number | null>(null);

  // Remove every tooltip from the topmost down to (but not including) the deepest one that should stay.
  const prune = useCallback(() => {
    setStack((s) => {
      let keep = s.length;
      for (let i = s.length - 1; i >= 0; i--) {
        const t = s[i];
        const childKept = i + 1 < keep;
        const alive = hoverInside.current.has(t.id) || childKept || t.triggerHover;
        if (!alive) keep = i;
        else break;
      }
      // anything above a removed entry also goes
      return keep === s.length ? s : s.slice(0, keep);
    });
  }, []);

  const schedulePrune = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(prune, CLOSE_GRACE_MS);
  }, [prune]);

  const api: TipApi = {
    open: (depth, trigger, content, place) => {
      const id = nextId++;
      const rect = trigger.getBoundingClientRect();
      setStack((s) => [...s.slice(0, depth), { id, depth, rect, content, locked: false, triggerHover: true, place, trigger }]);
      return id;
    },
    lock: (id) => setStack((s) => s.map((t) => (t.id === id ? { ...t, locked: true } : t))),
    triggerLeft: (id) => {
      setStack((s) => {
        const t = s.find((x) => x.id === id);
        if (!t) return s;
        if (!t.locked) return s.filter((x) => x.depth < t.depth);
        return s.map((x) => (x.id === id ? { ...x, triggerHover: false } : x));
      });
      schedulePrune();
    },
    setHover: (id, inside) => {
      if (inside) hoverInside.current.add(id);
      else hoverInside.current.delete(id);
      if (!inside) schedulePrune();
    },
  };

  // Safety net: a tip stays only while the pointer is on its trigger, its box or a deeper entry's.
  useEffect(() => {
    const closeAll = () => setStack((s) => (s.length ? [] : s));
    // How many entries stay: up to and including the deepest one under the pointer.
    const keepCount = (target: EventTarget | null) => {
      const s = stackRef.current;
      const node = target instanceof Node ? target : null;
      if (!node) return 0;
      for (let i = s.length - 1; i >= 0; i--) {
        const t = s[i];
        const box = document.querySelector(`[data-tipbox="${t.id}"]`);
        if ((t.trigger.isConnected && t.trigger.contains(node)) || box?.contains(node)) return i + 1;
      }
      return 0;
    };
    const dropDead = (target: EventTarget | null) => {
      const keep = keepCount(target);
      setStack((s) => (keep < s.length ? s.slice(0, keep) : s));
    };
    let lastTarget: EventTarget | null = null;
    let frame = 0;
    let deadTimer = 0;
    const onMove = (e: PointerEvent) => {
      lastTarget = e.target;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (keepCount(lastTarget) >= stackRef.current.length) {
          window.clearTimeout(deadTimer);
          deadTimer = 0;
        } else if (!deadTimer) {
          deadTimer = window.setTimeout(() => {
            deadTimer = 0;
            dropDead(lastTarget);
          }, CLOSE_GRACE_MS);
        }
      });
    };
    const onDown = (e: PointerEvent) => dropDead(e.target);
    const onScroll = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('.tip')) return;
      closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', closeAll);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('blur', closeAll);
      window.removeEventListener('keydown', onKey);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(deadTimer);
    };
  }, []);

  return (
    <TipCtx.Provider value={api}>
      {children}
      {createPortal(
        stack.map((t) => <TipBox key={t.id} entry={t} api={api} useLive={useLive} />),
        document.body,
      )}
    </TipCtx.Provider>
  );
}

function TipBox({ entry, api, useLive }: { entry: TipEntry; api: TipApi; useLive: () => unknown }) {
  useLive(); // re-render with live game state
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { rect } = entry;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = entry.place === "right" ? rect.right + 8 : rect.left;
    let top = entry.place === "right" ? rect.top : rect.bottom + 6;
    if (left + w > vw - 8) left = Math.max(8, vw - w - 8);
    if (top + h > vh - 8) top = Math.max(8, rect.top - h - 6);
    setPos({ left, top });
  }, [entry]);

  return (
    <div
      ref={ref}
      data-tipbox={entry.id}
      className={`tip ${entry.locked ? 'tip-locked' : ''}`}
      style={{ left: pos.left, top: pos.top, zIndex: 1000 + entry.depth }}
      onMouseEnter={() => api.setHover(entry.id, true)}
      onMouseLeave={() => api.setHover(entry.id, false)}
    >
      <DepthCtx.Provider value={entry.depth + 1}>{entry.content()}</DepthCtx.Provider>
      <div className="tip-lockbar" />
    </div>
  );
}

/** Wrap any element; hovering shows `content` (a render function so it reflects live state). */
export function Tip({
  content,
  children,
  className,
  as: As = 'span',
  place,
  style,
}: {
  content: () => ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'span' | 'div' | 'g';
  /** Where the tooltip opens relative to the trigger (default below). */
  place?: 'below' | 'right';
  /** Inline style of the wrapper (e.g. a bar segment's width). */
  style?: CSSProperties;
}) {
  const api = useContext(TipCtx);
  const depth = useContext(DepthCtx);
  const ref = useRef<HTMLElement>(null);
  const openTimer = useRef<number | null>(null);
  const lockTimer = useRef<number | null>(null);
  const tipId = useRef<number | null>(null);
  const muted = useRef(false);

  const clear = () => {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (lockTimer.current) window.clearTimeout(lockTimer.current);
  };
  // The trigger unmounting (a click switched the panel, a popup closed) fires no mouseleave: close its tip here.
  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => () => {
    clear();
    if (tipId.current) apiRef.current?.triggerLeft(tipId.current);
  }, []);

  if (!api) return <As className={className} style={style} data-tip="">{children}</As>;

  return (
    <As
      ref={ref as never}
      className={className}
      style={style}
      data-tip=""
      onMouseDown={() => {
        clear();
        muted.current = true;
        if (tipId.current) api.triggerLeft(tipId.current);
        tipId.current = null;
      }}
      onMouseEnter={() => {
        clear();
        if (muted.current) return;
        openTimer.current = window.setTimeout(() => {
          if (!ref.current) return;
          tipId.current = api.open(depth, ref.current, content, place);
          lockTimer.current = window.setTimeout(() => {
            if (tipId.current) api.lock(tipId.current);
          }, LOCK_MS);
        }, depth === 0 ? OPEN_MS : OPEN_NESTED_MS);
      }}
      onMouseLeave={() => {
        clear();
        muted.current = false;
        if (tipId.current) api.triggerLeft(tipId.current);
        tipId.current = null;
      }}
    >
      {children}
    </As>
  );
}

/** A row value that reads as words (two or more words, or one long word with no digits) rather than a number with a
 *  unit: shown in the normal font. [[links]] count as their display text. */
export const isPhrase = (v: string): boolean => {
  const t = v.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');
  return /[A-Za-z]{3,}[^A-Za-z]+[A-Za-z]{3,}/.test(t) || (!/\d/.test(t) && /[A-Za-z]{4,}/.test(t));
};

/** Standard tooltip layout: title row, optional value, body, optional breakdown rows. */
export function TipCard({
  title,
  value,
  children,
  rows,
  footer,
}: {
  title: ReactNode;
  value?: ReactNode;
  children?: ReactNode;
  rows?: { label: ReactNode; value: ReactNode; tone?: 'pos' | 'neg' | 'neutral'; text?: boolean }[];
  footer?: ReactNode;
}) {
  return (
    <div className="tipcard">
      <div className="tipcard-head">
        <span className="tipcard-title">{title}</span>
        {value !== undefined && <span className="tipcard-value">{value}</span>}
      </div>
      {children && <div className="tipcard-body">{children}</div>}
      {rows && rows.length > 0 && (
        <div className="tipcard-rows">
          {rows.map((r, i) => (
            <div key={i} className="tipcard-row">
              <span>{r.label}</span>
              <span className={`${r.tone ? `tone-${r.tone}` : ''} ${(r.text ?? (typeof r.value === 'string' && isPhrase(r.value))) ? 'tipcard-text' : ''}`.trim()}>{r.value}</span>
            </div>
          ))}
        </div>
      )}
      {footer && <div className="tipcard-foot">{footer}</div>}
    </div>
  );
}
