import { getStore } from '@netlify/blobs';
import { acces } from '../lib/gestion.mjs';
import { invitations } from '../lib/gestion-invitations.mjs';

export const config = {
  path: '/api/gestion',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

export default acces({
  invitations,
  store: () => getStore({ name: 'gestion-essai', region: 'eu-central-1', consistency: 'strong' })
});
