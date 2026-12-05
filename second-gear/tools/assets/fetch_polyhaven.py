#!/usr/bin/env python3
"""Download the CC0 assets from Poly Haven (polyhaven.com) used by the 3D scenes.
Usage: fetch_polyhaven.py RAWDIR    then optimize.sh packs them into assets/ph/."""
import json, os, sys, urllib.request

RAW = sys.argv[1]
API = 'https://api.polyhaven.com/files/'
HDRIS = {'kloofendal_48d_partly_cloudy_puresky': '1k', 'studio_small_08': '1k'}
TEXTURES = ['asphalt_02', 'concrete_pavers', 'garage_floor', 'asphalt_04', 'leafy_grass', 'container_side',
            'yellow_plaster', 'white_stucco', 'clay_roof_tiles_02', 'corrugated_iron_02', 'painted_metal_shutter',
            'concrete_wall_008', 'brick_wall_02', 'concrete_floor_02', 'rectangular_facade_tiles']
MODELS = ['street_lamp_01', 'street_lamp_02', 'rollershutter_door', 'modular_chainlink_fence', 'exterior_aircon_unit',
          'fire_hydrant', 'metal_trash_can', 'security_light', 'flood_lights', 'utility_box_01', 'concrete_road_barrier',
          'old_tyre', 'metal_tool_chest', 'mounted_fluorescent_lights', 'tree_small_02', 'shrub_01', 'shrub_03',
          'planter_box_01', 'water_manhole_cover', 'modular_urban_apartments_facade', 'covered_car', 'Barrel_01',
          'cardboard_box_01', 'metal_toolbox', 'industrial_wall_lamp', 'rusted_wheel_rim_01', 'hand_truck',
          'painted_wooden_bench', 'planter_box_02', 'trashbag', 'security_camera_01', 'utility_box_02', 'outdoor_table_chair_set_01', 'wooden_picnic_table', 'tool_cart', 'portable_welding_cart', 'rusted_wheel_rim_02', 'Barrel_02', 'propane_tank', 'WetFloorSign_01', 'wooden_crate_01', 'metal_jerrycan', 'garden_gnome', 'industrial_pastic_container', 'plastic_monobloc_chair_01', 'tire_pump']

def get(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={'User-Agent': 'second-gear-assets/1.0'})
    with urllib.request.urlopen(req, timeout=300) as r, open(path, 'wb') as f: f.write(r.read())

def files(i):
    with urllib.request.urlopen(urllib.request.Request(API + i, headers={'User-Agent': 'second-gear-assets/1.0'}), timeout=60) as r:
        return json.load(r)

for h, res in HDRIS.items():
    get(files(h)['hdri'][res]['hdr']['url'], f'{RAW}/hdri/{h}.hdr'); print('hdri', h, flush=True)
for t in TEXTURES:
    f = files(t)
    for m, key in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')):
        if m in f: get(f[m]['1k']['jpg']['url'], f'{RAW}/tex/{t}_{key}.jpg')
    print('tex', t, flush=True)
for m in MODELS:
    g = files(m)['gltf']['1k']['gltf']
    get(g['url'], f'{RAW}/models/{m}/{m}.gltf')
    for rel, v in g.get('include', {}).items(): get(v['url'], f'{RAW}/models/{m}/{rel}')
    print('model', m, flush=True)
