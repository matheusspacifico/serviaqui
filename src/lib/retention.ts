// Política de retenção de dados de localização (T6.4 / AT32).
export const LOCATION_RETENTION_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

export function retentionCutoff(
  now: Date,
  days: number = LOCATION_RETENTION_DAYS,
): Date {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("O prazo de retenção precisa ser um número inteiro de dias.");
  }
  return new Date(now.getTime() - days * DAY_MS);
}

export function isPastRetention(
  recordedAt: Date,
  now: Date,
  days: number = LOCATION_RETENTION_DAYS,
): boolean {
  return recordedAt.getTime() < retentionCutoff(now, days).getTime();
}
