import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { setTimezone } from './timezone.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const lifeRoot = path.resolve(here, '../..');

dotenv.config({ path: path.join(lifeRoot, '.env') });
dotenv.config();

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function boolEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export interface LifeConfig {
  port: number;
  host: string;
  dbPath: string;
  clientDist: string;
  encryptionKey: string | undefined;
  sessionDays: number;
  secureCookies: boolean | undefined;
  allowedOrigins: string[];
  trustProxy: boolean;
  timezone: string;
  summaryHour: number;
  summaryMinute: number;
  schedulerEnabled: boolean;
  nodeEnv: string;
}

const defaultDataDir = path.join(lifeRoot, 'data');
const defaultDbPath = process.env.LIFE_DB_PATH?.trim()
  || path.join(defaultDataDir, 'life.db');
const defaultClientDist = path.join(lifeRoot, 'client', 'dist');

const extraOrigins = (process.env.LIFE_ORIGINS ?? '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

export function loadConfig(): LifeConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  return {
    port: intEnv('LIFE_PORT', 3200),
    host: process.env.LIFE_HOST ?? '127.0.0.1',
    dbPath: defaultDbPath,
    clientDist: process.env.LIFE_CLIENT_DIST?.trim() || defaultClientDist,
    encryptionKey: process.env.LIFE_ENCRYPTION_KEY?.trim() || undefined,
    sessionDays: intEnv('LIFE_SESSION_DAYS', 30),
    secureCookies: process.env.LIFE_SECURE_COOKIES === undefined
      ? undefined
      : boolEnv('LIFE_SECURE_COOKIES', true),
    allowedOrigins: [
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      ...extraOrigins,
    ],
    trustProxy: boolEnv('LIFE_TRUST_PROXY', false),
    timezone: setTimezone(process.env.LIFE_TIMEZONE),
    summaryHour: intEnv('LIFE_SUMMARY_HOUR', 7),
    summaryMinute: intEnv('LIFE_SUMMARY_MINUTE', 0),
    schedulerEnabled: boolEnv('LIFE_SCHEDULER', true),
    nodeEnv,
  };
}
