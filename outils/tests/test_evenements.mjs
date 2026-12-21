import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environnement } from './test_gestion.mjs';
import { lireEvenements } from '../../netlify/lib/evenements.mjs';
import modele from '../../js/fiche-evenement.js';
import calendrier from '../../js/seances.js';

const origine='https://cinecarbonne.fr';
const id='evenement-'+randomUUID();
const photo='/images/chemins-biches.webp';
const titre='Rencontre avec le réalisateur';
const fiche={titre,surtitre:'Séance spéciale',sousTitre:'En présence de l’équipe',couleur:'foret',disposition:'reportage',galerie:'vignettes',
  photos:[{src:photo,legende:'Dans les bois',alt:'Une biche'}],portrait:{src:'',nom:'',commentaire:'',alt:''},
  paragraphes:[[{texte:'Voir le film',gras:true,lien:'https://example.org/film'}]],
  debut:'2020-01-02',fin:'2099-12-27',avecBandeau:true,bandeau:{src:photo,surtitre:'Le 27 décembre',titre,sousTitre:'À 15 h'}};

async function essai() {
  const db=environnement();
  db.options.evenements=environnement().options.store;
  const lecteur=lireEvenements(db.options.evenements);
  const [a,b]=await Promise.all(db.comptes.map(async c=>{
    const cookie=(await db.post({action:'activer',...c})).headers.get('set-cookie').split(';')[0];
    return {cookie,'x-espace':await (await db.get('session',cookie)).text()};
  }));
  const api=(s,body,nom='encarts')=>db.page(new Request(origine+'/gestion/'+nom,{
    method:body?'POST':'GET',headers:{origin:origine,'content-type':Buffer.isBuffer(body)?'image/jpeg':'application/json',...s},
    body:body&&!Buffer.isBuffer(body)?JSON.stringify(body):body
  }));
  const publicGet=path=>lecteur(new Request(origine+'/data/'+path));
  const flux=async()=> (await (await publicGet('evenements.json')).json()).encarts;
  const version=async cle=>(await (await api(a)).json()).lignes.find(l=>l.id===cle)?.version||null;
  const demande=async(action,contenu=fiche,cle=id)=>({id:cle,version:await version(cle),confirmation:true,action,contenu});
  return {db,a,b,api,publicGet,flux,demande};
}

test('événements réservés à l’équipe, validation séparée et concurrence',async()=>{
  const {db,a,b,api,flux,demande}=await essai();
  assert.equal((await api({})).status,401);
  assert.equal((await api({...a,'x-espace':b['x-espace']})).status,403);
  assert.equal((await api({},null,'evenements.js')).status,401);
  assert.doesNotMatch(await (await db.get('evenements')).text(),/id="atelier"/);
  assert.match(await (await db.get('evenements',a.cookie)).text(),/id="atelier"/);
  const partage=await demande('partager');
  assert.equal((await api({...a,origin:'https://example.org'},partage)).status,403);
  assert.equal((await api(a,{...partage,confirmation:false})).status,400);
  assert.equal((await api(a,{...partage,contenu:{...fiche,secret:true}})).status,422);
  assert.equal((await api(a,partage)).status,200);
  assert.equal((await api(b,partage)).status,409);
  assert.deepEqual(await flux(),[]);
  assert.deepEqual((await (await api(b)).json()).lignes[0].partage,fiche);
  const publication=await demande('publier',{titre:'Autre titre ignoré'});
  const resultats=await Promise.all([api(a,publication),api(b,publication)]);
  assert.deepEqual(resultats.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await flux(),[{id,fiche}]);
  await api(b,await demande('partager',{...fiche,titre:'En attente'}));
  assert.deepEqual(await flux(),[{id,fiche}]);
  await api(a,await demande('retirer'));
  assert.deepEqual(await flux(),[]);
  await api(b,await demande('annuler'));
  assert.deepEqual(await flux(),[{id,fiche}]);
  assert.equal((await api(a,await demande('annuler'))).status,400);
  assert.equal(db.valeurs.size,2);
});

test('publication d’images, périodes, retrait et retour au bloc sur mesure',async()=>{
  const {a,b,api,flux,publicGet,demande}=await essai();
  const jpeg=Buffer.from([255,216,255,1,2,3]);
  const image=await (await api(a,jpeg,'illustration')).text();
  const ref=modele.media(image);
  assert.ok(ref);
  const lire=()=>publicGet('medias-evenements/'+ref);
  const acces=()=>api(b,null,'illustration/'+ref);
  const cle='recrutement';
  const contenu={...fiche,photos:[{src:image,legende:'Une photo',alt:''}]};
  assert.equal((await acces()).status,404);
  assert.equal((await api(b,await demande('partager',contenu,cle))).status,422);
  assert.equal((await api(a,await demande('partager',contenu,cle))).status,200);
  assert.equal((await acces()).status,200);
  assert.equal((await lire()).status,404);
  assert.equal((await api(b,await demande('publier',null,cle))).status,200);
  assert.deepEqual(Buffer.from(await (await lire()).arrayBuffer()),jpeg);
  assert.deepEqual(await flux(),[{id:cle,fiche:contenu}]);
  await api(a,await demande('partager',{...contenu,debut:'2099-01-01'},cle));
  await api(a,await demande('publier',null,cle));
  assert.deepEqual(await flux(),[{id:cle,fiche:null}]);
  assert.equal((await lire()).status,404);
  await api(a,await demande('original',null,cle));
  assert.deepEqual(await flux(),[]);
  await api(a,await demande('partager',{...fiche,fin:'2020-02-01'}));
  await api(a,await demande('publier'));
  assert.deepEqual(await flux(),[]);
});

test('période inclusive à Paris et limites des contenus',()=>{
  const f={...fiche,debut:'2026-12-27',fin:'2026-12-27'};
  assert.equal(modele.erreur(f),'');
  for (const [instant,visible] of [['2026-12-26T22:59Z',false],['2026-12-26T23:00Z',true],['2026-12-27T22:59Z',true],['2026-12-27T23:00Z',false]]) {
    assert.equal(modele.actif(f,calendrier.today(instant)),visible);
  }
  for (const correction of [{fin:'2026-12-26'},{fin:'2026-02-30'},{fin:''},{bandeau:{...fiche.bandeau,src:''}},
    {photos:[{src:'local:'+randomUUID(),legende:'',alt:''}]},{photos:Array(25).fill(fiche.photos[0])},
    {paragraphes:[[{texte:'Texte',gras:true,lien:'javascript:invalide'}]]}]) assert.ok(modele.erreur({...f,...correction}));
});
