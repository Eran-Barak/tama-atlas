#!/usr/bin/env python3
# Builds dist/sim-data.js: which sprite in each firmware collection plays which part in the simulators.
# It contains numbers only (sprite ids, sizes, offsets). No artwork is written anywhere.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, os, sys, numpy as np
from PIL import Image
T = HERE
ROOT = ZIP
SITE = DIST + 'art/'
cat = json.load(open(T + 'catalog.json')); R = cat['records']
PH = json.load(open(T + 'pixhash.json'))
idx = {(r['source'], r['pack'], r['id']): r for r in R}
sys.path.insert(0, T)
import align as AL
FWS = ['water', 'jade', 'tropical', 'neon', 'mylab']
A = {b: AL.align('water', b) for b in FWS[1:]}
AJ = {b: AL.align('jade', b) for b in ['tropical', 'neon', 'mylab']}
AT = {b: AL.align('tropical', b) for b in ['neon', 'mylab']}

def carry(fw, wid, base='water'):
    if wid is None: return None
    if fw == base: return wid
    m = (A if base == 'water' else AJ if base == 'jade' else AT)[fw].get(wid)
    return m[0] if m else None

# ---- roles, named once on the original firmware (ids are sprite numbers in "Water / Original") ----
ROLES_W = dict(
    font=14, digits=16, ampm=42, font8=0, title=47, lablogo=137,
    menubg=36, menubg2=45, box48=61, box24=62, box40=63, box72=64, tag72=65, tag96=68, box64=72, box40s=73, boxhdr=74, box104=75, box96=78,
    sel=38, pill=35, arrows=86, tri=88, buttons=93, new=92, sale=94, gcoin=95, gbag=96, cross=97, lock=99,
    meter=188, lab0=141, lab1=142, lab2=143, lab3=144, lab4=145, lab5=146, labframe=171,
    stars=671, stars2=672, stars3=1229, tamastar=674, burst=669, swirl=1231, flash=1245, evobg=1232, glow=1237, hearts=1244, fireworks=1246, spot=1247,
    p0=207, p1=208, p2=209, p3=210, p4=211, p5=212, p6=213, p7=214, p8=215, psad=1228,
    t0=224, t1=225, t2=226, t3=227, t4=228, t5=229, t6=230, ts0=1315, ts1=1316, ts2=1317, ts3=1318, ts4=1319, ts5=1320, ts6=1321,
    eggbang=1226, shards=1227, ring=1223, bigswirl=1222, rocket=1313, rocketsm=1323, flame=1324,
    poop=679, poopmd=1138, pooplg=1139, tank=730,
    cleaner=1234, cleanersm=1407, hunter=1193, flock=1249, flockbg=1248, dust=1250, chef=1188, chefsm=1189, shiro=1195, cheer=1192, ufo=1196, shiroufo=1197,
    grim=1199, grimsm=1198, angel=1200, angelbig=1201,
    cloud=1184, rain=1136, tub=724, glass=725, sponge=1240, brush=1239, bubbles=1254,
    e_sparkle=1140, e_heart=1148, e_heartbig=1149, e_note=1146, e_sun=1150, e_q=1152, e_anger=1154, e_sweat=1156, e_excl=1158, e_exclbig=1159, e_scribble=1162,
    e_steam=1164, e_drops=1166, e_zzz=1170, e_bolt=1171, e_skull=1176, e_shock=1177, e_star=1262,
    cellbg=704, organelles=705, vitamin=707, germ=708, ic_spiral=721, ic_rice=722, ic_sun=723, cellbig=132,
    gift=1272, cake=1271, santa=1268, reindeer=1267, sleigh=1269, shootstar=1275, hbd=1279, nightsky=1276,
    warning=1426, meteor=1423, bigmeteor=1424, glove=1421, boom=1420, gheart=1422, speed=1425, spacebg=1349,
    g_arrow=1430, g_flag=1431, g_ufo=1436, g_ufosm=1432, g_beam=1433, g_up=1434, count=1342, rank=1357, star3=1358, minigame=1359, resultbg=1347, resultbg0=1346, cheerstars=1355,
    g_box=1343, g_boxsm=1344, g_panel=1345, g_face0=1427, g_face1=1428,
    th_milk=1335, th_vitamin=1336, th_meals=1337, th_poo=1338, th_dust=1339, th_meteor=1340,
    m_room=1362, m_floor=1363, m_shelf=1364, m_shelf2=1365, m_baby=1369, m_face=1368, m_bottle=1370,
    v_bg=1371, v_bar=1372, v_mark=1373, v_hero=1374, v_chute=1375, v_fluff=1376, v_imp=1377, v_cell=1378, v_pill=1379, v_bubble=1380,
    k_bg=1381, k_table=1382, k_chef=1384, k_fork=1385, k_cloche=1386, k_d0=1387, k_d1=1388, k_d2=1389, k_d3=1390, k_d4=1391, k_d5=1392, k_d6=1393, k_d7=1394,
    c_bg0=1402, c_bg1=1403, c_bg2=1404, c_bg3=1405, c_bg4=1406, c_poo=1409, c_planet=1410, c_bits=1411,
    d_shiro=1413, d_bg=1416, d_cat=1417, d_vac=1418, d_dust=1419,
    milk=1035, jelly=1090, j_red=1091, j_blue=1092, j_green=1093, j_pink=1094, j_sky=1095, j_purple=1096, j_vivid=1097, j_pastel=1098,
    s_love=1100, s_popcorn=1101, s_tea=1103, s_randomjelly=1104, s_cotton=1105, s_soda=1106, s_softserve=1102, s_donut=1119, s_cake=1120, s_pudding=1125,
    f_sandwich=1074, f_ramen=1081, f_spaghetti=1076, f_curry=1084, f_sushi=1078, f_burger=1079,
    # Outside Toy pictures matched by first-frame pixels to the named GMMan item list:
    # https://github.com/GMMan/tama-paradise-items-list/blob/main/index.md
    toy_junglegym=737, toy_ferris=738, toy_carousel=739, toy_tramp=744, toy_pool=747,
    toy_house=748, toy_sandbox=749, toy_hotspring=751, toy_mat=752, toy_ballpit=753,
    toy_bigcushion=754, toy_boxing=755, toy_drum=756, toy_wheel=757, toy_hurdle=758,
    toy_punchbag=759, toy_horse=760, toy_ball=761, toy_pot=762, toy_balloon=763,
    toy_parasol=764, toy_ring=765, toy_cushion=766, toy_strawhouse=767, toy_aquarium=768,
    toy_blanket=769, toy_tire=770, toy_hammock=771, toy_cattoy=772, toy_stump=773,
    toy_punchmachine=774, toy_mirror=775, toy_bear=776, toy_flowerpot=777, toy_cones=778,
    toy_piano=784,
)
PALS = dict(poop=[0, 1], g_flag=[0, 1], g_frame=[0, 1], m_baby=[0, 1, 2, 3, 4, 5], gheart=[0, 1], co_beam=[0, 1, 2], co_spot=[0, 1, 2], co_note=[0, 1, 2], ca_mark=[0, 1])
# roles that only exist from Jade Forest on (ids in the Jade collection)
ROLES_J = dict(g_table=1684, g_cards=1685, g_frame=1686, coin=1655, ridecloud=1650, cl_bg=1648, cl_monk=1649, cl_kite=1656, cl_goal=1651, cl_pile=1653, th_cloud=1578,
               toy_bridge=955, toy_steamer=956, toy_lotus=957, toy_gong=958, toy_ramen=959)
