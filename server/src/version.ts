import fs from 'node:fs';

function readVersion(): string {
  try {
    return fs.readFileSync(new URL('../../VERSION', import.meta.url), 'utf8').trim() || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const LIFE_VERSION = readVersion();
