// Exécute le Python de l'élève à part de la page : le vrai Python 3.14 (Pyodide, dossier py/).
// La page envoie d'abord {depart:{module,zip}} (vide la première fois), puis {id, code, entrees:[lignes], fichiers:{nom:texte}, essais:[[entrées,[attendus],[interdits]]], fonctions:[[appel,valeur]]}
import {loadPyodide} from './py/pyodide.js';
const AIDE=`
import sys, io, os, json, builtins, traceback
class _Fin(Exception): pass
class _Sortie(io.TextIOBase):
    def __init__(s): s.t=[]; s.n=0
    def writable(s): return True
    def write(s, x):
        if s.n < 40000: s.t.append(x); s.n += len(x)
        return len(x)
    def lu(s): return ''.join(s.t)
def _erreur(e):
    if isinstance(e, _Fin): return {'type': 'Entree', 'message': '', 'ligne': None}
    t = traceback.TracebackException(type(e), e, e.__traceback__)
    l = [x.rstrip() for b in t.format_exception_only() for x in b.rstrip().split('\\n')]
    r = {'type': type(e).__name__, 'message': l[-1] if l else type(e).__name__, 'ligne': None}
    if isinstance(e, SyntaxError) and e.filename == 'programme':
        r['ligne'] = e.lineno; r['extrait'] = '\\n'.join(x[4:] for x in l[1:-1])
    else:
        for f in t.stack:
            if f.filename == 'programme': r['ligne'] = f.lineno
    return r
def _dans(f, entrees, muet):
    pile = list(entrees); s = _Sortie()
    def _input(question=''):
        if not muet: print(question, end='')
        if not pile: raise _Fin()
        v = pile.pop(0)
        if not muet: print(v)
        return v
    a = sys.stdout, sys.stderr, builtins.input
    sys.stdout = sys.stderr = s; builtins.input = _input; r = err = None
    try: r = f()
    except SystemExit: pass
    except BaseException as e: err = _erreur(e)
    finally: sys.stdout, sys.stderr, builtins.input = a
    return r, s.lu(), err
def _executer(j):
    d = json.loads(j); os.chdir('/home/pyodide'); R = {'sortie': '', 'err': None, 'essais': [], 'fonctions': []}
    def lancer(entrees, muet):
        for n in os.listdir('.'):
            try: os.remove(n)
            except OSError: pass
        for n, t in (d.get('fichiers') or {}).items():
            with open(n, 'w', encoding='utf-8') as f: f.write(t)
        g = {'__name__': '__main__'}
        return (g,) + _dans(lambda: exec(compile(d['code'], 'programme', 'exec'), g), entrees, muet)[1:]
    if d.get('essais') or d.get('fonctions'):
        for x in d.get('essais') or []:
            g, s, e = lancer(x[0], True); R['essais'].append([s, e])
        if d.get('fonctions'):
            g, s, e = lancer(d.get('entrees') or [], True)
            if e: R['err'] = e; R['sortie'] = s
            else:
                for a, v in d['fonctions']:
                    def f():
                        x = eval(a, g); y = eval(v, g); n = lambda z: isinstance(z, (int, float)) and not isinstance(z, bool)
                        return [bool(abs(x - y) < 1e-6 if n(x) and n(y) else x == y), repr(x)]
                    r, s, e = _dans(f, [], True); R['fonctions'].append([r, e])
    else: g, R['sortie'], R['err'] = lancer(d.get('entrees') or [], False)
    return json.dumps(R)
`;
const ici=new URL('.',import.meta.url).href+'py/', POIDS={'pyodide.asm.wasm':9597892,'modules.json':4967110}, TOTAL=Object.values(POIDS).reduce((a,b)=>a+b), lus={};
// lit un gros fichier en annonçant l'avancement à la page
async function lire(n,type){ const r=await fetch(ici+n); if(!r.ok)throw new Error(n+' '+r.status); lus[n]=0; let dit=-1;
  return new Response(r.body.pipeThrough(new TransformStream({transform(m,c){lus[n]+=m.length;const p=Math.min(100,Math.floor(Object.values(lus).reduce((a,b)=>a+b)/TOTAL*100));if(p!==dit){dit=p;postMessage({charge:p})}c.enqueue(m)}})),{headers:{'content-type':type}}); }
