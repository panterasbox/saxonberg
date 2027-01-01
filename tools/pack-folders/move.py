#!/usr/bin/env python3
"""Three folders in every pack (#480 says how a branch is carried over, and when this goes): the move, rerunnable.

  move.py --plan  --from-tree REV          write the map of every pack file at REV, change nothing
  move.py --move  --from-tree REV          commit 1's work: git mv, every file byte for byte
  move.py --wrap  --from-tree REV          commit 2's work: wiki pages and scripts become YAML, root: is written
  move.py --text  --from-tree REV          every tracked file that names an old path names the new one
  move.py --dangling --from-tree REV       what still names an old path

  --added A..B  in place of --from-tree: only the files that range added (a branch carried over). ⚠ B is the
                branch's tip from BEFORE it merged the new layout: a revision that has it is refused.
                --text and --dangling then know every old path at A as well as the added ones.

It never works a layout out from the working tree: it is told which paths are old. A file already at
its new place is left; one that is at both places stops the run.
"""
import argparse, json, os, re, subprocess, sys
import yaml

C = 'packages/content/'
MAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'map.json')
# The gates' own lists are moved in a commit of their own, with the owner's words (!961).
LISTS = {f'packages/server/scripts/{n}' for n in (
    'cohesion-baseline.txt', 'set-scans-allowlist.txt', 'host-branches-baseline.txt',
    'hook-chains-baseline.txt', 'wizard-axis-allowlist.txt')}


def git(*a):
    return subprocess.run(['git', '-c', 'core.quotepath=off', *a], capture_output=True, text=True, check=True).stdout


def show(rev, path):
    return subprocess.run(['git', 'show', f'{rev}:{path}'], capture_output=True, text=True, check=True).stdout


def old_layout(rev):
    """`content/` is a folder of both layouts, so a revision that has the new one would be misread in silence."""
    if git('ls-tree', '-r', '--name-only', rev, '--', C + 'platform/documents'):
        sys.exit(f'{rev} already has the three folders. Name a revision from before they were merged in.')


def old_files(a):
    if a.added:
        base, rev = a.added.split('..')
        old_layout(base); old_layout(rev)
        names = git('diff', '--name-only', '--diff-filter=AR', '--no-renames', base, rev, '--', C).split('\n')
        return rev, [n for n in names if re.match(rf'{C}[^/]+/(content|src)/', n)]
    old_layout(a.from_tree)
    return a.from_tree, [n for n in git('ls-tree', '-r', '--name-only', a.from_tree, '--', C).split('\n')
                         if re.match(rf'{C}[^/]+/(content|src)/', n)]


def kinds_of(rev):
    """Every shipped kind's folder at REV, as the old installer read them."""
    dirs, trees, paths = {}, {}, set()
    for f in git('ls-tree', '-r', '--name-only', rev, '--', C).split('\n'):
        m = re.match(rf'{C}[^/]+/content/kinds/(?:.*/)?([^/]+)\.yaml$', f)
        if not m:
            continue
        shipped = ((yaml.safe_load(show(rev, f)) or {}).get('traits') or {}).get('shipped')
        if not shipped:
            continue
        if shipped.get('dir'):
            dirs[shipped['dir']] = m.group(1)
            if shipped.get('at') == 'path':
                paths.add(m.group(1))
        elif shipped.get('in-tree'):
            trees[shipped['in-tree']] = m.group(1)
    return dirs, trees, paths


def place(root, tree, address, kind=None):
    """PackLayout.fileOf, in Python: the address's file in the pack rooted at `root`."""
    end = f'.{kind}.yaml' if tree == 'documents' else '.yaml'
    if address == root:
        return f'{tree}{end}'
    if address.startswith(root + '/'):
        return f'{tree}{address[len(root):]}{end}'
    _, ground, *rest = address.split('/')
    return f"elsewhere/{ground}/{tree}/{'/'.join(rest)}{end}" if rest else f'elsewhere/{ground}/{tree}{end}'


