// The safety stand-in (SPEC-HARM §2.13, H14): the safety system alone, on a recording of what a coupled game gave it.
// Guards: (1) LIVE: a coupled RefBot game from the day-400 fixture is recorded and the replay (safety alone) reaches the
// same state every day (hashes of safety's state and of the rest of the state): safety reads nothing from outside that
// the recording lacks, and nothing hides in module memos; the comparison can fail (one recorded value is changed and the
// replay must then differ). (2) STORED: the committed 400-day recording (scripts/v2/golden/safety-standin.json.gz, one
// RefBot game, tl-central seed 2027) replays to its recorded hashes; a difference is a WARN "stale": any change to the
// game before safety (or to safety) changes the recording's answer, so re-record with --write (one coupled game).
// Why it matters: the calibration session runs safety alone on this recording (design/safety/STANDIN.md); if the replay
// stops equalling the coupled game, its rates mean nothing. Open loop: valid for rates at given inputs only.
// Cost: live = 30 coupled days + 2 replays (~8 CPU-s); stored = 400 replay days (~10 CPU-s). Tier: full.
//   npx tsx scripts/v2/standin.ts            the checks
//   npx tsx scripts/v2/standin.ts --write    re-record the 400-day game (~1 CPU-min) and write the golden file
//   npx tsx scripts/v2/standin.ts --show     replay the stored recording and print safety's state every 50 days
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { deserialize } from '../../src/engine/v2/core/save';
import { refPlay } from '../../src/engine/v2/bots/ref';
import { engine } from '../../src/engine/v2/index';
import { tick } from '../../src/engine/v2/core/loop';
import type { GameStateV2, TickOptions } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, cashFloorStub, finish, refComputeStub } from './lib';
import { type Recording, pack, record, replay, unpack } from './standinLib';

// The setup of the committed fixtures (fixtures.ts FIXTURE_SETUP; importing it would run its checks).
const FIXTURE_SETUP = defaultSetupV2({ seed: 2027, world: 'tl-central', alignment: 'medium', companyName: 'OpenBrain' });
const GOLDEN = join(dirname(fileURLToPath(import.meta.url)), 'golden', 'safety-standin.json.gz');
const DAYS = 400;
const LIVE_DAYS = 30;

/** The coupled game the fixtures use: RefBot with the reference-compute and cash-floor stubs, endings skipped. */
const playRef = (s: GameStateV2, o: TickOptions) => {
  refPlay(s, engine);
  tick(s, { ...o, extraSystems: [refComputeStub, cashFloorStub, ...(o.extraSystems ?? [])], skip: ['endings'] });
};

if (process.argv.includes('--write')) {
  const t0 = process.cpuUsage();
  const rec = record(newGame(FIXTURE_SETUP), DAYS, playRef, `RefBot, tl-central, seed 2027, days 0-${DAYS}; scripts/v2/standin.ts --write`);
  const buf = pack(rec);
  writeFileSync(GOLDEN, buf);
  const cpu = (process.cpuUsage(t0).user + process.cpuUsage(t0).system) / 1e6;
  console.log(`wrote ${GOLDEN}: ${rec.patches.length} days, ${rec.patches.reduce((a, p) => a + p.length, 0)} edits, ${(buf.length / 1024).toFixed(0)} KB gzipped; recording took ${cpu.toFixed(1)} CPU-s`);
  process.exit(0);
}

const stored = (): Recording | undefined => (existsSync(GOLDEN) ? unpack(readFileSync(GOLDEN)) : undefined);

if (process.argv.includes('--show')) {
  const rec = stored();
  if (!rec) throw new Error(`no recording at ${GOLDEN}: run with --write`);
  replay(newGame(FIXTURE_SETUP), rec, (s, i) => {
    if ((i + 1) % 50) return;
    const d = s.player.safety;
    console.log(`day ${s.time.day}: ${Object.keys(d.models).length} models, ${d.incidents.length} incidents, ${d.results.length} results, ${d.looks.length} open looks`);
  });
  process.exit(0);
}

// 1. LIVE: coupled game from the day-400 fixture, recorded, then replayed from the same start.
{
  const start = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
  const rec = record(structuredClone(start), LIVE_DAYS, playRef, 'live');
  check(rec.patches.length === LIVE_DAYS && rec.patches.every((p) => p.length > 0), 'live: every recorded day carries the world\'s edits', `${rec.patches.length} days, ${rec.patches.reduce((a, p) => a + p.length, 0)} edits`);
  const r = replay(structuredClone(start), rec);
  check(r.firstDiff === undefined, 'live: safety alone equals the coupled game (safety state and the rest) every day', r.firstDiff === undefined ? `${LIVE_DAYS} days from day 400` : `first difference on recorded day ${r.firstDiff + 1}`);
  // The check can fail: change one recorded value (the compute online on day 5) and the replay must leave the coupled game.
  const bent = structuredClone(rec);
  const op = bent.patches[4].find((o) => o.p.join('.') === 'player.computeOnline');
  check(op !== undefined && typeof op.v === 'number', 'live: the recording carries the compute online each day');
  if (op) op.v = (op.v as number) * 0.5;
  check(replay(structuredClone(start), bent).firstDiff === 4, 'live: a changed input shows as a difference the day it is applied');
}

// 2. STORED: the committed 400-day recording.
{
  const rec = stored();
  check(rec !== undefined, 'stored: the recording exists', GOLDEN);
  if (rec) {
    check(rec.patches.length === DAYS && rec.hashes.length === DAYS, `stored: ${DAYS} recorded days`, `${rec.patches.length}`);
    const t0 = process.cpuUsage();
    const r = replay(newGame(FIXTURE_SETUP), rec);
    const cpu = (process.cpuUsage(t0).user + process.cpuUsage(t0).system) / 1e6;
    if (r.firstDiff === undefined) check(true, 'stored: the replay equals the recorded coupled game for all days', `${DAYS} days of safety alone in ${cpu.toFixed(1)} CPU-s`);
    else console.log(`WARN  stored: the recording is stale (first difference on day ${r.firstDiff + 1}): the game or safety changed since it was written; re-record with npx tsx scripts/v2/standin.ts --write`);
  }
}
finish('standin');
