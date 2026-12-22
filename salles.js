// Salles 3D : la logique et les panneaux de commande. L'image est dans monde.js, chargé à l'ouverture.
// Tout se fait aussi depuis le panneau, donc sans 3D si l'appareil ne sait pas l'afficher.
const SALLES=(()=>{
// ═════════ calcul d'un circuit posé sur la platine
const trou=s=>{const m=/^([a-j+\-])\s*(\d{1,2})$/i.exec(String(s??'').trim().replace('−','-'));return m&&+m[2]>=1&&+m[2]<=20?m[1].toLowerCase()+ +m[2]:null};
const noeud=h=>h[0]==='+'?'P':h[0]==='-'?'M':(h[0]<='e'?'H':'B')+h.slice(1);
const VF={rouge:2,vert:2.2,bleu:3};
function circuit(l){ // l = [{t,a,b,v,c,on,mort}] ; masse = M, 5 V derrière 0,2 Ω
  const pere={},r=x=>pere[x]===undefined||pere[x]===x?x:pere[x]=r(pere[x]); for(const c of l)if(c.t==='fil'||c.t==='bp'&&c.on){const a=r(noeud(c.a)),b=r(noeud(c.b));if(a!==b)pere[a]=b}
  const N=x=>r(x), M=N('M'), P=N('P'), nds=[...new Set(['P',...l.flatMap(c=>[noeud(c.a),noeud(c.b)])].map(N))].filter(x=>x!==M), ix=Object.fromEntries(nds.map((x,i)=>[x,i])), n=nds.length;
  if(P===M)return{V:()=>0,I:l.map(()=>0),It:25,court:1};
  const el=l.map(c=>({c,a:N(noeud(c.a)),b:N(noeud(c.b)),on:false})); let x=[];
  for(let k=0;k<40;k++){ const A=Array.from({length:n},()=>Array(n+1).fill(0)),g=(a,b,G,J=0)=>{const i=ix[a],j=ix[b];if(i!==undefined){A[i][i]+=G;A[i][n]+=J}if(j!==undefined){A[j][j]+=G;A[j][n]-=J}if(i!==undefined&&j!==undefined){A[i][j]-=G;A[j][i]-=G}};
    for(let i=0;i<n;i++)A[i][i]+=1e-9; g(P,M,5,25);
    for(const e of el){if(e.a===e.b||e.c.mort)continue;if(e.c.t==='r')g(e.a,e.b,1/e.c.v);else if(e.c.t==='led'&&e.on)g(e.a,e.b,1/12,(VF[e.c.c]-.18)/12)}
    for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;[A[i],A[p]]=[A[p],A[i]];if(Math.abs(A[i][i])<1e-15)continue;for(let j=0;j<n;j++)if(j!==i){const f=A[j][i]/A[i][i];if(f)for(let q=i;q<=n;q++)A[j][q]-=f*A[i][q]}}
    x=A.map((l,i)=>Math.abs(l[i])<1e-15?0:l[n]/l[i]); const v=q=>q===M?0:x[ix[q]]??0; let ch=0; for(const e of el)if(e.c.t==='led'&&!e.c.mort){const u=v(e.a)-v(e.b),o=e.on?u-(VF[e.c.c]-.18)>0:u>VF[e.c.c]-.18;if(o!==e.on){e.on=o;ch=1;if(k>20)break}} if(!ch)break; }
  const v=q=>q===M?0:x[ix[q]]??0, V=h=>v(N(noeud(h)));
  const I=el.map(e=>e.a===e.b||e.c.mort?0:e.c.t==='r'?(v(e.a)-v(e.b))/e.c.v:e.c.t==='led'&&e.on?(v(e.a)-v(e.b)-(VF[e.c.c]-.18))/12:0), It=(5-v(P))/.2;
  return{V,I,It,court:It>.6,relie:(a,b)=>N(noeud(a))===N(noeud(b))};
}
// ═════════ pannes de la carte : tensions lues, ce que l'on voit, pièce en cause
const PTS=[['TP1','Après le fusible',12],['TP2','Sortie du régulateur',5],['TP3','Sortie du micro',5],['TP4','Base de Q1',.7],['TP5','Collecteur de Q1',.2]];
const PIECES={F1:'Fusible F1',U1:'Régulateur U1 (7805)',D1:'LED D1',U2:'Microcontrôleur U2',R2:'Résistance R2, 1 kΩ',Q1:'Transistor Q1 (2N2222)',M1:'Ventilateur M1',C1:'Condensateur C1'};
const GESTES={remplacer:'Remplacer la pièce',retourner:'La remonter dans le bon sens',ressouder:'Refaire la soudure'};
const DEFAUTS=[
 {id:'f1',v:[0,0,0,0,0],led:0,fan:0,p:'F1',g:'remplacer',e:'Rien ne s’allume, le ventilateur ne tourne pas.',x:'12 V arrivent au bornier, mais 0 V après le fusible : il est coupé. Avant d’en mettre un neuf, on cherche ce qui l’a fait griller, par exemple un court-circuit.'},
 {id:'u1',v:[12.1,0,0,0,12],led:0,fan:0,p:'U1',g:'remplacer',e:'La LED est éteinte et le ventilateur ne tourne pas.',x:'12 V à l’entrée du régulateur, 0 V à sa sortie : c’est lui. Hors tension, on vérifie aussi que le 5 V n’est pas en court-circuit.'},
 {id:'d1',v:[12.1,5,5,.7,.2],led:0,fan:1,p:'D1',g:'retourner',e:'Le ventilateur tourne, mais la LED reste éteinte.',x:'Toutes les tensions sont bonnes. Seule la LED ne marche pas : son méplat, la cathode, est du côté du plus. Il faut la retourner.'},
 {id:'r2',v:[12.1,5,5,0,12],led:1,fan:0,p:'R2',g:'ressouder',e:'La LED est allumée, le ventilateur ne tourne pas.',x:'5 V avant R2, 0 V après : le courant ne passe pas. La soudure de R2 est froide, en boule et terne. On la refait avec un peu d’étain et de flux.'},
 {id:'q1',v:[12.1,5,5,.7,12],led:1,fan:0,p:'Q1',g:'remplacer',e:'La LED est allumée, le ventilateur ne tourne pas.',x:'La base est à 0,7 V, donc le transistor est commandé. Pourtant le collecteur reste à 12 V au lieu de 0,2 V : le transistor est coupé.'},
 {id:'u2',v:[12.1,5,0,0,12],led:1,fan:0,p:'U2',g:'remplacer',e:'La LED est allumée, le ventilateur ne tourne pas, même quand il fait chaud.',x:'Le micro a bien ses 5 V, mais sa sortie reste à 0 V : il ne donne pas l’ordre. On contrôle le programme, puis on remplace le micro.'},
 {id:'m1',v:[12.1,5,5,.7,0],led:1,fan:0,p:'M1',g:'remplacer',e:'La LED est allumée, le ventilateur ne tourne pas.',x:'Le transistor est commandé, et son collecteur est à 0 V : le 12 V n’arrive plus à travers le moteur. Le bobinage du ventilateur est coupé.'}];
// ═════════ baie : matériel et règles
const MAT3={pan:['Panneau de brassage',1,'Il reçoit les câbles des prises murales. On ne bouge plus ces câbles : on brasse devant, avec des cordons courts.'],pas:['Passe-câbles',1,'Il guide les cordons entre le panneau et le commutateur. L’air passe et on retrouve un câble en deux secondes.'],sw:['Commutateur 24 ports',1,'Il relie les machines du réseau local. Une LED verte par port : le lien est monté.'],rou:['Routeur',1,'Il relie le réseau du lycée aux autres réseaux et à Internet.'],srv:['Serveur 2U',2,'Fichiers, comptes, sauvegardes. Lourd : il va dans le bas de la baie.'],ond:['Onduleur 2U',2,'Des batteries qui prennent le relais pendant une coupure, le temps d’éteindre proprement. Le plus lourd : tout en bas.']};
const NU=18, REGLES=[['Les 6 appareils sont fixés',p=>Object.keys(MAT3).every(k=>p[k])],['L’onduleur, le plus lourd, est tout en bas',p=>p.ond===1],['Le serveur est dans le bas, sous l’unité 7',p=>p.srv&&p.srv<=6],['Le panneau de brassage est au-dessus du commutateur',p=>p.pan&&p.sw&&p.pan>p.sw],['Le passe-câbles est entre les deux',p=>p.pas&&p.pas<p.pan&&p.pas>p.sw],['Les cordons restent courts : 3 unités au plus entre panneau et commutateur',p=>p.pan&&p.sw&&p.pan-p.sw>0&&p.pan-p.sw<=3]];
const BONNE={pan:17,pas:16,sw:15,rou:13,srv:3,ond:1};
const COULS={bleu:['Bleu','#2a5bff'],vert:['Vert','#1f9d55'],jaune:['Jaune','#f2b90f'],rouge:['Rouge','#dc2f45']};
const BRASS=[{p:1,q:'Bureau du prof',v:'VLAN 10, PROFS',d:[1,8],c:'bleu'},{p:2,q:'Poste élève 1',v:'VLAN 20, ELEVES',d:[9,16],c:'vert'},{p:3,q:'Poste élève 2',v:'VLAN 20, ELEVES',d:[9,16],c:'vert'},{p:7,q:'Borne Wi-Fi',v:'VLAN 30, WIFI',d:[17,20],c:'jaune'},{p:24,q:'Routeur',v:'Trunk',d:[24,24],c:'rouge'}];
// ═════════ salle informatique : réseau de départ et pannes tirées au hasard
const LAN='192.168.10.', reseau=()=>{const pc=i=>['pc',LAN+(10+i)+'/24',LAN+'254'],n=Reseau.creer({R1:['r',2],SW1:['sw',8],SRV:['pc',LAN+'50/24',LAN+'254'],NET:['pc','8.8.8.8/24','8.8.8.254'],PC1:pc(1),PC2:pc(2),PC3:pc(3),PC4:pc(4),PC5:pc(5),PC6:pc(6)},[['R1','Gi0/0','SW1','Gi0/1'],['R1','Gi0/1','NET','Fa0'],['SRV','Fa0','SW1','Fa0/8'],...[1,2,3,4,5,6].map(i=>['PC'+i,'Fa0','SW1','Fa0/'+i])]);
 Reseau.lancer(n,'R1',`enable\nconfigure terminal\ninterface gi0/0\nip address ${LAN}254 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 8.8.8.254 255.255.255.0\nno shutdown\nend`);Reseau.lancer(n,'SW1','enable\nconfigure terminal\nvlan 99\nname QUARANTAINE\nend');return n};
const PANNES=[
 {id:'cable',e:p=>`${p} : « Je n’ai plus rien, même pas le serveur. »`,f:(n,p)=>{Reseau.lien(n,p,'Fa0').ok=false},x:'Le câble était débranché. La LED éteinte le montrait : on regarde toujours la couche 1 en premier.'},
 {id:'port',e:p=>`${p} : « Plus de réseau depuis ce matin. Le câble est bien branché. »`,f:(n,p)=>{n.ap.SW1.itf['Fa0/'+p.slice(2)].off=true},x:'Le port du commutateur était éteint. Le câble était bon, mais pas de lumière des deux côtés : on remonte jusqu’au commutateur.'},
 {id:'vlan',e:p=>`${p} : « La LED est verte, mais rien ne marche. »`,f:(n,p)=>{Object.assign(n.ap.SW1.itf['Fa0/'+p.slice(2)],{mode:'access',vlan:99})},x:'Le port était dans le VLAN 99, la quarantaine. LED verte et rien ne passe : c’est la couche 2, on regarde les VLAN.'},
 {id:'passerelle',e:p=>`${p} : « J’ouvre le serveur, mais pas Internet. »`,f:(n,p)=>{n.ap[p].gw=Reseau.ipn(LAN+'1')},x:'La passerelle était fausse. Le réseau local marche, pas le reste : c’est presque toujours la passerelle.'},
 {id:'adresse',e:p=>`${p} : « Rien ne marche depuis que j’ai changé un réglage. »`,f:(n,p)=>{n.ap[p].ip=Reseau.ipn('192.168.1.'+(10+ +p.slice(2)))},x:'L’adresse était dans un autre réseau : 192.168.1 au lieu de 192.168.10.'},
 {id:'routeur',tous:1,e:()=>'Tous les postes : « Plus d’Internet, mais le serveur marche. »',f:n=>{n.ap.R1.itf['Gi0/1'].off=true},x:'Tout le monde est touché, et le réseau local marche : la panne est au-delà, sur le routeur. Son port vers Internet était éteint.'}];
const FICHES={
 'salle-baie':{m:'net',t:'Monter une *baie*',n:'Baie réseau',s:'Place le matériel, puis brasse les cordons',i:'epreuve',sea:['ccf-net6'],mot:'18U'},
 'salle-info':{m:'net',t:'Dépanner la *salle*',n:'Salle informatique',s:'Six postes, un ticket, une panne à trouver',i:'net',sea:['ccf-net5','ccf-net7'],mot:'B12'},
 'salle-platine':{m:'elec',t:'La platine *d’essai*',n:'Platine d’essai',s:'Pose les composants, mesure, allume la LED',i:'elec',sea:['ccf-elec7','ccf-elec1','ccf-elec2','ccf-elec5'],mot:'5 V'},
 'salle-carte':{m:'elec',t:'La carte *en panne*',n:'Carte à dépanner',s:'Mesure, trouve la pièce, répare',i:'puce',sea:['ccf-elec3','ccf-elec4','ccf-elec5'],mot:'TP3'}};
return{trou,noeud,VF,circuit,PTS,PIECES,GESTES,DEFAUTS,MAT3,NU,REGLES,BONNE,COULS,BRASS,LAN,reseau,PANNES,FICHES};
})();
// ═════════ pages des salles : le cadre 3D à gauche, les commandes à droite
function PAGES3D(X){
const {$,esc,T,ic,pl,dec,mel,tete,sect,retour,liste,app,seg,ui,vue,toast,champ,sean}=X, S=SALLES, FI=S.FICHES, IDS=Object.keys(FI);
const lab=id=>X.E().labo?.[id]||{}, et=id=>(ui.s3??={})[id]??=NEUF[id](), pc=l=>l[Math.floor(Math.random()*l.length)];
const b=(x,t,c='g2',i='',o='')=>`<button type="button" class="b ${c}" data-a="s3" data-x="${x}" ${o}>${i?ic(i):''}${t}</button>`;
const puce=(x,t,on,c='')=>`<button type="button" class="p3 ${c}" data-a="s3" data-x="${x}" aria-pressed="${!!on}">${t}</button>`;
const coche=(ok,t)=>`<li class="${ok?'o':''}"><i>${ic('ok')}</i><span>${T(t)}</span></li>`;
const V1=v=>dec(+v.toFixed(Math.abs(v)<1?2:1))+'\u00a0V';
let M=null, charge=null, rate='';
const NEUF={
 'salle-baie':()=>({et:'monter',pl:{},sel:'ond',u:1,co:[],c:'bleu',a:0,b:0,v:null}),
 'salle-info':()=>tirage({}),
 'salle-platine':()=>({d:0,l:[],o:'r220',a:null,s:[null,null],v:null}),
 'salle-carte':()=>{const f=lab('salle-carte').f||{},r=S.DEFAUTS.filter(d=>!f[d.id]);return{p:pc(r.length?r:S.DEFAUTS).id,mes:{},pc:'',ge:'remplacer',v:null,n:0}}};
function tirage(av){const f=lab('salle-info').f||{},r=S.PANNES.filter(p=>!f[p.id]&&p.id!==av.p),p=pc(r.length?r:S.PANNES.filter(p=>p.id!==av.p)),q='PC'+(1+Math.floor(Math.random()*6)),n=S.reseau();p.f(n,q);return{n,p:p.id,q,sel:p.tous?'PC1':q,j:[],aide:0,fini:0}}
const relire=s=>s.r=S.circuit(s.l);

// ───────── panneaux
const P={
'salle-baie'(s){ const okM=S.REGLES.every(([,f])=>f(s.pl));
 if(s.et==='monter'){const k=s.sel,[n,h,d]=S.MAT3[k];
  return`<div class="lp3">${Object.entries(S.MAT3).map(([k,[n]])=>puce('sel:'+k,`${n}${s.pl[k]?`<em>U${s.pl[k]}</em>`:''}`,k===s.sel,s.pl[k]?'ok':'')).join('')}</div>
  <div class="w2"><h3>${n}</h3><p class="s">${T(d)}</p><div class="pas3"><span>Unité</span>${b('u:-1','−','g2 rond3','','aria-label="Descendre d’une unité"')}<b>${s.u}</b>${b('u:1','+','g2 rond3','','aria-label="Monter d’une unité"')}${b('fixer',s.pl[k]?'Déplacer ici':'Fixer ici','')}${s.pl[k]?b('oter','Retirer'):''}</div></div>
  <ul class="ck">${S.REGLES.map(([t,f])=>coche(f(s.pl),t)).join('')}</ul>${okM?`<p class="note v"><b>Baie bien montée.</b> ${T('Le poids en bas, les cordons courts en haut.')}</p>`:''}<div class="bs">${okM?b('et:brasser','Passer au brassage','','suite'):b('montre','Monter pour moi')}${Object.keys(s.pl).length?b('vide','Vider la baie'):''}</div>`}
 if(!s.pl.pan||!s.pl.sw)return`<p>${T('Il faut un panneau de brassage et un commutateur dans la baie.')}</p><div class="bs">${b('montre','Monter la baie pour moi','')}</div>`;
 const opt=(v,l)=>`<option value="0">—</option>`+Array.from({length:24},(_,i)=>`<option ${v===i+1?'selected':''} ${l.includes(i+1)?'disabled':''}>${i+1}</option>`).join('');
 return`<table class="t3"><thead><tr><th>Prise</th><th>Où</th><th>Ports</th><th>Cordon</th></tr></thead><tbody>${S.BRASS.map(r=>{const c=s.co.find(c=>c.p===r.p),ok=c&&juste(r,c);return`<tr class="${s.v&&c?ok?'o':'x':''}"><td><b>${r.p}</b></td><td>${r.q}<small>${r.v}</small></td><td>${r.d[0]===r.d[1]?r.d[0]:r.d.join(' à ')}</td><td><i class="pt3" style="--k:${S.COULS[r.c][1]}"></i>${S.COULS[r.c][0]}</td></tr>`}).join('')}</tbody></table>
 <div class="w2"><p class="s">${T(s.a?`Prise ${s.a} choisie. Touche maintenant un port du commutateur.`:'Choisis une couleur, touche une prise du panneau, puis un port du commutateur.')}</p><div class="co3" role="group" aria-label="Couleur du cordon">${Object.entries(S.COULS).map(([k,[n,h]])=>`<button type="button" data-a="s3" data-x="c:${k}" aria-pressed="${s.c===k}" aria-label="${n}" style="--k:${h}"></button>`).join('')}</div>
 <form data-f="s3" class="fo3"><label><span>Panneau</span><select name="a">${opt(s.a,s.co.map(c=>c.p))}</select></label><label><span>Commutateur</span><select name="b">${opt(0,s.co.map(c=>c.s))}</select></label><button class="b t">Brancher</button></form></div>
 ${s.co.length?`<div class="lp3">${s.co.map((c,i)=>puce('debr:'+i,`<i class="pt3" style="--k:${S.COULS[c.c][1]}"></i>${c.p} → ${c.s}<em aria-label="Débrancher">×</em>`)).join('')}</div>`:''}${s.v?s.v:''}<div class="bs">${b('verif','Vérifier le brassage','','ok')}${b('et:monter','Revoir la baie')}${s.co.length?b('deb','Tout débrancher'):b('montreb','Brancher pour moi')}</div>`},
'salle-info'(s){ const n=s.n,A=n.ap[s.sel],p=S.PANNES.find(p=>p.id===s.p),up=(d,q)=>Reseau.actif(n,d,q),I=Reseau.ips;
 const noms=['PC1','PC2','PC3','PC4','PC5','PC6','SW1','R1','SRV'], aff={SW1:'Commutateur',R1:'Routeur',SRV:'Serveur'};
 const led=o=>`<span class="led3 ${o?'o':''}"></span>${o?'vert':'éteint'}`;
 const corps=A.t==='pc'?`<dl class="dl3"><div><dt>Voyant réseau</dt><dd>${led(up(s.sel,'Fa0'))}</dd></div><div><dt>Adresse IP</dt><dd>${I(A.ip)}</dd></div><div><dt>Masque</dt><dd>${I(A.mq)}</dd></div><div><dt>Passerelle</dt><dd>${I(A.gw)}</dd></div></dl>
  <div class="bs">${b('ping:254','Ping passerelle')}${s.sel==='SRV'?'':b('ping:50','Ping serveur')}${b('ping:8','Ping Internet')}</div>
  ${s.sel==='SRV'?'':`<details class="d3"><summary>Agir sur ce poste</summary><div class="bs">${b('cable','Rebrancher le câble')}</div><form data-f="s3" class="fo3"><label><span>Adresse IP</span><input name="ip" value="${I(A.ip)}" inputmode="decimal" autocomplete="off"></label><label><span>Passerelle</span><input name="gw" value="${I(A.gw)}" inputmode="decimal" autocomplete="off"></label><button class="b t">Appliquer</button></form></details>`}`
 :A.t==='sw'?`<table class="t3"><thead><tr><th>Port</th><th>Vers</th><th>Voyant</th><th>VLAN</th></tr></thead><tbody>${Object.entries(A.itf).filter(([k])=>/^Fa|Gi0\/1/.test(k)).map(([k,i])=>{const v=Reseau.voisin(n,'SW1',k);return v?`<tr><td><b>${k}</b></td><td>${v[0]}</td><td>${led(up('SW1',k))}</td><td>${i.vlan}</td></tr>`:''}).join('')}</tbody></table><form data-f="s3" class="fo3"><label><span>Port</span><select name="po">${Object.keys(A.itf).filter(k=>/^Fa/.test(k)).map(k=>`<option>${k}</option>`).join('')}</select></label><label><span>Action</span><select name="ac"><option value="on">Allumer le port</option><option value="v1">Mettre dans le VLAN 1</option><option value="off">Éteindre le port</option></select></label><button class="b t">Appliquer</button></form>`
 :`<table class="t3"><thead><tr><th>Interface</th><th>Vers</th><th>Adresse</th><th>État</th></tr></thead><tbody>${['Gi0/0','Gi0/1'].map((k,j)=>`<tr><td><b>${k}</b></td><td>${j?'Internet':'Salle'}</td><td>${I(A.itf[k].ip)}</td><td>${led(!A.itf[k].off)}</td></tr>`).join('')}</tbody></table><div class="bs">${['Gi0/0','Gi0/1'].map(k=>b('itf:'+k,`${A.itf[k].off?'Allumer':'Éteindre'} ${k}`)).join('')}</div>`;
 return`<p class="note b"><b>Ticket</b><br>${T(p.e(s.q))}</p><div class="lp3">${noms.map(k=>puce('sel:'+k,aff[k]||k,k===s.sel,s.fini?'':k===s.q&&!p.tous?'al':'')).join('')}</div><div class="w2"><h3>${aff[s.sel]||s.sel}</h3>${corps}</div>
 ${s.j.length?`<div class="term" aria-live="polite">${s.j.slice(-4).map(l=>`<p class="${l[1]?'v':'r'}">${esc(l[0])}</p>`).join('')}</div>`:''}${s.aide?`<p class="note">${T(aideInfo(s))}</p>`:''}
 ${s.fini?`<p class="note v"><b>Réparé.</b> ${T(p.x)}</p><div class="bs">${b('suiv','Autre panne','','suite')}</div>`:`<div class="bs">${b('aide','Aide')}${b('suiv','Changer de panne')}</div>`}`},
'salle-platine'(s){ const r=relire(s),D=DEFIS[s.d],f=lab('salle-platine').f||{},ou=OUT3.find(o=>o[0]===s.o),mes=s.s[0]&&s.s[1]?r.V(s.s[0])-r.V(s.s[1]):null;
 return`<div class="lp3">${DEFIS.map((d,i)=>puce('defi:'+i,`${i+1}. ${d.t}`,i===s.d,f[i]?'ok':'')).join('')}</div><p>${T(D.e)}</p><div class="w2"><div class="lp3">${OUT3.map(o=>puce('o:'+o[0],o[1],o[0]===s.o)).join('')}</div>
 <p class="s">${s.o==='mes'?T(s.a?'Touche le trou de la sonde noire.':'Touche le trou de la sonde rouge, puis celui de la noire.'):T(s.a?`Départ en ${s.a}. Touche le trou d’arrivée${ou[3]?' : '+ou[3]:''}.`:`Touche le trou de départ${ou[2]?' : '+ou[2]:''}.`)}</p>
 <form data-f="s3" class="fo3"><label><span>${s.o==='mes'?'Sonde rouge':'De'}</span><input name="a" value="${s.a||''}" placeholder="a3" maxlength="3" autocapitalize="off" autocomplete="off" spellcheck="false"></label><label><span>${s.o==='mes'?'Sonde noire':'Vers'}</span><input name="b" placeholder="-3" maxlength="3" autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="b t">${s.o==='mes'?'Mesurer':'Poser'}</button></form>${mes!=null?`<p class="lcd3" aria-live="polite"><b>${dec(+mes.toFixed(2))}</b>V<small>entre ${s.s[0]} et ${s.s[1]}</small></p>`:''}</div>
 ${r.court?`<p class="note r"><b>Court-circuit.</b> ${T('Le plus touche le moins sans résistance. L’alimentation s’est coupée.')}</p>`:''}${s.l.length?`<ul class="cp3">${s.l.map((c,i)=>`<li><span><b>${nomC(c)}</b> ${c.a} → ${c.b}${c.t==='led'?`<small class="${c.mort?'x':''}">${c.mort?'grillée':Math.abs(r.I[i])>1e-4?dec(+(r.I[i]*1000).toFixed(1))+' mA':'éteinte'}</small>`:''}</span>${c.t==='bp'?b('appui:'+i,c.on?'Relâcher':'Appuyer','t2'):''}${b('ote:'+i,ic('non'),'g2 rond3','',`aria-label="Retirer ${nomC(c)}"`)}</li>`).join('')}</ul>`:''}
 ${s.v||''}<div class="bs">${b('verif','Vérifier','','ok')}${b('aide','Aide')}${b('montre','Montrer le montage')}${s.l.length?b('vide','Vider'):''}</div><p class="s">${T('Rangée + : 5 V. Rangée − : masse. Les trous a à e d’une même colonne sont reliés, f à j aussi.')}</p>`},
'salle-carte'(s){ const d=S.DEFAUTS.find(d=>d.id===s.p);
 return`<p class="note b"><b>Ticket</b><br>${T(d.e)}</p><h3 class="h33">Mesurer</h3><div class="tp3">${S.PTS.map(([k,n,v],i)=>`<button type="button" data-a="s3" data-x="mes:${i}" class="${s.mes[i]!=null?'f':''}"><b>${k}</b><span>${n}<small>attendu ${dec(v)} V</small></span><em>${s.mes[i]!=null?V1(s.mes[i]):'—'}</em></button>`).join('')}</div>
 ${s.v||''}${s.fini?`<div class="bs">${b('suiv','Autre panne','','suite')}</div>`:`<h3 class="h33">Réparer</h3><form data-f="s3" class="fo3"><label><span>Pièce en cause</span><select name="pc"><option value="">Choisir</option>${Object.entries(S.PIECES).map(([k,n])=>`<option value="${k}" ${s.pc===k?'selected':''}>${n}</option>`).join('')}</select></label><label><span>Geste</span><select name="ge">${Object.entries(S.GESTES).map(([k,n])=>`<option value="${k}" ${s.ge===k?'selected':''}>${n}</option>`).join('')}</select></label><button class="b t">Réparer</button></form><div class="bs">${b('aide','Aide')}</div>`}`}
};
const juste=(r,c)=>c.s>=r.d[0]&&c.s<=r.d[1]&&c.c===r.c;
const nomC=c=>c.t==='r'?(c.v>=1000?c.v/1000+' kΩ':c.v+' Ω'):c.t==='led'?'LED '+c.c:c.t==='bp'?'Bouton':'Fil';
const OUT3=[['r220','220 Ω'],['r330','330 Ω'],['r1000','1 kΩ'],['r10000','10 kΩ'],['ledrouge','LED rouge','patte longue, le plus','patte courte, le moins'],['ledvert','LED verte','patte longue, le plus','patte courte, le moins'],['bp','Bouton'],['fil','Fil'],['mes','Multimètre']];
const R3=(v,a,b)=>({t:'r',v,a,b}),L3=(c,a,b)=>({t:'led',c,a,b}),F3=(a,b)=>({t:'fil',a,b});
const allumees=(l,on)=>{const m=l.map(c=>c.t==='bp'?{...c,on}:c),r=S.circuit(m);return m.map((c,i)=>c.t==='led'&&!c.mort?r.I[i]*1000:null).filter(x=>x!=null)}, bon=i=>i>=5&&i<=20;
const DEFIS=[
 {t:'Allumer une LED',e:'Allume une LED avec sa résistance. Courant attendu : entre 5 et 20 mA.',a:'5 V − 2 V = 3 V pour la résistance. Avec 220 Ω, cela fait 13,7 mA. Le trajet : rangée +, résistance, patte longue, patte courte, rangée −.',l:[R3(220,'+3','a3'),L3('rouge','b3','b6'),F3('c6','-6')],
  v:l=>{const i=allumees(l,1);return!i.length?'Il manque une LED en état de marche.':!i.some(x=>x>.1)?'La LED est éteinte. Suis le trajet du + au −, trou par trou, et vérifie son sens.':!i.some(bon)?'La LED s’allume, mais le courant n’est pas entre 5 et 20 mA. Change la résistance.':''}},
 {t:'Un bouton',e:'La LED ne doit s’allumer que quand tu appuies sur le bouton.',a:'Le bouton se place en série : il coupe le trajet. Rangée +, résistance, bouton, LED, rangée −.',l:[R3(220,'+3','a3'),{t:'bp',a:'b3',b:'b5'},L3('rouge','c5','c8'),F3('d8','-8')],
  v:l=>!l.some(c=>c.t==='bp')?'Il manque le bouton.':allumees(l,0).some(x=>x>.1)?'La LED s’allume sans appuyer : le bouton n’est pas dans le trajet.':!allumees(l,1).some(bon)?'Bouton appuyé, la LED ne s’allume pas correctement.':''},
 {t:'Deux LED',e:'Allume deux LED qui ne dépendent pas l’une de l’autre : si une grille, l’autre reste allumée.',a:'Deux branches en parallèle, chacune avec sa résistance : une LED rouge avec 220 Ω, une verte avec 220 Ω.',l:[R3(220,'+3','a3'),L3('rouge','b3','b6'),F3('c6','-6'),R3(220,'+11','a11'),L3('vert','b11','b14'),F3('c14','-14')],
  v:l=>{const k=l.map((c,i)=>c.t==='led'&&!c.mort?i:-1).filter(i=>i>=0),i=allumees(l,1);return k.length<2?'Il faut deux LED.':i.filter(bon).length<2?'Les deux LED doivent avoir entre 5 et 20 mA.':k.some(j=>!allumees(l.filter((_,q)=>q!==j),1).some(bon))?'Si tu enlèves une LED, l’autre s’éteint : mets-les en parallèle.':l.filter(c=>c.t==='r').length<2?'Il faut une résistance pour chaque LED.':''}},
 {t:'Pont diviseur',e:'Fabrique 2,5 V à partir de 5 V, avec deux résistances, puis mesure-les au multimètre.',a:'Deux résistances égales en série entre + et −. Le milieu est à la moitié de la tension : sonde rouge au milieu, sonde noire sur la rangée −.',l:[R3(1000,'+4','a4'),R3(1000,'b4','b9'),F3('c9','-9')],so:['d4','-12'],
  v:(l,s)=>{const r=S.circuit(l),u=s.s[0]&&s.s[1]?r.V(s.s[0])-r.V(s.s[1]):null;return l.filter(c=>c.t==='r').length<2?'Il faut deux résistances.':u==null?'Le montage est posé. Maintenant, mesure avec le multimètre.':Math.abs(u-2.5)>.13?`Tu lis ${dec(+u.toFixed(2))} V. On cherche 2,5 V.`:Math.abs(r.V('+1')-r.V(s.s[0]))<.1?'Mesure au milieu du pont.':''}}];
const aideInfo=s=>{const p=S.PANNES.find(p=>p.id===s.p),A=s.n.ap[s.q],r=p.tous?'PC1':s.q;return s.aide===1?p.tous?'Tout le monde est touché : ce n’est donc pas un poste. Regarde ce qui est commun à tous.':'Un seul poste est touché. Couche 1 d’abord : son voyant est-il vert ? Compare ensuite avec un poste qui marche.':s.aide===2?'Fais les trois ping dans l’ordre : passerelle, serveur, Internet. Le premier qui échoue dit où chercher.':{cable:'Le voyant est éteint et le port du commutateur est allumé : il reste le câble.',port:'Le voyant est éteint. Regarde l’état du port sur le commutateur, pas seulement le câble.',vlan:`Compare les VLAN dans le tableau du commutateur : celui du ${s.q} est différent des autres.`,passerelle:`Compare la passerelle de ${s.q} avec celle d’un poste qui marche.`,adresse:`Compare l’adresse de ${s.q} avec celle d’un poste qui marche : le troisième nombre.`,routeur:'Le serveur répond, pas Internet. Regarde les deux interfaces du routeur.'}[s.p]};

// ───────── gestes
const reussi=(id,f,n)=>{let k=0;X.noter(id,x=>{(x.f??={})[f]=1},n<=Object.keys({...(lab(id).f||{}),[f]:1}).length)};
const brancher=(s,a,c)=>{if(!a||!c)return;if(s.co.some(x=>x.p===a||x.s===c))return toast('Déjà pris');s.co.push({p:a,s:c,c:s.c});s.a=0;s.v=null};
const poser=(s,a,c)=>{if(!a||!c)return toast('Trou inconnu : a à j, + ou −, colonnes 1 à 20');if(a===c)return toast('Choisis deux trous différents');s.a=null;s.v=null;
 if(s.o==='mes'){s.s=[a,c];return} const pris=x=>s.l.some(k=>k.a===x||k.b===x);if(pris(a)||pris(c))return toast('Un trou est déjà occupé');
 const o=s.o;s.l.push(o[0]==='r'?R3(+o.slice(1),a,c):o==='bp'?{t:'bp',a,b:c}:o==='fil'?F3(a,c):L3(o.slice(3),a,c));griller(s)};
const griller=s=>{for(let k=0;k<6;k++){const r=relire(s);let g=0;s.l.forEach((c,i)=>{if(c.t==='led'&&!c.mort&&r.I[i]>.045){c.mort=1;g=1}});if(!g)break;toast('La LED a grillé : trop de courant');relire(s)}};
const testerInfo=s=>{if(s.fini)return;const p=S.PANNES.find(p=>p.id===s.p);if(['PC1','PC2','PC3','PC4','PC5','PC6'].every(q=>['254','50'].every(x=>Reseau.ping(s.n,q,S.LAN+x).ok)&&Reseau.ping(s.n,q,'8.8.8.8').ok)){s.fini=1;s.aide=0;reussi('salle-info',s.p,3);toast('Panne réparée')}};
const G={
'salle-baie':{
 et(s,k){s.et=k;s.v=null}, sel(s,k){s.sel=k;s.u=s.pl[k]||s.u}, u(s,d){s.u=Math.max(1,Math.min(S.NU+1-S.MAT3[s.sel][1],s.u+ +d))},
 fixer(s){const h=S.MAT3[s.sel][1];s.u=Math.min(s.u,S.NU+1-h);for(const[k,u]of Object.entries(s.pl))if(k!==s.sel&&s.u<u+S.MAT3[k][1]&&u<s.u+h)return toast(`Place prise : ${S.MAT3[k][0]}`);s.pl[s.sel]=s.u;if(s.sel==='pan'||s.sel==='sw')s.co=[];const r=Object.keys(S.MAT3).find(k=>!s.pl[k]);if(r)s.sel=r;if(S.REGLES.every(([,f])=>f(s.pl))&&!(lab('salle-baie').f||{}).m){reussi('salle-baie','m',2);toast('Baie bien montée')}},
 oter(s){delete s.pl[s.sel];if(s.sel==='pan'||s.sel==='sw')s.co=[]}, vide(s){s.pl={};s.co=[]}, montre(s){s.pl={...S.BONNE};s.co=[]},
 c(s,k){s.c=k}, debr(s,i){s.co.splice(+i,1);s.v=null}, deb(s){s.co=[];s.v=null;s.vu=0}, montreb(s){s.co=S.BRASS.map((r,i)=>({p:r.p,s:r.d[0]+(r.p===3?1:0),c:r.c}));s.v=null;s.vu=1},
 verif(s){const e=S.BRASS.map(r=>{const c=s.co.find(c=>c.p===r.p);return!c?`Prise ${r.p} : pas de cordon.`:c.s<r.d[0]||c.s>r.d[1]?`Prise ${r.p} : port ${c.s}, donc mauvais VLAN.`:c.c!==r.c?`Prise ${r.p} : cordon ${S.COULS[r.c][0].toLowerCase()} attendu.`:''}).filter(Boolean),t=s.co.filter(c=>!S.BRASS.some(r=>r.p===c.p));for(const c of t)e.push(`Prise ${c.p} : ce cordon n’est pas prévu.`);
  s.v=e.length?`<p class="note r">${e.map(T).join('<br>')}</p>`:`<p class="note v"><b>Brassage conforme.</b> ${T('Dernier geste : étiqueter les deux bouts de chaque cordon et mettre le plan à jour.')}</p>`;if(!e.length){if(!s.vu){reussi('salle-baie','b',2);toast('Brassage conforme')}else s.v+=`<p class="note">${T('Débranche tout et refais-le sans aide pour le valider.')}</p>`}},
 f(s,f){brancher(s,+f.elements.a.value,+f.elements.b.value)},
 touche(s,t){if(s.et==='monter'){if(t.k){s.sel=t.k;s.u=s.pl[t.k]}else if(t.u){s.u=t.u;return G['salle-baie'].fixer(s)}}else if(t.p){s.a=s.a===t.p?0:t.p}else if(t.s){if(!s.a)return toast('Commence par une prise du panneau');brancher(s,s.a,t.s)}}},
'salle-info':{
 sel(s,k){s.sel=k}, suiv(s){Object.assign(s,tirage(s))}, aide(s){s.aide=Math.min(3,s.aide+1)},
 ping(s,x){const ip=x==='8'?'8.8.8.8':S.LAN+x,r=Reseau.ping(s.n,s.sel,ip);s.j.push([`${s.sel}> ping ${ip} : ${r.ok?'réponse reçue':r.ch.length<2?/lien/.test(r.pb)?'carte réseau déconnectée':'hôte de destination injoignable':'délai d’attente dépassé'}`,r.ok]);s.pk={ch:r.ch,re:r.ok?r.re:null,t:Date.now()}},
 cable(s){const l=Reseau.lien(s.n,s.sel,'Fa0'),ok=l.ok;l.ok=true;s.j.push([ok?`${s.sel} : le câble était déjà bien branché`:`${s.sel} : câble rebranché`,!ok]);testerInfo(s)},
 itf(s,k){const i=s.n.ap.R1.itf[k];i.off=!i.off;s.j.push([`R1 ${k} : ${i.off?'éteinte':'allumée'}`,!i.off]);testerInfo(s)},
 f(s,f){const e=f.elements;if(e.ip){const i=Reseau.ipn(e.ip.value),g=Reseau.ipn(e.gw.value);if(i==null||g==null)return toast('Adresse incorrecte');Object.assign(s.n.ap[s.sel],{ip:i,gw:g});s.j.push([`${s.sel} : adresse ${Reseau.ips(i)}, passerelle ${Reseau.ips(g)}`,1])}else{const i=s.n.ap.SW1.itf[e.po.value],a=e.ac.value;if(a==='v1')Object.assign(i,{mode:'access',vlan:1});else i.off=a==='off';s.j.push([`SW1 ${e.po.value} : ${a==='v1'?'VLAN 1':a==='on'?'port allumé':'port éteint'}`,a!=='off'])}testerInfo(s)},
 touche(s,t){if(t.k)s.sel=t.k}},
'salle-platine':{
 defi(s,i){if(s.d===+i)return;s.d=+i;G['salle-platine'].vide(s)}, o(s,k){s.o=k;s.a=null}, ote(s,i){s.l.splice(+i,1);s.v=null}, appui(s,i){s.l[+i].on=!s.l[+i].on;griller(s)}, vide(s){s.l=[];s.s=[null,null];s.v=null;s.a=null;s.vu=0},
 aide(s){s.v=`<p class="note">${T(DEFIS[s.d].a)}</p>`}, montre(s){const d=DEFIS[s.d];s.l=d.l.map(c=>({...c}));s.s=d.so?[...d.so]:[null,null];s.v=`<p class="note b">${T('Voilà un montage possible. Vide la platine et refais-le de mémoire.')}</p>`;s.vu=1},
 verif(s){const d=DEFIS[s.d],e=relire(s).court?'Il y a un court-circuit : enlève le fil qui relie + et −.':d.v(s.l,s);s.v=`<p class="note ${e?'r':'v'}">${e?T(e):`<b>Montage réussi.</b> ${s.d<3?'Passe au défi suivant.':'Les quatre défis se ressemblent : toujours suivre le courant.'}`}</p>`;if(!e){if(!s.vu)reussi('salle-platine',s.d,4);else s.v+=`<p class="note">${T('Vide la platine et refais-le sans aide pour le valider.')}</p>`}},
 f(s,f){poser(s,S.trou(f.elements.a.value),S.trou(f.elements.b.value))},
 touche(s,t){if(t.c!=null&&s.l[t.c]?.t==='bp')return G['salle-platine'].appui(s,t.c);if(!t.h)return;if(!s.a)s.a=t.h;else if(s.a===t.h)s.a=null;else poser(s,s.a,t.h)}},
'salle-carte':{
 mes(s,i){const d=S.DEFAUTS.find(d=>d.id===s.p);s.mes[i]=s.fini?[12.1,5,5,.7,.2][i]:d.v[i];s.der=+i}, suiv(s){const a=s.p;for(const k in s)delete s[k];Object.assign(s,NEUF['salle-carte']());if(s.p===a)s.p=pc(S.DEFAUTS.filter(d=>d.id!==a)).id},
 aide(s){s.v=`<p class="note">${T('Suis le courant : bornier, fusible, régulateur, micro, R2, Q1, ventilateur. La panne est entre le dernier point bon et le premier point mauvais.')}</p>`},
 f(s,f){const d=S.DEFAUTS.find(d=>d.id===s.p),p=s.pc=f.elements.pc.value,g=s.ge=f.elements.ge.value;if(!p)return toast('Choisis une pièce');s.n++;if(p===d.p&&g===d.g){s.fini=1;s.mes={};s.v=`<p class="note v"><b>Réparé${s.n>1?` en ${s.n} essais`:' du premier coup'}.</b> ${T(d.x)}</p>`;reussi('salle-carte',d.id,3);toast('Carte réparée')}else s.v=`<p class="note r">${p===d.p?T('C’est la bonne pièce, mais pas le bon geste.'):T(`${S.PIECES[p]} n’était pas en cause : le défaut est toujours là. Mesure avant de changer une pièce.`)}</p>`},
 touche(s,t){if(t.tp!=null)G['salle-carte'].mes(s,t.tp);else if(t.k&&S.PIECES[t.k]&&!s.fini){s.pc=t.k;toast(S.PIECES[t.k])}}}};

// ───────── cadre et lien avec la 3D
const NBF={'salle-baie':[2,'étape'],'salle-info':[3,'panne'],'salle-platine':[4,'défi'],'salle-carte':[3,'panne']}, av=id=>Math.min(NBF[id][0],Object.keys(lab(id).f||{}).length);
const panneau=v=>P[v](et(v));
const vueS=v=>{const f=FI[v];return retour('labo')+tete(f.t,T(f.s)+'.')+`<div class="s3" data-m="${f.m}"><section class="w v3" aria-label="Vue 3D : ${f.n}"><div id="m3"><p class="att3">${rate||'Chargement de la 3D…'}</p></div><div class="ou3"><button type="button" class="rond verre" data-a="s3" data-x="cam" aria-label="Recentrer la vue">${ic('viser')}</button><button type="button" class="rond verre" data-a="s3" data-x="plein" aria-label="Agrandir ou réduire">${ic('agrandir')}</button></div><span class="pr3 badge ${lab(v).ok?'o':''}">${lab(v).ok?ic('ok')+'Validé':`${av(v)} sur ${pl(NBF[v][0],NBF[v][1])}`}</span></section><section class="w c3" id="p3">${panneau(v)}</section></div>`};
const maj=()=>{const v=vue(),p=$('#p3');if(!FI[v]||!p)return;const a=document.activeElement,k=p.contains(a)?a.dataset.x||a.name:null,t=p.scrollTop,o=[...p.querySelectorAll('details')].map(d=>d.open);p.innerHTML=panneau(v);p.scrollTop=t;p.querySelectorAll('details').forEach((d,i)=>{d.open=!!o[i]});if(k)[...p.querySelectorAll('[data-x],[name]')].find(e=>(e.dataset.x||e.name)===k)?.focus({preventScroll:true});const b=$('.pr3');if(b){b.className='pr3 badge '+(lab(v).ok?'o':'');b.innerHTML=lab(v).ok?ic('ok')+'Validé':`${av(v)} sur ${pl(NBF[v][0],NBF[v][1])}`}M?.maj()};
const script=u=>new Promise((o,n)=>{const s=document.createElement('script');s.src=u;s.onload=o;s.onerror=()=>{s.remove();n(Error('fichier'))};document.head.append(s)});
const secours=m=>{rate=T(m);const a=$('.att3');if(a)a.innerHTML=rate;$('.s3')?.classList.add('sans')};
function montre(v){ const h=$('#m3'); document.documentElement.classList.toggle('plein3',false); if(!h){M?.pause();return} if(rate){$('.s3').classList.add('sans');return}
 if(M)return M.ouvrir(v,h,et(v),touche);
 charge??=script('lib/three.js').then(()=>script('monde.js')).then(()=>{M=MONDE({SALLES:S,Reseau,Dessin,perdu:()=>secours('La 3D s’est arrêtée. Tout marche encore avec les commandes.')})}).catch(e=>{console.error(e);charge=null;secours(/webgl/i.test(e.message)?'Cet appareil n’affiche pas la 3D. Tout marche quand même avec les commandes.':'La 3D n’a pas pu se charger. Tout marche quand même avec les commandes.')});
 charge.then(()=>{const v=vue(),h=$('#m3');if(M&&h&&FI[v])try{M.ouvrir(v,h,et(v),touche)}catch(e){console.error(e);M=null;secours('Cet appareil n’affiche pas la 3D. Tout marche quand même avec les commandes.')}}) }
const touche=t=>{const v=vue();if(FI[v]){G[v].touche(et(v),t);maj()}};
const A={s3(x){const v=vue(),[k,...a]=x.split(':');if(k==='cam')return M?.recentrer();if(k==='plein'){document.documentElement.classList.toggle('plein3');return M?.taille()}G[v]?.[k]?.(et(v),...a);maj()}};
const F={s3(f){const v=vue();G[v].f(et(v),f);maj()}};
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.documentElement.classList.contains('plein3')){document.documentElement.classList.remove('plein3');M?.taille()}});
const carte=(id,i)=>{const f=FI[id];return`<a class="sal sal-${id.slice(6)}" href="#${id}" data-m="${f.m}"><span class="mot" aria-hidden="true">${f.mot}</span>${SCENE[id]}<div><h3>${f.n}</h3><p>${f.s}</p></div>${lab(id).ok?`<span class="badge o">${ic('ok')}Validé</span>`:av(id)?`<span class="badge">${av(id)} sur ${NBF[id][0]}</span>`:''}</a>`};
// petites vues en perspective pour les cartes du labo
const iso=(x,y,z)=>[+(100+(x-y)*.866).toFixed(1),+(92+(x+y)*.5-z).toFixed(1)], face=(c,...p)=>`<path fill="${c}" d="M${p.map(q=>iso(...q).join(' ')).join('L')}Z"/>`, cube=(x,y,z,w,d,h,[a,b2,c])=>face(a,[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h])+face(b2,[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h])+face(c,[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]);
const NO=['#3a4391','#1b2156','#10143a'],BL=['#ffffff','#dfe4fa','#c6cef2'],BU=['#8fa2ff','#5b74fa','#3a50d8'],VE=['#3fc987','#1f9d5c','#15784a'];
const svg3=c=>`<svg viewBox="0 0 200 150" aria-hidden="true">${c}</svg>`;
const SCENE={'salle-baie':svg3(cube(-26,-26,-28,52,52,112,NO)+[0,1,2,3,4,5].map(i=>cube(26,-20,-20+i*17,3,40,11,i===4?BU:i===3?VE:BL)).join('')),
 'salle-info':svg3(cube(-62,-62,-14,124,124,6,['#eef1ff','#d3daf6','#c1caf0'])+[[-46,-40],[-46,10],[6,-40],[6,10]].map(([x,y])=>cube(x,y,-8,40,24,16,BL)+cube(x+12,y+6,8,4,16,20,NO)).join('')+cube(38,-56,-8,18,18,58,NO)),
 'salle-platine':svg3(cube(-60,-34,-6,120,68,12,BL)+[0,1,2,3,4,5,6,7].flatMap(i=>[-20,-10,8,18].map(y=>face('#b9c3ea',[-48+i*13,y,6.2],[-44+i*13,y,6.2],[-44+i*13,y+4,6.2],[-48+i*13,y+4,6.2]))).join('')+cube(-14,-6,6,9,9,20,['#ff9db0','#ec3d5c','#c4213f'])+cube(16,2,6,30,7,7,['#f3e2bb','#e3c98e','#cfae68'])),
 'salle-carte':svg3(cube(-58,-44,-4,116,88,6,VE)+cube(-46,-32,2,26,34,8,NO)+cube(-4,-34,2,14,10,24,NO)+cube(24,-6,2,34,34,14,['#454f9c','#262d6b','#181d4c'])+cube(-40,18,2,9,9,12,['#ff9db0','#ec3d5c','#c4213f']))};
const salles=()=>sect('Salles 3D')+`<div class="sals">${IDS.map(carte).join('')}</div>`;
const sallesDe=s=>IDS.filter(id=>FI[id].sea.includes(s.id)).map(id=>`<a href="#${id}" data-m="${FI[id].m}">${app('cube','',1)}<span class="c"><div><h3>${FI[id].n} en 3D</h3><small>${lab(id).ok?'Validé':T(FI[id].s)}</small></div>${lab(id).ok?`<span class="badge o">${ic('ok')}Validé</span>`:''}${ic('suite')}</span></a>`);
return{route:v=>FI[v]?()=>vueS(v):null,theme:v=>FI[v]?.m,salles,sallesDe,salleExiste:id=>!!FI[id],A,F,montre,essai:{G,et,DEFIS,juste}};
}
