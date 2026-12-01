// UB-F: the product safeguards editor (SAFETY › Safeguards is the one home of every safeguard control, OQ-7 / UI-IA
// "one home per datum"). Opened from a product row of the "What stops harmful acts, where" grid: per product its monitor,
// misuse safeguard level and buyer checks (KYC), edited as a draft with a before → after preview (stop rates from the
// believed act table on a copy with the edit, the monitor's believed catch, revenue and target share from the product
// preview) and applied with product.update. PRODUCTS keeps only a "Safeguards ›" link chip.
import { useMemo, useState, type ReactNode } from 'react';
import { SAFEGUARD_DG } from '../../../data/v2/serving';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { actTable } from '../../../engine/v2/safety/actTable';
import { BELIEF } from '../../../engine/v2/safety/safetyView';
import { monitorRead, editBlock, editedProduct, kycDemandFactor, KYC_REFUSE, previewEdit, stopSpread, versionById } from '../../../engine/v2';
import type { Deployment, GameStateV2, ProductChanges, RestraintLevel, StopSpread } from '../../../engine/v2';
import { productMonitorVersion } from '../../../engine/v2/models/products';
import { productWatcher } from '../../../engine/v2/core/restraint';
import { LEVEL_LABEL } from '../../../data/v2/restraint';
import { packageBlock } from '../../../engine/v2/safety/packages';
import { ActBtn, Seg, Term, Tip, TipCard, type Params } from '../ui';
import { store } from '../store';
import * as F from '../fmt';
import { PackageRow } from './SafetyControl';

/** Pick a level on a product or the AI staff ('staff'). Below what your framework asks, the pick says which rules it overrides
 *  and goes through only on confirmation (the override's cost is stated by the action's preview). */
export function pickLevel(deploymentId: string, level: RestraintLevel) {
  const err = store.act('safety.restraint', { deploymentId, level });
  if (err?.startsWith('Below your framework') && window.confirm(`${err}

Override?`)) store.act('safety.restraint', { deploymentId, level, override: true });
}

export const LEVELS: RestraintLevel[] = ['light', 'standard', 'strict', 'locked'];
const LEVEL_SUB: Record<RestraintLevel, string> = { light: 'usage policy only', standard: 'stop bio, cyber help', strict: 'stop bio, cyber help, hardened', locked: 'hardened, restricted, control protocol' };
/** The value a product edit changes, for "did anything change" (the watcher lives in the restraint). */
const valueOf = (x: Deployment, k: string): unknown => (k === 'monitorId' ? productWatcher(x) : (x as unknown as Record<string, unknown>)[k]);
const usable = (s: GameStateV2) => s.player.models.versions.filter((x) => x.status === 'ready' || x.status === 'deployed');
const spread = (x?: StopSpread) => { const p = (v: number) => `${Math.round(v * 100)}%`; return !x ? '0%' : p(x.lo) === p(x.hi) ? p(x.lo) : `${p(x.lo)}–${p(x.hi)}`; };

/** The editor for one group of product rows (same model and safeguards): one block per product. */
export function ProductGuardsDrawer({ s, ids }: { s: GameStateV2; ids: string[] }) {
  const deps = ids.map((id) => s.player.deployments.find((d) => d.id === id && d.status !== 'withdrawn')).filter((d): d is Deployment => !!d);
  if (!deps.length) return <div className="sfs-none">No live product here.</div>;
  return <>{deps.map((d) => <ProductGuards key={d.id} s={s} d={d} />)}</>;
}

