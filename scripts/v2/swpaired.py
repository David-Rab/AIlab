# Total software level of the player's lab against the drawn run's S_ref, at the same dates (scripts/v2/swlevel.ts for the definitions).
# Usage: py scripts/v2/swpaired.py [games.jsonl ...]   (default balance/runs/swsmoke/games.jsonl; forced runs of balrun, series with SW fields)
# Per timeline: median SW - S_ref and SWc - S_ref at the dates below and at the game's SC, and each part's median (SWp, SWrl, SWsh, SWst: OOM
# from the anchor; their sum is SW; SWst is 0 for a leader start). SW and SWc are relative to the anchor G(V0) + anchorOffset, the leading start's
# current recipe (designer 2026-11-28; swlevel.ts), so SWc - S_ref is 0 on day 0 for a leader. S_ref of a game = TIMELINE_SOFTWARE[timeline][aifmDraw] (src/data/v2/timelineSeries.ts), read as refS does
# (npc/reference.ts: linear on the 0.1 yr grid from 2025.5, 0 at the 2025.445 anchor, extended at the last decade's pace).
# Note SW leaves the compute difference in: SW removes the model's own physical FLOP, S_ref the AIFM's training compute (refG - G(V0) - anchorOffset - S_ref).
import json, re, sys, datetime as dt
import numpy as np
ROOT = __file__.replace(chr(92), '/').rsplit('/scripts/v2/', 1)[0]
DATES = [2026.0, 2026.5, 2027.0, 2027.5, 2028.0, 2029.0]
START = dt.date(2025, 7, 1)
FROM, STEP, ANCHOR = 2025.5, 0.1, 2025.445
PARTS = ['SWp', 'SWrl', 'SWsh', 'SWst']

def dyear(d):  # decimalYearOf in src/engine/v2/core/time.ts
    x = START + dt.timedelta(days=d)
    return x.year + (x.month - 1) / 12 + (x.day - 1) / 365

def load_software():
    txt = open(ROOT + '/src/data/v2/timelineSeries.ts', encoding='utf-8').read()
    blk = txt[txt.index('export const TIMELINE_SOFTWARE'):]
    out = {}
    for tl in ['fast', 'central', 'slow']:
        m = re.search(tl + r':\s*\[(.*?)\n  \],?', blk, re.S)
        out[tl] = [[float(x) for x in row.split(',')] for row in re.findall(r'\[([^\[\]]+)\]', m.group(1))]
    return out
SW_TBL = load_software()

def ref_s(tl, idx, y):
    p = SW_TBL[tl][idx]; n = len(p); k = min(int(10 / STEP), n)
    span = FROM + (n - 1) * STEP - ANCHOR
    tail = max(0.0, (p[n - 1] - (p[n - 1 - k] if n - 1 - k >= 0 else 0)) / (k * STEP) or p[n - 1] / span)
    end = FROM + (n - 1) * STEP
    if y <= ANCHOR: return 0.0
    if y >= end: return p[n - 1] + tail * (y - end)
    if y <= FROM: return p[0] * (y - ANCHOR) / (FROM - ANCHOR)
    x = (y - FROM) / STEP; i = int(x); f = x - i
    return p[i] + (p[i + 1] - p[i]) * f

def at(ser, key, y):
    """Series value at year y: linear between samples; None outside the sampled span or on a null."""
    ys = ser['year']
    if y < ys[0] - 1e-9 or y > ys[-1] + 1e-9: return None
    v = [np.nan if a is None else a for a in ser[key]]
    r = float(np.interp(y, ys, v))
    return None if np.isnan(r) else r

paths = sys.argv[1:] or [ROOT + '/balance/runs/swsmoke/games.jsonl']
games = [json.loads(l) for p in paths for l in open(p, encoding='utf-8') if l.strip()]
games = [g for g in games if g.get('series') and 'SW' in g['series'] and g.get('aifmRun')]
if not games: sys.exit('no forced games with SW series in ' + ', '.join(paths))

worst = 0.0
rows = []
for g in games:
    tl, idx, ser = g['world'][3:], g['aifmDraw'], g['series']
    for i in range(len(ser['year'])):
        v = [ser[k][i] for k in ['SW'] + PARTS]
        if None not in v: worst = max(worst, abs(v[0] - sum(v[1:])))
    sc = g['milestones'].get('SC')
    pts = [(f'{d:g}', d) for d in DATES] + ([('SC', dyear(sc))] if sc is not None else [])
    r = {'tl': tl, 'seed': g['seed'], 'sc': dyear(sc) if sc is not None else None, 'at': {}}
    for name, y in pts:
        e = {k: at(ser, k, y) for k in ['SW', 'SWc'] + PARTS}
        sref = ref_s(tl, idx, y)
        r['at'][name] = {**e, 'Sref': sref, 'dSW': None if e['SW'] is None else e['SW'] - sref, 'dSWc': None if e['SWc'] is None else e['SWc'] - sref}
    rows.append(r)

def med(xs):
    v = [x for x in xs if x is not None]
    return float(np.median(v)) if v else None
f = lambda x: '   n/a' if x is None else f'{x:+6.2f}'
names = [f'{d:g}' for d in DATES] + ['SC']
print(f'sum check: max |SW - (SWp + SWrl + SWsh + SWst)| over every sample of {len(games)} games = {worst:.2e}')
for tl in ['fast', 'central', 'slow']:
    rs = [r for r in rows if r['tl'] == tl]
    if not rs: continue
    print(f'\n== {tl}: {len(rs)} games; median over games, OOM; rows are the dates, S_ref of each game\'s drawn run ==')
    print('date     n   S_ref     SW   SW-Sref    SWc  SWc-Sref |   SWp   SWrl   SWsh   SWst')
    for nm in names:
        c = [r['at'][nm] for r in rs if nm in r['at']]
        print(f'{nm:<7}{len(c):>3}  ' + ' '.join(f(med([x[k] for x in c])) + ' ' for k in ['Sref', 'SW', 'dSW', 'SWc', 'dSWc']) + '| ' + ' '.join(f(med([x[k] for x in c])) for k in PARTS))
