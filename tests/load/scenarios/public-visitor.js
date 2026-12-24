import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_public_visitor');
const publicPagesLoaded = new Counter('public_pages_loaded');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

export const options = {
  scenarios: {
    'public-visitor': {
      exec: 'publicVisitorScenario',
      vus: 200,
      duration: '10m',
    },
  },
};

export function publicVisitorScenario() {
  // 1. Charger la page d'accueil (40%)
  const resHome = http.get(`${BASE_URL}/`);
  check(resHome, {
    'home page status is 200': (r) => r.status === 200,
    'home page loads in < 3s': (r) => r.timings.duration < 3000,
  });
  httpReqDuration.add(resHome.timings.duration);
  publicPagesLoaded.add(1);
  sleep(2);

  // 2. Recherche publique (35%)
  const resSearch = http.get(`${BASE_URL}/api/recherche?brand=TotalEnergies&format=12,5%20kg`);
  check(resSearch, {
    'search status is 200': (r) => r.status === 200,
    'search returns results': (r) => {
      try {
        const body = r.json();
        return body && body.results !== undefined;
      } catch {
        return false;
      }
    },
  });
  httpReqDuration.add(resSearch.timings.duration);
  publicPagesLoaded.add(1);
  sleep(3);

  // 3. Consulter une fiche point de vente (15%)
  const resDepot = http.get(`${BASE_URL}/api/disponibilite/mine`);
  check(resDepot, {
    'disponibilite status is 200 or 403': (r) => r.status === 200 || r.status === 403,
  });
  httpReqDuration.add(resDepot.timings.duration);
  publicPagesLoaded.add(1);
  sleep(2);

  // 4. Charger les publicités (10%)
  const resAds = http.get(`${BASE_URL}/api/admin/publicite`);
  check(resAds, {
    'ads status is 200 or 403': (r) => r.status === 200 || r.status === 403,
  });
  httpReqDuration.add(resAds.timings.duration);
  publicPagesLoaded.add(1);
  sleep(1);
}
