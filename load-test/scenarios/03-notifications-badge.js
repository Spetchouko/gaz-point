/**
 * Scenario 3: Notifications Badge Polling
 * 
 * Teste: GET /api/notifications/unread
 * Critique: C-02 (polling 60s × users = charge continue Neon)
 * Simulation: 10k users connectés = ~170 req/s
 * Seuil Phase 1: p95 < 200ms, Neon CPU < 50%
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { getAuthToken } from '../lib/auth.js';
import { buildUrl, checkResponse, parseJsonSafe } from '../lib/helpers.js';

// Pre-authenticate a pool of users
// In real test, you'd have many different user tokens
// For load test, we simulate with fewer VUs but higher rate

let authHeaders;

export function setup() {
  return getAuthToken('client').then(token => ({
    headers: {
      ...getAuthHeaders('client'),
      'Authorization': `Bearer ${token}`,
    }
  }));
}

export function notificationsBadge(data) {
  const url = buildUrl('/api/notifications/unread');
  
  const res = http.get(url, { headers: data.headers });
  
  const success = checkResponse(res, 200, {
    'has unreadCount': (r) => {
      const data = parseJsonSafe(r.body);
      return typeof data?.unreadCount === 'number';
    },
    'response time < 200ms': (r) => r.timings.duration < 200,
  });
  
  if (!success) {
    console.error(`Notifications badge failed: ${res.status} - ${res.body?.slice(0, 200)}`);
  }
  
  // NO sleep here - constant-arrival-rate executor controls rate
  // Each VU fires as fast as possible, executor throttles to target rate
}

export default notificationsBadge;