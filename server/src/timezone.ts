export const DEFAULT_TIMEZONE = 'Europe/Rome';

let currentTimezone = DEFAULT_TIMEZONE;

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export function setTimezone(value: string | undefined): string {
  const candidate = value?.trim() || DEFAULT_TIMEZONE;
  if (!isValidTimezone(candidate)) {
    throw new Error(`Invalid LIFE_TIMEZONE: ${candidate}`);
  }
  currentTimezone = candidate;
  return currentTimezone;
}

export function getTimezone(): string {
  return currentTimezone;
}
