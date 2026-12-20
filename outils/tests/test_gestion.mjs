import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { acces, pages, invitationPour } from '../../netlify/lib/gestion.mjs';

const origine = 'https://cinecarbonne.fr';
export function environnement() {
  const valeurs = new Map();
  const comptes = ['compte1@example.org','compte2@example.org'].map(email => ({
    email, code: randomBytes(32).toString('base64url'), mot: randomBytes(24).toString('base64url')
  }));
  const invitations = comptes.map(c => ({ id: invitationPour(c.email, c.code), fin: new Date(Date.now()+3600000).toISOString() }));
  const db = {
    async getWithMetadata(cle) { return structuredClone(valeurs.get(cle)); },
    async setJSON(cle,data,condition) {
      const ancien = valeurs.get(cle);
      if (condition.onlyIfNew ? ancien : ancien?.etag !== condition.onlyIfMatch) return { modified: false };
      valeurs.set(cle, { data: structuredClone(data), etag: String(Number(ancien?.etag || 0) + 1) });
      return { modified:true };
    }
  };
  const options = { store: () => db, invitations,
    lire: nom => readFile(new URL('../../netlify/gestion-ui/' + nom, import.meta.url), 'utf8') };
  const entree = acces(options);
  const page = pages(options);
  const post = (body, cookie = '', origin = origine) => entree(new Request(origine + '/api/gestion', {
    method:'POST', headers: {origin, cookie, 'content-type':'application/json'}, body:JSON.stringify(body)
  }));
  const get = (chemin = '', cookie = '') => page(new Request(origine + '/gestion/' + chemin, {headers:{cookie}}));
  return {comptes, invitations, valeurs, post, get, page, entree};
}

test('accès anonyme limité à la connexion, sans pages internes ni stockage', async () => {
  const { get, page, valeurs } = environnement();
  const r = await get();
  assert.match(r.headers.get('cache-control'), /no-store/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const html = await r.text();
  assert.match(html, /Connexion/);
  assert.doesNotMatch(html, /editor|@|brouillon/);
  assert.equal((await get('session')).status, 401);
  assert.equal((await get('edition.js')).status, 401);
  assert.equal((await get('index.html')).status, 404);
  assert.equal((await get('programme.json')).status, 404);
  assert.equal((await page(new Request(origine+'/gestion/', {method:'POST'}))).status, 405);
  assert.equal(valeurs.size,0);
});

test('invitation liée à une adresse, date limite et origine contrôlées', async () => {
  const { comptes:[a,b], invitations, post, valeurs } = environnement();
  const activation = {action:'activer', ...a};
  assert.equal((await post(activation,'','https://example.org')).status,403);
  assert.equal((await post({...activation, mot:'court'})).status,400);
  assert.equal((await post({...activation, email:b.email})).status,403);
  invitations[0].fin = '2020-01-01';
  assert.equal((await post(activation)).status,403);
  assert.equal((await post({ action:'entrer', ...a })).status,401);
  assert.equal(valeurs.size,0);
});

test('activation unique, reconnexion, séparation des comptes, rotation, déconnexion et expiration', async () => {
  const { comptes:[a,b], post, get, valeurs, invitations } = environnement();
  const cookie = r => r.headers.get('set-cookie').split(';')[0];
  const r = await post({action:'activer', ...a});
  assert.equal(r.status,204);
  assert.match(r.headers.get('set-cookie'), /^__Host-ccgestion=.*; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400$/);
  const ancien = cookie(r);
  const donnees = JSON.stringify([...valeurs]);
  for (const valeur of [a.mot,a.code,ancien.split('.')[1]]) assert.ok(!donnees.includes(valeur));
  assert.equal((await post({action:'activer', ...a, mot:b.mot})).status,409);
  const editeur = await (await get('',ancien)).text();
  assert.ok(editeur.includes(a.email) && !editeur.includes(b.email) && !editeur.includes('%%'));
  assert.equal((await get('edition.js',ancien)).status,200);
  assert.equal((await post({action:'entrer',email:a.email,mot:b.mot})).status,401);
  invitations[0].fin = '2020-01-01';
  const premier = cookie(await post({action:'entrer',email:a.email.toUpperCase(),mot:a.mot}));
  const second = cookie(await post({action:'activer', ...b}));
  assert.equal((await get('session',ancien)).status,401);
  assert.notEqual(await (await get('session',premier)).text(), await (await get('session',second)).text());
  assert.equal((await post({action:'sortir'},premier)).status,204);
  assert.equal((await get('session',premier)).status,401);
  assert.equal((await get('session',second)).status,200);
  const autorisation = invitations.pop();
  assert.equal((await get('session',second)).status,401);
  invitations.push(autorisation);
  for (const {data} of valeurs.values()) if (data.session) data.session.fin = Date.now()-1;
  assert.equal((await get('session',second)).status,401);
});
