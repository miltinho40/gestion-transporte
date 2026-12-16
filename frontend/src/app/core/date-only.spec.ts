import { isoWeekNumber } from './date-only';

describe('Semana ISO sin conversion de zona horaria', () => {
  it('calcula la semana de mantenimiento sin cambiar la fecha registrada', () => {
    expect(isoWeekNumber('2026-12-16')).toBe(51);
    expect(isoWeekNumber('2026-06-21T00:00:00.000Z')).toBe(25);
    expect(isoWeekNumber('2026-06-22')).toBe(26);
    expect(isoWeekNumber('2027-01-01')).toBe(53);
    expect(isoWeekNumber(null)).toBeNull();
    expect(isoWeekNumber('invalido')).toBeNull();
  });
});
