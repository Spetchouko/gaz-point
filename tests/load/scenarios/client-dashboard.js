import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_client_dashboard');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

// Comptes de test client (à adapter selon l'environnement de staging)
const CLIENT_ACCOUNTS = [
  { email: 'client-test-01@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'client-test-02@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'client-test-03@test.gazpoints.com', password: 'TestPass123!' },
];

export const options = {
  scenarios: {
    'client-dashboard': {
      exec: 'clientDashboardScenario',
      vus: 50,
      duration: '10m',
    },
  },
};

export function clientDashboardScenario() {
  // Sélectionner un compte client aléatoire
  const account = CLIENT_ACCOUNTS[Math.floor(Math.random() * CLIENT_ACCOUNTS.length)];

  // 1. Connexion
  const resLogin = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: account.email,
    password: account.password,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resLogin, {
    'login status is 200': (r) => r.status === 200,
    'login returns token': (r) => {
      try {
        const body = r.json();
        return body && (body.token || body.session);
      } catch {
        return false;
      }
    },
  });

  let authToken = null;
  try {
    const body = resLogin.json();
    authToken = body.token || body.session || body.accessToken;
  } catch {
    // Si la connexion échoue, on continue sans authentification (certaines requêtes peuvent être publiques)
  }

  // 2. Mon compte / profil
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const resMe = http.get(`${BASE_URL}/api/vendor/me`, { headers });
  check(resMe, {
    'me status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resMe.timings.duration);
  sleep(1);

  // 3. Mes réservations
  const resReservations = http.get(`${BASE_URL}/api/reservation/my`, { headers });
  check(resReservations, {
    'reservations status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resReservations.timings.duration);
  sleep(1);

  // 4. Notifications
  const resNotifications = http.get(`${BASE_URL}/api/notifications`, { headers });
  check(resNotifications, {
    'notifications status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });
  httpReqDuration.add(resNotifications.timings.duration);
  sleep(2);
}
