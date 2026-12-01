// The safety stand-in (SPEC-HARM §2.13): record what a coupled game gives the safety system from outside, replay the
// safety system alone on it. Used by standin.ts (the check, --write) and by the calibration session (design/safety/STANDIN.md).
//
// RECORD. Safety is one system (safety/daily.ts, order 75). Two zero-effect systems bracket it in a coupled game: after
// safety on day d-1 the state is cloned; before safety on day d the state is diffed against that clone. The diff (the
// "patch") is everything every other system and the bot changed in between, so it contains every value safety reads from
// outside, whether or not it is declared in safety/inputs.ts, and only values the real game produced. After safety on
// day d two hashes of the state are stored (safety's own state; everything else): the coupled game's answer.
// REPLAY. From the start state, each day: apply the patch, run safetySystem alone, hash. Equal hashes over the span =
// the stand-in is faithful. It is OPEN LOOP: holds, restraint and usage that safety sets are NOT fed back to the
// other systems (the patch is what they did in the recording), so the replay is valid for rates at the given inputs, not
// for comparing safety policies (SPEC-HARM §2.13).
// ROOTS_OUT: top-level state keys left out of patches and hashes: records that safety only appends to and never reads.
import { gunzipSync, gzipSync } from 'node:zlib';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { safetySystem } from '../../src/engine/v2/safety/daily';
import type { EngineSystem, GameStateV2, TickOptions } from '../../src/engine/v2/types';

export const ROOTS_OUT: readonly string[] = ['log', 'headlines', 'decisions', 'causes', 'rivals', 'china', 'chinagov'];
/** Parts of the state the safety system does not read ('root.child'): not recorded and not hashed. The replay check is what
 *  keeps this list honest: a part safety starts to read makes the replay differ from the coupled game, and moves off this list. */
export const PARTS_OUT: readonly string[] = ['world.sectors', 'world.fx', 'world.shares', 'world.control', 'world.infoShare', 'world.robots'];
const outOf = (root: string, child: string) => ROOTS_OUT.includes(root) || PARTS_OUT.includes(`${root}.${child}`);

/** One edit of a patch. p = path (keys and array indices); v = new value; d = delete; n = array truncated to n. */
export type Op = { p: (string | number)[]; v?: unknown; d?: 1; n?: number };
export interface Recording {
  note: string;
  start: { day: number };
  /** patches[i] = what the world did (other systems, the bot) before safety's step of day start.day + i + 1. */
  patches: Op[][];
  /** [safety state hash, rest-of-state hash] after safety's step of each recorded day (aligned with patches). */
  hashes: [number, number][];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
// JSON cannot carry NaN or ±Infinity: they are tagged so a stored recording replays exactly.
const enc = (v: unknown): unknown => {
  if (typeof v === 'number' && !Number.isFinite(v)) return { $n: String(v) };
  if (Array.isArray(v)) return v.map(enc);
  if (isObj(v)) { const o: Record<string, unknown> = {}; for (const k of Object.keys(v)) if (v[k] !== undefined) o[k] = enc(v[k]); return o; }
  return v;
};
const dec = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(dec);
  if (isObj(v)) {
    if (typeof v.$n === 'string' && Object.keys(v).length === 1) return Number(v.$n);
    const o: Record<string, unknown> = {}; for (const k of Object.keys(v)) o[k] = dec(v[k]); return o;
  }
  return v;
};

function diff(a: unknown, b: unknown, path: (string | number)[], out: Op[]): void {
  if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return;
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(b)) {
      if (b[k] === undefined) { if (a[k] !== undefined) out.push({ p: [...path, k], d: 1 }); continue; }
      if (a[k] === undefined) out.push({ p: [...path, k], v: enc(b[k]) });
      else diff(a[k], b[k], [...path, k], out);
    }
    for (const k of Object.keys(a)) if (!(k in b) && a[k] !== undefined) out.push({ p: [...path, k], d: 1 });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) diff(a[i], b[i], [...path, i], out);
    if (b.length < a.length) out.push({ p: path, n: b.length });
    for (let i = n; i < b.length; i++) out.push({ p: [...path, i], v: enc(b[i]) });
    return;
  }
  out.push({ p: path, v: enc(b) });
}

/** Patch that turns `a` into `b` (the top-level keys in ROOTS_OUT are not looked at). */
export function patchOf(a: GameStateV2, b: GameStateV2): Op[] {
  const out: Op[] = [];
  const A = a as unknown as Record<string, unknown>, B = b as unknown as Record<string, unknown>;
  for (const k of Object.keys(B)) {
    if (ROOTS_OUT.includes(k)) continue;
    const x = A[k], y = B[k];
    if (!PARTS_OUT.some((q) => q.startsWith(`${k}.`)) || !isObj(x) || !isObj(y)) { diff(x, y, [k], out); continue; }
    for (const c of Object.keys(y)) if (!outOf(k, c)) diff(x[c], y[c], [k, c], out);
  }
  return out;
}

