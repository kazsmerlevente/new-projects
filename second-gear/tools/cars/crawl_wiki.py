#!/usr/bin/env python3
"""Collect the generations of every car model the game uses from English Wikipedia.

For each model in articles.json: fetch the main article, follow its {{Main|...}} links to
generation articles, and read every {{Infobox automobile}}: production years, length, width,
height, wheelbase and the infobox photos. Writes gens.json (one list of generations per model).

Slow on purpose (Wikimedia rate limits): about one request every 3 seconds.
Usage: python3 crawl_wiki.py articles.json gens.json
"""
import json, re, sys, time, urllib.parse, urllib.request, os

UA = 'CarSimResearch/0.1 (https://www.mediawiki.org/wiki/User-Agent_policy; game reference fetcher)'
CACHE = os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])), 'wikicache')
os.makedirs(CACHE, exist_ok=True)


def fetch(title):
    fn = os.path.join(CACHE, re.sub(r'[^\w.-]', '_', title) + '.txt')
    if os.path.exists(fn):
        return open(fn, encoding='utf-8').read()
    url = 'https://en.wikipedia.org/wiki/Special:Export/' + urllib.parse.quote(title.replace(' ', '_'))
    for attempt in range(6):
        try:
            time.sleep(3)
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            xml = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
            m = re.search(r'<text[^>]*>(.*?)</text>', xml, re.S)
            text = m.group(1) if m else ''
            text = text.replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&amp;', '&')
            open(fn, 'w', encoding='utf-8').write(text)
            return text
        except Exception as e:
            wait = 60 * (attempt + 1)
            print(f'  retry {title}: {e} (waiting {wait}s)', flush=True)
            time.sleep(wait)
    return ''


def resolve(title):
    """Follow redirects; returns (final title, wikitext)."""
    for _ in range(3):
        t = fetch(title)
        m = re.match(r'\s*#REDIRECT\s*\[\[([^\]#|]+)', t, re.I)
        if not m:
            return title, t
        title = m.group(1).strip()
    return title, ''


def templates(text, name):
    """Yield the full text of every {{name ...}} template, with nesting handled."""
    for m in re.finditer(r'\{\{\s*' + name, text, re.I):
        depth, i = 0, m.start()
        while i < len(text) - 1:
            if text[i:i + 2] == '{{':
                depth += 1; i += 2; continue
            if text[i:i + 2] == '}}':
                depth -= 1; i += 2
                if depth == 0:
                    yield text[m.start():i]; break
                continue
            i += 1


def fields(box):
    out, depth, cur, key = {}, 0, '', None
    body = box[2:-2]
    parts, i, start = [], 0, 0
    while i < len(body):
        two = body[i:i + 2]
        if two in ('{{', '[['):
            depth += 1; i += 2; continue
        if two in ('}}', ']]'):
            depth -= 1; i += 2; continue
        if body[i] == '|' and depth == 0:
            parts.append(body[start:i]); start = i + 1
        i += 1
    parts.append(body[start:])
    for p in parts[1:]:
        if '=' in p:
            k, v = p.split('=', 1)
            out[k.strip().lower()] = v.strip()
    return out


def mm(v):
    """First length in millimetres found in an infobox value."""
    if not v:
        return None
    for m in re.finditer(r'\{\{\s*convert\s*\|\s*([\d.,]+)\s*\|\s*(mm|in|cm|m)\b', v, re.I):
        n = float(m.group(1).replace(',', ''))
        u = m.group(2).lower()
        return round(n * {'mm': 1, 'cm': 10, 'm': 1000, 'in': 25.4}[u])
    m = re.search(r'([\d,]{3,5})\s*mm', v)
    if m:
        return int(m.group(1).replace(',', ''))
    return None


def years(v):
    if not v:
        return None
    v2 = re.sub(r'<ref.*?(</ref>|/>)', '', v, flags=re.S)
    ys = [int(y) for y in re.findall(r'\b(19[5-9]\d|20[0-3]\d)\b', v2)]
    if not ys:
        return None
    end = max(ys)
    if re.search(r'present', v2, re.I):
        end = 2026
    return [min(ys), end]


def images(f):
    out = []
    for k in ('image', 'image2', 'image3', 'image4'):
        v = f.get(k)
        if v:
            m = re.search(r'([^|\[\]:=]+\.(?:jpe?g|png|webp))', v, re.I)
            if m:
                out.append(m.group(1).strip())
    return out


def gens_of(title, text):
    res = []
    for box in templates(text, 'Infobox automobile'):
        f = fields(box)
        res.append({
            'page': title, 'name': re.sub(r'\[\[|\]\]|\'\'+', '', f.get('name', '')), 'production': years(f.get('production')),
            'model_years': years(f.get('model_years')), 'body': re.sub(r'<.*?>|\[\[|\]\]', ' ', f.get('body_style', ''))[:160],
            'length': mm(f.get('length')), 'width': mm(f.get('width')), 'height': mm(f.get('height')), 'wheelbase': mm(f.get('wheelbase')),
            'images': images(f),
        })
    return res


def main():
    arts = json.load(open(sys.argv[1]))
    out = json.load(open(sys.argv[2])) if os.path.exists(sys.argv[2]) else {}
    for mid, title in arts.items():
        if mid in out:
            continue
        t0, text = resolve(title)
        gens = gens_of(t0, text)
        base = t0.split(' (')[0]
        subs = []
        for m in re.finditer(r'\{\{\s*(?:main|main article|further)\s*\|([^}]+)\}\}', text, re.I):
            for s in m.group(1).split('|'):
                s = s.strip()
                if s and '=' not in s and s not in subs and base.split()[-1].lower() in s.lower():
                    subs.append(s)
        for s in subs[:14]:
            t1, tx = resolve(s)
            gens += gens_of(t1, tx)
        out[mid] = gens
        print(f'{mid}: {len(gens)} infoboxes from {1 + len(subs[:14])} pages', flush=True)
        json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)


main()
