import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_admin_dashboard');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

// Comptes de test admin
const ADMIN_ACCOUNTS = [
  { email: 'admin-test-01@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'admin-test-02@test.gazpoints.com', password: 'TestPass123!' },
];

export const options = {
  scenarios: {
    'admin-dashboard': {
      exec: 'adminDashboardScenario',
      vus: 10,
      duration: '10m',
    },
  },
};

export function adminDashboardScenario() {
  const account = ADMIN_ACCOUNTS[Math.floor(Math.random() * ADMIN_ACCOUNTS.length)];

  // 1. Connexion admin
  const resLogin = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: account.email,
    password: account.password,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resLogin, {
    'admin login status is 200': (r) => r.status === 200,
  });

  let authToken = null;
  try {
    const body = resLogin.json();
    authToken = body.token || body.session || body.accessToken;
  } catch {
    return;
  }

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` };

  // 2. Dashboard admin stats (opération lourde d'agrégation)
  const resDashboard = http.get(`${BASE_URL}/api/admin/dashboard`, { headers });
  check(resDashboard, {
    'admin/dashboard status is 200 or 401': (r) => r.status === 200 || r.status === 401,
    'admin/dashboard loads in < 3s': (r) => r.timings.duration < 3000,
  });
  httpReqDuration.add(resDashboard.timings.duration);
  sleep(2);

  // 3. Liste des publicités
  const resPublicites = http.get(`${BASE_URL}/api/admin/publicite`, { headers });
  check(resPublicites, {
    'admin/publicite status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resPublicites.timings.duration);
  sleep(1);

  // 4. Liste des vendeurs
  const resVendors = http.get(`${BASE_URL}/api/admin/vendeurs/...`, { headers });
  check(resVendors, {
    'admin/vendeurs status is 200 or 401 or 404': (r) => r.status === 200 || r.status === 401 || r.status === 404,
  });
  httpReqDuration.add(resVendors.timings.duration);
  sleep(1);

  // 5. Liste des réservations
  const resReservations = http.get(`${BASE_URL}/api/admin/reservations`, { headers });
  check(resReservations, {
    'admin/reservations status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resReservations.timings.duration);
  sleep(2);
}
