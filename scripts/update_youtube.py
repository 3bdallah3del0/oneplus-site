#!/usr/bin/env python3
"""Refresh data/youtube.json: newest long-form video and 3 newest Shorts.

Sources are YouTube's own per-type playlist feeds for the channel, not a guess from a URL:
  Shorts:     UUSH<channel>  (feed title "Short videos")
  Long-form:  UULF<channel>  (feed title "Videos")
Rules (fail closed):
  * Each feed is parsed as real XML (no DOCTYPE/ENTITY) with an Atom <feed> root and the exact
    playlist id before any id is used; HTML or wrapped text is rejected.
  * Cross-type overlap is computed only between structurally valid feeds.
  * Ids must match exactly (fullmatch); a card needs a non-blank title; writes are atomic.
  * Only the first N entries needed are read; malformed entries beyond them are ignored.
  * Duplicate ids inside a feed count once.
  * Each feed must be an Atom <feed> for the expected channel, with the expected playlist id.
  * Every entry needs a valid 11-char id, the expected channel id and a parseable date.
  * An id present in BOTH type feeds is ambiguous and is dropped from both.
  * The two lists are independent: if one fails validation the last verified items for that
    list stay in the file and the other list still updates. Exit code is 1 when either failed.
Nothing here touches the network except the two feed URLs.
"""
import json, re, sys, html, os, tempfile, urllib.request, urllib.error, pathlib, datetime
import xml.etree.ElementTree as ET

CHANNEL_SUFFIX = 'Xh1YYJHior6s6rk-qeetbA'
CHANNEL = 'UC' + CHANNEL_SUFFIX
FEEDS = {'shorts': 'UUSH' + CHANNEL_SUFFIX, 'long': 'UULF' + CHANNEL_SUFFIX}
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'youtube.json'
ID = re.compile(r'[A-Za-z0-9_-]{11}')
def is_id(v): return isinstance(v, str) and ID.fullmatch(v) is not None   # fullmatch: no trailing-newline slip
ATOM = '{http://www.w3.org/2005/Atom}'
YT = '{http://www.youtube.com/xml/schemas/2015}'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; oneplus-site-youtube-refresh)'}

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as r:
        if r.status != 200:
            raise ValueError(f'HTTP {r.status}')
        return r.read().decode('utf-8')

def clean_title(t):
    t = html.unescape(t or '')
    t = re.sub(r'[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', t).strip()
    return t[:140]

def load_feed(xml, playlist):
    """Structural Atom check. Returns a list of raw entry elements (feed order) or raises ValueError.
    Requires a real XML document whose root is an Atom <feed> carrying exactly the expected
    <yt:playlistId>; HTML or Atom-looking text wrapped in other markup is rejected."""
    if not isinstance(xml, str) or re.search(r'<!(DOCTYPE|ENTITY)', xml, re.I):
        raise ValueError('not an acceptable XML document')
    try: root = ET.fromstring(xml)
    except ET.ParseError: raise ValueError('not well-formed XML')
    if root.tag != ATOM + 'feed': raise ValueError('root is not an Atom feed')
    pl = root.find(YT + 'playlistId')
    if pl is None or pl.text != playlist: raise ValueError('not the expected playlist feed')
    return root.findall(ATOM + 'entry')

def read_entry(e):
    """Return a clean item dict, or None when the entry is malformed/foreign/untitled."""
    def txt(tag):
        n = e.find(tag); return n.text if n is not None and isinstance(n.text, str) else None
    vid, ch, pub, title = txt(YT + 'videoId'), txt(YT + 'channelId'), txt(ATOM + 'published'), txt(ATOM + 'title')
    if not is_id(vid) or ch != CHANNEL or pub is None: return None
    try: datetime.datetime.fromisoformat(pub)
    except ValueError: return None
    title = clean_title(title)
    if not title: return None                       # a card with no real title is not a verified item
    return {'id': vid, 'published': pub, 'title': title}

def ids_of(entries):
    """Ids of positively validated entries only (valid id, expected channel, parseable date,
    non-blank title). Rows that fail validation never count toward cross-feed membership."""
    out = set()
    for e in entries:
        item = read_entry(e)
        if item is not None: out.add(item['id'])
    return out