# from Orange Tropics / White Glacier on (ids in that collection)
ROLES_T = dict(peach=1798, th_fish=2083, th_fruit=2084, th_curling=2085, f_bg=2165, f_shell=2166, f_0=2167, f_1=2168, f_2=2169, f_3=2170, f_4=2171, f_5=2172, f_6=2173, f_open=2174,
               f_diver=2175, g_hand=2176, fr_bg=2183, fr_bg1=2184, fr_shiro=2188, fr_fruit=2191, cu_goal=2193, cu_bg=2195, cu_red=2196, cu_yel=2197, cu_ice=2198, cu_spark=2200,
               s_shiro=2234, ca_ball=2241, ca_mark=2242, ca_gauge=2243,
               toy_bigball=1361, toy_campfire=1363, toy_vines=1364, toy_rink=1366, toy_skate=1368,
               toy_icyhole=1369, toy_chillydrum=1376, toy_tparasol=1377, toy_flamingo=1378, toy_stage=1381,
               toy_banana=1386, toy_igloo=1396, toy_snowman=1400, toy_tpool=1415, toy_icecastle=1418,
               toy_iceferris=1421, toy_tcarousel=1426, toy_bigbed=1431, toy_shavedice=1439)
# Neon Planets only (ids in the Neon collection)
ROLES_N = dict(th_cloud=2383, th_fish=2384, th_fruit=2385, th_curling=2386, th_escape=2387, th_concert=2388, th_donuts=2389, th_jump=2390, th_photo=2391,
               ph_bg=2432, ph_cam=2435, ph_back=2437, ph_0=2438, ph_1=2439, ph_2=2440, ph_3=2441, ph_4=2442, ph_5=2443, ph_6=2444, ph_7=2445,
               es_swirl=2529, es_hole=2530, es_gauge=2532, es_mark=2533, es_bg=2536,
               co_bg=2537, co_beam=2539, co_spot=2540, co_crowd=2541, co_note=2542, co_shiro=2543, co_violin=2545,
               do_bg=2546, do_kuchi=2548, do_donut=2549, do_cup=2550, do_chef=2554, s_shiro=2567)
