import { getStore } from '@netlify/blobs';
import { readFile } from 'node:fs/promises';
import { pages } from '../lib/gestion.mjs';
import { invitations } from '../lib/gestion-invitations.mjs';

export const config = { path: ['/gestion', '/gestion/*'] };

export default pages({
  invitations,
  evenements: () => getStore({ name:'evenements-v1',region:'eu-central-1',consistency:'strong' }),
  programme: async () => JSON.parse(await readFile('data/programme.json', 'utf8')),
  store: () => getStore({ name: 'gestion-essai', region: 'eu-central-1', consistency: 'strong' }),
  diffusion: () => getStore({ name: 'programme-public-v1', region: 'eu-central-1', consistency: 'strong' }),
  lire: nom => readFile('netlify/gestion-ui/' + nom, 'utf8')
});