def build_map(rev, files):
    dirs, trees, at_path = kinds_of(rev)
    roots, out = {}, {}
    for f in files:
        _, _, pack, top, *rest = f.split('/')
        if pack not in roots:
            m = yaml.safe_load(show(rev, f'{C}{pack}/pack.yaml'))
            roots[pack] = m.get('root') or f"/{m['id']}"
        root, rel = roots[pack], '/'.join(rest)
        if top == 'src':
            out[f] = f'{C}{pack}/source/{rel}'
            continue
        stem, folders = re.sub(r'\.(yaml|md|msh)$', '', rel), rest[:-1]
        named = lambda: yaml.safe_load(show(rev, f))['path']
        in_tree = next((d for i, d in reversed(list(enumerate(folders)))
                        if d in trees and (i == 0 or folders[i - 1] != 'idea')), None)
        nested = len(folders) > 1 and folders[0] not in dirs and folders[0] not in trees and folders[1] in dirs
        if rel == 'quantity/quantity-tags.yaml':
            new = 'quantity-tags.yaml'
        elif rel.endswith('.md'):
            assert folders[0] == 'wiki' and len(rest) == 3, f
            new = place(root, 'documents', f'/{stem}', 'wiki')
        elif folders and folders[0] == 'settings':
            new = f'documents/{stem}.settings.yaml'
        elif folders and folders[0] == 'subjects':
            new = place(root, 'documents', named(), 'subject')
        elif folders and folders[0] == 'kinds':
            new = f'documents/{stem}.kind.yaml'
        elif folders and (folders[0] in dirs or nested):
            kind = dirs[folders[0] if folders[0] in dirs else folders[1]]
            new = place(root, 'documents', named() if kind in at_path else f'{root}/{stem}', kind)
        elif in_tree:
            new = place(root, 'documents', f'/{stem}', trees[in_tree])
        else:
            new = place(root, 'content', f'/{stem}')
        out[f] = f'{C}{pack}/{new}'
    back = {}
    for o, n in out.items():
        if n.lower() in back:
            sys.exit(f'two files for one place: {o} and {back[n.lower()]} → {n}')
        back[n.lower()] = o
    return out


def block(text):
    """A text as a YAML literal block, exactly."""
    if '\r' in text or re.search(r'[\x00-\x08\x0b-\x1f\x7f\u0085\u2028\u2029\ufeff]', text):
        raise ValueError('a character no block can hold')
    end = '' if text.endswith('\n') and not text.endswith('\n\n') else '+' if text.endswith('\n') else '-'
    first = next((ln for ln in text.split('\n') if ln.strip()), '')
    hint = '2' if first.startswith(' ') else ''
    lines = text[:-1].split('\n') if text.endswith('\n') else text.split('\n')
    return f'|{hint}{end}\n' + '\n'.join('  ' + ln if ln else '' for ln in lines) + '\n'


def wrap(old, new):
    text = open(new, encoding='utf-8', newline='').read()
    if old.endswith('.msh'):
        out, key, want = f'source: {block(text)}', 'source', text
    else:
        m = re.match(r'---\n(.*?)\n---\n?(.*)\Z', text, re.S)
        if not m:
            return False  # already a page in its new shape
        front = yaml.safe_load(m.group(1))
        assert 'body' not in front, old
        out, key, want = f'{m.group(1)}\nbody: {block(m.group(2))}', 'body', m.group(2)
    assert yaml.safe_load(out)[key] == want, f'{old}: the text does not come back the same'
    open(new, 'w', encoding='utf-8', newline='').write(out)
    return True


