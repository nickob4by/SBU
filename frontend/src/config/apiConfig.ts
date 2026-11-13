/**
 * Dynamic API Base URL resolution:
 * - In Development: Defaults to '' (empty string), utilizing Vite proxy (/api -> http://127.0.0.1:8080).
 * - In Production (Cloudflare Pages / Staging): Uses VITE_API_URL environment variable if set, or relative path.
 */
export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
