/**
 * k6 test configuration - reads from environment variables
 * Set via: k6 run -e BASE_URL=https://staging.gazpoints.com ...
 */

export const BASE_URL = __ENV.BASE_URL || 'https://staging.gazpoints.com';
export const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || '';
export const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || '';
export const CLIENT_EMAIL = __ENV.CLIENT_EMAIL || '';
export const CLIENT_PASSWORD = __ENV.CLIENT_PASSWORD || '';
export const VENDOR_EMAIL = __ENV.VENDOR_EMAIL || '';
export const VENDOR_PASSWORD = __ENV.VENDOR_PASSWORD || '';

// Test data IDs (set via env or use defaults)
export const TEST_DISPO_ID = __ENV.TEST_DISPO_ID || '';
export const TEST_POINT_ID = __ENV.TEST_POINT_ID || '';
export const TEST_VENDOR_ID = __ENV.TEST_VENDOR_ID || '';