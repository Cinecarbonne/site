import { getStore } from '@netlify/blobs';
import { readFile } from 'node:fs/promises';
import { lecturePublique } from '../lib/programme-public.mjs';

export const config = { path: ['/data/programme.json','/data/medias-programme/*'] };

// Ce lecteur n'ouvre jamais le stockage des comptes ni celui des validations privées.
export default lecturePublique({
  lire: () => readFile('data/programme.json','utf8'),
  diffusion: () => getStore({ name:'programme-public-v1',region:'eu-central-1',consistency:'strong' })
});