# Walking / Shirotamas, per field: [floor, obstacle, ghost, treasure]
WALK = {
    'water': dict(land=[1437, 1440, 1443, 1446], water=[1438, 1441, 1444, 1447], sky=[1439, 1442, 1445, 1448]),
    'jade': dict(forest=[1680, 1683, 1682, 1681]),
    'tropical': dict(forest=[2233, 2240, 2237, None], tropical=[2231, 2238, 2235, None], ice=[2232, 2239, 2236, None]),
    'neon': dict(cosmic=[2564, 2571, 2568, None], newtama=[2565, 2572, 2569, None], tama=[2566, 2573, 2570, None]),
}

# Hatch IDs name the 64 × 64 three-frame sheets. The smaller egg is the resting field sprite.
FIELDS = {
    'water': dict(
        land=dict(bg=list(range(1202, 1208)), map=list(range(683, 690)), hunt=[1280, 1281, 1282], face=1289, egg=1185, hatch=132),
        water=dict(bg=list(range(1208, 1214)), map=list(range(690, 697)), hunt=[1283, 1284, 1285], face=None, egg=1186, hatch=133),
        sky=dict(bg=list(range(1214, 1220)), map=list(range(697, 704)), hunt=[1286, 1287, 1288], face=None, egg=1187, hatch=134)),
    'jade': dict(
        land=dict(bg=list(range(1401, 1407)), map=list(range(829, 836)), hunt=[1488, 1491, 1493], face=1489, egg=1383, hatch=133),
        water=dict(bg=list(range(1407, 1413)), map=list(range(836, 843)), hunt=[1494, 1495, 1496], face=None, egg=1384, hatch=134),
        sky=dict(bg=list(range(1413, 1419)), map=list(range(843, 850)), hunt=[1497, 1498, 1499], face=None, egg=1385, hatch=135),
        forest=dict(bg=list(range(1419, 1425)), map=list(range(850, 857)), hunt=[1506, 1509, 1510], face=1507, egg=1386, hatch=136)),
    'tropical': dict(
        forest=dict(bg=list(range(1890, 1896)), map=list(range(1118, 1125)), wide=list(range(1125, 1132)), hunt=[1995, 1998, 1999], face=1996, egg=1855, hatch=138),
        tropical=dict(bg=list(range(1896, 1902)), map=list(range(1132, 1139)), wide=list(range(1139, 1146)), hunt=[2001, 2004, 2005], face=2002, egg=1856, hatch=139),
        ice=dict(bg=list(range(1902, 1908)), map=list(range(1146, 1153)), wide=list(range(1153, 1160)), hunt=[2007, 2010, 2011], face=2008, egg=1857, hatch=140)),
    'neon': dict(
        cosmic=dict(bg=[191] * 6, map=list(range(1317, 1324)), wide=list(range(1324, 1331)), hunt=[2317, 2320, 2322], face=2318, egg=2220, hatch=147),
        newtama=dict(bg=[192] * 6, map=list(range(1331, 1338)), wide=list(range(1338, 1345)), hunt=[2323, 2324, 2325], face=None, egg=2221, hatch=148),
        tama=dict(bg=[193] * 6, map=list(range(1345, 1352)), wide=list(range(1352, 1359)), hunt=[2326, 2327, 2328], face=None, egg=2222, hatch=149)),
}

