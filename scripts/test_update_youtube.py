#!/usr/bin/env python3
"""Offline fixtures for update_youtube.py. Run: python3 scripts/test_update_youtube.py"""
import json, tempfile, pathlib, sys, io, contextlib, urllib.error, copy, os
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import update_youtube as u

CH = u.CHANNEL
NS = 'xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"'
def vid(i): return f'V{i:010d}'[:11]
def entry(i, day, title='t', ch=CH, v=None):
    return f'<entry><yt:videoId>{v or vid(i)}</yt:videoId><yt:channelId>{ch}</yt:channelId><title>{title}</title><published>2026-12-{day:02d}T10:00:00+00:00</published></entry>'
def feed(kind, entries, pl=None):
    return f'<?xml version="1.0" encoding="UTF-8"?><feed {NS}><yt:playlistId>{pl or u.FEEDS[kind]}</yt:playlistId><title>x</title>{"".join(entries)}</feed>'
BAD_ENTRY = '<entry><yt:videoId>BAD</yt:videoId></entry>'

SH = feed('shorts', [entry(i, 20 - i) for i in range(1, 6)])
LG = feed('long', [entry(100, 5), entry(101, 3)])
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name, extra if not cond else '')
    if not cond: fails.append(name)
def ids(x): return [i['id'] for i in x]

r = u.select(SH, LG)
check('baseline picks 1 long + 3 newest shorts', r['long']['id'] == vid(100) and ids(r['shorts']) == [vid(1), vid(2), vid(3)] and not r['errors'])

# structural Atom validation
HTML = '<html><body>Before you continue to YouTube (consent)</body></html>'
WRAPPED_HTML = '<html><body><pre>' + SH.replace('<', '&lt;') + '</pre></body></html>'
WRAPPED_XML = f'<html><body>{SH}</body></html>'
for name, payload in (('consent HTML', HTML), ('Atom text escaped inside HTML', WRAPPED_HTML), ('Atom feed nested in an HTML root', WRAPPED_XML)):
    r = u.select(payload, LG); check(f'{name} as shorts feed rejected, long still updates', r['shorts'] is None and r['long']['id'] == vid(100) and r['errors'])
    r = u.select(SH, payload); check(f'{name} as long feed rejected, shorts still update', r['long'] is None and len(r['shorts']) == 3)
check('DOCTYPE/ENTITY documents rejected', u.select('<!DOCTYPE x [<!ENTITY a "b">]>' + SH, LG)['shorts'] is None)
check('wrong namespace (plain tags, no Atom/yt ns) rejected', u.select(SH.replace(NS, ''), LG)['shorts'] is None)
r = u.select(SH, None);  check('long unavailable: shorts still update', r['long'] is None and len(r['shorts']) == 3)
r = u.select(None, LG);  check('shorts unavailable: long still updates', r['shorts'] is None and r['long']['id'] == vid(100))
r = u.select(SH, feed('long', [])); check('empty long feed: shorts update, long kept', r['long'] is None and len(r['shorts']) == 3)
check('wrong playlist id rejected', u.select(feed('shorts', [entry(i, 9) for i in range(1, 5)], pl='UUother'), LG)['shorts'] is None)
check('foreign channel entry in window rejected', u.select(feed('shorts', [entry(1, 9, ch='UCother')] + [entry(i, 9) for i in range(2, 5)]), LG)['shorts'] is None)

# duplicates, old rows, windows
check('duplicate id counted once', ids(u.select(feed('shorts', [entry(1, 9), entry(1, 9), entry(2, 8), entry(3, 7), entry(4, 6)]), LG)['shorts']) == [vid(1), vid(2), vid(3)])
r = u.select(feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7), BAD_ENTRY]), LG); check('malformed older entry (after picks) ignored', r['shorts'] and len(r['shorts']) == 3 and not r['errors'])
check('malformed entry inside window fails closed', u.select(feed('shorts', [entry(1, 9), BAD_ENTRY, entry(3, 7), entry(4, 6)]), LG)['shorts'] is None)
check('only 2 shorts fails closed', u.select(feed('shorts', [entry(1, 9), entry(2, 8)]), LG)['shorts'] is None)

# exact ids / titles
check('id with trailing newline rejected', u.select(feed('shorts', [entry(1, 9, v=vid(1) + '\n')] + [entry(i, 9) for i in range(2, 5)]), LG)['shorts'] is None)
check('is_id exact: no newline, no list, no int', not u.is_id('AAAAAAAAAAA\n') and not u.is_id(['AAAAAAAAAAA']) and not u.is_id(12345678901) and u.is_id('AAAAAAAAAAA'))
check('blank title in window fails closed', u.select(feed('shorts', [entry(1, 9, title='  ')] + [entry(i, 9) for i in range(2, 5)]), LG)['shorts'] is None)
check('titles unescaped, controls and bidi marks stripped', u.clean_title('A &amp; B\u200e\x00') == 'A & B')

# cross-type overlap
r = u.select(SH, feed('long', [entry(1, 9), entry(100, 5)]))
check('id in both valid feeds dropped from both', r['long']['id'] == vid(100) and vid(1) not in ids(r['shorts']) and len(r['shorts']) == 3)
poison = feed('long', [entry(1, 9), entry(2, 9), entry(3, 9), entry(4, 9)], pl='UUwrong')
r = u.select(SH, poison)
check('overlap with a REJECTED feed never removes healthy picks', ids(r['shorts']) == [vid(1), vid(2), vid(3)] and r['long'] is None)
r = u.select(feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7), entry(4, 6), BAD_ENTRY]), feed('long', [entry(1, 9), entry(100, 5)]))
check('overlap does not extend the window into a malformed old entry', ids(r['shorts']) == [vid(2), vid(3), vid(4)] and not any('shorts' in e for e in r['errors']))

