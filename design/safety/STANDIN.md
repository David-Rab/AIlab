# The safety stand-in: calibrating safety alone (H14, SPEC-HARM §2.13)

Run the safety system by itself, day by day, on a recording of what one coupled RefBot game (tl-central, seed 2027,
days 0-400) gave it from outside. About 8 CPU-s for 400 days (a coupled game costs ~40).

**What a recording is.** Safety is one system (`safety/daily.ts`, order 75). In the coupled game, two zero-effect systems
bracket it; the *patch* of day d is the diff of the whole state between the end of safety's step on d-1 and the start of
its step on d: every edit any other system or the bot made, so it holds every input safety reads (the `SafetyInputs`
snapshot, the new log entries, staffing, deployments, usage, compute, the tree) whether or not it is declared, and only
values the real game produced. Also stored per day: two hashes of the state after safety's step (safety's own state;
everything else). Parts safety does not read are left out (`ROOTS_OUT`, `PARTS_OUT` in `scripts/v2/standinLib.ts`): rival
and China labs, the world's sectors and effects. Stored in `scripts/v2/golden/safety-standin.json.gz`
(660 KB, 67k edits).

**Run it.**
- `npx tsx scripts/v2/standin.ts` the check (full tier): a live 30-day game from the day-400 fixture, replayed, equal; the
  stored 400 days, equal (a difference is a WARN "stale").
- `npx tsx scripts/v2/standin.ts --show` replays the stored recording and prints a line every 50 days.
- `--write` records again (one coupled game, ~40 CPU-s). Do it after any change to the game before safety that you want
  the stand-in to follow; the recording is stale as soon as the coupled game's behaviour changes.
- From a script: `replay(newGame(setup), unpack(readFileSync(golden)), (s, i) => ...)` from `standinLib.ts`; the callback
  sees the whole state after each day's safety step (traits through training, readings and beliefs, incidents,
  footholds). Change safety's parameters (`balance/params`) before the call and compare series.
  A recording can also start from a fixture state: `record(state, days, play, note)` and `replay(clone of state, rec)`.

**What it is valid for: rates at the given inputs, open loop.** The patches are what the rest of the game did *with the
recorded safety decisions*. A replay with different safety parameters does not feed back: a hold does not pause a run,
restraint does not cut usage or AI work, a hardening pass does not change capability, a disclosure does not move the
public. So it answers: trait rates through training (persistence, hacking, AF and scheming bands), readings and belief
widths, incident and covert rates, foothold growth, all against a fixed capability path. It does not answer: how a
different safety policy changes the race, or any outcome that goes through the rest of the game. That needs the
coupled game. Also note that incidents begin late in this recording (none in the first 400 days at the shipped
parameters): rates of rare things need a longer recording (`--write` takes the day count in `DAYS`) or a fixture state
from a later day.

**Honest limits.** (1) Safety's own random streams replay exactly, so a parameter change moves draws along with the
state. (2) Edits other systems make *to safety's state* (its cursors, logs they append to) are in the patch too; they are
inputs, not safety's decisions. (3) The check keeps `PARTS_OUT` honest: if safety starts to read an excluded part, the live
replay differs and the part moves back in. (4) Safety's step now clears the staffing memos (`resetSafAllocation`,
`resetWorkContext`) before it reads; before H14 a memo an earlier system filled the same day could hand safety a stale
allocation, which a replay cannot reproduce.
