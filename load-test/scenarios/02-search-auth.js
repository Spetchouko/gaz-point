/**
 * Scenario 2: Recherche Authentifiée (Dashboard Client)
 * 
 * Teste: GET /api/recherche (avec session)
 * Critique: C-01 + auth check
 * Seuil Phase 1: p95 < 1000ms
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { getAuthToken, getAuthHeaders } from '../lib/auth.js';
import { buildUrl, checkResponse, parseJsonSafe, randomSearchCriteria, sleepRandom } from '../lib/helpers.js';

// Pre-authenticate
let authHeaders;

export function setup() {
  return getAuthToken('client').then(token => ({
    headers: {
      ...getAuthHeaders('client'),
      'Authorization': `Bearer ${token}`,
    }
  }));
}

export function searchAuth(data) {
  const criteria = randomSearchCriteria();
  
  const params = {
    page: 1,
    pageSize: 20, // Dashboard default
    ...criteria,
  };
  
  Object.keys(params).forEach(k => params[k] === null && delete params[k]);
  
  const url = buildUrl('/api/recherche', params);
  
  const res = http.get(url, { headers: data.headers });
  
  const success = checkResponse(res, 200, {
    'has results array': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.results);
    },
    'has disponibiliteIds': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.disponibiliteIds);
    },
    'response time < 1000ms': (r) => r.timings.duration < 1000,
  });
  
  if (!success) {
    console.error(`Auth search failed: ${res.status} ${url} - ${res.body?.slice(0, 200)}`);
  }
  
  sleepRandom(2000, 5000); // Dashboard think time longer
  
  // Pagination test
  if (Math.random() < 0.15) {
    const page2Params = { ...params, page: 2 };
    const url2 = buildUrl('/api/recherche', page2Params);
    const res2 = http.get(url2, { headers: data.headers });
    checkResponse(res2, 200);
    sleepRandom(500, 1500);
  }
}

export default searchAuth;