/**
 * k6 Configuration — Full Load Test Suite
 * Run: k6 run k6.config.js
 * 
 * Stages: ramp up → sustained → ramp down
 * Thresholds based on audit targets (Phase 1)
 */

import searchPublic from './scenarios/01-search-public.js';
import searchAuth from './scenarios/02-search-auth.js';
import notificationsBadge from './scenarios/03-notifications-badge.js';
import adminDashboard from './scenarios/04-admin-dashboard.js';
import adminAnalytics from './scenarios/05-admin-analytics.js';
import reservationCreate from './scenarios/06-reservation-create.js';

export const options = {
  // Global thresholds (must pass for CI gate)
  thresholds: {
    // HTTP
    'http_req_duration{scenario:search_public}': ['p(95)<800'],
    'http_req_duration{scenario:search_auth}': ['p(95)<1000'],
    'http_req_duration{scenario:notifications_badge}': ['p(95)<200'],
    'http_req_duration{scenario:admin_dashboard}': ['p(95)<1500'],
    'http_req_duration{scenario:admin_analytics}': ['p(95)<3000'],
    'http_req_duration{scenario:reservation_create}': ['p(95)<2000'],
    // Errors
    'http_req_failed': ['rate<0.01'],
    // Checks
    'checks': ['rate>0.99'],
  },

  // Scenario definitions
  scenarios: {
    // 1. Recherche publique - charge réaliste
    search_public: {
      executor: 'ramping-vus',
      exec: 'searchPublic',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },   // Rampe
        { duration: '5m', target: 50 },   // Soutenu
        { duration: '2m', target: 100 },  // Pic
        { duration: '3m', target: 100 },  // Soutenu pic
        { duration: '2m', target: 0 },    // Descente
      ],
      gracefulRampDown: '30s',
      tags: { scenario: 'search_public' },
    },

    // 2. Recherche authentifiée (dashboard client)
    search_auth: {
      executor: 'ramping-vus',
      exec: 'searchAuth',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 20 },
        { duration: '5m', target: 20 },
        { duration: '2m', target: 50 },
        { duration: '3m', target: 50 },
        { duration: '2m', target: 0 },
      ],
      gracefulRampDown: '30s',
      tags: { scenario: 'search_auth' },
    },

    // 3. Notifications badge - simulation 10k users connectés
    // 10k users × 1 req/60s = ~167 req/s
    notifications_badge: {
      executor: 'constant-arrival-rate',
      exec: 'notificationsBadge',
      rate: 170,          // req/s
      timeUnit: '1s',
      duration: '10m',
      preAllocatedVUs: 200,
      maxVUs: 500,
      tags: { scenario: 'notifications_badge' },
    },

    // 4. Dashboard Admin - cold start + warm
    admin_dashboard: {
      executor: 'per-vu-iterations',
      exec: 'adminDashboard',
      vus: 5,
      iterations: 20,     // 10 cold + 10 warm (cache hit)
      maxDuration: '5m',
      tags: { scenario: 'admin_dashboard' },
    },

    // 5. Analytics 30j - heavy query
    admin_analytics: {
      executor: 'per-vu-iterations',
      exec: 'adminAnalytics',
      vus: 3,
      iterations: 10,
      maxDuration: '5m',
      tags: { scenario: 'admin_analytics' },
    },

    // 6. Création réservation - écriture + notifications
    reservation_create: {
      executor: 'ramping-vus',
      exec: 'reservationCreate',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 5 },
        { duration: '3m', target: 10 },
        { duration: '2m', target: 20 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
      tags: { scenario: 'reservation_create' },
    },
  },

  // Base URL from env
  env: {
    BASE_URL: __ENV.BASE_URL || 'https://staging.gazpoints.com',
    ADMIN_EMAIL: __ENV.ADMIN_EMAIL || '',
    ADMIN_PASSWORD: __ENV.ADMIN_PASSWORD || '',
    CLIENT_EMAIL: __ENV.CLIENT_EMAIL || '',
    CLIENT_PASSWORD: __ENV.CLIENT_PASSWORD || '',
    VENDOR_EMAIL: __ENV.VENDOR_EMAIL || '',
    VENDOR_PASSWORD: __ENV.VENDOR_PASSWORD || '',
  },
};

// Export scenario functions for k6
export { 
  searchPublic, 
  searchAuth, 
  notificationsBadge, 
  adminDashboard, 
  adminAnalytics, 
  reservationCreate 
};