#!/usr/bin/env python3
"""Compare two runs of the address list (pack-folders D10).

  compare.py <before> <after>          every list equal?
  compare.py --on-top <before> <after>  an install over the first run's store: nothing reported, nothing moved?
"""
import json, os, sys
args = [a for a in sys.argv[1:] if not a.startswith('--')]
top = '--on-top' in sys.argv
a, b = args
bad = 0
names = sorted(f for f in os.listdir(a) if f.endswith('.json'))
skip = {'changed.json', 'results.json'} if top else set()
for f in names:
    if f in skip or not os.path.exists(os.path.join(b, f)):
        if f not in skip: print(f'  -- {f} not in {b}')
        continue
    x, y = (json.load(open(os.path.join(d, f))) for d in (a, b))
    if x == y:
        print(f'  ok {f:18} {len(x)}')
        continue
    bad += 1
    if isinstance(x, dict) and isinstance(y, dict):
        for k in x:
            if x[k] != y.get(k): print(f'  ✖ {f} . {k}: {str(x[k])[:60]} / {str(y.get(k))[:60]}')
        continue
    sx, sy = ({json.dumps(r, sort_keys=True) for r in v} for v in (x, y))
    print(f'  ✖ {f}: {len(sx - sy)} only before, {len(sy - sx)} only after')
    for r in sorted(sx - sy)[:4]: print('      -', r[:240])
    for r in sorted(sy - sx)[:4]: print('      +', r[:240])
if top:
    # A conflict that was there before the move is there after it: compared with the first run's own record.
    was = {r['pack']: r['conflicts'] for r in json.load(open(os.path.join(a, 'changed.json')))}
    for r in json.load(open(os.path.join(b, 'changed.json'))):
        said = {k: v for k, v in r.items() if k != 'pack' and v and not (k == 'conflicts' and v == was.get(r['pack']))}
        if said:
            bad += 1
            print(f"  ✖ {r['pack']} reported {str(said)[:300]}")
print('the same' if not bad else f'{bad} differ')
sys.exit(1 if bad else 0)
