#!/usr/bin/env python3
"""Download the infobox photos (500 px thumbnails) of the generations in gens.json, for reference only.
The photos are not part of the game: they stay in the output folder, with a credits list (Commons file pages).
Usage: python3 fetch_imgs.py gens.json outdir model-id [model-id ...]
"""
import hashlib, json, os, sys, time, urllib.parse, urllib.request

UA = 'CarSimResearch/0.1 (https://www.mediawiki.org/wiki/User-Agent_policy; game reference fetcher)'
gens, out = json.load(open(sys.argv[1])), sys.argv[2]
os.makedirs(out, exist_ok=True)
for mid in sys.argv[3:]:
    seen = set()
    for i, g in enumerate(gens.get(mid, [])):
        for name in g['images'][:2]:
            if name in seen:
                continue
            seen.add(name)
            fn = name.replace(' ', '_')
            h = hashlib.md5(fn.encode()).hexdigest()
            q = urllib.parse.quote(fn)
            url = f'https://upload.wikimedia.org/wikipedia/commons/thumb/{h[0]}/{h[:2]}/{q}/500px-{q}'
            dst = os.path.join(out, f'{mid}_{i:02d}_{len(seen)}.jpg')
            if os.path.exists(dst):
                continue
            for attempt in range(4):
                try:
                    time.sleep(3)
                    data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read()
                    open(dst, 'wb').write(data)
                    with open(os.path.join(out, 'credits.txt'), 'a') as f:
                        f.write(f'{os.path.basename(dst)}\thttps://commons.wikimedia.org/wiki/File:{q}\n')
                    print('ok', dst, flush=True)
                    break
                except Exception as e:
                    print('retry', name, e, flush=True)
                    time.sleep(30 * (attempt + 1))
