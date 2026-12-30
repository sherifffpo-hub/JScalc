# keep an archive as it is but empty its debug sections (names and order stay, so indices in the link data stay true)
import sys
def leb(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if not c&128: return r,i
def enc(n):
    o=bytearray()
    while True:
        c=n&127; n>>=7
        if n: o.append(c|128)
        else: o.append(c); return bytes(o)
def wasm(b):
    if b[:4]!=b'\0asm': return b
    out=bytearray(b[:8]); i=8
    while i<len(b):
        k=b[i]; n,j=leb(b,i+1); body=b[j:j+n]; i=j+n
        if k==0:
            ln,q=leb(body,0); nm=body[q:q+ln].decode()
            if nm.startswith('.debug') : body=body[:q+ln]
            elif nm.startswith('reloc..debug'):
                sec,z=leb(body,q+ln); body=body[:q+ln]+enc(sec)+b'\0'
            elif nm in('producers',): body=body[:q+ln]+b'\0'
        out.append(k); out+=enc(len(body))+body
    return bytes(out)
def ar(b):
    assert b[:8]==b'!<arch>\n'; i=8; mem=[]
    while i<len(b):
        h=b[i:i+60]; n=int(h[48:58]); d=b[i+60:i+60+n]; i+=60+n+(n&1); mem.append((h,d))
    # new offsets for the symbol index: member k moves
    old=[];o=8
    for h,d in mem: old.append(o); o+=60+len(d)+(len(d)&1)
    new=[(h,d if h[:2] in(b'/ ',b'//') else wasm(d)) for h,d in mem]; pos=[];o=8
    for h,d in new: pos.append(o); o+=60+len(d)+(len(d)&1)
    mp=dict(zip(old,pos)); h,d=new[0]; assert h[:2]==b'/ '
    c=int.from_bytes(d[:4],'big'); d=d[:4]+b''.join(mp[int.from_bytes(d[4+4*k:8+4*k],'big')].to_bytes(4,'big') for k in range(c))+d[4+4*c:]; new[0]=(h,d)
    out=bytearray(b[:8])
    for h,d in new:
        out+=h[:48]+str(len(d)).ljust(10).encode()+h[58:]+d+(b'\n' if len(d)&1 else b'')
    return bytes(out)
open(sys.argv[2],'wb').write(ar(open(sys.argv[1],'rb').read()))
