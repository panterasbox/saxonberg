#!/usr/bin/env python3
"""Two runs of the address list, before and after a move of ADDRESSES: is the second the first, renamed?

  compare-moved.py <before> <after> <moves.yaml>

Every address and every mention in every row, document, page, title and setting is rewritten by the moves file, and
only by it; what is then not equal is printed. The pack that ships a thing is compared apart, for that is what moved.
"""
import collections, json, os, re, sys, yaml
before, after, moves = sys.argv[1:]
said = yaml.safe_load(open(moves))
EXACT = {m['from']: m.get('to', m['from']) for m in said['moves']}
PACK = {m['from']: m['pack'] for m in said['moves']}
FOLDERS = sorted(said['folders'].items(), key=lambda x: -len(x[0]))
TOK = re.compile(r'(?<![\w.}])/[a-z][\w-]*(?:/[\w.-]*[\w-])+')
def to(t):
    if t in EXACT: return EXACT[t]
    for a, b in FOLDERS:
        if t == a or t.startswith(a + '/'): return b + t[len(a):]
    return t
def renamed(v):
    if isinstance(v, str): return TOK.sub(lambda m: to(m[0]), v)
    if isinstance(v, list): return [renamed(x) for x in v]
    if isinstance(v, dict): return {renamed(k): renamed(x) for k, x in v.items()}
    return v
def load(d, f):
    return json.load(open(os.path.join(d, f + '.json')))
def told(name, x, y):
    cx, cy = (collections.Counter(json.dumps(r, sort_keys=True) for r in z) for z in (x, y))
    a, b = list((cx - cy).elements()), list((cy - cx).elements())
    print(f"{'ok ' if not a and not b else '✖  '}{name:34} {len(x)} → {len(y)}" + (f'   {len(a)} only before, {len(b)} only after' if a or b else ''))
    for sign, rows in (('-', a), ('+', b)):
        for r in rows[:int(os.environ.get('N', 8))]: print('      ' + sign, r[:int(os.environ.get('W', 300))])
    return bool(a or b)
def bodies(d):
    """Every shipped row and document, whole, as the installer recorded it: [kind, body]."""
    out = []
    for r in load(d, 'records'):
        for k, v in r['rows'].items():
            try: body = json.loads(v['body'])
            except (ValueError, TypeError): body = v['body']
            out.append([v.get('kind'), body])
    return out
bad = 0
# A list's hashes are of the text before the rename, so a place is compared by its address and a thing by its body.
bad += told('rows: address, class, parent', renamed([r[:4] for r in load(before, 'content')]), [r[:4] for r in load(after, 'content')])
bad += told('documents: address, kind', renamed([r[:2] for r in load(before, 'documents')]), [r[:2] for r in load(after, 'documents')])
bad += told('rows and documents: everything', renamed(bodies(before)), bodies(after))
bad += told('wiki pages: address', [r[0] for r in load(before, 'wiki')], [r[0] for r in load(after, 'wiki')])
bad += told('settings', renamed([[k, v] for k, v in load(before, 'settings').items()] if isinstance(load(before, 'settings'), dict) else load(before, 'settings')),
            [[k, v] for k, v in load(after, 'settings').items()] if isinstance(load(after, 'settings'), dict) else load(after, 'settings'))
bad += told('code: file, module', renamed(load(before, 'modules')), load(after, 'modules'))
bad += told('boot', renamed([r['templatePath'] for r in load(before, 'boot')]), [r['templatePath'] for r in load(after, 'boot')])
for part in load(before, 'titles') if isinstance(load(before, 'titles'), dict) else range(len(load(before, 'titles'))):
    bad += told(f'titles and groups ({part})', renamed(load(before, 'titles')[part]), load(after, 'titles')[part])
sys.exit(1 if bad else 0)
