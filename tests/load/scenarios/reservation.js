import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_reservation');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

// Comptes de test client pour les réservations
const CLIENT_ACCOUNTS = [
  { email: 'client-res-test-01@test.gazpoints.com', password: 'TestPass123!' },
  { email: 'client-res-test-02@test.gazpoints.com', password: 'TestPass123!' },
];

export const options = {
  scenarios: {
    'reservation': {
      exec: 'reservationScenario',
      vus: 20,
      duration: '10m',
    },
  },
};

export function reservationScenario() {
  const account = CLIENT_ACCOUNTS[Math.floor(Math.random() * CLIENT_ACCOUNTS.length)];

  // 1. Connexion
  const resLogin = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: account.email,
    password: account.password,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resLogin, {
    'reservation login status is 200': (r) => r.status === 200,
  });

  let authToken = null;
  try {
    const body = resLogin.json();
    authToken = body.token || body.session || body.accessToken;
  } catch {
    // Si échec, on ne peut pas continuer la réservation
    return;
  }

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` };

  // 2. Récupérer les disponibilités disponibles pour savoir quoi réserver
  const resDispos = http.get(`${BASE_URL}/api/disponibilite/mine`, { headers });
  let disponibiliteId = null;
  try {
    const body = resDispos.json();
    if (body && body.disponibilites && body.disponibilites.length > 0) {
      // Prendre la première disponibilité avec quantité disponible
      const dispo = body.disponibilites.find(d => (d.quantity || 0) > (d.reservedQuantity || 0));
      if (dispo) {
        disponibiliteId = dispo.id;
      }
    }
  } catch {
    // Ignorer, on essaiera quand même avec un ID fictif qui retournera 404
  }

  // 3. Créer la réservation (opération coûteuse : transaction + notifications + email)
  const reservationPayload = {
    disponibiliteId: disponibiliteId || 'test-disponibilite-id-000',
    quantity: 1,
    amountType: 'reservation',
    serviceType: 'recharge',
  };

  const resCreate = http.post(`${BASE_URL}/api/reservation/create`, JSON.stringify(reservationPayload), {
    headers: headers,
  });

  check(resCreate, {
    'reservation create status is 200 or 400': (r) => r.status === 200 || r.status === 400,
    'reservation create loads in < 3s': (r) => r.timings.duration < 3000,
  });
  httpReqDuration.add(resCreate.timings.duration);

  sleep(3);
}
