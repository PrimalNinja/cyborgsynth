# keys.py - the key list for cpcrt: python3 keys.py <start second> L:NAME (f8, load) S:NAME (f7, save) K<n> (a CPC key) W<n> (wait), ... ; prints keys|seconds
import sys
M=dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',[69,54,62,61,58,53,52,44,35,45,37,36,38,46,34,27,67,50,60,51,42,55,59,63,43,71,32,64,65,57,56,49,48,41,40,33]))
FK={'L':11,'S':10}  # f8, f7
t=float(sys.argv[1]);o=[]
def p(k,g=.4):
    global t
    o.append('%.2f:+%d;%.2f:-%d'%(t,k,t+.12,k)); t+=.12+g
for a in sys.argv[2:]:
    if a[0]=='W': t+=float(a[1:]); continue
    if a[0]=='K': p(int(a[1:])); continue
    p(FK[a[0]],1.5)
    for c in a[2:]: p(M[c])
    p(18,4)
print(';'.join(o)+'|%.1f'%(t+1))
