import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_search');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

const brands = ['TotalEnergies', 'Tradex', 'Bocom', 'Ola Gaz', 'AfriGaz', 'CamGaz', 'Glocal Gaz', 'SCTM', 'Blessing', 'MRS', 'Green Oil', 'Petrolex', 'Neptune Oil', 'PleinGaz'];
const formats = ['6 kg', '12,5 kg', '15 kg', '25 kg'];
const zones = ['Douala', 'Yaounde', 'Garoua', 'Maroua', 'Bafoussam', 'Bertoua'];

export const options = {
  scenarios: {
    'search': {
      exec: 'searchScenario',
      vus: 150,
      duration: '10m',
    },
  },
};

export function searchScenario() {
  // Choisir aléatoirement un filtre (40% sans filtre, 20% marque, 20% format, 20% zone)
  const filterType = Math.floor(Math.random() * 5);

  let url = `${BASE_URL}/api/recherche?`;
  let filterLabel = 'none';

  switch (filterType) {
    case 0:
      // Aucun filtre (recherche large)
      filterLabel = 'none';
      break;
    case 1:
      // Marque aléatoire
      const brand = brands[Math.floor(Math.random() * brands.length)];
      url += `brand=${encodeURIComponent(brand)}`;
      filterLabel = `brand:${brand}`;
      break;
    case 2:
      // Format aléatoire
      const format = formats[Math.floor(Math.random() * formats.length)];
      url += `format=${encodeURIComponent(format)}`;
      filterLabel = `format:${format}`;
      break;
    case 3:
      // Zone aléatoire
      const zone = zones[Math.floor(Math.random() * zones.length)];
      url += `zone=${encodeURIComponent(zone)}`;
      filterLabel = `zone:${zone}`;
      break;
    case 4:
      // Recherche large complète (pas de paramètres)
      filterLabel = 'all-empty';
      break;
  }

  const res = http.get(url);
  check(res, {
    'search status is 200': (r) => r.status === 200,
    'search returns valid JSON': (r) => {
      try {
        const body = r.json();
        return body && typeof body === 'object';
      } catch {
        return false;
      }
    },
    'search loads in < 2s': (r) => r.timings.duration < 2000,
  });

  httpReqDuration.add(res.timings.duration, { filter: filterLabel });

  // Pause réaliste entre les recherches (utilisateur lit les résultats)
  sleep(Math.random() * 3 + 2); // 2-5 secondes
}