def pick(entries, need, skip):
    """Walk entries newest-first; stop as soon as `need` usable items are chosen. A malformed entry
    reached before that fails closed (we could not know the true newest item). Entries after the
    needed picks are never read. Duplicate ids count once; ids in `skip` (ambiguous) are passed over."""
    picks, seen = [], set()
    for e in entries:
        if len(picks) >= need: break
        item = read_entry(e)
        if item is None: raise ValueError('malformed or foreign entry inside the needed window')
        if item['id'] in seen or item['id'] in skip: continue
        seen.add(item['id']); picks.append(item)
    return picks

def select(shorts_xml, long_xml):
    """Pure selection step. Inputs: raw feed text, or None when that feed could not be fetched.
    Order matters: each feed is structurally validated FIRST; the cross-type overlap is then
    computed only between feeds that passed, so a bad payload can never remove healthy picks."""
    res, errors, loaded = {'long': None, 'shorts': None}, [], {}
    for kind, xml in (('long', long_xml), ('shorts', shorts_xml)):
        if xml is None: errors.append(f'{kind}: feed unavailable'); continue
        try: loaded[kind] = load_feed(xml, FEEDS[kind])
        except ValueError as e: errors.append(f'{kind}: {e}')
    both = ids_of(loaded['long']) & ids_of(loaded['shorts']) if len(loaded) == 2 else set()
    for kind, need in (('long', 1), ('shorts', 3)):
        if kind not in loaded: continue
        try: items = pick(loaded[kind], need, both)
        except ValueError as e: errors.append(f'{kind}: {e}'); continue
        if len(items) < need: errors.append(f'{kind}: only {len(items)} usable item(s)'); continue
        res[kind] = items[0] if kind == 'long' else items
    res['errors'] = errors
    return res

def valid_item(x):
    if not isinstance(x, dict) or not is_id(x.get('id')): return False
    if not isinstance(x.get('published'), str) or not isinstance(x.get('title'), str) or not x['title'].strip(): return False
    try: datetime.datetime.fromisoformat(x['published'])
    except ValueError: return False
    return True

def valid_shorts(v):
    return isinstance(v, list) and len(v) == 3 and all(valid_item(x) for x in v) and len({x['id'] for x in v}) == 3

def valid_data(d):
    """Whole-file rule, applied before every write: strict types, 1 long + 3 shorts, all 4 ids distinct."""
    if not isinstance(d, dict) or not valid_item(d.get('long')) or not valid_shorts(d.get('shorts')): return False
    return d['long']['id'] not in {x['id'] for x in d['shorts']}

def atomic_write(path, text):
    """Write to a temp file in the same directory, fsync, then rename over the target."""
    path = pathlib.Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix='.youtube-', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        try: os.unlink(tmp)
        except OSError: pass
        raise

def main(out=OUT):
    raw = {}
    for kind, pl in FEEDS.items():
        try: raw[kind] = fetch(f'https://www.youtube.com/feeds/videos.xml?playlist_id={pl}')
        except (ValueError, urllib.error.URLError, OSError) as e:
            raw[kind] = None; print('WARN', kind, 'fetch failed:', e, file=sys.stderr)
    sel = select(raw['shorts'], raw['long'])
    try: old = json.loads(out.read_text(encoding='utf-8')) if out.exists() else {}
    except ValueError: old = {}
    if not isinstance(old, dict): old = {}
    old_long = old.get('long') if valid_item(old.get('long')) else None          # last verified, but only if still valid
    old_shorts = old.get('shorts') if valid_shorts(old.get('shorts')) else None
    data = {'long': sel['long'] or old_long, 'shorts': sel['shorts'] or old_shorts}
    if data['long'] and data['shorts'] and not valid_data(data):
        sel['errors'].append('combined long/shorts failed validation (overlap or bad shape); file left unchanged')
        print('not written'); data = old
    elif data['long'] and data['shorts'] and data != old:
        atomic_write(out, json.dumps(data, ensure_ascii=False, indent=2) + '\n'); print('updated')
    else:
        print('no change' if data == old else 'nothing to write (no verified data yet)')
    for e in sel['errors']: print('WARN', e, '(kept last verified)', file=sys.stderr)
    return 1 if sel['errors'] else 0

if __name__ == '__main__':
    sys.exit(main())
