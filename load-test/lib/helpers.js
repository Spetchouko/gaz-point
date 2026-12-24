/**
 * Shared helpers for k6 scenarios
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from './config.js';

export const DEFAULT_HEADERS = {
  'Accept': 'application/json',
  'Content-Type': 'application/json',
  'User-Agent': 'k6-load-test/1.0',
};

export function buildUrl(path, params = {}) {
  const url = new URL(path, BASE_URL);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });
  return url.toString();
}

export function getAuthHeaders(token) {
  return {
    ...DEFAULT_HEADERS,
    'Authorization': `Bearer ${token}`,
    'Cookie': `session=${token}`, // Better Auth uses cookie
  };
}

export function checkResponse(res, expectedStatus = 200, customChecks = {}) {
  const checks = {
    [`status is ${expectedStatus}`]: (r) => r.status === expectedStatus,
    'response has body': (r) => r.body && r.body.length > 0,
    'content-type is json': (r) => r.headers['Content-Type']?.includes('application/json'),
    ...customChecks,
  };
  return check(res, checks);
}

export function parseJsonSafe(body) {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function randomChoice(arr) {
  return arr[randomInt(0, arr.length - 1)];
}

export const SEARCH_BRANDS = ['Total', 'Vivo', 'Shell', 'Mobil', 'Oryx'];
export const SEARCH_FORMATS = ['6 kg', '12,5 kg', '13 kg', '15 kg', '3 kg'];
export const SEARCH_ZONES = ['Douala', 'Yaoundé', 'Bafoussam', 'Bamenda', 'Garoua'];

export function randomSearchCriteria() {
  const hasBrand = Math.random() > 0.6;
  const hasFormat = Math.random() > 0.5;
  const hasZone = Math.random() > 0.7;
  const hasGeo = Math.random() > 0.8;

  return {
    brand: hasBrand ? randomChoice(SEARCH_BRANDS) : null,
    format: hasFormat ? randomChoice(SEARCH_FORMATS) : null,
    zone: hasZone ? randomChoice(SEARCH_ZONES) : null,
    lat: hasGeo ? 4.0511 + (Math.random() - 0.5) * 0.1 : null, // Douala area
    lng: hasGeo ? 9.7679 + (Math.random() - 0.5) * 0.1 : null,
    available: Math.random() > 0.5 ? true : null,
  };
}

export function sleepRandom(minMs, maxMs) {
  sleep((randomInt(minMs, maxMs)) / 1000);
}