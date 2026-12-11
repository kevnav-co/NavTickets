import { describe, it, expect, afterAll } from 'vitest';
import { localDateISO } from './date';

const previousTZ = process.env.TZ;
afterAll(() => {
  if (previousTZ === undefined) delete process.env.TZ;
  else process.env.TZ = previousTZ;
});

describe('localDateISO', () => {
  it('da la fecha local, no la UTC (Colombia de noche ya es mañana en UTC)', () => {
    process.env.TZ = 'America/Bogota';
    const nightInBogota = new Date('2026-12-12T01:30:00Z'); // 11/12 20:30 en Colombia
    expect(nightInBogota.toISOString().split('T')[0]).toBe('2026-12-12');
    expect(localDateISO(nightInBogota)).toBe('2026-12-11');
  });

  it('rellena mes y día con cero', () => {
    process.env.TZ = 'UTC';
    expect(localDateISO(new Date('2026-03-05T12:00:00Z'))).toBe('2026-03-05');
  });
});