// Python lit sa bibliothèque dans un zip : on le fabrique ici, sans compression, à partir de modules.json
const CRC=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n});
function zipper(m){ const enc=new TextEncoder(), L=[], bouts=[]; let pos=0;
  for(const[n,t]of[...Object.entries(m.compiles).map(([n,b])=>[n,Uint8Array.from(atob(b),c=>c.charCodeAt(0))]),...Object.entries(m.sources).map(([n,t])=>[n,enc.encode(t)])]){
    let c=~0; for(let i=0;i<t.length;i++)c=CRC[(c^t[i])&255]^(c>>>8); c=~c>>>0;
    const nom=enc.encode(n), h=new DataView(new ArrayBuffer(30)); [[0,0x04034b50,4],[4,20,2],[6,0x800,2],[12,0x5c21,2],[14,c,4],[18,t.length,4],[22,t.length,4],[26,nom.length,2]].forEach(([o,v,k])=>k===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
    bouts.push(h,nom,t); L.push([nom,c,t.length,pos]); pos+=30+nom.length+t.length; }
  const debut=pos;
  for(const[nom,c,k,o]of L){ const h=new DataView(new ArrayBuffer(46)); [[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x800,2],[14,0x5c21,2],[16,c,4],[20,k,4],[24,k,4],[28,nom.length,2],[42,o,4]].forEach(([a,v,q])=>q===4?h.setUint32(a,v,true):h.setUint16(a,v,true)); bouts.push(h,nom); pos+=46+nom.length; }
  const f=new DataView(new ArrayBuffer(22)); f.setUint32(0,0x06054b50,true); f.setUint16(8,L.length,true); f.setUint16(10,L.length,true); f.setUint32(12,pos-debut,true); f.setUint32(16,debut,true); bouts.push(f);
  return new Blob(bouts).arrayBuffer(); }
async function demarrer(d){
  const [module,z]=await Promise.all([d?.module||lire('pyodide.asm.wasm','application/wasm').then(r=>WebAssembly.compileStreaming(r)), d?.zip||lire('modules.json','application/json').then(r=>r.json()).then(zipper)]), vrai=self.fetch;
  self.fetch=async(u,o)=>/modules\.zip$/.test(u)?new Response(z.slice(0)):/asm\.wasm$/.test(u)?new Response(''):vrai(u,o);
  WebAssembly.instantiateStreaming=async(r,i)=>({module,instance:await WebAssembly.instantiate(module,i)});
  const py=await loadPyodide({indexURL:ici,stdLibURL:ici+'modules.zip',lockFileContents:{info:{abi_version:'2026_0',arch:'wasm32',platform:'emscripten_5_0_3',python:'3.14.2'},packages:{}},stdin:()=>null});
  py.runPython(AIDE); let garde={}; try{structuredClone(module);garde={module,zip:z}}catch{} postMessage({pret:1,...garde}); return py.globals.get('_executer'); }
let ok, faux; const depart=new Promise((r,j)=>{ok=r;faux=j}); depart.catch(()=>{});
const plat=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/(\d),(\d)/g,'$1.$2').replace(/\s+/g,' ').trim();
onmessage=async({data:d})=>{
  if('depart'in d)return demarrer(d.depart).then(ok,e=>{faux(e);postMessage({echec:String(e?.message||e)})});
  let f; try{f=await depart}catch(e){return postMessage({id:d.id,panne:String(e?.message||e)})}
  const R=JSON.parse(f(JSON.stringify(d))), r={id:d.id,sortie:R.sortie,err:R.err||undefined,tests:[]};
  R.essais.forEach(([s,e],i)=>{const[ent,v,x]=d.essais[i],p=plat(s),t=ent.length?'Entrées : '+ent.join(', '):'Le programme affiche le bon résultat';r.tests.push(e?{ok:false,t,err:e}:{ok:v.every(y=>p.includes(plat(y)))&&!(x||[]).some(y=>p.includes(plat(y))),t,vu:s.trim(),att:v.join(' puis ')})});
  R.fonctions.forEach(([o,e],i)=>{const[a,v]=d.fonctions[i];r.tests.push(e?{ok:false,t:a,err:e}:{ok:o[0],t:a,vu:o[1],att:v})});
  postMessage(r);
};
