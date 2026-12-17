import numpy as np
def Rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def hand(lean,sx,sz,e):
    pivot=np.array([0,0.48,0.58]); sh=Rx(lean)@np.array([0.205,0.46,0])+pivot
    R=Rx(lean)@Rx(sx)@Rz(sz)
    elbow=sh+R@np.array([0,-0.27,0]); h=elbow+R@Rx(e)@np.array([0,-0.30,0])  # el + kupa tutuşu
    return elbow.round(3), h.round(3)
print('uzanma  dirsek/el:', *hand(-0.12,1.34,0.42,0.45), ' kupa (masa): [0.4 0.79 0.03] tutma noktası ~y0.84')
print('içme    dirsek/el:', *hand(0.02,0.63,-0.05,2.41))
# ağız: baş pivotu gövde y0.6, ağız +0.08 yukarı, -0.105 önde
lean=0.02; mouth=Rx(lean)@np.array([0,0.6+0.08,-0.105])+np.array([0,0.48,0.58]); print('ağız:', mouth.round(3))

import itertools
def best(lean, target, rng_sx, rng_sz, rng_e):
    bestv=None
    for sx,sz,e in itertools.product(rng_sx,rng_sz,rng_e):
        el,h=hand(lean,sx,sz,e)
        d=np.linalg.norm(h-np.array(target))
        if el[1] < 0.6: continue
        if bestv is None or d<bestv[0]: bestv=(d,sx,sz,e,el,h)
    return bestv
ar=lambda a,b,n: np.round(np.linspace(a,b,n),3)
print('uzanma ->', best(-0.12,[0.40,0.845,0.03], ar(0.9,1.6,36), ar(0,0.8,41), ar(0,1.2,61)))
print('içme   ->', best(0.02,[0.03,1.085,0.40], ar(0.2,1.4,61), ar(-1.0,0.2,61), ar(1.5,3.2,86)))
print('---')
def clear(lean,sx,sz,e):
    # ön kolun masa bölgesindeki en alçak noktası
    pivot=np.array([0,0.48,0.58]); sh=Rx(lean)@np.array([0.205,0.46,0])+pivot
    R=Rx(lean)@Rx(sx)@Rz(sz); el=sh+R@np.array([0,-0.27,0]); d=R@Rx(e)@np.array([0,-0.26,0])
    pts=[el+d*k/20 for k in range(21)]
    ys=[p[1] for p in pts if p[2]<0.275 and abs(p[0])<0.85]
    return min(ys) if ys else 9
bestv=None
for sx,sz,e in itertools.product(ar(0.9,1.6,36), ar(0,0.8,41), ar(0,1.2,61)):
    el,h=hand(-0.12,sx,sz,e)
    if clear(-0.12,sx,sz,e) < 0.835: continue
    d=np.linalg.norm(h-np.array([0.40,0.85,0.03]))
    if bestv is None or d<bestv[0]: bestv=(round(d,3),sx,sz,e,el,h)
print('uzanma (masaya girmeden) ->', bestv)
print('içme ->', best(0.02,[0.07,1.08,0.40], ar(0.2,1.4,61), ar(-1.6,0.2,73), ar(1.5,3.2,86)))
print('---')
bestv=None
for sx,sz,e in itertools.product(ar(0.2,1.6,71), ar(-1.2,0.3,61), ar(1.5,3.2,86)):
    el,h=hand(0.02,sx,sz,e)
    if el[0] < 0.14 and el[2] > 0.42: continue  # dirsek gövdenin içine girmesin
    d=np.linalg.norm(h-np.array([0.08,1.08,0.40]))
    if bestv is None or d<bestv[0]: bestv=(round(d,3),sx,sz,e,el,h)
print('içme (dirsek dışarıda) ->', bestv)
