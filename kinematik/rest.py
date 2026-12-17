# Mola: ön kollar masada, eller önde birleşik. Omuz XYZ + dirsek; masa üstü y=0.79, ön kenar z=0.275
import numpy as np
rs=np.random.default_rng(3)
def Rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
PIV=np.array([0,0.48,0.58])
def fk(lean,side,sx,sy,sz,e):
    T=Rx(lean); sh=T@np.array([side*0.205,0.46,0])+PIV
    R=T@Rx(sx)@Ry(sy)@Rz(sz)
    el=sh+R@np.array([0,-0.27,0])
    R2=R@Rx(e)
    hand=el+R2@np.array([0,-0.265,0])
    fore=[el+R2@np.array([0,-0.25*k/8,0]) for k in range(9)]
    # avuç normali (elin -z yönü yerel) aşağı baksın: yerel x ekseni (avuç genişliği) yatay olsun
    across=R2@np.array([1,0,0])
    return sh,el,hand,fore,across
lean=-0.12
for side in (1,-1):
    tgt_hand=np.array([side*0.04,0.845,0.1])
    best=None
    for _ in range(500000):
        sx,sy,sz,e=rs.uniform(0,2),rs.uniform(-1.5,1.5),rs.uniform(-1.6,1.6),rs.uniform(0,2.5)
        sh,el,h,fore,ac=fk(lean,side,sx,sy,sz,e)
        # ön kol masaya paralel ve yüzeyin üstünde
        lows=[p[1] for p in fore if p[2]<0.275]
        pen=sum(max(0,0.835-y) for y in lows)*2
        flat=abs(el[1]-0.845)
        cost=2*np.linalg.norm(h-tgt_hand)+flat+pen+0.3*abs(ac[1])+0.5*abs(abs(el[0])-0.19)+0.5*max(0,el[2]-0.36)
        if best and cost>=best[0]: continue
        best=(cost,round(sx,3),round(sy,3),round(sz,3),round(e,3),el.round(3),h.round(3),round(min(lows) if lows else 9,3))
    print('sağ' if side>0 else 'sol', best)
