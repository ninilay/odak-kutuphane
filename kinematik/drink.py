# Kupa ağza gelsin: omuz 3 serbestlik (x,y,z Euler XYZ) + dirsek; gövde/kafanın içinden geçmesin
import numpy as np
rs=np.random.default_rng(1)
def Rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
PIV=np.array([0,0.48,0.58])
def fk(lean,sx,sy,sz,e):
    T=Rx(lean); sh=T@np.array([0.205,0.46,0])+PIV
    R=T@Rx(sx)@Ry(sy)@Rz(sz)
    el=sh+R@np.array([0,-0.27,0])
    R2=R@Rx(e)
    hand=el+R2@np.array([0,-0.28,-0.03])   # kupa grubunun bağlandığı nokta
    fore=[el+R2@np.array([0,-0.25*k/8,0]) for k in range(9)]
    return el,hand,fore
def mouth(lean,pitch):
    return Rx(lean)@(np.array([0,0.6,0])+Rx(pitch)@np.array([0,0.08,-0.105]))+PIV
def inside_body(p):
    # gövde: y 0.48..1.04, elips x .2 z .13 (merkez z .58); kafa: küre r .13
    lean_c=0.58
    if 0.45<p[1]<1.05 and (p[0]/0.25)**2+((p[2]-lean_c)/0.18)**2<1: return True
    hc=np.array([0,1.22,0.56])
    return np.linalg.norm(p-hc)<0.16
lean,pitch=0.02,0.12
m=mouth(lean,pitch); print('ağız', m.round(3))
# kupa grubu hedefi: kupa altı grup-0.05, ağız seviyesinde ağzın ~4.5 cm önünde, tabanı ağzın 6 cm altında
target=m+np.array([0.0,-0.01,-0.05])
best=None
for _ in range(400000):
    sx,sy,sz,e=rs.uniform(-0.2,2.2),rs.uniform(-1.2,1.2),rs.uniform(-1.6,0.4),rs.uniform(0.8,2.9)
    el,h,fore=fk(lean,sx,sy,sz,e)
    d=np.linalg.norm(h-target)
    if best and d>best[0]: continue
    if inside_body(el) or any(inside_body(p) for p in fore[:-2]): continue
    best=(d,sx,sy,sz,e,el.round(3),h.round(3))
print('hedef',target.round(3)); print(best)
print('--- dirsek aşağıda')
best=None
for _ in range(600000):
    sx,sy,sz,e=rs.uniform(-0.2,2.2),rs.uniform(-1.2,1.2),rs.uniform(-1.6,0.4),rs.uniform(0.8,2.9)
    el,h,fore=fk(lean,sx,sy,sz,e)
    cost=np.linalg.norm(h-target)+0.5*max(0,el[1]-0.86)
    if best and cost>best[0]: continue
    if inside_body(el) or any(inside_body(p) for p in fore[:-2]): continue
    best=(cost,round(sx,3),round(sy,3),round(sz,3),round(e,3),el.round(3),h.round(3))
print(best)
# uzanma (masadaki kupa: grup noktası ~ (0.40, 0.84, 0.03)), y/z dönüşleri sıfır kalsın
