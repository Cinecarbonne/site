import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environnement } from './test_gestion.mjs';
import { cleCompte } from '../../netlify/lib/administration.mjs';

const origine = 'https://cinecarbonne.fr';
const email = 'nouveau+cinema@example.org';
const mot = randomBytes(22).toString('hex');
function activation(lien) {
  const url = new URL(lien);
  assert.equal(url.origin + url.pathname,origine + '/gestion/invitation');
  const params = new URLSearchParams(url.hash.slice(1));
  assert.equal(params.get('email'),email);
  return {action:'activer',email,mot,code:params.get('code')};
}
async function essai() {
  const db = environnement();
  db.invitations[0].administrateur = true;
  const session = async r => {
    assert.equal(r.status,204);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    return {cookie,'x-espace':await (await db.get('session',cookie)).text()};
  };
  const [a,b] = await Promise.all(db.comptes.map(async c=>session(await db.post({action:'activer',...c}))));
  const api = (auth,objet,nom='administration') => db.page(new Request(origine + '/gestion/' + nom,{
    method:objet ? 'POST':'GET',headers:{origin:origine,'content-type':'application/json',...auth},
    body:objet ? JSON.stringify(objet) : undefined
  }));
  const liste = async () => (await api(a)).json();
  const invitation = async () => (await liste()).find(c=>c.email === email);
  return {db,a,b,api,liste,invitation,session};
}
const inviter = {action:'inviter',email:'  '+email.toUpperCase()+'  '};
const modifier = (c,action) => ({action,email:c.email,revision:c.revision,confirmation:true});

test('seul le titulaire désigné voit la rubrique, sans accès à ses propres droits',async()=>{
  const {db,a,b,api,liste} = await essai();
  assert.match(await (await db.get('',a.cookie)).text(),/Administration des bénévoles/);
  assert.doesNotMatch(await (await db.get('',b.cookie)).text(),/administration|ouvrir-admin/i);
  for (const nom of ['administration','administration.js','administration.css']) {
    assert.equal((await api({},null,nom)).status,401);
    assert.equal((await api(b,null,nom)).status,403);
    assert.equal((await api(a,null,nom)).status,200);
  }
  assert.equal((await api({},inviter)).status,401);
  assert.equal((await api(b,inviter)).status,403);
  assert.equal((await api({...a,origin:'https://example.org'},inviter)).status,403);
  assert.equal((await api({...a,'x-espace':b['x-espace']},inviter)).status,403);
  assert.equal((await api(a,{...inviter,email:'erreur'})).status,400);
  assert.equal((await api(a,{action:'administrateur',email})).status,400);
  const comptes = await liste();
  assert.equal(comptes.length,2);
  assert.doesNotMatch(JSON.stringify(comptes),/preuve|session|secret|espace|invitation|code|lien/);
  const moi = comptes.find(c=>c.moi);
  assert.equal(moi.email,db.comptes[0].email);
  for (const action of ['retirer','renouveler','inviter']) assert.equal((await api(a,modifier(moi,action))).status,403);
  const autre = comptes.find(c=>!c.moi);
  assert.equal((await api(a,modifier(autre,'renouveler'))).status,409);
  assert.equal((await api(a,modifier(autre,'inviter'))).status,409);
  assert.equal((await api(a,{...modifier(autre,'retirer'),confirmation:false})).status,400);
  assert.equal((await api(a,modifier(autre,'retirer'))).status,200);
  assert.equal((await db.get('session',b.cookie)).status,401);
  assert.equal((await db.post({action:'activer',...db.comptes[1]})).status,403);
  assert.equal((await db.post({action:'entrer',...db.comptes[1]})).status,401);
  assert.equal((await liste()).length,1);
});

test('invitation à usage unique, renouvellement, partage, retrait immédiat et réinvitation',async()=>{
  const {a,db,api,invitation,session} = await essai();
  const debut = Date.now();
  const r = await api(a,{...inviter,administrateur:true});
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),/no-store/);
  const {lien,fin} = await r.json();
  assert.ok(Date.parse(fin) >= debut+7*86400000 && Date.parse(fin) <= Date.now()+7*86400000);
  const ancien = activation(lien);
  assert.ok(!JSON.stringify([...db.valeurs]).includes(ancien.code));
  assert.equal((await api(a,inviter)).status,409);
  assert.equal((await db.post({action:'entrer',email,mot})).status,401);
  const attente = await invitation();
  assert.equal(attente.statut,'invite');
  const nouveau = await api(a,modifier(attente,'renouveler'));
  const enCours = activation((await nouveau.json()).lien);
  assert.notEqual(enCours.code,ancien.code);
  assert.equal((await db.post(ancien)).status,403);
  assert.equal((await db.post({...enCours,email:'autre@example.org'})).status,403);
  assert.equal((await api(a,modifier(attente,'retirer'))).status,409);
  const avantActivation = await invitation();
  const c = await session(await db.post({...enCours,administrateur:true}));
  assert.equal((await api(a,modifier(avantActivation,'renouveler'))).status,409);
  assert.equal((await db.post(enCours)).status,409);
  assert.equal((await api(c)).status,403);
  assert.equal((await api(c,inviter)).status,403);
  assert.equal((await api(c,null,'partages')).status,200);
  assert.equal((await (await api(c,null,'publication')).json()).droit,true);
  const actif = await invitation();
  assert.equal(actif.statut,'actif');
  assert.equal(actif.moi,false);
  assert.equal((await api(a,modifier(actif,'retirer'))).status,200);
  for (const nom of ['session','publication','partages']) assert.equal((await api(c,null,nom)).status,401);
  assert.equal((await db.post({action:'entrer',mot,email})).status,401);
  assert.equal((await db.post(enCours)).status,403);
  assert.equal(await invitation(),undefined);
  const reouverture = activation((await (await api(a,inviter)).json()).lien);
  assert.equal((await db.post(enCours)).status,403);
  const autre = await session(await db.post(reouverture));
  assert.notEqual(autre['x-espace'],c['x-espace']);
  assert.equal((await db.post({action:'entrer',email,mot})).status,204);
});

test('expiration, annulation et activation concurrente avec un renouvellement',async()=>{
  const {db,a,api,invitation} = await essai();
  const invitations = await Promise.all([api(a,inviter),api(a,inviter)]);
  assert.deepEqual(invitations.map(r=>r.status).sort(),[200,409]);
  const initiale = activation((await invitations.find(r=>r.ok).json()).lien);
  db.valeurs.get(cleCompte(email)).data.fin = '2000-01-01T00:00:00Z';
  assert.equal((await db.post(initiale)).status,403);
  const expiree = await invitation();
  assert.equal(expiree.statut,'expire');
  const lien = activation((await (await api(a,modifier(expiree,'renouveler'))).json()).lien);
  assert.equal((await api(a,modifier(await invitation(),'retirer'))).status,200);
  assert.equal((await db.post(lien)).status,403);
  const derniere = activation((await (await api(a,inviter)).json()).lien);
  const revision = await invitation();
  const [activationEnCours,renouvellement] = await Promise.all([db.post(derniere),api(a,modifier(revision,'renouveler'))]);
  assert.equal([activationEnCours,renouvellement].filter(r=>r.ok).length,1);
  assert.equal((await invitation()).statut,activationEnCours.ok ? 'actif':'invite');
});
