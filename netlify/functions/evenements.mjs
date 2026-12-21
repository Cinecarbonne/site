import { getStore } from '@netlify/blobs';
import { lireEvenements } from '../lib/evenements.mjs';

export const config = {path:['/data/evenements.json','/data/medias-evenements/*']};
export default lireEvenements(()=>getStore({name:'evenements-v1',region:'eu-central-1',consistency:'strong'}));