export function applyPatch(s: GameStateV2, ops: Op[]): void {
  for (const op of ops) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let o: any = s;
    for (let i = 0; i < op.p.length - 1; i++) o = o[op.p[i]];
    const last = op.p[op.p.length - 1];
    if (op.n !== undefined) o[last].length = op.n;
    else if (op.d) delete o[last];
    else o[last] = dec(op.v);
  }
}

// Canonical hash, independent of key order (the replay may build an object's keys in another order): an object is the
// sum of its entries' hashes (key x value), an array an ordered fold; numbers by their exact bits; undefined skipped.
const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const keyHash = new Map<string, number>();
const strHash = (str: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h | 0;
};
const mix2 = (a: number, b: number): number => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ b; h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35); return (h ^ (h >>> 13)) | 0; };
function walk(x: unknown): number {
  if (typeof x === 'number') { f64[0] = x; return mix2(u32[0], u32[1]); }
  if (typeof x === 'string') return mix2(1, strHash(x));
  if (typeof x === 'boolean') return x ? 3 : 2;
  if (x === null) return 4;
  if (Array.isArray(x)) { let h = 5; for (const e of x) h = mix2(h, walk(e)); return h; }
  if (isObj(x)) {
    let h = 6;
    for (const k of Object.keys(x)) {
      if (x[k] === undefined) continue;
      let kh = keyHash.get(k);
      if (kh === undefined) { kh = strHash(k); keyHash.set(k, kh); }
      h = (h + mix2(kh, walk(x[k]))) | 0;
    }
    return h;
  }
  return 7;
}
/** [hash of player.safety, hash of the rest of the state (minus ROOTS_OUT)]. */
export function stateHashes(s: GameStateV2): [number, number] {
  const S = s as unknown as Record<string, unknown>;
  const { safety, ...player } = s.player as unknown as Record<string, unknown>;
  let rest = 0;
  for (const k of Object.keys(S)) {
    if (ROOTS_OUT.includes(k)) continue;
    let v = k === 'player' ? player : S[k];
    if (isObj(v) && PARTS_OUT.some((q) => q.startsWith(`${k}.`))) v = Object.fromEntries(Object.entries(v).filter(([c]) => !outOf(k, c)));
    rest = (rest + mix2(strHash(k), walk(v))) | 0;
  }
  return [walk(safety) >>> 0, rest >>> 0];
}

/** Play a coupled game for `days` days from `s` (mutated) and record the stand-in. `play` advances the game one day with
 *  the given tick options (the bot acts, then tick). */
export function record(s: GameStateV2, days: number, play: (s: GameStateV2, opts: TickOptions) => void, note: string): Recording {
  const rec: Recording = { note, start: { day: s.time.day }, patches: [], hashes: [] };
  let prev = structuredClone(s);
  let pending: Op[] = [];
  const before: EngineSystem = { id: 'standinBefore', owner: 'WS2', cadence: 'daily', order: 74.5, system: 'safety', run(st) { pending = patchOf(prev, st); } };
  const after: EngineSystem = {
    id: 'standinAfter', owner: 'WS2', cadence: 'daily', order: 75.5, system: 'safety',
    run(st) { rec.patches.push(pending); rec.hashes.push(stateHashes(st)); prev = structuredClone(st); },
  };
  for (let i = 0; i < days && !s.ending; i++) play(s, { extraSystems: [before, after] });
  return rec;
}

/** Replay: the safety system alone from `s` (the recording's start state, mutated). Returns the per-day hashes and the
 *  first day index whose hashes differ from the recording's (undefined = equal over the span). `onDay` sees the state
 *  after each day's safety step (to read rates, beliefs, incidents). */
export function replay(s: GameStateV2, rec: Recording, onDay?: (s: GameStateV2, i: number) => void): { hashes: [number, number][]; firstDiff?: number } {
  const hashes: [number, number][] = [];
  let firstDiff: number | undefined;
  for (let i = 0; i < rec.patches.length; i++) {
    applyPatch(s, rec.patches[i]);
    safetySystem.run(s, makeCtx(s));
    const h = stateHashes(s);
    hashes.push(h);
    if (firstDiff === undefined && (h[0] !== rec.hashes[i][0] || h[1] !== rec.hashes[i][1])) firstDiff = i;
    onDay?.(s, i);
  }
  return { hashes, firstDiff };
}

export const pack = (rec: Recording): Buffer => gzipSync(JSON.stringify(rec), { level: 9 });
export const unpack = (buf: Buffer): Recording => JSON.parse(gunzipSync(buf).toString('utf8')) as Recording;
