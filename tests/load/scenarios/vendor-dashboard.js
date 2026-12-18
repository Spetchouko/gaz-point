import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_vendor_dashboard');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

// Comptes de test vendeur (à adapter selon l'environnement de staging)
const VENDOR_ACCOUNTS = [
  { email: 'vendor-test-01@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'vendor-test-02@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'vendor-test-03@test.gazpoints.com', password: 'TestPass123!' },
];

export const options = {
  scenarios: {
    'vendor-dashboard': {
      exec: 'vendorDashboardScenario',
      vus: 50,
      duration: '10m',
    },
  },
};

export function vendorDashboardScenario() {
  const account = VENDOR_ACCOUNTS[Math.floor(Math.random() * VENDOR_ACCOUNTS.length)];

  // 1. Connexion vendeur
  const resLogin = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: account.email,
    password: account.password,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resLogin, {
    'vendor login status is 200': (r) => r.status === 200,
  });

  let authToken = null;
  try {
    const body = resLogin.json();
    authToken = body.token || body.session || body.accessToken;
  } catch {
    // Continuer sans authentification si échec
  }

  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};

  // 2. Mon compte vendeur
  const resMe = http.get(`${BASE_URL}/api/vendor/me`, { headers });
  check(resMe, {
    'vendor/me status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resMe.timings.duration);
  sleep(1);

  // 3. Mes disponibilités
  const resDispos = http.get(`${BASE_URL}/api/disponibilite/mine`, { headers });
  check(resDispos, {
    'disponibilite/mine status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resDispos.timings.duration);
  sleep(1);

  // 4. Mes réservations vendeur
  const resReservations = http.get(`${BASE_URL}/api/reservation/vendor`, { headers });
  check(resReservations, {
    'reservation/vendor status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resReservations.timings.duration);
  sleep(1);

  // 5. Mon abonnement
  const resSub = http.get(`${BASE_URL}/api/vendor/subscription/status`, { headers });
  check(resSub, {
    'vendor/subscription/status status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resSub.timings.duration);
  sleep(2);
}