# only positively validated rows count toward the overlap set
foreign_old = feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7), entry(100, 1, ch='UCother')])      # old foreign row with the LONG pick's id
r = u.select(foreign_old, LG)
check('older foreign-channel row does not drop the long pick', r['long']['id'] == vid(100) and ids(r['shorts']) == [vid(1), vid(2), vid(3)] and not r['errors'])
blank_old = feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7), entry(100, 1, title=' ')])
check('older blank-title row does not drop the long pick', u.select(blank_old, LG)['long']['id'] == vid(100))
bad_date_old = feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7)]).replace('</feed>', '<entry><yt:videoId>' + vid(100) + '</yt:videoId><yt:channelId>' + CH + '</yt:channelId><title>x</title><published>nope</published></entry></feed>')
check('older bad-date row does not drop the long pick', u.select(bad_date_old, LG)['long']['id'] == vid(100))
foreign_in_long = feed('long', [entry(100, 5), entry(1, 1, ch='UCother')])                                # old foreign row in the LONG feed with a short's id
check('older foreign row in long feed does not drop a short pick', vid(1) in ids(u.select(SH, foreign_in_long)['shorts']))
valid_old_overlap = feed('shorts', [entry(1, 9), entry(2, 8), entry(3, 7), entry(100, 1)])                # a VALID older row with the long pick's id is still ambiguous
check('a validated older row in both feeds still makes the id ambiguous', u.select(valid_old_overlap, LG)['long']['id'] == vid(101))

# JSON validation (write side)
good = {'long': {'id': vid(100), 'published': '2026-12-01T00:00:00+00:00', 'title': 't'}, 'shorts': [{'id': vid(i), 'published': '2026-12-01T00:00:00+00:00', 'title': 't'} for i in (1, 2, 3)]}
def mut(f):
    d = copy.deepcopy(good); f(d); return d
check('valid_data accepts a good file', u.valid_data(good))
for name, f in (('non-string id (list)', lambda d: d['long'].__setitem__('id', [vid(100)])), ('non-string id (int)', lambda d: d['shorts'][0].__setitem__('id', 12345678901)),
                ('id with trailing newline', lambda d: d['long'].__setitem__('id', vid(100) + '\n')), ('long overlapping a short', lambda d: d['long'].__setitem__('id', vid(2))),
                ('duplicate shorts', lambda d: d['shorts'][1].__setitem__('id', vid(1))), ('only 2 shorts', lambda d: d.__setitem__('shorts', d['shorts'][:2])),
                ('bad date', lambda d: d['long'].__setitem__('published', 'nope')), ('blank title', lambda d: d['shorts'][0].__setitem__('title', ' '))):
    check('rejects ' + name, not u.valid_data(mut(f)))

# end to end main()
def run(raw, old):
    d = pathlib.Path(tempfile.mkdtemp()); out = d / 'y.json'
    if old is not None: out.write_text(json.dumps(old))
    seq = iter([raw['shorts'], raw['long']])
    def fake(url):
        v = next(seq)
        if v is None: raise urllib.error.URLError('down')
        return v
    real = u.fetch; u.fetch = fake
    with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
        rc = u.main(out)
    u.fetch = real
    leftovers = [p.name for p in d.iterdir() if p.name != 'y.json']
    return rc, (json.loads(out.read_text()) if out.exists() else None), leftovers
OLD = {'long': {'id': 'OLDLONG0000', 'published': '2020-01-01T00:00:00+00:00', 'title': 'o'}, 'shorts': [{'id': f'OLDSHORT{i:03d}', 'published': '2020-01-01T00:00:00+00:00', 'title': 'o'} for i in range(3)]}
rc, d, left = run({'shorts': SH, 'long': None}, OLD); check('main: shorts refreshed, last long kept, exit 1', rc == 1 and d['long']['id'] == 'OLDLONG0000' and d['shorts'][0]['id'] == vid(1))
rc, d, left = run({'shorts': None, 'long': LG}, OLD); check('main: long refreshed, last shorts kept, exit 1', rc == 1 and d['long']['id'] == vid(100) and d['shorts'][0]['id'] == 'OLDSHORT000')
rc, d, left = run({'shorts': None, 'long': None}, OLD); check('main: both fail, file untouched, exit 1', rc == 1 and d == OLD)
rc, d, left = run({'shorts': None, 'long': None}, None); check('main: nothing verified yet writes nothing', rc == 1 and d is None)
rc, d, left = run({'shorts': SH, 'long': LG}, OLD); check('main: both ok writes, exit 0, no temp files left (atomic write)', rc == 0 and d['long']['id'] == vid(100) and not left)
OVL = {'long': {'id': vid(1), 'published': '2026-12-01T00:00:00+00:00', 'title': 'o'}, 'shorts': good['shorts']}
rc, d, left = run({'shorts': SH, 'long': None}, OVL); check('main: refreshed shorts overlapping kept long not written', rc == 1 and d == OVL)
BAD = copy.deepcopy(good); BAD['long']['id'] = [vid(100)]
rc, d, left = run({'shorts': SH, 'long': None}, BAD); check('main: corrupt old long never kept as last verified', rc == 1 and d == BAD)
# atomic write: failure mid-write leaves the old file and no temp file
t = pathlib.Path(tempfile.mkdtemp()) / 'a.json'; t.write_text('OLD')
real_replace = os.replace
def boom(*a, **k): raise OSError('disk')
os.replace = boom
try: u.atomic_write(t, 'NEW')
except OSError: pass
os.replace = real_replace
check('atomic write failure keeps old file and leaves no temp', t.read_text() == 'OLD' and [p.name for p in t.parent.iterdir()] == ['a.json'])
sys.exit(1 if fails else 0)
