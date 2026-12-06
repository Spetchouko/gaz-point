/**
 * Scenario 1: Recherche Publique
 * 
 * Teste: GET /api/recherche-publique
 * Critique: C-01 (fetch ALL points sans limite)
 * Seuil Phase 1: p95 < 800ms
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../lib/config.js';
import { DEFAULT_HEADERS, buildUrl, checkResponse, parseJsonSafe, randomSearchCriteria, sleepRandom } from '../lib/helpers.js';

export function searchPublic() {
  const criteria = randomSearchCriteria();
  
  const params = {
    page: 1,
    pageSize: 50,
    ...criteria,
  };
  
  // Remove null/undefined
  Object.keys(params).forEach(k => params[k] === null && delete params[k]);
  
  const url = buildUrl('/api/recherche-publique', params);
  
  const res = http.get(url, { headers: DEFAULT_HEADERS });
  
  const success = checkResponse(res, 200, {
    'has results array': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.results);
    },
    'has pagination': (r) => {
      const data = parseJsonSafe(r.body);
      return typeof data?.pagination?.total === 'number';
    },
    'response time < 800ms': (r) => r.timings.duration < 800,
  });
  
  if (!success) {
    console.error(`Search failed: ${res.status} ${url} - ${res.body?.slice(0, 200)}`);
  }
  
  // Think time: utilisateur regarde résultats
  sleepRandom(1000, 3000);
  
  // 20% chance de faire page 2
  if (Math.random() < 0.2) {
    const page2Params = { ...params, page: 2 };
    const url2 = buildUrl('/api/recherche-publique', page2Params);
    const res2 = http.get(url2, { headers: DEFAULT_HEADERS });
    checkResponse(res2, 200);
    sleepRandom(500, 1500);
  }
}

export default searchPublic;