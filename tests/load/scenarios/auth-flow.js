import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const httpReqDuration = new Trend('http_req_duration_auth');

const BASE_URL = __ENV.BASE_URL || 'https://gazpoints.com';

export const options = {
  scenarios: {
    'auth-flow': {
      exec: 'authFlowScenario',
      vus: 30,
      duration: '10m',
    },
  },
};

export function authFlowScenario() {
  // Générer un email unique pour chaque itération afin d'éviter les doublons
  const timestamp = Date.now();
  const randomSuffix = Math.floor(Math.random() * 100000);
  const testEmail = `auth-test-${timestamp}-${randomSuffix}@test.gazpoints.com`;
  const testPassword = 'TestPass123!';

  // 1. Inscription (signup)
  const resSignup = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: testEmail,
    password: testPassword,
    name: `Test User ${timestamp}`,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resSignup, {
    'signup status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    'signup loads in < 3s': (r) => r.timings.duration < 3000,
  });
  httpReqDuration.add(resSignup.timings.duration);
  sleep(1);

  // 2. Demande de code OTP email
  const resOtp = http.post(`${BASE_URL}/api/auth/email-otp/send-verification`, JSON.stringify({
    email: testEmail,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resOtp, {
    'otp send status is 200': (r) => r.status === 200,
    'otp send loads in < 2s': (r) => r.timings.duration < 2000,
  });
  httpReqDuration.add(resOtp.timings.duration);
  sleep(1);

  // 3. Connexion
  const resLogin = http.post(`${BASE_URL}/api/auth/email-otp/verify`, JSON.stringify({
    email: testEmail,
    password: testPassword,
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(resLogin, {
    'login status is 200': (r) => r.status === 200,
    'login loads in < 2s': (r) => r.timings.duration < 2000,
  });
  httpReqDuration.add(resLogin.timings.duration);
  sleep(2);
}
