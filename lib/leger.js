// Exécute le Python de l'élève à part de la page (MicroPython). Message : {code, entrees:[lignes], fichiers:{nom:texte}, essais:[[entrées,[attendus],[interdits]]], fonctions:[[appel,valeur]]}
import {loadMicroPython} from './micropython.js';
const AIDE=`
import sys, io
class _Fin(Exception): pass
def _lancer(code, entrees, muet):
    pile = list(entrees)
    def _input(question=''):
        if not muet: print(question, end='')
        if not pile: raise _Fin('input')
        v = pile.pop(0)
        if not muet: print(v)
        return v
    g = {'__name__': '__main__', 'input': _input, '_inv': lambda s: ''.join(reversed(s)) if isinstance(s, str) else s[::-1]}
    exec(compile(code, 'programme', 'exec'), g)
    return g
`;
let sortie='',dec=new TextDecoder();
const pret=(async()=>{const mp=await loadMicroPython({url:new URL('./micropython.wasm',import.meta.url).href,heapsize:8*1024*1024,linebuffer:false,stdout:o=>{if(sortie.length<20000)sortie+=typeof o==='string'?o:dec.decode(o,{stream:true})},stderr:()=>{}});mp.runPython(AIDE);return mp})();
pret.then(()=>postMessage({pret:1}),()=>{});
const plat=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/(\d),(\d)/g,'$1.$2').replace(/\s+/g,' ').trim();
const erreur=e=>{const m=String(e?.message??e),l=m.trim().split('\n').at(-1),n=[...m.matchAll(/File "programme", line (\d+)/g)].at(-1)?.[1];return{type:/_Fin/.test(l)?'Entree':(l.match(/^(\w+)/)||[])[1]||'Erreur',message:l,ligne:n?+n:null}};
onmessage=async({data:d})=>{
  let mp; try{mp=await pret}catch(e){return postMessage({id:d.id,panne:String(e?.message||e)})}
  const r={id:d.id,sortie:'',tests:[]}, go=(entrees,muet)=>{sortie='';dec=new TextDecoder();mp.globals.set('_c',d.code.replace(/\b([A-Za-z_]\w*)\[::-1\]/g,'_inv($1)'));mp.globals.set('_e',JSON.stringify(entrees));mp.runPython(`import json\n_g=_lancer(_c, json.loads(_e), ${muet?'True':'False'})`)};
  try{ for(const[n,t]of Object.entries(d.fichiers||{})){mp.globals.set('_n',n);mp.globals.set('_t',t);mp.runPython("with open(_n,'w') as _f:\n    _f.write(_t)")}
    if(d.essais||d.fonctions){
      for(const[e,v,x]of d.essais||[]){ try{go(e,true);const s=plat(sortie);r.tests.push({ok:v.every(y=>s.includes(plat(y)))&&!(x||[]).some(y=>s.includes(plat(y))),t:e.length?'Entrées : '+e.join(', '):'Le programme affiche le bon résultat',vu:sortie.trim(),att:v.join(' puis ')})}catch(x2){r.tests.push({ok:false,t:e.length?'Entrées : '+e.join(', '):'Exécution',err:erreur(x2)})} }
      if(d.fonctions){ go(d.entrees||[],true);
        for(const[a,v]of d.fonctions){ try{mp.globals.set('_a',a);mp.globals.set('_v',v);mp.runPython("_x=eval(_a,_g)\n_y=eval(_v,_g)\n_o=(abs(_x-_y)<1e-6 if isinstance(_x,(int,float)) and isinstance(_y,(int,float)) and not isinstance(_x,bool) and not isinstance(_y,bool) else _x==_y)\n_s=repr(_x)\n_o=1 if _o else 0");r.tests.push({ok:!!mp.globals.get('_o'),t:a,vu:mp.globals.get('_s'),att:v})}catch(e){r.tests.push({ok:false,t:a,err:erreur(e)})} } }
    }else{ go(d.entrees||[],false); r.sortie=sortie; }
  }catch(e){ r.sortie=sortie; r.err=erreur(e); }
  postMessage(r);
};
