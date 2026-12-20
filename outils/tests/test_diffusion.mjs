import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environnement } from './test_gestion.mjs';
import { cleSource } from '../../netlify/lib/partage.mjs';
import { lecturePublique,cleDiffusion } from '../../netlify/lib/programme-public.mjs';

const origine = 'https://cinecarbonne.fr';
const url = origine + '/data/programme.json';
const film = {titre:'Avant',date:'2099-12-01',heure:'15:00',version:'VF',duree_min:'90',synopsis:'Une histoire',
  affiche_url:'https://example.org/image.jpg',backdrops:[],courts_metrages:[]};
const bis = {...film,titre:'Autre film',heure:'18:00'};
const id = cleSource(film);
const autre = cleSource(bis);

async function essai() {
  const source = structuredClone([film,bis]);
  const db = environnement(source);
  const publics = environnement();
  db.options.diffusion = publics.options.store;
  const lire = async () => JSON.stringify(source,null,2);
  const lecteur = lecturePublique({lire,diffusion:db.options.diffusion});
  const [a,b] = await Promise.all(db.comptes.map(async c => {
    const cookie = (await db.post({action:'activer',...c})).headers.get('set-cookie').split(';')[0];
    return {cookie,'x-espace':await (await db.get('session',cookie)).text()};
  }));
  const appel = (session,nom,body,type='application/json') => db.page(new Request(origine + '/gestion/' + nom,{
    method:body ? 'POST':'GET',headers:{origin:origine,'content-type':type,...session},
    body:body && type === 'application/json' ? JSON.stringify(body) : body
  }));
  const publicJSON = async () => (await lecteur(new Request(url))).json();
  const etat = async session => {
    const {version,base,droit} = await (await appel(session,'publication')).json();
    assert.ok(droit);
    return {version,base,confirmation:true};
  };
  const envoyer = (session,accord,action,lot) => appel(session,'publication',{...accord,action,lot});
  return {a,b,appel,publicJSON,etat,envoyer,source,db,publics,lire,lecteur};
}

test('les deux bénévoles peuvent publier une sélection relue et annuler le dernier envoi',async () => {
  const {a,b,appel,publicJSON,etat,envoyer,source,lecteur,lire} = await essai();
  const fiche = {...film,titre:'Après',heure:'14:00'};
  const validations = await (await appel(a,'partages',[{id,revision:null,fiche},{id:autre,revision:null,fiche:{...bis,titre:'En attente'}}])).json();
  const lot = [{id,revision:validations[0].revision,fiche:{titre:'Contenu envoyé par le navigateur'}}];
  assert.equal(await (await lecteur(new Request(url))).text(),await lire());
  const vue = await etat(b);
  assert.equal((await envoyer({},vue,'publier',lot)).status,401);
  assert.equal((await envoyer({...a,origin:'https://example.org'},vue,'publier',lot)).status,403);
  assert.equal((await envoyer({...a,'x-espace':b['x-espace']},vue,'publier',lot)).status,403);
  assert.equal((await envoyer(b,{...vue,confirmation:false},'publier',lot)).status,400);
  assert.equal((await envoyer(b,vue,'publier',[{id,revision:'ancienne'}])).status,409);
  assert.deepEqual(await publicJSON(),source);
  assert.equal((await envoyer(b,vue,'publier',lot)).status,200);
  assert.deepEqual(await publicJSON(),[fiche,bis]);
  assert.equal((await envoyer(a,vue,'annuler')).status,409);
  const suivant = await etat(a);
  assert.equal((await envoyer(a,suivant,'annuler')).status,200);
  assert.equal(await (await lecteur(new Request(url))).text(),await lire());
  assert.equal((await envoyer(a,await etat(a),'annuler')).status,409);
  assert.deepEqual(await (await appel(b,'partages')).json(),validations);
  assert.equal((await lecteur(new Request(url,{method:'POST'}))).status,405);
});

test('affiche et galerie privées, copie publique sans références internes, retrait, retour et secours',async () => {
  const {a,b,appel,publicJSON,etat,envoyer,source,lecteur,lire} = await essai();
  const octets = Buffer.from([255,216,255,1,2,3]);
  const photo = await (await appel(a,'image',octets,'image/jpeg')).text();
  const fiche = {...film,backdrops:[photo],affiche_url:photo};
  const [d] = await (await appel(a,'partages',[{id,revision:null,fiche}])).json();
  assert.equal((await envoyer(a,await etat(a),'publier',[{id,revision:d.revision}])).status,200);
  const donnees = await publicJSON();
  const image = donnees[0].affiche_url;
  assert.equal(image,donnees[0].backdrops[0]);
  assert.match(image,/^https:\/\/cinecarbonne.fr\/data\/medias-programme\/[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(donnees),/gestion\/|revision|original":\{|@example|local:|brouillon/);
  assert.deepEqual(Buffer.from(await (await lecteur(new Request(image))).arrayBuffer()),octets);
  const retrait = await envoyer(b,await etat(b),'retirer',[{id}]);
  assert.equal(retrait.status,200);
  const vue = await retrait.json();
  assert.equal(vue.actifs[0].fiche.affiche_url,photo);
  assert.deepEqual(vue.retour.lignes[0].fiche.backdrops,[photo]);
  assert.equal((await appel(a,photo.slice('/gestion/'.length))).status,200);
  assert.deepEqual(await publicJSON(),[bis]);
  assert.equal((await lecteur(new Request(image))).status,404);
  assert.equal((await envoyer(a,await etat(a),'retirer',[{id:autre}])).status,422);
  assert.equal((await envoyer(a,await etat(a),'retablir',[{id}])).status,200);
  assert.deepEqual(await publicJSON(),donnees);
  source[0].titre = 'Nouveau programme automatique';
  assert.deepEqual(await publicJSON(),source);
  assert.equal((await lecteur(new Request(image))).status,404);
  assert.equal((await envoyer(a,await etat(a),'annuler')).status,409);
  const secours = await lecturePublique({lire,diffusion:()=>{throw new Error('Interruption')}})(new Request(url));
  assert.equal(secours.headers.get('X-Programme-Version'),'secours');
  assert.equal(await secours.text(),await lire());
});

test('ajout et déplacement liés, refus du chevauchement, concurrence et changement du fichier automatique',async () => {
  const {a,b,appel,publicJSON,etat,envoyer,source,publics} = await essai();
  const nouvelle = 'nouvelle-' + randomUUID();
  const premier = {...film,heure:'11:00'};
  const ajout = {...film,titre:'Nouvelle séance'};
  const modifications = await (await appel(b,'partages',[{id,revision:null,fiche:premier},{id:nouvelle,revision:null,fiche:ajout}])).json();
  const lot = modifications.map(({id,revision})=>({id,revision}));
  const vue = await etat(a);
  assert.equal((await envoyer(b,vue,'publier',[lot[1]])).status,409);
  assert.deepEqual(await publicJSON(),source);
  const courses = await Promise.all([envoyer(a,vue,'publier',lot),envoyer(b,vue,'publier',lot)]);
  assert.deepEqual(courses.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await publicJSON(),[premier,ajout,bis]);
  const dernier = await etat(b);
  source[1].commentaire = 'Nouveauté';
  assert.equal((await envoyer(b,dernier,'retirer',[{id:autre}])).status,409);
  assert.equal((await publicJSON())[2].commentaire,'Nouveauté');
  assert.equal(publics.valeurs.get(cleDiffusion).data.version,dernier.version);
});
