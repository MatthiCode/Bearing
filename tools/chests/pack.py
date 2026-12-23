from PIL import Image;import os
O='../../chests/';os.makedirs(O,exist_ok=True);D='out/';F=520;N=14
def sm(im,s): # réduction en alpha prémultiplié
    return im.convert('RGBa').resize(s,Image.LANCZOS).convert('RGBA')
for r in('commun','rare','epique'):
    L=[Image.open(f'{D}{r}-{i}.png').convert('RGBA') for i in range(N)]
    st=Image.new('RGBA',(F*N,F))
    for i,m in enumerate(L): st.paste(sm(m,(F,F)),(i*F,0)); 
    st.save(O+r+'.webp',quality=86,alpha_quality=90,method=6)
    bb=[m.getbbox() for m in L];print(r,'fermé',[round(v/1040,3) for v in bb[0]],'tout',[round(v/1040,3) for v in (min(b[0] for b in bb),min(b[1] for b in bb),max(b[2] for b in bb),max(b[3] for b in bb))])
    for k,i in((''   ,0),('-ouvert',13)):
        if k and r!='commun': continue
        m=L[i].crop(bb[i]);s=max(m.size);q=Image.new('RGBA',(s,s));q.paste(m,((s-m.width)//2,(s-m.height)//2));sm(q,(256,256)).save(O+r+'-petit'+k+'.webp',quality=88,method=6)
for f in sorted(os.listdir(O)): print(f,os.path.getsize(O+f)//1024,'Ko')
