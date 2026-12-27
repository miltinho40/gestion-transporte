import assert from 'node:assert/strict';
import test from 'node:test';
import { viajeConComisionDomingo } from './cierres-semanales.calculo.js';

const sunday = new Date('2026-12-27T00:00:00.000Z');
const monday = new Date('2026-12-28T00:00:00.000Z');

test('domingo solo corresponde a entregas dominicales que no sean retorno', () => {
  const viaje = { retorno: false, fecha_salida: sunday, fecha_llegada: sunday };
  assert.equal(viajeConComisionDomingo(viaje), true);
  assert.equal(viajeConComisionDomingo({ ...viaje, retorno: true }), false);
  assert.equal(viajeConComisionDomingo({ ...viaje, fecha_llegada: monday }), false);
  assert.equal(viajeConComisionDomingo({ ...viaje, fecha_salida: monday }), true);
  assert.equal(viajeConComisionDomingo({ ...viaje, fecha_llegada: null }), true);
  assert.equal(viajeConComisionDomingo({ ...viaje, retorno: true, fecha_llegada: null }), false);
});