function ProductGuards({ s, d }: { s: GameStateV2; d: Deployment }) {
  const [c, setC] = useState<ProductChanges>({});
  const v = versionById(s, d.versionId);
  const mon = productMonitorVersion(s, d);
  const set = (x: ProductChanges) => setC((o) => ({ ...o, ...x }));
  const n = editedProduct(d, c);
  const kyc = d.channel === 'api';
  const name = PRODUCT_DEFS[d.channel]?.name ?? d.channel;
  return (
    <div className="card2 sfs-dsec" data-test={`pg.${d.id}`}>
      <div className="sfs-dcap">{name} · {v?.name ?? 'a model'}</div>
      <div className="sfs-pgrid">
        <Tip content={() => <TipCard title={<Term id="monitor">Monitor</Term>} value={mon?.name ?? 'none'}>Reads the product&apos;s outputs and reasoning and stops harmful acts before customers see them, on the share of its traffic the level&apos;s monitor budget pays for. {productWatcher(d) ? 'Your pick.' : mon ? 'Chosen by the watcher rule: the model you trust that leaves the least harm.' : 'No model you trust to watch.'}</TipCard>}><span className="k"><Term id="monitor">Monitor</Term></span></Tip>
        <select className="sfs-sel" data-test={`pg-monitor.${d.id}`} value={productWatcher(n) ?? ''} onChange={(e) => set({ monitorId: e.target.value || null })}>
          <option value="">rule · {!productWatcher(d) && mon ? mon.name : 'least harm, trusted'}</option>
          {usable(s).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <Tip content={() => <TipCard title={<Term id="safeguards">Product safeguards</Term>} rows={[
          { label: 'Misuse risk', value: 'usage policy ×0.7 · classifiers ×0.4 · hardened ×0.15' },
          { label: 'Skill cost', value: `classifiers ×${(10 ** SAFEGUARD_DG.classifiers).toFixed(2)} · hardened ×${(10 ** SAFEGUARD_DG.hardened).toFixed(2)} effective compute` },
        ]}>Misuse protection: higher levels block more bio and cyber misuse and cost some skill.</TipCard>}><span className="k"><Term id="safeguards">Level</Term></span></Tip>
        <Seg testId={`pg-level.${d.id}`} value={d.restraint?.level ?? 'standard'} options={LEVELS.map((g) => ({ v: g, label: LEVEL_LABEL[g], tip: LEVEL_SUB[g] }))} onChange={(g) => pickLevel(d.id, g)} />
        {kyc && <>
          <Tip content={() => <TipCard title={<Term id="kyc">KYC</Term>}>Each level leaves ten times fewer of the anonymous buyers distillers hide among: the leak through this product falls tenfold; {F.pct(KYC_REFUSE, 0)} of those asked leave rather than verify (demand ×{F.num(kycDemandFactor(n), 3)}).</TipCard>}><span className="k"><Term id="kyc">KYC</Term></span></Tip>
          <Seg testId={`pg-kyc.${d.id}`} value={n.kyc} options={[0, 1, 2, 3].map((k) => ({ v: k as Deployment['kyc'], label: String(k) }))} onChange={(k) => set({ kyc: k })} />
        </>}
      </div>
      {!packageBlock(s, d) && <div className="row-i"><PackageRow s={s} depId={d.id} testId={`pg-package.${d.id}`} /></div>}
      {Object.keys(c).some((k) => (c as Record<string, unknown>)[k] !== undefined && valueOf(n, k) !== valueOf(d, k))
        ? <GuardPreview s={s} d={d} c={c} reset={() => setC({})} />
        : <div className="t3 sfs-note">Change a setting to see what it does before you apply it.</div>}
    </div>
  );
}

function GuardPreview({ s, d, c, reset }: { s: GameStateV2; d: Deployment; c: ProductChanges; reset: () => void }) {
  const block = editBlock(s, d, c);
  const n = editedProduct(d, c);
  const view = useMemo(() => {
    if (block) return undefined;
    const s2: GameStateV2 = { ...s, player: { ...s.player, deployments: s.player.deployments.map((x) => (x.id === d.id ? n : x)) } };
    const a = actTable(s, { deploymentId: d.id }, BELIEF);
    const b = actTable(s2, { deploymentId: d.id }, BELIEF);
    const pv = previewEdit(s, d, c);
    const today = previewEdit(s, d, c, undefined, 0); // where buyers head today, the target share
    return {
      misuse: [stopSpread(a, 'misuse'), stopSpread(b, 'misuse')] as const,
      misb: [stopSpread(a, 'misbehaviour'), stopSpread(b, 'misbehaviour')] as const,
      catch: [monitorRead(s, { deploymentId: d.id }).stop, monitorRead(s2, { deploymentId: d.id }).stop] as const,
      rev: [pv.before?.revenue, pv.after?.revenue] as const,
      tgt: [today.before?.cust.target, today.after?.cust.target] as const,
    };
  }, [s, store.version, d, JSON.stringify(c)]);
  const params: Params = { id: d.id };
  if (c.monitorId !== undefined) params.monitorId = c.monitorId ?? '';
  if (c.kyc !== undefined) params.kyc = c.kyc;
  const row = (k: ReactNode, a: string, b: string, better?: boolean, test?: string) => (
    <><span className="k">{k}</span><span className="sfs-prev" data-test={test}>{a} → <b className={better === undefined || a === b ? '' : better ? 'good' : 'bad'}>{b}</b></span></>
  );
  return (
    <div className="sfs-pv" data-test={`pg-preview.${d.id}`}>
      {block ? <div className="warn">{block}</div> : view && (
        <div className="sfs-pgrid">
          {row(<Term id="actOversight">Stop rate, misuse</Term>, spread(view.misuse[0]), spread(view.misuse[1]), (view.misuse[1]?.hi ?? 0) >= (view.misuse[0]?.hi ?? 0), `pg-stop.${d.id}`)}
          {row(<Term id="actOversight">Stop rate, misbehaviour</Term>, spread(view.misb[0]), spread(view.misb[1]), (view.misb[1]?.hi ?? 0) >= (view.misb[0]?.hi ?? 0))}
          {(view.catch[0] > 0 || view.catch[1] > 0) && row(<Term id="catchRate">Monitor catch</Term>, F.pct(view.catch[0]), F.pct(view.catch[1]), view.catch[1] >= view.catch[0])}
          {view.rev[0] !== undefined && view.rev[1] !== undefined && row(<Term id="revenueNow">Revenue, coming year</Term>, F.money(view.rev[0]), F.money(view.rev[1]), view.rev[1] >= view.rev[0])}
          {view.tgt[0] !== undefined && view.tgt[1] !== undefined && row(<Term id="targetShare">Target share</Term>, F.pct(view.tgt[0], 1), F.pct(view.tgt[1], 1), view.tgt[1] >= view.tgt[0])}
        </div>
      )}
      <div className="row-i sfs-dfoot">
        <span className="t3">From your beliefs; applies at once.</span><span className="sp" />
        <button className="btn btn-sm" data-test={`pg-cancel.${d.id}`} onClick={reset}>Cancel</button>
        <ActBtn id="product.update" testId={`pg-apply.${d.id}`} params={params} label="Apply" primary block={block} onDone={reset} />
      </div>
    </div>
  );
}
