"""Convert OSM extracts in data/ to the game's world frame.
World frame: origin = centre of Naqsh-e Jahan, +x = square's east side, -z = square's north end
(the square's long axis is bearing 349 deg, i.e. 11 deg west of true north). 1 unit = 1 m."""
import json,math,sys
LAT0,LON0=32.6575,51.6778          # reference point given by user
C=(-35.0,36.5)                      # measured square centre relative to reference (E,N)
BRG=math.radians(349.0)
A=(math.sin(BRG),math.cos(BRG)); E_=(A[1],-A[0])
def en(lat,lon): return ((lon-LON0)*111320*math.cos(math.radians(LAT0)),(lat-LAT0)*110574)
def world(lat,lon):
    e,n=en(lat,lon); e-=C[0]; n-=C[1]
    u=e*E_[0]+n*E_[1]; v=e*A[0]+n*A[1]
    return [round(u,1),round(-v,1)]
def load(f):
    d=json.load(open(f)); return d,{e['id']:(e['lat'],e['lon']) for e in d['elements'] if e['type']=='node'},{e['id']:e for e in d['elements'] if e['type']=='way'}
out={}
d,n,w=load('data/square.json')
poly=lambda ids:[world(*n[i]) for i in ids if i in n]
rel={e['id']:e for e in d['elements'] if e['type']=='relation'}
out['lawns']=[poly(w[m['ref']]['nodes']) for m in rel[7537587]['members'] if m['ref'] in w]
out['pool']=poly(w[520926272]['nodes'])
out['shahOuter']=[poly(w[m['ref']]['nodes']) for m in rel[1627974]['members'] if m['role']=='outer' and m['ref'] in w]
out['shahInner']=[poly(w[m['ref']]['nodes']) for m in rel[1627974]['members'] if m['role']=='inner' and m['ref'] in w]
out['lotfollah']=poly(w[244271852]['nodes']); out['aliqapu']=poly(w[807478006]['nodes'])
out['qeysarieh']=[poly(w[m['ref']]['nodes']) for m in rel[3366393]['members'] if m['ref'] in w]
out['squareOutline']=[poly(w[m['ref']]['nodes']) for m in rel[15540548]['members'] if m['ref'] in w]
skip={807478006,244271852}
relways={m['ref'] for r in rel.values() for m in r['members'] if m['type']=='way'}
out['buildings']=[{'p':poly(e['nodes']),'name':e['tags'].get('name:en') or e['tags'].get('name','')} for e in d['elements'] if e['type']=='way' and 'building' in e.get('tags',{}) and e['id'] not in skip]
for rid in (11133242,11133243,5725269,5725270):
    for m in rel[rid]['members']:
        if m['role']=='outer' and m['ref'] in w: out['buildings'].append({'p':poly(w[m['ref']]['nodes']),'name':rel[rid]['tags'].get('name','arcade')})
out['roads']=[{'p':poly(e['nodes']),'t':e['tags']['highway']} for e in d['elements'] if e['type']=='way' and e.get('tags',{}).get('highway') in('primary','secondary','tertiary','residential','pedestrian','footway','living_street','service') and not e['tags'].get('area')]
d,n,w=load('data/khaju.json'); out['khaju']=[world(*n[i]) for i in w[757378378]['nodes']]
d,n,w=load('data/sio.json'); out['siosepol']=[world(*n[i]) for i in w[757378380]['nodes']]
json.dump(out,open('src/geo.json','w'),separators=(',',':'))
bb=lambda p:(min(q[0] for q in p),max(q[0] for q in p),min(q[1] for q in p),max(q[1] for q in p))
for k in('pool','lotfollah','aliqapu','khaju','siosepol'): print(k,bb(out[k]))
for p in out['squareOutline']: print('outline',bb(p))
for p in out['shahOuter']: print('shahOuter',bb(p))
for p in out['qeysarieh']: print('qeys',bb(p), len(p))
print('lawns',len(out['lawns']),'bld',len(out['buildings']),'roads',len(out['roads']))
for b in out['buildings']:
    if b['name'] in('arcade',): print(b)
print('qeys outer',out['qeysarieh'][0])
