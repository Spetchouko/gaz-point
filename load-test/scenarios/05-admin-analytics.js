/**
 * Scenario 5: Admin Analytics (Statistiques)
 * 
 * Teste: GET /api/admin/statistiques/overview
 * Critique: H-01 (50k événements chargés en RAM + agrégation JS)
 * Seuil Phase 1: p95 < 3000ms
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { getAuthToken } from '../lib/auth.js';
import { buildUrl, checkResponse, parseJsonSafe, sleepRandom } from '../lib/helpers.js';

let authHeaders;

export function setup() {
  return getAuthToken('admin').then(token => ({
    headers: {
      ...getAuthHeaders('admin'),
      'Authorization': `Bearer ${token}`,
    }
  }));
}

const PERIODS = ['7', '30', '90'];

export function adminAnalytics(data) {
  const period = PERIODS[Math.floor(Math.random() * PERIODS.length)];
  
  const url = buildUrl('/api/admin/statistiques/overview', { period });
  
  const res = http.get(url, { headers: data.headers });
  
  const success = checkResponse(res, 200, {
    'has totals': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.totals && typeof data.totals === 'object';
    },
    'has traffic series': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.traffic?.points && Array.isArray(data.traffic.points);
    },
    'has sources breakdown': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.sources);
    },
    'response time < 3000ms': (r) => r.timings.duration < 3000,
  });
  
  if (!success) {
    console.error(`Admin analytics failed: ${res.status} ${period} - ${res.body?.slice(0, 300)}`);
  }
  
  // Heavy query - longer think time
  sleepRandom(10000, 20000);
}

export default adminAnalytics;