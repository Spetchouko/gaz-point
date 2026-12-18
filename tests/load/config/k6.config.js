import { scenarios } from '../scenarios/all-scenarios.js';

/**
 * Configuration k6 pour GazPoints — Tests de charge
 *
 * ATTENTION : Cette configuration est destinée UNIQUEMENT à un environnement
 * de staging. Ne jamais exécuter contre la production sans autorisation explicite.
 *
 * Paliers : 50 → 100 → 250 → 500 → 1 000 → 1 500 → 2 000 VU
 */
export const options = {
  scenarios: scenarios,

  // Seuils d'alerte
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<5000'],
    http_req_failed: ['rate<0.05'],
    http_reqs: ['rate>10'],
    checks: ['rate>0.95'],
  },

  // Rapport détaillé
  ext: {
    loadimpact: {
      projectID: 0, // À remplacer par l'ID Grafana Cloud si utilisé
    },
  },

  // Durée totale maximale (sécurité pour éviter les runs infinis)
  maxDuration: '30m',

  // Délai entre les itérations par VU (simule un utilisateur réel)
  // Ajustable selon le scénario
  iterationDuration: '30s',
};
