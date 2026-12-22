// Simulateur de réseau : commutateurs, routeurs et PC, avec une console proche de Cisco IOS.
// Sans affichage : la console 2D et la salle 3D s'en servent toutes les deux.
const Reseau=(()=>{
// ───────── adresses
const ipn=s=>{const p=String(s??'').trim().split('.');if(p.length!==4)return null;let n=0;for(const x of p){if(!/^\d{1,3}$/.test(x)||+x>255)return null;n=n*256+ +x}return n>>>0};
const ips=n=>n==null?'':[n>>>24,n>>>16&255,n>>>8&255,n&255].join('.');
const okM=n=>{if(n==null)return false;const i=~n>>>0;return((i+1)&i)===0};
const pfx=n=>{let c=0;for(let i=n>>>0;i;i=(i<<1)>>>0)c++;return c}, deP=p=>p?(-1<<(32-p))>>>0:0;
const re=(a,m)=>(a&m)>>>0, meme=(a,b,m)=>re(a,m)===re(b,m);
const mac=(d,p)=>{let h=2166136261;for(const c of d+'/'+p)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;const x=h.toString(16).padStart(8,'0');return`00d0.${x.slice(0,4)}.${x.slice(4)}`};

// ───────── appareils
const port=()=>({mode:'auto',vlan:1,natif:1,permis:null,off:false,desc:'',l:[]});
const base=()=>({secret:'',mdp:'',users:{},domaine:'',cle:0,ssh:0,crypt:0,ban:'',con:{login:'',mdp:'',l:[]},vty:{login:'',mdp:'',tr:'',l:[]},l:[],start:null});
function appareil(t,o={}){
  if(t==='sw'){const itf={};for(let i=1;i<=(o.n||8);i++)itf['Fa0/'+i]=port();itf['Gi0/1']=port();itf['Gi0/2']=port();itf.Vlan1={ip:null,mq:null,off:true,desc:'',l:[]};return{t,nom:'Switch',vlans:{1:'default'},itf,gw:null,...base()}}
  if(t==='r'){const itf={};for(let i=0;i<(o.n||2);i++)itf['Gi0/'+i]={ip:null,mq:null,off:true,desc:'',l:[]};return{t,nom:'Router',itf,routes:[],dhcp:{},excl:[],acl:{},nat:null,...base()}}
  return{t:'pc',nom:o.nom||'PC',ip:null,mq:null,gw:null,dns:null,dhcp:false,itf:{Fa0:{off:false}},...(o.srv?{srv:1}:{})};
}
// description courte d'un réseau : {SW1:['sw',8],R1:['r',2],PC1:['pc','192.168.1.10/24','192.168.1.1']}
function creer(ap,li){ const n={ap:{},li:li.map(([a,p,b,q])=>({a:[a,p],b:[b,q],ok:true}))};
  for(const[k,[t,x,g]]of Object.entries(ap)){ const A=n.ap[k]=appareil(t,typeof x==='number'?{n:x}:{nom:k,srv:/^(SRV|WEB|NAS)/.test(k)});
    if(t==='pc'){if(x==='dhcp')A.dhcp=true;else if(x){const[i,p]=x.split('/');A.ip=ipn(i);A.mq=deP(+p);A.gw=g?ipn(g):null}} else A.nom=k; }
  return n; }

// ───────── couche 1 et 2
const phys=p=>p.split('.')[0], lien=(n,d,p)=>n.li.find(l=>(l.a[0]===d&&l.a[1]===p)||(l.b[0]===d&&l.b[1]===p));
const voisin=(n,d,p)=>{const l=lien(n,d,p);return!l?null:l.a[0]===d&&l.a[1]===p?l.b:l.a};
const allume=(n,d,p)=>!n.ap[d].eteint&&!n.ap[d].itf[p]?.off&&!n.ap[d].itf[p]?.bloque;
const actif=(n,d,p)=>{const l=lien(n,d,p);if(!l||!l.ok||!allume(n,d,p))return false;const[v,q]=voisin(n,d,p);return allume(n,v,q)};
const estTrunk=(n,d,p)=>{const i=n.ap[d].itf[p];if(i.mode==='trunk')return true;if(i.mode==='access')return false;const v=voisin(n,d,p);return!!v&&n.ap[v[0]].t==='sw'&&(n.ap[v[0]].itf[v[1]].mode==='trunk'||n.ap[v[0]].itf[v[1]].mode==='desirable'||i.mode==='desirable'&&n.ap[v[0]].itf[v[1]].mode==='auto')};
const passe=(i,v)=>!i.permis||i.permis.includes(v);
function diffuse(n,d,p,tag,svi){ // toutes les interfaces atteintes par une trame envoyée depuis d
  const out=[],vus=new Set(),f=[];
  const dans=(s,entree,vl,ch)=>{ const S=n.ap[s];if(!S.vlans[vl]||vus.has(s+':'+vl))return;vus.add(s+':'+vl);out.push({d:s,svi:vl,ch});
    for(const[q,i]of Object.entries(S.itf)){if(q===entree||i.mode===undefined||!actif(n,s,q))continue;if(estTrunk(n,s,q)){if(passe(i,vl))f.push({d:s,p:q,tag:vl===i.natif?0:vl,ch})}else if(i.vlan===vl)f.push({d:s,p:q,tag:0,ch})} };
  if(svi)dans(d,'',svi,[d]);else f.push({d,p,tag,ch:[d]});
  while(f.length){const c=f.shift();if(!actif(n,c.d,c.p))continue;const[v,q]=voisin(n,c.d,c.p),A=n.ap[v],ch=[...c.ch,v];
    if(A.t!=='sw'){out.push({d:v,p:q,tag:c.tag,ch});continue}
    const i=A.itf[q];if(estTrunk(n,v,q)){const vl=c.tag||i.natif;if(passe(i,vl))dans(v,q,vl,ch)}else if(!c.tag)dans(v,q,i.vlan,ch)}
  return out; }

// ───────── couche 3
function l3(n,d){ const A=n.ap[d],o=[];
  if(A.t==='pc'){if(A.ip!=null&&A.mq!=null)o.push({n:'Fa0',ip:A.ip,mq:A.mq,port:'Fa0',tag:0,up:actif(n,d,'Fa0')});return o}
  for(const[k,i]of Object.entries(A.itf)){ if(i.ip==null||i.mode!==undefined)continue; const b=phys(k);
    if(/^Vlan/.test(k)){const v=+k.slice(4);o.push({n:k,ip:i.ip,mq:i.mq,svi:v,up:!i.off&&!!A.vlans[v]&&!A.eteint&&Object.entries(A.itf).some(([q,x])=>x.mode!==undefined&&actif(n,d,q)&&(estTrunk(n,d,q)?passe(x,v):x.vlan===v))})}
    else if(/^Lo/.test(k))o.push({n:k,ip:i.ip,mq:i.mq,lo:1,up:!i.off&&!A.eteint});
    else o.push({n:k,ip:i.ip,mq:i.mq,port:b,tag:k===b||i.natif?0:i.dot1q||-1,up:!i.off&&!(k!==b&&A.itf[b].off)&&(k===b||!!i.dot1q)&&actif(n,d,b)}); }
  return o; }
const a=(n,d,ip)=>l3(n,d).some(i=>i.ip===ip&&i.up);
function route(n,d,dst){ const A=n.ap[d],L=l3(n,d).filter(i=>i.up),c=[];
  for(const i of L)if(meme(i.ip,dst,i.mq))c.push({p:pfx(i.mq),itf:i,via:dst,c:1});
  const saut=(v,p)=>{const i=L.find(i=>!i.lo&&meme(i.ip,v,i.mq));if(i)c.push({p,itf:i,via:v})};
  if(A.t==='r')for(const r of A.routes)if(meme(r.re,dst,r.mq)){if(r.itf){const i=L.find(i=>i.n===r.itf);if(i)c.push({p:pfx(r.mq),itf:i,via:dst})}else saut(r.via,pfx(r.mq))}
  if(A.t!=='r'&&A.gw!=null)saut(A.gw,0);
  return c.sort((x,y)=>y.p-x.p)[0]||null; }
const possede=(n,ip)=>{for(const d in n.ap)for(const i of l3(n,d))if(i.ip===ip)return{d,i};return null};
const permis=(A,ip)=>(A.acl[A.nat?.acl]||[]).find(r=>re(ip,~r.w>>>0)===re(r.ip,~r.w>>>0))?.ok;
const nomI=k=>k.replace(/^Fa/,'FastEthernet').replace(/^Gi/,'GigabitEthernet').replace(/^Lo/,'Loopback');
// pourquoi une adresse voisine ne répond pas, en une phrase
function raison(n,d,itf,ip){ const A=n.ap[d],q=possede(n,ip);
  if(itf.port&&!actif(n,d,itf.port))return`${d} n’a pas de lien : câble ou port éteint.`;
  if(!q)return`Aucun appareil n’a l’adresse ${ips(ip)}.`;
  const B=n.ap[q.d];if(B.eteint)return`${q.d} est éteint.`;
  if(!q.i.up){const k=q.i.port||q.i.n;return B.itf[k]?.off||B.itf[q.i.n]?.off?`L’interface ${q.i.n} de ${q.d} est éteinte (shutdown).`:q.i.tag===-1?`La sous-interface ${q.i.n} de ${q.d} n’a pas d’encapsulation.`:`${q.d} n’a pas de lien sur ${k} : câble, port éteint ou aucun port actif dans ce VLAN.`}
  const vl=(e,p)=>{const v=p&&voisin(n,e,p);if(!v||n.ap[v[0]].t!=='sw')return null;const S=n.ap[v[0]],i=S.itf[v[1]];return{s:v[0],p:v[1],tr:estTrunk(n,...v),v:i.vlan,ex:!!S.vlans[i.vlan]}}, x=vl(d,itf.port), y=vl(q.d,q.i.port);
  if(x&&!x.tr&&!x.ex)return`Le VLAN ${x.v} n’existe pas sur ${x.s}.`; if(y&&!y.tr&&!y.ex)return`Le VLAN ${y.v} n’existe pas sur ${y.s}.`;
  if(x&&y&&!x.tr&&!y.tr&&x.v!==y.v)return`${d} est dans le VLAN ${x.v} et ${q.d} dans le VLAN ${y.v} : il faut un routeur entre les deux.`;
  if(x&&y&&(x.tr?itf.tag:x.v)!==(y.tr?q.i.tag:y.v)&&!(x.tr&&!itf.tag)&&!(y.tr&&!q.i.tag))return`Les VLAN ne correspondent pas entre ${d} et ${q.d}.`;
  if(y&&!y.tr&&q.i.tag)return`Le port ${y.p} de ${y.s}, vers ${q.d}, doit être en trunk.`;
  if(x&&!x.tr&&itf.tag)return`Le port ${x.p} de ${x.s}, vers ${d}, doit être en trunk.`;
  return`Le VLAN ne passe pas entre ${d} et ${q.d} : vérifie les trunks et les VLAN créés sur chaque commutateur.`; }
function trajet(n,d,src,dst,tr){ const ch=[d]; let c=d;
  for(let k=0;k<12;k++){
    const A=n.ap[c]; if(tr&&k===0&&A.t==='r'&&tr.d===c&&tr.par===dst)dst=tr.de;
    if(a(n,c,dst)){ if(tr&&tr.d===c&&tr.par===dst){dst=tr.de;if(a(n,c,dst))return{ok:1,ch,src}}else return{ok:1,ch,src,nat:trajet.nat} }
    if(k&&A.t!=='r')return{ch,ou:c,pb:`${c} reçoit le paquet mais n’est pas un routeur.`};
    const r=route(n,c,dst);
    if(!r){ if(A.t==='r')return{ch,ou:c,pb:`${c} n’a pas de route vers ${ips(dst)}.`}; const L=l3(n,c)[0];
      return{ch,ou:c,pb:!L?`${c} n’a pas d’adresse IP.`:!L.up?`${c} n’a pas de lien : câble débranché, coupé, ou port éteint.`:A.gw==null?`${ips(dst)} est dans un autre réseau et ${c} n’a pas de passerelle.`:`La passerelle ${ips(A.gw)} n’est pas dans le réseau de ${c}.`} }
    if(A.t==='r'&&A.nat&&r.itf.n===A.nat.itf&&A.itf[r.itf.n]?.nat==='outside'&&permis(A,src)){trajet.nat={d:c,de:src,par:r.itf.ip};src=r.itf.ip}
    const v=diffuse(n,c,r.itf.port,r.itf.tag,r.itf.svi).find(o=>l3(n,o.d).some(i=>i.up&&i.ip===r.via&&(o.svi?i.svi===o.svi:i.port===o.p&&i.tag===o.tag)));
    if(!v)return{ch,ou:c,pb:(r.via===dst?'':`${c} ne joint pas ${A.t==='r'?'le routeur suivant':'sa passerelle'} ${ips(r.via)}. `)+raison(n,c,r.itf,r.via)};
    ch.push(...v.ch.slice(1)); c=v.d;
  } return{ch,ou:c,pb:'Le paquet tourne en boucle entre les routeurs.'}; }
function ping(n,d,dst,src){ // aller puis retour, comme un vrai ping
  if(typeof dst==='string')dst=ipn(dst); if(dst==null)return{ch:[d],pb:'Adresse incorrecte.'};
  if(a(n,d,dst))return{ok:1,ch:[d],re:[d]};
  const r0=route(n,d,dst); src??=r0?.itf.ip; trajet.nat=null;
  const x=trajet(n,d,src,dst); if(!x.ok)return x; const nat=trajet.nat, der=x.ch.at(-1);
  const y=trajet(n,der,dst,x.src??src,nat); if(!y.ok)return{ch:x.ch,re:y.ch,ou:y.ou,retour:1,pb:`L’aller fonctionne, pas le retour. ${y.pb}`};
  return{ok:1,ch:x.ch,re:y.ch}; }

// ───────── DHCP
function dhcp(n){ // donne une adresse à tous les PC en DHCP
  for(const d in n.ap){const A=n.ap[d];if(A.t==='pc'&&A.dhcp){A.ip=A.mq=A.gw=A.dns=null}}
  const pris=new Set();for(const d in n.ap)for(const i of l3(n,d))pris.add(i.ip);
  for(const d in n.ap){ const A=n.ap[d]; if(A.t!=='pc'||!A.dhcp)continue;
    for(const o of diffuse(n,d,'Fa0',0)){ const R=n.ap[o.d]; if(R.t!=='r')continue; const i=l3(n,o.d).find(i=>i.up&&i.port===o.p&&i.tag===o.tag); if(!i)continue;
      const h=R.itf[i.n].aide, S=h!=null?possede(n,h):null, src=S&&n.ap[S.d].t==='r'&&ping(n,o.d,h).ok?n.ap[S.d]:R;
      const P=Object.entries(src.dhcp).find(([,p])=>p.re!=null&&p.mq===i.mq&&meme(p.re,i.ip,i.mq)); if(!P)continue; const p=P[1];
      for(let x=re(p.re,p.mq)+1;x<((re(p.re,p.mq)|~p.mq)>>>0);x++)if(!pris.has(x)&&!src.excl.some(([a,b])=>x>=a&&x<=b)){pris.add(x);A.ip=x;A.mq=p.mq;A.gw=p.gw??null;A.dns=p.dns??null;A.bail={r:src.nom,pool:P[0]};break}
      if(A.ip!=null)break; }
    if(A.ip==null){A.ip=ipn('169.254.0.0')+(parseInt(mac(d,'x').slice(5,9),16)%65000)+1;A.mq=ipn('255.255.0.0');A.bail=null} }
  return n; }

// ───────── configuration écrite
const crypte=s=>{let h=7;for(const c of s)h=(h*131+c.charCodeAt(0))>>>0;return'$1$mERr$'+h.toString(36).padStart(7,'x')+'Kq9'}, sept=s=>'0822'+[...s].map(c=>(c.charCodeAt(0)^83).toString(16).toUpperCase().padStart(2,'0')).join('');
function config(A){ const o=['!','version 15.0',(A.crypt?'':'no ')+'service password-encryption','!','hostname '+A.nom,'!'], m=x=>A.crypt?'7 '+sept(x):x;
  if(A.secret)o.push('enable secret 5 '+crypte(A.secret)); if(A.mdp)o.push('enable password '+m(A.mdp)); if(A.secret||A.mdp)o.push('!');
  for(const[a,b]of A.excl||[])o.push('ip dhcp excluded-address '+ips(a)+(a===b?'':' '+ips(b)));
  for(const[k,p]of Object.entries(A.dhcp||{})){o.push('ip dhcp pool '+k);if(p.re!=null)o.push(` network ${ips(p.re)} ${ips(p.mq)}`);if(p.gw!=null)o.push(' default-router '+ips(p.gw));if(p.dns!=null)o.push(' dns-server '+ips(p.dns));o.push('!')}
  if(A.domaine)o.push('ip domain-name '+A.domaine); for(const[u,x]of Object.entries(A.users))o.push(`username ${u} ${x.p?`privilege ${x.p} `:''}${x.s?'secret 5 '+crypte(x.s):'password '+m(x.m)}`); if(A.ssh)o.push('ip ssh version '+A.ssh); o.push(...A.l,'!');
  if(A.vlans)for(const[v,x]of Object.entries(A.vlans))if(v>1)o.push('vlan '+v,' name '+x,'!');
  for(const[k,i]of Object.entries(A.itf)){ o.push('interface '+nomI(k)); if(i.desc)o.push(' description '+i.desc);
    if(i.mode!==undefined){ if(i.vlan!==1)o.push(' switchport access vlan '+i.vlan); if(i.natif!==1)o.push(' switchport trunk native vlan '+i.natif); if(i.permis)o.push(' switchport trunk allowed vlan '+plages(i.permis)); if(i.mode!=='auto')o.push(' switchport mode '+(i.mode==='desirable'?'dynamic desirable':i.mode));
      if(i.sec){if(i.sec.on)o.push(' switchport port-security');if(i.sec.max>1)o.push(' switchport port-security maximum '+i.sec.max);if(i.sec.viol!=='shutdown')o.push(' switchport port-security violation '+i.sec.viol);if(i.sec.sticky)o.push(' switchport port-security mac-address sticky')} }
    else{ if(i.dot1q)o.push(` encapsulation dot1Q ${i.dot1q}${i.natif?' native':''}`); o.push(i.ip!=null?` ip address ${ips(i.ip)} ${ips(i.mq)}`:' no ip address'); if(i.nat)o.push(' ip nat '+i.nat); if(i.aide!=null)o.push(' ip helper-address '+ips(i.aide)) }
    o.push(...i.l.map(x=>' '+x)); if(i.off)o.push(' shutdown'); o.push('!'); }
  if(A.gw!=null)o.push('ip default-gateway '+ips(A.gw)); for(const r of A.routes||[])o.push(`ip route ${ips(r.re)} ${ips(r.mq)} ${r.itf?nomI(r.itf):ips(r.via)}`);
  if(A.nat)o.push(`ip nat inside source list ${A.nat.acl} interface ${nomI(A.nat.itf)} overload`); for(const[k,l]of Object.entries(A.acl||{}))for(const r of l)o.push(`access-list ${k} ${r.ok?'permit':'deny'} ${r.w===4294967295?'any':r.w===0?'host '+ips(r.ip):ips(r.ip)+' '+ips(r.w)}`);
  if(A.ban)o.push('banner motd ^C'+A.ban+'^C'); o.push('!');
  for(const[k,t]of[['con','line con 0'],['vty','line vty 0 15']]){const x=A[k];o.push(t);if(x.mdp)o.push(' password '+m(x.mdp));if(x.login)o.push(' '+x.login);if(x.tr)o.push(' transport input '+x.tr);o.push(...x.l.map(y=>' '+y))}
  return[...o,'!','end']; }
const plages=l=>{const s=[...l].sort((x,y)=>x-y),o=[];for(let i=0;i<s.length;i++){let j=i;while(s[j+1]===s[j]+1)j++;o.push(j>i+1?`${s[i]}-${s[j]}`:s.slice(i,j+1).join(','));i=j}return o.join(',')};
const lireVlans=t=>{const o=[];for(const x of t.split(',')){const m=x.match(/^(\d+)(?:-(\d+))?$/);if(!m)return null;for(let i=+m[1];i<=+(m[2]||m[1]);i++){if(i<1||i>4094)return null;o.push(i)}}return[...new Set(o)]};

// ───────── interfaces tapées au clavier
const TYP=[['fastethernet','Fa'],['gigabitethernet','Gi'],['vlan','Vlan'],['loopback','Lo']];
function lireItf(t){ const m=t.match(/^([a-z]+)(\d[\d/]*(?:\.\d+)?)$/i); if(!m)return null; const x=TYP.find(([n])=>n.startsWith(m[1].toLowerCase())); return x?x[1]+m[2]:null; }
function lirePlage(t,A){ const o=[]; for(const x of t.replace(/\s*-\s*/g,'-').split(/\s*,\s*/)){ const m=x.trim().replace(/^([a-z]+)\s+/i,'$1').match(/^([a-z]+)(\d+)\/(\d+)(?:-(?:[a-z]+\s*)?(?:\d+\/)?(\d+))?$/i); if(!m)return null; const n=lireItf(m[1]+m[2]+'/'+m[3]); if(!n)return null; for(let i=+m[3];i<=+(m[4]||m[3]);i++){const k=n.slice(0,2)+m[2]+'/'+i;if(!A.itf[k])return null;o.push(k)} } return o.length?o:null; }

// ───────── grammaire : [modes, appareils, motif, action, aide]
// modes : u utilisateur, p privilégié, c configuration, i interface, v vlan, l ligne, d dhcp
const PARAM={IP:['A.B.C.D','Adresse IP',t=>ipn(t)!=null],MQ:['A.B.C.D','Masque, par exemple 255.255.255.0',t=>ipn(t)!=null],W:['A.B.C.D','Masque inversé, par exemple 0.0.0.255',t=>ipn(t)!=null],N:['<nombre>','Un nombre',t=>/^\d+$/.test(t)],MOT:['WORD','Un mot',t=>!!t],ITF:['<interface>','Par exemple fa0/1',t=>!!lireItf(t)],LISTE:['<vlan>','Par exemple 10,20',t=>!!lireVlans(t)],TXT:['LINE','Du texte',t=>!!t]};
const G=[], C=(m,t,p,f,h)=>G.push({m,t,p:p.split(' '),f,h});
const pad=(s,n)=>String(s).padEnd(n), dit=(s,...l)=>s.out.push(...l.map(x=>['o',x])), err=(s,x,h)=>{s.out.push(['e',x]);if(h)s.out.push(['h',h])};
const chaque=(s,f)=>s.x.forEach(k=>f(s.A.itf[k],k));
const etatI=(s,k)=>{const i=s.A.itf[k];if(i.off)return['administratively down','down'];if(/^Vlan/.test(k)||/^Lo/.test(k))return/^Lo/.test(k)||l3(s.n,s.d).find(x=>x.n===k)?.up?['up','up']:['up','down'];if(i.bloque)return['err-disabled','down'];return s.A.itf[phys(k)].off?['administratively down','down']:actif(s.n,s.d,phys(k))?['up','up']:['down','down']};
const ligneBas=(s,k,haut)=>{const e=etatI(s,k);dit(s,`%LINK-${haut?3:5}-${haut?'UPDOWN':'CHANGED'}: Interface ${nomI(k)}, changed state to ${haut?e[0]:'administratively down'}`);if(haut&&e[1]==='up')dit(s,`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${nomI(k)}, changed state to up`)};
const question=(s,t,f,cache)=>{s.q={t,f,cache}};

C('u','*','enable',s=>{const m=s.A.secret||s.A.mdp;if(!m){s.m='p';return}let n=0;const f=r=>{if(r===m){s.m='p'}else if(++n<3)question(s,'Password: ',f,1);else err(s,'% Bad secrets')};question(s,'Password: ',f,1)},'Passer en mode privilégié');
C('p','*','disable',s=>{s.m='u'},'Revenir au mode utilisateur');
C('up','*','exit',s=>{s.m='u';dit(s,'','Press RETURN to get started.','')},'Fermer la session');C('up','*','logout',s=>{s.m='u'},'Fermer la session');
C('p','*','configure terminal',s=>{s.m='c';dit(s,'Enter configuration commands, one per line.  End with CNTL/Z.')},'Entrer en configuration globale');
C('p','*','configure',s=>question(s,'Configuring from terminal, memory, or network [terminal]? ',()=>{s.m='c'}),'Entrer en configuration globale');
const pingC=(s,[ip])=>{const r=ping(s.n,s.d,ip);dit(s,'Type escape sequence to abort.',`Sending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:`,r.ok?r.ch.length>1&&!s.arp?.has(ip)?'.!!!!':'!!!!!':'.....',`Success rate is ${r.ok?r.ch.length>1&&!s.arp?.has(ip)?'80 percent (4/5), round-trip min/avg/max = 1/2/5 ms':'100 percent (5/5), round-trip min/avg/max = 1/1/2 ms':'0 percent (0/5)'}`);if(r.ok)(s.arp??=new Set()).add(ip);s.ping={d:s.d,ip,r}};
C('up','*','ping IP',pingC,'Tester une liaison');
const tracer=(s,ip)=>{const r=ping(s.n,s.d,ip),h=[];for(const d of r.ch.slice(1))if(s.n.ap[d].t==='r'){const i=l3(s.n,d).find(i=>i.up);h.push(a(s.n,d,ipn(ip))?ip:ips(i.ip))}if(r.ok&&h.at(-1)!==ip)h.push(ip);return[h,r]};
C('up','*','traceroute IP',(s,[ip])=>{const[h,r]=tracer(s,ip);dit(s,'Type escape sequence to abort.','Tracing the route to '+ip,...h.map((x,i)=>` ${i+1} ${x} 1 msec 1 msec 2 msec`),...(r.ok?[]:[` ${h.length+1}  *  *  *`]))},'Suivre le chemin');
C('up','*','show version',s=>dit(s,`Cisco IOS Software, ${s.A.t==='sw'?'C2960':'C2900'} Software, Version 15.0(2)SE4`,`${s.A.nom} uptime is 2 weeks, 3 days`,`System image file is "flash:${s.A.t==='sw'?'c2960-lanbasek9-mz.150-2.SE4.bin':'c2900-universalk9-mz.SPA.151-4.M4.bin'}"`,`${Object.keys(s.A.itf).filter(k=>/^(Fa|Gi)[^.]*$/.test(k)).length} Ethernet interfaces`,'Configuration register is 0x'+(s.A.t==='sw'?'F':'2102')),'Version d’IOS, durée de marche');
C('up','*','show clock',s=>dit(s,'*08:12:45.210 UTC Mon Jan 4 2027'),'Heure de l’équipement');
C('up','*','show history',s=>dit(s,...s.h.slice(-10).map(x=>'  '+x)),'Dernières commandes');
C('up','*','show users',s=>dit(s,'    Line       User       Host(s)              Idle       Location','*  0 con 0                idle                 00:00:00'),'Utilisateurs connectés');
C('p','*','show running-config',s=>dit(s,'Building configuration...','',...config(s.A)),'Configuration en cours');
C('p','*','show startup-config',s=>s.A.start?dit(s,'Using 1432 out of 65536 bytes',...s.A.start):dit(s,'startup-config is not present'),'Configuration enregistrée');
C('p','*','show flash:',s=>dit(s,'Directory of flash:/','    1  -rw-    '+(s.A.t==='sw'?'11792247  c2960-lanbasek9-mz.150-2.SE4.bin':'33591768  c2900-universalk9-mz.SPA.151-4.M4.bin'),'    2  -rw-        1048  config.text','','64016384 bytes total (52223089 bytes free)'),'Fichiers de la mémoire flash');
C('p','*','show logging',s=>dit(s,'Syslog logging: enabled','    Console logging: level debugging','    Buffer logging: level debugging','','%SYS-5-CONFIG_I: Configured from console by console'),'Messages enregistrés');
const vlanB=s=>{const l=[['VLAN Name                             Status    Ports'],['---- -------------------------------- --------- -------------------------------']];for(const[v,x]of Object.entries(s.A.vlans)){const p=Object.entries(s.A.itf).filter(([k,i])=>i.mode!==undefined&&i.vlan===+v&&!estTrunk(s.n,s.d,k)).map(([k])=>k);l.push([pad(v,5)+pad(x,33)+pad('active',10)+p.slice(0,4).join(', ')]);for(let i=4;i<p.length;i+=4)l.push([pad('',48)+p.slice(i,i+4).join(', ')])}for(const[v,x]of[[1002,'fddi-default'],[1003,'token-ring-default'],[1004,'fddinet-default'],[1005,'trnet-default']])l.push([pad(v,5)+pad(x,33)+'act/unsup']);dit(s,'',...l.map(x=>x[0]))};
C('up','sw','show vlan brief',vlanB,'VLAN et ports, en résumé');C('up','sw','show vlan',vlanB,'VLAN et ports');
C('up','sw','show interfaces trunk',s=>{const t=Object.entries(s.A.itf).filter(([k,i])=>i.mode!==undefined&&estTrunk(s.n,s.d,k)&&actif(s.n,s.d,k));if(!t.length)return;const e=x=>Object.keys(s.A.vlans).map(Number).filter(v=>passe(x,v));dit(s,'Port        Mode         Encapsulation  Status        Native vlan',...t.map(([k,i])=>pad(k,12)+pad(i.mode==='trunk'?'on':i.mode==='desirable'?'desirable':'auto',13)+pad(i.mode==='trunk'?'802.1q':'n-802.1q',15)+pad('trunking',14)+i.natif),'','Port        Vlans allowed on trunk',...t.map(([k,i])=>pad(k,12)+(i.permis?plages(i.permis):'1-1005')),'','Port        Vlans allowed and active in management domain',...t.map(([k,i])=>pad(k,12)+plages(e(i))))},'Ports trunk');
C('up','sw','show interfaces status',s=>dit(s,'Port      Name               Status       Vlan       Duplex  Speed Type',...Object.entries(s.A.itf).filter(([,i])=>i.mode!==undefined).map(([k,i])=>{const c=actif(s.n,s.d,k);return pad(k,10)+pad(i.desc.slice(0,18),19)+pad(i.off?'disabled':i.bloque?'err-disabled':c?'connected':'notconnect',13)+pad(estTrunk(s.n,s.d,k)?'trunk':i.vlan,11)+pad(c?'a-full':'auto',8)+pad(c?/^Gi/.test(k)?'a-1000':'a-100':'auto',7)+(/^Gi/.test(k)?'10/100/1000BaseTX':'10/100BaseTX')})),'État de chaque port');
C('up','*','show ip interface brief',s=>dit(s,'Interface              IP-Address      OK? Method Status                Protocol',...Object.entries(s.A.itf).map(([k,i])=>{const e=etatI(s,k);return pad(nomI(k),23)+pad(i.ip!=null?ips(i.ip):'unassigned',16)+pad('YES',4)+pad(i.ip!=null?'manual':'unset',7)+pad(e[0],22)+e[1]})),'État et adresse de chaque interface');
const unI=(s,k)=>{const i=s.A.itf[k],e=etatI(s,k);dit(s,`${nomI(k)} is ${e[0]}, line protocol is ${e[1]}${e[1]==='up'?' (connected)':''}`,`  Hardware is ${/^Gi/.test(k)?'Gigabit Ethernet':/^Vlan/.test(k)?'EtherSVI':'Fast Ethernet'}, address is ${mac(s.d,k)}`,...(i.desc?['  Description: '+i.desc]:[]),...(i.ip!=null?[`  Internet address is ${ips(i.ip)}/${pfx(i.mq)}`]:[]),`  MTU 1500 bytes, BW ${/^Gi/.test(k)?1000000:100000} Kbit`,'     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored')};
C('up','*','show interfaces',s=>Object.keys(s.A.itf).forEach(k=>unI(s,k)),'Détail de toutes les interfaces');
C('up','*','show interfaces ITF',(s,[t])=>{const k=lireItf(t);s.A.itf[k]?unI(s,k):err(s,'% Invalid interface')},'Détail d’une interface');
C('up','sw','show interfaces ITF switchport',(s,[t])=>{const k=lireItf(t),i=s.A.itf[k];if(!i||i.mode===undefined)return err(s,'% Invalid interface');const tr=estTrunk(s.n,s.d,k);dit(s,'Name: '+k,'Switchport: Enabled','Administrative Mode: '+({auto:'dynamic auto',desirable:'dynamic desirable',access:'static access'}[i.mode]||'trunk'),'Operational Mode: '+(actif(s.n,s.d,k)?tr?'trunk':'static access':'down'),`Access Mode VLAN: ${i.vlan} (${s.A.vlans[i.vlan]||'Inactive'})`,`Trunking Native Mode VLAN: ${i.natif} (${s.A.vlans[i.natif]||'Inactive'})`,'Trunking VLANs Enabled: '+(i.permis?plages(i.permis):'All'))},'Mode et VLAN d’un port');
C('up','r','show ip route',s=>{const L=l3(s.n,s.d).filter(i=>i.up),o=[];for(const i of L){o.push([re(i.ip,i.mq),`C     ${ips(re(i.ip,i.mq))}/${pfx(i.mq)} is directly connected, ${nomI(i.n)}`],[re(i.ip,i.mq)+.5,`L     ${ips(i.ip)}/32 is directly connected, ${nomI(i.n)}`])}
  let g='not set';for(const r of s.A.routes){const ok=r.itf?L.some(i=>i.n===r.itf):L.some(i=>meme(i.ip,r.via,i.mq));if(!ok)continue;const d=r.mq===0;if(d)g=`${r.itf?'0.0.0.0':ips(r.via)} to network 0.0.0.0`;o.push([re(r.re,r.mq)+.7,`S${d?'*':' '}    ${ips(r.re)}/${pfx(r.mq)} ${r.itf?'is directly connected, '+nomI(r.itf):`[1/0] via ${ips(r.via)}`}`])}
  dit(s,'Codes: L - local, C - connected, S - static, * - candidate default','','Gateway of last resort is '+g,'',...o.sort((x,y)=>x[0]-y[0]).map(x=>x[1]))},'Table de routage');
C('p','sw','show mac address-table',s=>{const o=[];for(const[k,i]of Object.entries(s.A.itf))if(i.mode!==undefined&&actif(s.n,s.d,k)){const v=voisin(s.n,s.d,k);if(!estTrunk(s.n,s.d,k))o.push(`${String(i.vlan).padStart(4)}    ${mac(v[0],v[1])}    DYNAMIC     ${k}`);else for(const w of Object.keys(s.A.vlans))if(passe(i,+w))for(const x of diffuse(s.n,s.d,k,+w===i.natif?0:+w))if(s.n.ap[x.d].t==='pc')o.push(`${String(w).padStart(4)}    ${mac(x.d,x.p)}    DYNAMIC     ${k}`)}dit(s,'          Mac Address Table','-------------------------------------------','Vlan    Mac Address       Type        Ports','----    -----------       --------    -----',...o,'Total Mac Addresses for this criterion: '+o.length)},'Adresses MAC apprises');
const arpC=s=>{const o=[];for(const i of l3(s.n,s.d)){if(!i.up)continue;o.push(`Internet  ${pad(ips(i.ip),17)}       -   ${mac(s.d,i.n)}  ARPA   ${nomI(i.n)}`);if(!i.lo)for(const x of diffuse(s.n,s.d,i.port,i.tag,i.svi))for(const j of l3(s.n,x.d))if(j.up&&x.d!==s.d&&(x.svi?j.svi===x.svi:j.port===x.p&&j.tag===x.tag))o.push(`Internet  ${pad(ips(j.ip),17)}       4   ${mac(x.d,j.n)}  ARPA   ${nomI(i.n)}`)}dit(s,'Protocol  Address          Age (min)  Hardware Addr   Type   Interface',...o)};
C('up','*','show arp',arpC,'Table ARP');C('up','*','show ip arp',arpC,'Table ARP');
C('up','*','show cdp neighbors',s=>dit(s,'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID',...Object.keys(s.A.itf).filter(k=>phys(k)===k&&lien(s.n,s.d,k)&&actif(s.n,s.d,k)).map(k=>[k,voisin(s.n,s.d,k)]).filter(([,v])=>s.n.ap[v[0]].t!=='pc').map(([k,v])=>pad(s.n.ap[v[0]].nom,17)+pad(k.replace(/^(..)/,'$1 '),18)+pad('144',13)+pad(s.n.ap[v[0]].t==='sw'?'S I':'R B S I',12)+pad(s.n.ap[v[0]].t==='sw'?'2960':'C2900',10)+v[1].replace(/^(..)/,'$1 '))),'Équipements Cisco voisins');
C('up','r','show ip dhcp binding',s=>dit(s,'IP address       Client-ID/              Lease expiration        Type','                 Hardware address',...Object.entries(s.n.ap).filter(([,A])=>A.t==='pc'&&A.dhcp&&A.bail?.r===s.A.nom).map(([d,A])=>pad(ips(A.ip),17)+pad(mac(d,'Fa0'),24)+pad('Infinite',24)+'Automatic')),'Adresses données par le DHCP');
C('up','*','show ip ssh',s=>dit(s,s.A.cle?`SSH Enabled - version ${s.A.ssh===2?'2.0':'1.99'}`:'SSH Disabled - version 1.99',...(s.A.cle?[]:['%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).']),'Authentication timeout: 120 secs; Authentication retries: 3'),'État de SSH');
C('p','sw','show port-security',s=>dit(s,'Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action','                (Count)       (Count)          (Count)','---------------------------------------------------------------------------',...Object.entries(s.A.itf).filter(([,i])=>i.sec?.on).map(([k,i])=>'      '+pad(k,13)+pad(i.sec.max,14)+pad(actif(s.n,s.d,k)?1:0,17)+pad(i.bloque?1:0,12)+i.sec.viol[0].toUpperCase()+i.sec.viol.slice(1)),'---------------------------------------------------------------------------'),'Ports protégés');
C('p','r','show ip nat translations',s=>{const N=s.A.nat,x=N&&s.A.itf[N.itf]?.ip,o=[];if(x!=null)for(const[d,A]of Object.entries(s.n.ap))if(A.t==='pc'&&A.ip!=null&&permis(s.A,A.ip))o.push(`icmp ${pad(ips(x)+':1',22)}${pad(ips(A.ip)+':1',22)}8.8.8.8:1`);dit(s,'Pro  Inside global         Inside local          Outside global',...o)},'Traductions NAT');
C('p','r','show access-lists',s=>{for(const[k,l]of Object.entries(s.A.acl))dit(s,'Standard IP access list '+k,...l.map((r,i)=>`    ${(i+1)*10} ${r.ok?'permit':'deny'} ${r.w===4294967295?'any':r.w===0?'host '+ips(r.ip):ips(r.ip)+' '+ips(r.w)}`))},'Listes d’accès');
const sauve=s=>{s.A.start=config(s.A);dit(s,'Building configuration...','[OK]')};
C('p','*','copy running-config startup-config',s=>question(s,'Destination filename [startup-config]? ',()=>sauve(s)),'Enregistrer la configuration');
C('p','*','write memory',sauve,'Enregistrer la configuration');C('p','*','write',sauve,'Enregistrer la configuration');
C('p','*','copy running-config tftp:',s=>question(s,'Address or name of remote host []? ',ip=>{const r=ping(s.n,s.d,ip);question(s,`Destination filename [${s.A.nom.toLowerCase()}-confg]? `,()=>{if(!r.ok)return err(s,`%Error opening tftp://${ip}/${s.A.nom.toLowerCase()}-confg (Timed out)`,r.pb);s.A.tftp=ip;dit(s,'!!','[OK - 1432 bytes]','','1432 bytes copied in 0.05 secs')})}),'Sauvegarder vers un serveur TFTP');
C('p','*','erase startup-config',s=>question(s,'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]',()=>{s.A.start=null;dit(s,'[OK]','Erase of nvram: complete')}),'Effacer la configuration enregistrée');
C('p','*','reload',s=>question(s,'Proceed with reload? [confirm]',()=>{dit(s,'','System Bootstrap...','Press RETURN to get started!');s.m='u'}),'Redémarrer');

C('c','*','hostname MOT',(s,[n])=>/^[a-z][\w-]{0,62}$/i.test(n)?s.A.nom=n:err(s,'% Hostname contains one or more illegal characters.'),'Nommer l’équipement');C('c','*','no hostname',s=>{s.A.nom=s.A.t==='sw'?'Switch':'Router'},'Remettre le nom d’origine');
C('c','*','enable secret MOT',(s,[m])=>{s.A.secret=m},'Mot de passe haché du mode privilégié');C('c','*','enable password MOT',(s,[m])=>{s.A.mdp=m},'Mot de passe lisible du mode privilégié');C('c','*','no enable secret',s=>{s.A.secret=''},'Supprimer ce mot de passe');C('c','*','no enable password',s=>{s.A.mdp=''},'Supprimer ce mot de passe');
C('c','*','service password-encryption',s=>{s.A.crypt=1},'Masquer les mots de passe dans la configuration');C('c','*','no service password-encryption',s=>{s.A.crypt=0},'Ne plus les masquer');
C('c','*','banner motd TXT',(s,[t])=>{const d=t[0],f=t.indexOf(d,1);s.A.ban=(f>0?t.slice(1,f):t.slice(1)).trim()},'Message affiché à la connexion');
const user=(s,u,x)=>{s.A.users[u]=x};
C('c','*','username MOT secret MOT',(s,[u,m])=>user(s,u,{s:m}),'Créer un compte');C('c','*','username MOT password MOT',(s,[u,m])=>user(s,u,{m}),'Créer un compte, mot de passe lisible');C('c','*','username MOT privilege N secret MOT',(s,[u,p,m])=>user(s,u,{s:m,p:+p}),'Créer un compte avec un niveau');C('c','*','no username MOT',(s,[u])=>{delete s.A.users[u]},'Supprimer un compte');
C('c','*','ip domain-name MOT',(s,[m])=>{s.A.domaine=m},'Nom de domaine, utile pour SSH');C('c','*','ip domain name MOT',(s,[m])=>{s.A.domaine=m},'Nom de domaine');
const cle=(s,b)=>{if(/^(Switch|Router)$/.test(s.A.nom))return err(s,`% Please define a hostname other than ${s.A.nom}.`,'Donne d’abord un nom : hostname SW1');if(!s.A.domaine)return err(s,'% Please define a domain-name first.','Il manque ip domain-name.');b=b||512;if(b<360||b>4096)return err(s,'% Invalid modulus','Entre 360 et 4096. Choisis 2048.');s.A.cle=b;dit(s,`The name for the keys will be: ${s.A.nom}.${s.A.domaine}`,`% Generating ${b} bit RSA keys, keys will be non-exportable...[OK]`)};
C('c','*','crypto key generate rsa',s=>{if(/^(Switch|Router)$/.test(s.A.nom)||!s.A.domaine)return cle(s);question(s,'How many bits in the modulus [512]: ',r=>cle(s,+r))},'Créer les clés pour SSH');C('c','*','crypto key generate rsa modulus N',(s,[b])=>cle(s,+b),'Créer les clés avec leur taille');C('c','*','crypto key generate rsa general-keys modulus N',(s,[b])=>cle(s,+b),'Créer les clés avec leur taille');C('c','*','crypto key zeroize rsa',s=>{s.A.cle=0},'Effacer les clés');
C('c','*','ip ssh version N',(s,[v])=>{if(+v===2&&s.A.cle&&s.A.cle<768)return err(s,'Please create RSA keys (of at least 768 bits size) to enable SSH v2.');s.A.ssh=+v},'Version de SSH');
const garde=(s,l,x)=>{const c=s.m==='i'||s.m==='l'?null:s.A;if(c){if(!c.l.includes(x))c.l.push(x)}else(s.m==='l'?s.x.map(k=>s.A[k]):s.x.map(k=>s.A.itf[k])).forEach(i=>{if(!i.l.includes(x))i.l.push(x)})};
C('c','*','no ip domain-lookup',s=>garde(s,0,'no ip domain-lookup'),'Ne plus chercher les fautes de frappe dans le DNS');C('c','*','ip domain-lookup',s=>{s.A.l=s.A.l.filter(x=>x!=='no ip domain-lookup')},'Chercher les noms');
for(const[p,h]of[['ntp server IP','Serveur de temps'],['logging host IP','Serveur de journaux'],['logging IP','Serveur de journaux'],['snmp-server community MOT ro','Supervision SNMP en lecture seule'],['snmp-server community MOT rw','Supervision SNMP en écriture'],['spanning-tree mode rapid-pvst','Anti-boucle rapide'],['ip routing','Activer le routage']])C('c','*',p,(s,v)=>{let i=0;garde(s,0,p.split(' ').map(x=>PARAM[x]?v[i++]:x).join(' '))},h);
C('c','sw','vlan N',(s,[v])=>{v=+v;if(v<1||v>4094)return err(s,'Command rejected: Bad VLAN list','Un numéro de VLAN va de 1 à 4094.');s.A.vlans[v]??='VLAN'+String(v).padStart(4,'0');s.m='v';s.x=[v]},'Créer un VLAN');
C('c','sw','no vlan N',(s,[v])=>{if(+v===1)return err(s,'Default VLAN 1 may not be deleted.');delete s.A.vlans[v]},'Supprimer un VLAN');
C('v','sw','name MOT',(s,[t])=>{s.A.vlans[s.x[0]]=t},'Nommer le VLAN');
const entrer=(s,k)=>{const A=s.A,b=phys(k); if(!A.itf[k]){ if(/^Vlan/.test(k)&&A.t==='sw')A.itf[k]={ip:null,mq:null,off:false,desc:'',l:[]}; else if(/^Lo/.test(k))A.itf[k]={ip:null,mq:null,off:false,desc:'',l:[]}; else if(k!==b&&A.t==='r'&&A.itf[b])A.itf[k]={ip:null,mq:null,off:false,desc:'',l:[]}; else return err(s,'%Invalid interface type and number',`Interfaces de ${A.nom} : ${Object.keys(A.itf).filter(x=>x===phys(x)&&!/Vlan/.test(x)).join(', ')}`) } s.m='i';s.x=[k];s.plage=0 };
C('c','*','interface ITF',(s,[t])=>entrer(s,lireItf(t)),'Entrer dans une interface');C('c','sw','interface vlan N',(s,[v])=>entrer(s,'Vlan'+v),'Interface d’administration');C('c','*','interface loopback N',(s,[v])=>entrer(s,'Lo'+v),'Interface virtuelle');
C('c','*','interface range TXT',(s,[t])=>{const l=lirePlage(t,s.A);if(!l)return err(s,'% Invalid interface range','Écris par exemple : interface range fa0/1 - 4');s.m='i';s.x=l;s.plage=1},'Plusieurs interfaces à la fois');
C('c','*','no interface ITF',(s,[t])=>{const k=lireItf(t);if(k===phys(k)&&!/^(Vlan|Lo)/.test(k))return err(s,'% Removal of physical interfaces is not permitted');delete s.A.itf[k]},'Supprimer une interface virtuelle');
C('c','sw','ip default-gateway IP',(s,[g])=>{s.A.gw=ipn(g)},'Passerelle du commutateur');C('c','sw','no ip default-gateway',s=>{s.A.gw=null},'Enlever la passerelle');
const rt=(s,[r,m,v],itf)=>{const R=ipn(r),M=ipn(m);if(!okM(M))return err(s,'%Inconsistent address and mask','Le masque est incorrect.');if(re(R,M)!==R)return err(s,'%Inconsistent address and mask',`${r} n’est pas une adresse de réseau avec ce masque : c’est ${ips(re(R,M))}.`);const x={re:R,mq:M,...(itf?{itf:lireItf(v)}:{via:ipn(v)})};if(!s.A.routes.some(y=>y.re===R&&y.mq===M&&y.via===x.via&&y.itf===x.itf))s.A.routes.push(x)};
C('c','r','ip route IP MQ IP',(s,v)=>rt(s,v),'Ajouter une route');C('c','r','ip route IP MQ ITF',(s,v)=>rt(s,v,1),'Ajouter une route par une interface');C('c','r','no ip route IP MQ IP',(s,[r,m,v])=>{const n=s.A.routes.length;s.A.routes=s.A.routes.filter(x=>!(x.re===ipn(r)&&x.mq===ipn(m)&&x.via===ipn(v)));if(n===s.A.routes.length)err(s,'%No matching route to delete')},'Enlever une route');C('c','r','no ip route IP MQ ITF',(s,[r,m,v])=>{s.A.routes=s.A.routes.filter(x=>!(x.re===ipn(r)&&x.mq===ipn(m)&&x.itf===lireItf(v)))},'Enlever une route');
C('c','r','ip dhcp pool MOT',(s,[k])=>{s.A.dhcp[k]??={re:null,mq:null,gw:null,dns:null};s.m='d';s.x=[k]},'Créer une plage DHCP');C('c','r','no ip dhcp pool MOT',(s,[k])=>{delete s.A.dhcp[k]},'Supprimer une plage DHCP');
C('c','r','ip dhcp excluded-address IP IP',(s,[x,y])=>{s.A.excl.push([ipn(x),ipn(y)])},'Réserver des adresses');C('c','r','ip dhcp excluded-address IP',(s,[x])=>{s.A.excl.push([ipn(x),ipn(x)])},'Réserver une adresse');C('c','r','no ip dhcp excluded-address IP IP',(s,[x,y])=>{s.A.excl=s.A.excl.filter(e=>!(e[0]===ipn(x)&&e[1]===ipn(y)))},'Libérer des adresses');
C('d','r','network IP MQ',(s,[r,m])=>{const M=ipn(m);if(!okM(M))return err(s,'% Invalid mask');Object.assign(s.A.dhcp[s.x[0]],{re:re(ipn(r),M),mq:M})},'Réseau distribué');C('d','r','default-router IP',(s,[g])=>{s.A.dhcp[s.x[0]].gw=ipn(g)},'Passerelle donnée aux postes');C('d','r','dns-server IP',(s,[g])=>{s.A.dhcp[s.x[0]].dns=ipn(g)},'DNS donné aux postes');C('d','r','dns-server IP IP',(s,[g])=>{s.A.dhcp[s.x[0]].dns=ipn(g)},'Deux DNS');C('d','r','domain-name MOT',()=>{},'Domaine donné aux postes');C('d','r','lease N',()=>{},'Durée du bail, en jours');
const acl=(s,k,ok,ip,w)=>{(s.A.acl[k]??=[]).push({ok,ip,w})};
C('c','r','access-list N permit IP W',(s,[k,i,w])=>acl(s,k,true,ipn(i),ipn(w)),'Autoriser un réseau');C('c','r','access-list N permit any',(s,[k])=>acl(s,k,true,0,4294967295),'Tout autoriser');C('c','r','access-list N permit host IP',(s,[k,i])=>acl(s,k,true,ipn(i),0),'Autoriser une machine');C('c','r','access-list N deny IP W',(s,[k,i,w])=>acl(s,k,false,ipn(i),ipn(w)),'Refuser un réseau');C('c','r','access-list N deny any',(s,[k])=>acl(s,k,false,0,4294967295),'Tout refuser');C('c','r','no access-list N',(s,[k])=>{delete s.A.acl[k]},'Supprimer la liste');
C('c','r','ip nat inside source list N interface ITF overload',(s,[k,t])=>{const i=lireItf(t);if(!s.A.itf[i])return err(s,'%Invalid interface');s.A.nat={acl:k,itf:i}},'Partager une adresse publique (PAT)');C('c','r','no ip nat inside source list N interface ITF overload',s=>{s.A.nat=null},'Arrêter le NAT');
C('c','*','line console N',s=>{s.m='l';s.x=['con']},'Port console');C('c','*','line vty N N',s=>{s.m='l';s.x=['vty']},'Accès à distance');
C('l','*','password MOT',(s,[m])=>s.x.forEach(k=>s.A[k].mdp=m),'Mot de passe de la ligne');C('l','*','login',s=>s.x.forEach(k=>s.A[k].login='login'),'Demander le mot de passe de la ligne');C('l','*','login local',s=>s.x.forEach(k=>s.A[k].login='login local'),'Demander un compte local');C('l','*','no login',s=>s.x.forEach(k=>s.A[k].login=''),'Ne rien demander');
for(const t of['ssh','telnet','all','none','telnet ssh','ssh telnet'])C('l','*','transport input '+t,s=>s.x.forEach(k=>s.A[k].tr=t),'Protocoles acceptés');
C('l','*','exec-timeout N N',(s,[m,x])=>garde(s,0,`exec-timeout ${m} ${x}`),'Déconnexion automatique');C('l','*','exec-timeout N',(s,[m])=>garde(s,0,`exec-timeout ${m} 0`),'Déconnexion automatique');C('l','*','logging synchronous',s=>garde(s,0,'logging synchronous'),'Messages sans couper la saisie');

const sp=(s,f)=>{const l=s.x.map(k=>s.A.itf[k]);if(l.some(i=>i.mode===undefined))return err(s,'% Invalid input detected','switchport se tape dans un port de commutateur, pas dans une interface vlan.');l.forEach(f)};
C('i','*','description TXT',(s,[t])=>chaque(s,i=>{i.desc=t}),'Noter à quoi sert le port');C('i','*','no description',s=>chaque(s,i=>{i.desc=''}),'Effacer la note');
C('i','*','shutdown',s=>chaque(s,(i,k)=>{if(!i.off){i.off=true;i.bloque=0;if(!s.plage)ligneBas(s,k,0)}}),'Éteindre l’interface');C('i','*','no shutdown',s=>chaque(s,(i,k)=>{if(i.off){i.off=false;if(!s.plage)ligneBas(s,k,1)}}),'Allumer l’interface');
C('i','sw','switchport mode access',s=>sp(s,i=>{i.mode='access'}),'Port pour un poste');C('i','sw','switchport mode trunk',s=>sp(s,i=>{i.mode='trunk'}),'Port qui transporte plusieurs VLAN');C('i','sw','switchport mode dynamic auto',s=>sp(s,i=>{i.mode='auto'}),'Négociation passive');C('i','sw','switchport mode dynamic desirable',s=>sp(s,i=>{i.mode='desirable'}),'Négociation active');C('i','sw','no switchport mode',s=>sp(s,i=>{i.mode='auto'}),'Mode d’origine');
C('i','sw','switchport access vlan N',(s,[v])=>{v=+v;if(v<1||v>4094)return err(s,'Command rejected: Bad VLAN','De 1 à 4094.');if(!s.A.vlans[v]){dit(s,`% Access VLAN does not exist. Creating vlan ${v}`);s.A.vlans[v]='VLAN'+String(v).padStart(4,'0')}sp(s,i=>{i.vlan=v})},'Placer le port dans un VLAN');C('i','sw','no switchport access vlan',s=>sp(s,i=>{i.vlan=1}),'Remettre dans le VLAN 1');
C('i','sw','switchport trunk native vlan N',(s,[v])=>sp(s,i=>{i.natif=+v}),'VLAN sans étiquette du trunk');C('i','sw','switchport trunk allowed vlan LISTE',(s,[l])=>sp(s,i=>{i.permis=lireVlans(l)}),'VLAN autorisés sur le trunk');C('i','sw','switchport trunk allowed vlan add LISTE',(s,[l])=>sp(s,i=>{if(i.permis)i.permis=[...new Set([...i.permis,...lireVlans(l)])]}),'Ajouter des VLAN');C('i','sw','switchport trunk allowed vlan remove LISTE',(s,[l])=>sp(s,i=>{const r=lireVlans(l);i.permis=(i.permis||[...Array(1005)].map((_,j)=>j+1)).filter(v=>!r.includes(v))}),'Enlever des VLAN');C('i','sw','switchport trunk allowed vlan all',s=>sp(s,i=>{i.permis=null}),'Tous les VLAN');C('i','sw','no switchport trunk allowed vlan',s=>sp(s,i=>{i.permis=null}),'Tous les VLAN');
const sec=(s,f)=>sp(s,i=>{i.sec??={on:0,max:1,viol:'shutdown',sticky:0};f(i.sec)});
C('i','sw','switchport port-security',s=>{if(s.x.some(k=>s.A.itf[k].mode!=='access'))return err(s,`Command rejected: ${nomI(s.x[0])} is a dynamic port.`,'Mets d’abord le port en mode access.');sec(s,x=>{x.on=1})},'Protéger le port par adresse MAC');C('i','sw','switchport port-security maximum N',(s,[n])=>sec(s,x=>{x.max=+n}),'Nombre d’adresses MAC acceptées');C('i','sw','switchport port-security mac-address sticky',s=>sec(s,x=>{x.sticky=1}),'Retenir l’adresse apprise');for(const v of['shutdown','restrict','protect'])C('i','sw','switchport port-security violation '+v,s=>sec(s,x=>{x.viol=v}),'Réaction si une autre machine se branche');C('i','sw','no switchport port-security',s=>sec(s,x=>{x.on=0}),'Enlever la protection');
for(const[p,h]of[['spanning-tree portfast','Port de poste actif tout de suite'],['switchport nonegotiate','Ne plus négocier le trunk'],['switchport voice vlan N','VLAN des téléphones'],['duplex auto','Duplex automatique'],['duplex full','Duplex intégral'],['speed auto','Débit automatique'],['speed 100','100 Mb/s'],['speed 1000','1 Gb/s'],['ip access-group N in','Appliquer une liste d’accès en entrée'],['ip access-group N out','Appliquer une liste d’accès en sortie']])C('i',/spanning|switchport/.test(p)?'sw':'*',p,(s,v)=>{let i=0;garde(s,0,p.split(' ').map(x=>PARAM[x]?v[i++]:x).join(' '))},h);
C('i','*','ip address IP MQ',(s,[i,m])=>{const I=ipn(i),M=ipn(m),x=s.A.itf[s.x[0]],k=s.x[0];if(x.mode!==undefined)return err(s,"% Invalid input detected at '^' marker.",'Sur un commutateur, l’adresse se met dans interface vlan.');if(!okM(M)||!M)return err(s,`Bad mask 0x${M.toString(16).toUpperCase()} for address ${i}`,'Ce masque n’existe pas.');const p=pfx(M);if(p<31&&(re(I,M)===I||((I|~M)>>>0)===I))return err(s,`Bad mask /${p} for address ${i}`,re(I,M)===I?'C’est l’adresse du réseau, pas celle d’une machine.':'C’est l’adresse de diffusion.');
  if(k!==phys(k)&&!x.dot1q)return err(s,'% Configuring IP routing on a LAN subinterface is only allowed if that subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q, or ISL vLAN.','Tape d’abord encapsulation dot1Q et le numéro du VLAN.');
  const c=Object.entries(s.A.itf).find(([q,y])=>q!==k&&y.ip!=null&&(meme(y.ip,I,M)||meme(y.ip,I,y.mq)));if(c)return err(s,`% ${ips(re(I,M))} overlaps with ${nomI(c[0])}`,'Deux interfaces d’un routeur ne peuvent pas être dans le même réseau.');x.ip=I;x.mq=M},'Donner une adresse');C('i','*','no ip address',s=>chaque(s,i=>{if(i.mode===undefined)i.ip=i.mq=null}),'Enlever l’adresse');
const enc=(s,v,nat)=>{const k=s.x[0];if(k===phys(k))return err(s,"% Invalid input detected at '^' marker.",'encapsulation se tape dans une sous-interface, par exemple gi0/0.10.');const d=Object.entries(s.A.itf).find(([q,y])=>q!==k&&phys(q)===phys(k)&&y.dot1q===+v);if(d)return err(s,`%Configuration of multiple subinterfaces of the same main interface with the same VID (${v}) is not permitted.`,`Le VLAN ${v} est déjà sur ${d[0]}.`);s.A.itf[k].dot1q=+v;s.A.itf[k].natif=nat};
C('i','r','encapsulation dot1q N',(s,[v])=>enc(s,v,0),'VLAN de la sous-interface');C('i','r','encapsulation dot1q N native',(s,[v])=>enc(s,v,1),'VLAN natif');
C('i','r','ip nat inside',s=>chaque(s,i=>{i.nat='inside'}),'Côté réseau interne');C('i','r','ip nat outside',s=>chaque(s,i=>{i.nat='outside'}),'Côté Internet');C('i','r','no ip nat inside',s=>chaque(s,i=>{i.nat=null}),'Enlever');C('i','r','no ip nat outside',s=>chaque(s,i=>{i.nat=null}),'Enlever');C('i','r','ip helper-address IP',(s,[h])=>chaque(s,i=>{i.aide=ipn(h)}),'Relayer le DHCP');
const MOTS={show:'Afficher un état',ip:'Réglages IP',interfaces:'Ports et interfaces',cdp:'Équipements Cisco voisins',mac:'Adresses MAC apprises',vlan:'VLAN',copy:'Copier une configuration',configure:'Configurer',erase:'Effacer',write:'Enregistrer',no:'Annuler un réglage',switchport:'Réglages du port',interface:'Choisir une interface',enable:'Mot de passe du mode privilégié',username:'Créer un compte',crypto:'Clés de chiffrement',line:'Console ou accès à distance',service:'Services',banner:'Message d’accueil','access-list':'Liste d’accès','spanning-tree':'Protection contre les boucles',logging:'Journaux',ntp:'Heure','snmp-server':'Supervision',mode:'access ou trunk',access:'Port de poste',trunk:'Port entre équipements','port-security':'Protection par adresse MAC',address:'Adresse IP',dhcp:'DHCP',nat:'Traduction d’adresses',route:'Routes',transport:'Protocoles',encapsulation:'VLAN de la sous-interface',allowed:'VLAN autorisés',native:'VLAN natif','running-config':'Configuration en cours','startup-config':'Configuration enregistrée',ssh:'SSH','domain-name':'Nom de domaine',secret:'Mot de passe haché',password:'Mot de passe'};
const SUP={v:'c',i:'c',l:'c',d:'c'};
C('civld','*','end',s=>{s.m='p';s.x=[];s.plage=0;dit(s,'%SYS-5-CONFIG_I: Configured from console by console')},'Revenir au mode privilégié');
C('civld','*','exit',s=>{s.m=SUP[s.m]||'p';s.x=[];s.plage=0;if(s.m==='p')dit(s,'%SYS-5-CONFIG_I: Configured from console by console')},'Remonter d’un niveau');
C('civld','*','do TXT',(s,[t])=>{const m=s.m,x=s.x;s.m='p';executer(s,t);if(!s.q){s.m=m;s.x=x}else{const f=s.q.f;const suite=r=>{f(r);if(s.q){const g=s.q.f;s.q.f=y=>{g(y);s.m=m;s.x=x}}else{s.m=m;s.x=x}};s.q.f=suite}},'Lancer une commande du mode privilégié');

// ───────── lecture d'une ligne
const invite=s=>{const n=s.A.nom;return s.q?s.q.t:s.m==='u'?n+'>':s.m==='p'?n+'#':n+{c:'(config)#',i:s.plage?'(config-if-range)#':String(s.x[0]).includes('.')?'(config-subif)#':'(config-if)#',v:'(config-vlan)#',l:'(config-line)#',d:'(dhcp-config)#'}[s.m]};
const motifs=(s,m=s.m)=>G.filter(g=>(g.m.includes(m)||('ivld'.includes(m)&&g.m==='c'))&&(g.t==='*'||g.t===s.A.t));
const coller=t=>t.replace(/\b(f[a-z]*|g[a-z]*)\s+(\d+(?:\/\d+)+(?:\.\d+)?)/gi,'$1$2').replace(/\s*\?\s*$/,m=>m.startsWith(' ')?' ?':'?');
function analyser(L,mots){ // avance mot par mot dans les motifs possibles
  let c=L.map(g=>({g,i:0,v:[]}));
  for(let k=0;k<mots.length;k++){ const t=mots[k],b=t.toLowerCase(),lit=[],par=[];
    for(const x of c){const p=x.g.p[x.i];if(!p)continue;if(PARAM[p]){if(p==='TXT'){par.push({g:x.g,i:x.g.p.length,v:[...x.v,mots.slice(k).join(' ')],fin:1})}else if(PARAM[p][2](t))par.push({g:x.g,i:x.i+1,v:[...x.v,t]})}else if(p.startsWith(b))lit.push({g:x.g,i:x.i+1,v:x.v,w:p})}
    const ex=lit.filter(x=>x.w===b), noms=[...new Set(lit.map(x=>x.w))];
    if(ex.length)c=[...ex,...par.filter(x=>x.fin||x.g.p[x.i-1]==='MOT')];else if(noms.length>1)return{amb:t,k,noms};else c=[...lit,...par];
    if(!c.length)return{k}; if(c.every(x=>x.fin))break; if(c.some(x=>x.fin)){const f=c.filter(x=>x.fin);c=c.filter(x=>!x.fin);const r=analyserSuite(c,mots,k+1);return r.ok?r:{ok:f[0].g,v:f[0].v}} }
  return finir(c); }
const finir=c=>{const f=c.find(x=>x.i===x.g.p.length);return f?{ok:f.g,v:f.v}:{inc:1,c}};
function analyserSuite(c,mots,k){ for(;k<mots.length;k++){const t=mots[k],b=t.toLowerCase();c=c.flatMap(x=>{const p=x.g.p[x.i];if(!p)return[];if(PARAM[p])return PARAM[p][2](t)?[{g:x.g,i:x.i+1,v:[...x.v,t]}]:[];return p.startsWith(b)?[{g:x.g,i:x.i+1,v:x.v}]:[]});if(!c.length)return{}} return finir(c)}
const NOMM={u:'utilisateur (>)',p:'privilégié (#) : enable',c:'configuration globale : configure terminal',i:'interface : interface fa0/1',v:'VLAN : vlan 10',l:'ligne : line vty 0 15',d:'DHCP : ip dhcp pool LAN'};
function aideDe(s,t){ // « ? » : ce qu'on peut écrire ensuite
  const colle=/\S\?$/.test(t), mots=t.replace(/\?$/,'').trim().split(/\s+/).filter(Boolean), deb=colle?mots.pop().toLowerCase():'';
  let c=motifs(s).map(g=>({g,i:0})); for(const w of mots){const b=w.toLowerCase();const n=c.filter(x=>x.g.p[x.i]&&!PARAM[x.g.p[x.i]]&&x.g.p[x.i].startsWith(b)),e=n.filter(x=>x.g.p[x.i]===b);const l=(e.length?e:n);c=[...l,...c.filter(x=>PARAM[x.g.p[x.i]]&&PARAM[x.g.p[x.i]][2](w))].map(x=>({g:x.g,i:x.i+1}))}
  const o=new Map();let cr=0;for(const x of c){const p=x.g.p[x.i];if(!p){cr=1;continue}const n=PARAM[p]?PARAM[p][0]:p;if(!n.toLowerCase().startsWith(deb))continue;if(!o.has(n))o.set(n,PARAM[p]?PARAM[p][1]:x.i===x.g.p.length-1?x.g.h:MOTS[p]||'')}
  if(!o.size&&!cr)return err(s,'% Unrecognized command'); dit(s,...[...o].sort(([x],[y])=>x<y?-1:1).map(([k,h])=>`  ${pad(k,22)}${h}`),...(cr&&!deb?['  <cr>']:[])); }
function executer(s,t){ // une commande déjà nettoyée
  const mots=coller(t).trim().split(/\s+/).filter(Boolean); if(!mots.length)return;
  const r=analyser(motifs(s),mots);
  if(r.ok){r.ok.f(s,r.v);return}
  if(r.amb)return err(s,`% Ambiguous command:  "${mots.slice(0,r.k+1).join(' ')}"`,`Plusieurs mots commencent ainsi : ${r.noms.slice(0,5).join(', ')}.`);
  if(r.inc)return err(s,'% Incomplete command.','La commande est bonne mais il manque la suite. Tape-la avec un ? à la fin.');
  const ail=[...'upcivld'].filter(m=>m!==s.m&&!(m==='u'&&s.m==='p')).map(m=>[m,analyser(motifs(s,m).filter(g=>g.m.includes(m)),mots)]).find(([,x])=>x.ok||x.inc);
  const dep=invite(s).length+mots.slice(0,r.k).join(' ').length+(r.k?1:0); s.out.push(['e',' '.repeat(dep)+'^']);
  err(s,"% Invalid input detected at '^' marker.",ail?`Cette commande se tape en mode ${NOMM[ail[0]]}.`:r.k?`Le mot « ${mots[r.k]} » ne va pas ici. Tape « ${mots.slice(0,r.k).join(' ')} ? » pour voir la suite.`:'Commande inconnue. Tape ? pour voir la liste.'); }

// ───────── PC : invite de commandes Windows
function windows(s,t){ const m=t.trim().split(/\s+/),c=m[0].toLowerCase().replace(/\.exe$/,''),A=s.A;
  const carte=tout=>['','Configuration IP de Windows','',...(tout?[`   Nom de l’hôte . . . . . . . . . . : ${s.d}`,'']:[]),'Carte Ethernet :','',...(!actif(s.n,s.d,'Fa0')?['   Statut du média. . . . . . . . . : Média déconnecté']:[...(tout?[`   Adresse physique . . . . . . . . : ${mac(s.d,'Fa0').replace(/\./g,'').match(/../g).join('-').toUpperCase()}`,`   DHCP activé. . . . . . . . . . . : ${A.dhcp?'Oui':'Non'}`]:[]),`   Adresse IPv4 . . . . . . . . . . : ${ips(A.ip)}`,`   Masque de sous-réseau. . . . . . : ${ips(A.mq)}`,`   Passerelle par défaut. . . . . . : ${ips(A.gw)}`,...(tout?[`   Serveurs DNS . . . . . . . . . . : ${ips(A.dns)}`]:[])])];
  if(c==='ipconfig'){const x=(m[1]||'').toLowerCase();if(x==='/renew'||x==='/release'){if(!A.dhcp)return err(s,'Le DHCP n’est pas activé sur cette carte.');if(x==='/release'){A.ip=A.mq=A.gw=A.dns=null}else dhcp(s.n);return dit(s,...carte())}return x&&x!=='/all'?err(s,'Option inconnue. Essaie ipconfig /all.'):dit(s,...carte(x==='/all'))}
  if(c==='ping'){const ip=m.slice(1).find(x=>ipn(x)!=null||x==='localhost');if(!ip)return err(s,'Écris une adresse : ping 192.168.1.1');const r=ip==='127.0.0.1'||ip==='localhost'?{ok:1,ch:[s.d]}:ping(s.n,s.d,ip);s.ping={d:s.d,ip,r};const non=/passerelle|autre réseau|pas d’adresse|pas de lien/.test(r.pb||'')&&r.ch.length===1;return dit(s,'',`Envoi d’une requête 'Ping' ${ip} avec 32 octets de données :`,...Array(4).fill(r.ok?`Réponse de ${ip} : octets=32 temps<1ms TTL=${r.ch.filter(d=>s.n.ap[d].t==='r').length?127:128}`:non?`PING : échec de la transmission.`:`Délai d’attente de la demande dépassé.`),'',`Statistiques Ping pour ${ip}:`,`    Paquets : envoyés = 4, reçus = ${r.ok?4:0}, perdus = ${r.ok?0:4} (perte ${r.ok?0:100}%)`)}
  if(c==='tracert'){const ip=m.at(-1);if(ipn(ip)==null)return err(s,'Écris une adresse : tracert 192.168.2.10');const[h,r]=tracer(s,ip);return dit(s,'',`Détermination de l’itinéraire vers ${ip}`,'',...h.map((x,i)=>`  ${i+1}    <1 ms    <1 ms    <1 ms  ${x}`),...(r.ok?['','Itinéraire déterminé.']:[`  ${h.length+1}     *        *        *     Délai d’attente dépassé.`]))}
  if(c==='arp')return dit(s,'',`Interface : ${ips(A.ip)}`,'  Adresse Internet      Adresse physique      Type',...diffuse(s.n,s.d,'Fa0',0).flatMap(x=>l3(s.n,x.d).filter(j=>j.up&&(x.svi?j.svi===x.svi:j.port===x.p&&j.tag===x.tag)&&A.mq!=null&&meme(j.ip,A.ip,A.mq)).map(j=>`  ${pad(ips(j.ip),22)}${mac(x.d,j.n).replace(/\./g,'').match(/../g).join('-')}     dynamique`)));
  if(c==='hostname')return dit(s,s.d); if(c==='cls'){s.l=[];return} if(c==='help'||c==='?')return dit(s,'ipconfig, ipconfig /all, ipconfig /renew, ping, tracert, arp -a, hostname, cls');
  err(s,`'${m[0]}' n’est pas reconnu en tant que commande interne ou externe.`,'Ici : ipconfig /all, ping, tracert, arp -a.'); }

// ───────── session d'un appareil
const session=(n,d)=>({n,d,A:n.ap[d],m:'u',x:[],h:[],l:[],out:[],q:null});
const inviteDe=s=>s.A.t==='pc'?'C:\\>':invite(s);
function taper(s,t){ // exécute une ligne et renvoie les lignes à afficher
  s.out=[]; s.ping=null; const inv=inviteDe(s);
  if(s.q){const q=s.q;s.q=null;s.out.push(['i',inv+(q.cache?'':t)]);q.f(t.trim())}
  else{ s.out.push(['i',inv+t]); const x=t.trim(); if(x){ if(!/\?$/.test(x))s.h.push(x); s.A.t==='pc'?windows(s,x):/\?$/.test(x)?aideDe(s,t.trimStart()):x[0]==='!'?0:executer(s,x) } }
  dhcp(s.n); s.l.push(...s.out); if(s.l.length>400)s.l=s.l.slice(-300); return s.out; }
function completer(s,t){ // touche Tab
  if(s.q||s.A.t==='pc'||/\s$/.test(t))return t; const mots=coller(t).trim().split(/\s+/),d=mots.pop().toLowerCase(); let c=motifs(s).map(g=>({g,i:0}));
  for(const w of mots)c=c.filter(x=>{const p=x.g.p[x.i];return p&&(PARAM[p]?PARAM[p][2](w):p.startsWith(w.toLowerCase()))}).map(x=>({g:x.g,i:x.i+1}));
  const o=[...new Set(c.map(x=>x.g.p[x.i]).filter(p=>p&&!PARAM[p]&&p.startsWith(d)))]; return o.length===1?[...mots,o[0]].join(' ')+' ':t; }
const lancer=(n,d,texte)=>{const s=session(n,d);for(const l of texte.split('\n'))taper(s,l);return s}; // plusieurs lignes d'un coup
return{ipn,ips,okM,pfx,deP,re,meme,creer,appareil,ping,dhcp,l3,actif,estTrunk,voisin,lien,diffuse,route,config,session,taper,completer,inviteDe,lancer,nomI,possede,passe,plages,a};
})();
