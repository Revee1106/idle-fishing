M32=0xffffffff
def u32(x): return x & M32
def imul(a,b): return u32(a*b)
def fnv1a32(text):
    h=0x811c9dc5
    b=text.encode('utf-8')
    for byte in b:
        h=u32(h^byte); h=imul(h,0x01000193)
    return h, b
def mix32(z):
    v=u32(z); v=imul(v^(v>>16),0x85ebca6b); v=imul(v^(v>>13),0xc2b2ae35); v=u32(v^(v>>16)); return v
def derive(rs,name):
    z=u32(rs^fnv1a32(name)[0]); w=[]
    for _ in range(4):
        z=u32(z+0x9e3779b9); w.append(mix32(z))
    if all(x==0 for x in w): w[0]=1
    return w
names=["wait","\u9493\u9c7c","fish\u00e9","\u73af\u5883\u00b7\u6d4b\u8bd5"]
for n in names:
    f,bs=fnv1a32(n)
    print("NAME_ESC", n.encode('unicode_escape').decode(), "UTF8HEX", bs.hex(), "FNV", f)
print("D1", derive(0x12345678,"\u9493\u9c7c"))
print("D2", derive(0xffffffff,"fish\u00e9"))
print("D3", derive(0,"\u73af\u5883\u00b7\u6d4b\u8bd5"))
