/**
 * Scenario 6: Création Réservation
 * 
 * Teste: POST /api/reservation/create
 * Critique: H-06 (ensureUniqueCode boucle SELECT), écriture stock + notifications
 * Seuil Phase 1: p95 < 2000ms
 * 
 * Requires: TEST_DISPO_ID or TEST_POINT_ID with available stock
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { getAuthToken, TEST_DISPO_ID, TEST_POINT_ID } from '../lib/config.js';
import { buildUrl, checkResponse, parseJsonSafe, getAuthHeaders, sleepRandom } from '../lib/helpers.js';

let authHeaders;
let dispoId = TEST_DISPO_ID;
let pointId = TEST_POINT_ID;

export function setup() {
  return getAuthToken('client').then(token => ({
    headers: {
      ...getAuthHeaders('client'),
      'Authorization': `Bearer ${token}`,
    }
  }));
}

export function reservationCreate(data) {
  if (!dispoId && !pointId) {
    console.warn('No TEST_DISPO_ID or TEST_POINT_ID set - skipping reservation create');
    return;
  }
  
  const body = {
    ...(dispoId ? { disponibiliteId: dispoId } : { pointId }),
    quantity: 1,
    amountType: 'reservation',
    serviceType: 'recharge',
  };
  
  const url = buildUrl('/api/reservation/create');
  
  const res = http.post(url, JSON.stringify(body), { headers: data.headers });
  
  const success = checkResponse(res, 200, {
    'reservation created': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.ok === true && data?.reservation?.id;
    },
    'has reservation code': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.reservation?.code && data.reservation.code.startsWith('GP');
    },
    'has depotAmount': (r) => {
      const data = parseJsonSafe(r.body);
      return typeof data?.reservation?.depotAmount === 'number';
    },
    'response time < 2000ms': (r) => r.timings.duration < 2000,
  });
  
  if (!success) {
    console.error(`Reservation create failed: ${res.status} - ${res.body?.slice(0, 300)}`);
  } else {
    const resData = parseJsonSafe(res.body);
    console.log(`Reservation created: ${resData?.reservation?.code}`);
  }
  
  // Think time between reservations
  sleepRandom(5000, 15000);
}

export default reservationCreate;