def text_edits(mapping, write):
    """Old whole paths, and `<pack>/src` folders, wherever a tracked text file names one."""
    short = {o[len(C):]: n[len(C):] for o, n in mapping.items()}
    packs = '|'.join(sorted({o.split('/')[0] for o in short}, key=len, reverse=True))
    whole = re.compile(rf'(?<![\w-])((?:{packs})/(?:content|src)/[\w./@+-]*[\w])')
    spec = re.compile(rf'(@saxonberg/content-(?:{packs}))/src(?=[/"\'`])')
    folder = re.compile(rf'(content/(?:{packs}))/src(?=[/"\'`\s)]|$)', re.M)
    touched, dangling = {}, []
    for f in git('ls-files').split('\n'):
        if not f or f.startswith('tools/pack-folders/') or f.endswith(('.png', '.lock', 'pnpm-lock.yaml', '.ico', '.woff2')):
            continue
        if not os.path.isfile(f) or os.path.islink(f):
            continue
        try:
            s = open(f, encoding='utf-8', newline='').read()
        except UnicodeDecodeError:
            continue
        if '/content/' not in s and '/src' not in s:
            continue
        def one(m):
            p = m.group(1)
            for end in ('', '.ts', '.yaml'):
                if p + end in short:
                    n = short[p + end]
                    return n[:-len(end)] if end else n
            if re.match(r'[^/]+/src/', p):
                return re.sub(r'^([^/]+)/src/', r'\1/source/', p)
            dangling.append((f, p))
            return p
        t = folder.sub(r'\1/source', spec.sub(r'\1/source', whole.sub(one, s)))
        if t != s:
            touched[f] = t
    if write:
        for f, t in touched.items():
            if f not in LISTS:
                open(f, 'w', encoding='utf-8', newline='').write(t)
    return touched, dangling


def main():
    p = argparse.ArgumentParser()
    for x in ('plan', 'move', 'wrap', 'text', 'lists', 'dangling'):
        p.add_argument(f'--{x}', action='store_true')
    p.add_argument('--from-tree'); p.add_argument('--added')
    a = p.parse_args()
    os.chdir(git('rev-parse', '--show-toplevel').strip())
    rev, files = old_files(a)
    mapping = build_map(rev, files)
    if a.plan:
        json.dump(mapping, open(MAP, 'w'), indent=0)
        away = [n for n in mapping.values() if '/elsewhere/' in n]
        fix = [n for n in away if n.startswith(f'{C}test-fixtures/')]
        print(f'{len(mapping)} files · {len(away)} elsewhere, {len(fix)} of them test-fixtures, '
              f'{len(away) - len(fix)} counted in {len({n.split("/")[2] for n in away} - {"test-fixtures"})} packs')
    if a.move:
        todo = []
        for o, n in mapping.items():
            if os.path.exists(o) and os.path.exists(n): sys.exit(f'at both places: {o} and {n}')
            if os.path.exists(o): todo.append((o, n))
            elif not os.path.exists(n): sys.exit(f'at neither place: {o} → {n}')
        # One index write for all of them: eight thousand `git mv` would be eight thousand.
        index = {l.split('\t', 1)[1]: l.split('\t', 1)[0].split() for l in git('ls-files', '-s', '--', C).split('\n') if l}
        feed = []
        for o, n in todo:
            mode, sha, _ = index[o]
            feed += [f'0 {"0" * 40}\t{o}', f'{mode} {sha}\t{n}']
            os.makedirs(os.path.dirname(n), exist_ok=True)
            os.rename(o, n)
        subprocess.run(['git', 'update-index', '--index-info'], input='\n'.join(feed) + '\n', text=True, check=True)
        for o, _ in todo:
            d = os.path.dirname(o)
            while d.count('/') > 2 and os.path.isdir(d) and not os.listdir(d):
                os.rmdir(d); d = os.path.dirname(d)
        print(f'{len(todo)} moved')
    if a.wrap:
        print(sum(wrap(o, n) for o, n in mapping.items() if o.endswith(('.md', '.msh'))), 'wrapped')
        for pack in sorted({o.split('/')[2] for o in mapping}):
            f = f'{C}{pack}/pack.yaml'; s = open(f).read()
            if not re.search(r'^root:', s, re.M):
                open(f, 'w').write(re.sub(r'^(id: *(\S+)\n)', r'\1root: /\2\n', s, count=1, flags=re.M)); print('root:', pack)
    if a.text or a.dangling or a.lists:
        known = mapping
        if a.added:
            base = a.added.split('..')[0]
            known = {**build_map(base, [n for n in git('ls-tree', '-r', '--name-only', base, '--', C).split('\n')
                                        if re.match(rf'{C}[^/]+/(content|src)/', n)]), **mapping}
        touched, dangling = text_edits(known, a.text)
        if a.lists:
            for f in LISTS & set(touched): open(f, 'w').write(touched[f])
        print(f'{len(touched)} files name an old path · {len(dangling)} names with no file')
        if a.dangling:
            for f, x in dangling: print(f'  {f}: {x}')


main()
