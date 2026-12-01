// Capability radar (MODELS › card): one spoke per skill on the level scale, faint rings with level labels, the model as
// a filled outline with a range whisker per spoke, an optional second model as a dashed outline. Hovering a spoke's
// point opens that skill's tooltip. A skill not measured yet is drawn dim and left out of the outline (never a zero).
import type { ReactNode } from 'react';
import { Tip } from '../ui';
import './caprad.css';

export interface RadarAxis {
  key: string;
  label: string;
  /** Measured level; undefined = not measured yet. */
  value?: number;
  /** The compared model's level on this skill. */
  cmp?: number;
  tip: () => ReactNode;
}

const W = 380, H = 270, CX = W / 2, CY = H / 2 + 2, R = 88;

/** Top of the level scale for the axes in view: the next multiple of 5 above every value (at least 10). */
export function radarMax(axes: RadarAxis[], range: number): number {
  let hi = 0;
  for (const a of axes) hi = Math.max(hi, (a.value ?? 0) + range, (a.cmp ?? 0));
  return Math.max(10, Math.ceil(hi / 5) * 5);
}

export function CapRadar({ axes, range, max }: { axes: RadarAxis[]; range: number; max: number }) {
  const n = axes.length;
  const ang = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, v: number): [number, number] => {
    const r = (Math.max(0, Math.min(max, v)) / max) * R;
    return [CX + r * Math.cos(ang(i)), CY + r * Math.sin(ang(i))];
  };
  const outline = (get: (a: RadarAxis) => number | undefined) => axes.flatMap((a, i) => { const v = get(a); return v === undefined ? [] : [pt(i, v).join(',')]; }).join(' ');
  const rings = Array.from({ length: max / 5 }, (_, k) => (k + 1) * 5);
  const mine = outline((a) => a.value);
  const theirs = outline((a) => a.cmp);
  return (
    <svg className="caprad" width={W} height={H} viewBox={`0 0 ${W} ${H}`} data-test="cap-radar">
      {rings.map((L) => <polygon key={L} className="cr-ring" points={axes.map((_, i) => pt(i, L).join(',')).join(' ')} />)}
      {axes.map((a, i) => { const [x, y] = pt(i, max); return <line key={a.key} className="cr-spoke" x1={CX} y1={CY} x2={x} y2={y} />; })}
      {axes.some((a) => a.cmp !== undefined) && <polygon className="cr-cmp" points={theirs} />}
      <polygon className="cr-val" points={mine} />
      {rings.map((L) => <text key={L} className="cr-scale" x={CX + 3} y={pt(0, L)[1] + 3}>{L}</text>)}
      {axes.map((a, i) => {
        const cos = Math.cos(ang(i)), sin = Math.sin(ang(i));
        const [lx, ly] = [CX + (R + 12) * cos, CY + (R + 12) * sin];
        const anchor = Math.abs(cos) < 0.25 ? 'middle' : cos > 0 ? 'start' : 'end';
        const known = a.value !== undefined;
        return (
          <Tip key={a.key} as="g" content={a.tip}>
            <g className={`cr-ax ${known ? '' : 'none'}`} data-skill={a.key} data-test="radar-axis">
              <text className="cr-lbl" x={lx} y={ly + (sin > 0.5 ? 10 : sin < -0.5 ? -2 : 4)} textAnchor={anchor}>{a.label}</text>
              {known && <>
                <line className="cr-err" {...whisker(pt(i, a.value! - range), pt(i, a.value! + range))} />
                <circle className="cr-dot" cx={pt(i, a.value!)[0]} cy={pt(i, a.value!)[1]} r={3.2} />
              </>}
              <circle className="cr-hit" cx={known ? pt(i, a.value!)[0] : lx} cy={known ? pt(i, a.value!)[1] : ly} r={known ? 11 : 4} />
              <rect className="cr-hit" x={anchor === 'start' ? lx : anchor === 'end' ? lx - 70 : lx - 35} y={ly - 10} width={70} height={18} />
            </g>
          </Tip>
        );
      })}
    </svg>
  );
}
const whisker = (a: [number, number], b: [number, number]) => ({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
