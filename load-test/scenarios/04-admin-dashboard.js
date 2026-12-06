/**
 * Scenario 4: Dashboard Admin
 * 
 * Teste: GET /api/admin/dashboard
 * Critique: H-02 (25 requêtes KPI non agrégées)
 * Seuil Phase 1: p95 < 1500ms (cold), < 500ms (warm/cached)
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

const PERIODS = ['today', '7', '30', '90', 'year'];

export function adminDashboard(data) {
  // Alternate between cold (no cache) and warm (cached) requests
  // First 10 iterations = cold, next 10 = warm
  const period = PERIODS[Math.floor(Math.random() * PERIODS.length)];
  
  const url = buildUrl('/api/admin/dashboard', { period });
  
  const res = http.get(url, { headers: data.headers });
  
  const success = checkResponse(res, 200, {
    'has kpis': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.kpis) && data.kpis.length > 0;
    },
    'has charts': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.charts && typeof data.charts === 'object';
    },
    'has recentActivity': (r) => {
      const data = parseJsonSafe(r.body);
      return Array.isArray(data?.recentActivity);
    },
    'response time < 1500ms': (r) => r.timings.duration < 1500,
  });
  
  if (!success) {
    console.error(`Admin dashboard failed: ${res.status} ${period} - ${res.body?.slice(0, 300)}`);
  }
  
  // Admin think time
  sleepRandom(3000, 8000);
}

export default adminDashboard;