// SAFETY > Overview "by goal" drawer (L2): the detection grid, the believed reading of each hidden-goal trait at each
// capability level around the internal model's level (sightGrid). HOME of: detectionByLevel. Beliefs only.
import { useMemo } from 'react';
import { Crosshair } from 'lucide-react';
import { sightGrid } from '../../../engine/v2';
import type { GameStateV2, TraitId } from '../../../engine/v2';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { Term, Tip, TipCard } from '../ui';
import { store } from '../store';
import * as F from '../fmt';
import { TRAIT_ICON } from '../icons';
import { div } from '../theme';
import { SfDrawer } from './safetyKit';
import './safetyDetection.css';

const tname = (t: string) => TRAIT_BY_ID[t as TraitId]?.name ?? F.words(t);

export function DetectionDrawer({ s, onClose }: { s: GameStateV2; onClose: () => void }) {
  const g = useMemo(() => sightGrid(s), [s, store.version]);
  const cur = Math.round(g.L);
  return (
    <SfDrawer open onClose={onClose} title={<><Crosshair size={18} /> <Term id="detectionGrid">Detection by goal</Term></>} sub="· hidden-goal traits by capability level" home="detectionByLevel" test="detection-drawer">
      <div className="sfdet-cap">Believed reading of each hidden-goal trait at each capability level <span className="t3">(10 = best human)</span></div>
      <div className="det-grid" style={{ gridTemplateColumns: `150px repeat(${g.levels.length}, minmax(0, 1fr))` }}>
        <span />
        {g.levels.map((l) => <span key={l} className={`det-h num ${l === cur ? 'cur' : ''}`}>{l}</span>)}
        {g.rows.map((r) => {
          const Icon = TRAIT_ICON[r.trait];
          return [
            <span key={r.trait} className="det-t">{Icon && <Icon size={12} />}<Term id={`trait:${r.trait}`}>{tname(r.trait).replace('Successor alignment to self', 'Successor align.')}</Term></span>,
            ...r.det.map((d, i) => {
              const edge = d >= 0.5 && (r.det[i + 1] ?? 1) < 0.5;
              return (
                <Tip key={`${r.trait}${i}`} content={() => <TipCard title={`${tname(r.trait)} at level ${g.levels[i]}`} value={`${F.idx(d * 100)}% read`}>{d >= 0.5 ? 'Your instruments would read it at this level.' : 'Below 50%: your instruments would likely miss it at this level.'}</TipCard>}>
                  <span className={`det-c num ${g.levels[i] === cur ? 'cur' : ''} ${edge ? 'edge' : ''}`} style={{ background: div((d - 0.5) * 2.2) }}>{g.levels[i] === cur ? F.idx(d * 100) : ''}</span>
                </Tip>
              );
            }),
          ];
        })}
      </div>
      <div className="det-leg small dim">
        <span className="row-i"><i className="det-sw cur" /> your level</span>
        <span className="row-i"><i className="det-sw edge" /> last level at 50% or better</span>
      </div>
    </SfDrawer>
  );
}
