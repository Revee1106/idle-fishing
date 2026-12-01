# Independent Python reference for doc 19 §3 PRNG. Used to produce golden vectors
# that the TypeScript implementation is checked against (not self-generated).
M32 = 0xffffffff
def u32(x): return x & M32
def rotl(x,k): return u32((x<<k)|(x>>(32-k)))
def imul(a,b): return u32(a*b)  # exact product then mod 2^32

def fnv1a32(text):
    h = 0x811c9dc5
    for byte in text.encode('utf-8'):
        h = u32(h ^ byte)
        h = imul(h, 0x01000193)
    return h

def mix32(z):
    v = u32(z)
    v = imul(v ^ (v>>16), 0x85ebca6b)
    v = imul(v ^ (v>>13), 0xc2b2ae35)
    v = u32(v ^ (v>>16))
    return v

def derive(rootSead, name):
    z = u32(rootSead ^ fnv1a32(name))
    words=[]
    for _ in range(4):
        z = u32(z + 0x9e3779b9)
        words.append(mix32(z))
    if all(w==0 for w in words): words[0]=1
    return words

def next32(s):
    r = imul(rotl(imul(s[1],5),7),9)
    t = u32(s[1]<<9)
    s2 = u32(s[2]^s[0]); s3 = u32(s[3]^s[1])
    s1 = u32(s[1]^s2); s0 = u32(s[0]^s3)
    s2 = u32(s2^t); s3 = rotl(s3,11)
    s[:] = [s0,s1,s2,s3]
    return r

def nextu53(s):
    a = next32(s); b = next32(s)
    hi = a>>5; lo = b>>6
    return (hi*67108864 + lo)/9007199254740992.0

print("== RNG-01 state [1,2,3,4] ==")
s=[1,2,3,4]; seq=[next32(s) for _ in range(5)]
print("next32x5:", seq); print("final:", s)

print("== fnv1a32 ==")
for t in ["wait","species","individual","capture","personal-event","钓鱼","环境·测试"]:
    print(repr(t), fnv1a32(t))

print("== deriveStreamWords ==")
for rs,name in [(0,"wait"),(0,"species"),(0xffffffff,"wait"),(305419896,"钓鱼")]:
    print(rs, repr(name), derive(rs,name))

print("== nextU53 sequence from derive(12345,'capture') ==")
st = derive(12345,"capture"); us=[nextu53(st) for _ in range(3)]
print("u53x3:", [repr(u) for u in us]); print("state after 6 next32:", st)

print("== next32x6 from derive(12345,'capture') fresh ==")
st2 = derive(12345,"capture"); print([next32(st2) for _ in range(6)]); print("final:", st2)

print("== u53 formula boundaries ==")
print("u53(0,0) =", (0*67108864+0)/9007199254740992.0)
print("u53(max,max) =", repr(((0xffffffff>>5)*67108864 + (0xffffffff>>6))/9007199254740992.0), "1-2^-53=", repr(1-2**-53))
