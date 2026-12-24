/**
 * Authentication helpers for k6 tests
 * Uses Better Auth email/password flow
 */

import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, CLIENT_EMAIL, CLIENT_PASSWORD, VENDOR_EMAIL, VENDOR_PASSWORD } from './config.js';
import { DEFAULT_HEADERS, buildUrl, checkResponse, parseJsonSafe } from './helpers.js';

const authCache = new Map();

export async function getAuthToken(role = 'client') {
  const cacheKey = `token_${role}`;
  if (authCache.has(cacheKey)) {
    const cached = authCache.get(cacheKey);
    if (cached.expiresAt > Date.now()) return cached.token;
  }

  let email, password;
  switch (role) {
    case 'admin':
      email = ADMIN_EMAIL;
      password = ADMIN_PASSWORD;
      break;
    case 'vendor':
      email = VENDOR_EMAIL;
      password = VENDOR_PASSWORD;
      break;
    default:
      email = CLIENT_EMAIL;
      password = CLIENT_PASSWORD;
  }

  if (!email || !password) {
    throw new Error(`Credentials not set for role: ${role}. Set ${role.toUpperCase()}_EMAIL and ${role.toUpperCase()}_PASSWORD env vars.`);
  }

  // Better Auth sign-in endpoint
  const res = http.post(
    buildUrl('/api/auth/sign-in/email'),
    JSON.stringify({ email, password }),
    { headers: DEFAULT_HEADERS }
  );

  const success = checkResponse(res, 200, {
    'sign-in successful': (r) => {
      const data = parseJsonSafe(r.body);
      return data?.user && data?.session;
    },
  });

  if (!success) {
    throw new Error(`Auth failed for ${role}: ${res.status} ${res.body}`);
  }

  const data = parseJsonSafe(res.body);
  const token = data?.session?.token || res.headers['Set-Cookie']?.match(/session=([^;]+)/)?.[1];

  if (!token) {
    throw new Error(`No session token in response for ${role}`);
  }

  // Cache for 50 min (session typically 60 min)
  authCache.set(cacheKey, {
    token,
    expiresAt: Date.now() + 50 * 60 * 1000,
  });

  return token;
}

export function getAuthHeaders(role = 'client') {
  // This is synchronous - use in scenario init
  const token = authCache.get(`token_${role}`)?.token;
  if (!token) {
    throw new Error(`No cached token for ${role}. Call getAuthToken first.`);
  }
  return {
    ...DEFAULT_HEADERS,
    'Authorization': `Bearer ${token}`,
    'Cookie': `session=${token}`,
  };
}

// Pre-authenticate all roles at test start
export async function preAuthAll() {
  const roles = [];
  if (ADMIN_EMAIL) roles.push('admin');
  if (CLIENT_EMAIL) roles.push('client');
  if (VENDOR_EMAIL) roles.push('vendor');

  await Promise.all(roles.map(r => getAuthToken(r)));
}