#!/usr/bin/env python3
"""Download the infobox photos (960 px thumbnails) of the generations in gens.json, for reference only.
The photos are not part of the game: they stay in the output folder, with a credits list (Commons file pages).
The Commons API gives each file's thumbnail address (thumb.wikimedia.org); 50 files are looked up per request.
Usage: python3 fetch_imgs.py gens.json outdir model-id [model-id ...]
"""
import json, os, sys, time, urllib.parse, urllib.request

UA = 'CarSimResearch/0.1 (https://www.mediawiki.org/wiki/User-Agent_policy; game reference fetcher)'
gens, out = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(out, exist_ok=True)


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read()


jobs = []  # (file name, destination)
for mid in sys.argv[3:]:
    seen = []
    for i, g in enumerate(gens.get(mid, [])):
        for name in g['images'][:2]:
            if name in seen:
                continue
            seen.append(name)
            dst = os.path.join(out, f'{mid}_{i:02d}_{len(seen)}.jpg')
            if not os.path.exists(dst):
                jobs.append((name, dst))

for k in range(0, len(jobs), 50):
    batch = jobs[k:k + 50]
    titles = '|'.join('File:' + n for n, _ in batch)
    url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=960&titles=' + urllib.parse.quote(titles)
    for attempt in range(6):
        try:
            info = json.loads(get(url))['query']
            break
        except Exception as e:
            print('api retry', e, flush=True)
            time.sleep(30 * (attempt + 1))
    else:
        continue
    norm = {n['from']: n['to'] for n in info.get('normalized', [])}
    pages = {p['title']: p for p in info['pages'].values()}
    for name, dst in batch:
        t = 'File:' + name
        p = pages.get(norm.get(t, t))
        if not p or 'imageinfo' not in p:
            print('missing', name, flush=True)
            continue
        ii = p['imageinfo'][0]
        src = ii.get('thumburl') or ii['url']
        for attempt in range(4):
            try:
                time.sleep(1.5)
                open(dst, 'wb').write(get(src))
                with open(os.path.join(out, 'credits.txt'), 'a') as f:
                    f.write(f"{os.path.basename(dst)}\t{ii['descriptionurl']}\n")
                print('ok', dst, flush=True)
                break
            except Exception as e:
                print('retry', name, e, flush=True)
                time.sleep(15 * (attempt + 1))
