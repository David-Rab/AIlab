// Shared pieces of the SAFETY tabs: the L2 side drawer, belief range cells (best guess + 90% range, or "can't see"),
// chance/rate formatters and the picked-model hook. Display only.
import { useEffect, useMemo, type ReactNode } from 'react';
import { isUnknown, safetyModels, versionById } from '../../../engine/v2';
import type { GameStateV2, SafetyModelOption } from '../../../engine/v2';
import { store } from '../store';
import { Tip, TipCard } from '../ui';
import * as F from '../fmt';
import { EyeOff, X } from 'lucide-react';

/** An L2 side drawer (Esc or the scrim closes it). */
export function SfDrawer({ open, onClose, title, sub, home, test, children }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; home?: string; test?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.tip')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="sfd-scrim" onClick={onClose} />
      <aside className="sfd" data-test={test ?? 'sf-drawer'} {...(home ? { 'data-home': home } : {})}>
        <div className="sfd-hd"><h2>{title}</h2>{sub && <span className="sfd-sub">{sub}</span>}<span className="sp" /><button className="btn btn-sm" data-test="sf-drawer-close" onClick={onClose}><X size={14} /></button></div>
        {children}
      </aside>
    </>
  );
}

/** "14% 8–21%" or "Can't see 0–46%" (range wider than 30 points). */
export function RangeVal({ est, lo, hi }: { est: number; lo: number; hi: number }) {
  return isUnknown(lo, hi)
    ? <span className="sf-rv"><span className="sf-unk" data-test="unknown"><EyeOff size={11} /> Can't see</span> <span className="lo">{F.pct(lo).replace("%", "")}–{F.pct(hi)}</span></span>
    : <span className="sf-rv"><b>{F.pct(est)}</b> <span className="lo">{F.pct(lo).replace("%", "")}–{F.pct(hi)}</span></span>;
}

/** A chance as the readouts show it: "< 0.1%" below 0.1% (never 0%), one decimal below 10%. */
export const chance = (x: number) => (x < 0.001 ? '< 0.1%' : F.pct(x, x < 0.1 ? 1 : 0));
/** An act count per year: "~0" below 0.0005, else 2–3 significant digits. */
export const rate = (x: number) => (x < 0.0005 ? '~0' : x < 0.1 ? x.toFixed(3) : x < 1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : F.count(x));

/** The model SAFETY reads: the picked one if it is still around, else the riskiest model you run. */
export function useSafetyPick(s: GameStateV2): { models: SafetyModelOption[]; pick?: SafetyModelOption; id?: string } {
  const models = useMemo(() => safetyModels(s), [s, store.version]);
  const sel = store.sel.versionId;
  const pick = models.find((m) => m.id === sel) ?? models[0];
  const id = pick?.id ?? (versionById(s, sel) ? sel : undefined);
  return { models, pick, id };
}

/** A belief range on a 0..max axis: purple range plus a white best-guess tick, or (range wider than 30 points) the hatched
 *  amber "can't see" range with an eye-off mark and no best guess. est, lo, hi are 0–1. */
export function CantSeeRange({ est, lo, hi, max = 1, big }: { est: number; lo: number; hi: number; max?: number; big?: boolean }) {
  const unk = isUnknown(lo, hi);
  const X = (v: number) => Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div className={`sf-tb ${big ? 'big' : ''}`} data-test="cant-see-range" data-unknown={unk ? '1' : '0'}>
      <span className={`rg ${unk ? 'wide' : ''}`} style={{ left: `${X(lo)}%`, width: `max(3px, ${X(hi) - X(lo)}%)` }}>
        {unk && <EyeOff size={11} className="eye" />}
      </span>
      {!unk && <span className="bg" style={{ left: `${X(est)}%` }} />}
    </div>
  );
}

/** A hover card on a number or name: title, optional value, rows, and one or two sentences. */
export function Hov({ title, value, rows, text, children, className, as }: { title: ReactNode; value?: ReactNode; rows?: { label: ReactNode; value: ReactNode }[]; text: string; children: ReactNode; className?: string; as?: 'span' | 'div' }) {
  return (
    <Tip {...(className ? { className } : {})} {...(as ? { as } : {})} content={() => <TipCard title={title} {...(value !== undefined ? { value } : {})} {...(rows ? { rows } : {})}>{text}</TipCard>}>{children}</Tip>
  );
}