def q565(a):
    a = a.astype(np.uint32)
    v = ((a[..., 0] >> 3) << 11) | ((a[..., 1] >> 2) << 5) | (a[..., 2] >> 3)
    return np.where(a[..., 3] > 0, v + 1, 0)

def frame0(fw, sid):
    r = idx[(fw, 'main', sid)]
    im = np.array(Image.open(ROOT + r['sheets'][0]).convert('RGBA'))
    return im[:r['height'], :r['width']]

def match_site(fw, path, cands, scale=1):
    """Find the firmware sprite whose first frame equals a picture the guide already shows."""
    im = Image.open(path).convert('RGBA')
    if scale != 1: im = im.resize((im.size[0] // scale, im.size[1] // scale), Image.NEAREST)
    q = q565(np.array(im))
    for r in cands:
        if (r['width'], r['height']) != (q.shape[1], q.shape[0]): continue
        if (q565(frame0(fw, r['id'])) == q).all(): return r['id']
    return None

def match_fuzzy(fw, path, cands):
    """Icons the guide shows enlarged: compare shapes after shrinking back, and take the clear winner."""
    im = Image.open(path).convert('RGBA'); bb = im.getbbox(); im = im.crop(bb)
    best = (0, None)
    for r in cands:
        f0 = Image.fromarray(frame0(fw, r['id'])); cb = f0.getbbox()
        if cb is None: continue
        c = f0.crop(cb)
        if abs(c.size[0] / c.size[1] - im.size[0] / im.size[1]) > 0.18: continue
        small = np.array(im.resize(c.size, Image.NEAREST)).astype(np.int32); a = np.array(c).astype(np.int32)
        both = (small[..., 3] > 0) == (a[..., 3] > 0)
        close = (np.abs(small[..., :3] - a[..., :3]).sum(axis=2) < 40) | (a[..., 3] == 0)
        sc = (both & close).mean()
        if sc > best[0]: best = (sc, r['id'])
    return best[1] if best[0] > 0.72 else None

def enc(sh, n, noface=()):
    s = ''
    for k in range(n):
        v = sh[k] if k < len(sh) else None
        if v is None or k in noface: s += '..'
        else: s += chr(97 + max(0, min(16, v[0] + 8))) + chr(97 + max(0, min(16, v[1] + 8)))
    return s

out = dict(v=1, geom={}, pals=PALS, rigs=[], fw={})
rig_index = {}
FWG = {}
def geom(role, fw, sid):
    r = idx[(fw, 'main', sid)]; g = [r['width'], r['height'], r['frames']]
    if role in out['geom'] and out['geom'][role] != g:
        # The same part with a different number of frames in a later firmware: keep it, with its own geometry.
        if out['geom'][role][:2] == g[:2]: FWG.setdefault(fw, {})[role] = g; return None
        return g
    out['geom'].setdefault(role, g); return None

report = []
for fw in FWS:
    F = dict(chars={}, roles={}, fields={}, foods={}, g={})
    # characters
    cm = json.load(open(T + 'charmap_%s.json' % fw))
    res = {r['id']: r for r in json.load(open(T + 'chars_%s.json' % fw)) if r['id']}
    for cid in sorted(cm):
        c = cm[cid]
        rig = [c['eo'][0], c['eo'][1], c['mo'][0] if c['mo'] else None, c['mo'][1] if c['mo'] else None, enc(c['bf'], 20, (14, 15, 16, 17)),
               c['se'][0], c['se'][1], c['sm'][0] if c['sm'] else None, c['sm'][1] if c['sm'] else None, enc(c['sf'], 24, (20, 21))]
        key = json.dumps(rig)
        if key not in rig_index: rig_index[key] = len(out['rigs']); out['rigs'].append(rig)
        F['chars'][cid] = [c['g'][0], rig_index[key]]
    # roles
    for role, wid in ROLES_W.items():
        sid = carry(fw, wid)
        if sid is None: continue
        g = geom(role, fw, sid)
        if g is None: F['roles'][role] = sid
        else: report.append('%s: role %s geometry differs (%s) - dropped' % (fw, role, g))
    if fw in ('tropical', 'neon', 'mylab'):
        for role, tid in ROLES_T.items():
            sid = carry(fw, tid, 'tropical')
            if sid is not None and geom(role, fw, sid) is None: F['roles'][role] = sid
    if fw != 'water':
        for role, jid in ROLES_J.items():
            sid = carry(fw, jid, 'jade')
            if sid is None: continue
            if geom(role, fw, sid) is None: F['roles'][role] = sid
    if fw == 'neon':
        for role, sid in ROLES_N.items():
            if (fw, 'main', sid) in idx and geom(role, fw, sid) is None: F['roles'][role] = sid
    # The same saved inventory keys name different snacks on these shells (sim-core.js).
    # GMMan's item list 6046/6047: Be Dark Green Juice and Random Boba.
    if fw in ('jade', 'tropical'):
        F['roles']['j_green'], F['roles']['s_randomjelly'] = (1331, 1332) if fw == 'jade' else (1796, 1797)
    # fields
    rs = [r for r in R if r['source'] == fw and r['pack'] == 'main']
    c16 = [r for r in rs if r['width'] == 16 and r['height'] == 16 and r['frames'] == 2]
    c32 = [r for r in rs if r['width'] == 32 and r['height'] == 32 and r['frames'] == 3]
    for fid, fd in FIELDS.get(fw, {}).items():
        d = dict(fd)
        d['cell'] = match_fuzzy(fw, SITE + 'field-cells/%s.png' % fid, c16)
        d['fc'] = [match_fuzzy(fw, SITE + 'foods/%s-%d.png' % (fid, n), c16) for n in range(3)]
        wk = WALK.get(fw, {}).get(fid)
        if wk is None and fid in WALK['water']: wk = [carry(fw, w) for w in WALK['water'][fid]]
        if wk: d['walk'] = wk
        F['fields'][fid] = d
    # foods the guide already pictures
    for f in sorted(os.listdir(SITE + 'foods')):
        key = f[:-4]
        if not (key.isdigit() or key == 'pellets'): continue
        sid = match_site(fw, SITE + 'foods/' + f, c32)
        if sid is not None: F['foods'][key] = sid
    FIX = dict(water=dict(land=dict(fc=[712, 713, 714]), water=dict(fc=[715, 716, 717]), sky=dict(fc=[718, 720, 719])),
               jade=dict(land=dict(fc=[865, 866, 867]), water=dict(fc=[868, 869, 870]), sky=dict(fc=[871, 873, 872])),
               tropical=dict(ice=dict(cell=1185)),
               neon=dict(newtama=dict(fc=[1364, 1365, 1366]),
                         cosmic=dict(planet=[247, 247, 247, 248, 248, 249, 249, 250, 250]),
                         newtama_=None, tama=dict(planet=[251, 251, 251, 251, 252, 252, 252, 252, 252])))
    for fid, d in FIX.get(fw, {}).items():
        if d and fid in F['fields']: F['fields'][fid].update(d)
    if fw == 'neon':
        F['fields']['newtama']['planet'] = [225, 237, 238, 239, 240, 241, 241, 242, 242]
        for role, sid in dict(stars=2254, stars2=2255, cleaner=2225, flock=2290, flockbg=2289).items():
            if (fw, 'main', sid) in idx and geom(role, fw, sid) is None: F['roles'][role] = sid
    F['g'] = FWG.get(fw, {})
    out['fw'][fw] = F
    print(fw, 'chars', len(F['chars']), 'roles', len(F['roles']), 'of', len(ROLES_W) + len(ROLES_J), 'fields', {k: (v['cell'], v['fc']) for k, v in F['fields'].items()}, 'foods', len(F['foods']))
    miss = [r for r in ROLES_W if r not in F['roles']]
    if miss: print('   missing roles:', miss)
for line in report: print(line)
# ---- the device font: which cell holds which character, and how wide each one is ----
FONT = {}
def put(chars, start):
    for i, ch in enumerate(chars): FONT[ch] = start + i
put('0123456789+-', 305); put('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 317); put('abcdefghijklmnopqrstuvwxyz', 343)
put('!"#$%&\'()*,./:;<=>?@[', 369); put(']^_`{|}~', 391)
FONT.update({'♥': 214, '★': 216, '♪': 218, '→': 222, '←': 223, '×': 380})
r14 = idx[('water', 'main', 14)]
fim = np.array(Image.open(ROOT + r14['sheets'][0]).convert('RGBA'))
metrics = {}
for ch, gi in FONT.items():
    cell = fim[(gi // 64) * 16:(gi // 64) * 16 + 16, (gi % 64) * 16:(gi % 64) * 16 + 16, 3] > 0
    xs = np.where(cell.any(axis=0))[0]
    metrics[ch] = [gi, int(xs.min()) if len(xs) else 0, int(xs.max() - xs.min() + 1) if len(xs) else 4]
metrics['×'][0] = FONT['*'] if '*' in FONT else metrics['×'][0]
out['font'] = metrics
for fw in FWS:
    fid = out['fw'][fw]['roles'].get('font')
    same = fid is not None and PH['%s/main/%d' % (fw, fid)] == PH['water/main/14']
    print('font in', fw, fid, 'identical' if same else 'DIFFERENT')
print('rigs', len(out['rigs']))
# ---- My Lab (its own 160 x 128 device) ----
LAB = dict(l_title=56, l_logo=132, l_room=173, l_craft=174, l_path=172, l_note=179, l_card=180, l_garden=181, l_banner=182, l_face=175,
           l_door0=166, l_door1=167, l_board=168, l_door2=169, l_door3=170, l_bg0=133, l_bg1=134, l_bg2=135, l_bg3=136, l_bg4=139, l_frame=148,
           l_shiro=1296, l_coat=1298, l_pc=165, l_egg=1640, l_basket=1638,
           l_shirobig=1295, l_coatbig=183, l_popper=184, l_ticket=188, l_dodoface=190, l_dodo=192, l_eggcrack=220, l_fthumb=1463, l_fball=1462, l_stripe=164, l_notes=141)
ML = out['fw']['mylab']
for role, sid in LAB.items():
    if ('mylab', 'main', sid) in idx and geom(role, 'mylab', sid) is None: ML['roles'][role] = sid
ML['spray'] = list(range(1399, 1409)); ML['mats'] = list(range(1473, 1503)); ML['potions'] = list(range(1409, 1414))
ML['rooms'] = [1434, 1437, 1440, 1443, 1446, 1449, 1452, 1455, 1458]
ML['labfields'] = dict(land=199, water=201, sky=203, forest=205, tropical=207, ice=209, cosmic=211, tama=213)
packs = sorted(set(r['pack'] for r in R if r['source'] == 'mylab' and r['pack'].startswith('embedded')))
names = ['Fountain', 'Swing pole', 'Balloon ride', 'Slide', 'Teacup ride', 'Ferris wheel', 'Astronaut doll', 'Panda', 'Waterfall', 'Swing set']
items = []
for i in range(10):
    pk = packs[i * 5]; last = max(r['id'] for r in R if r['source'] == 'mylab' and r['pack'] == pk)
    items.append([names[i], pk, last, 'toy'])
acc = ['Bonnet', 'Knit hat', 'Hair bow', 'Wig', 'Glasses', 'Beard', 'Flower pin', 'Ribbon', 'Charm', 'Swirl hat']
for i in range(10):
    pk = packs[50 + i]; items.append([acc[i], pk, 0, 'wear'])
for item in items:
    record = idx[('mylab', item[1], item[2])]
    item.append([record['width'], record['height']])
ML['craft'] = items
for fw in FWS:
    out['fw'][fw]['label'] = dict(water='Water / Original', jade='Jade Forest', tropical='Tropical / Glacier', neon='Neon Fields v10', mylab='MyLab Paradise v15 Dial')[fw]
os.makedirs(T + 'out', exist_ok=True); json.dump(out, open(T + 'out/simdata_raw.json', 'w'))
js = '// Generated by tools/sim-data/build_simdata.py (see the README beside it). Sprite numbers, sizes and offsets only: no artwork.\n// Each simulator reads this to know which sprite of a loaded sprite pack plays which part.\nconst SIM_DATA = ' + json.dumps(out, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(DIST + 'sim-data.js', 'w').write(js)
print('sim-data.js', len(js), 'bytes')
