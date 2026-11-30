import test from 'node:test';
import assert from 'node:assert/strict';
import { EstadoViaje, Prisma } from '@prisma/client';
import { formatViaje } from './viajes.mapper.js';

test('utilidad móvil descuenta los gastos del neto de factura cerrada', () => {
  const base = { estado: EstadoViaje.PROGRAMADO, precio_real_flete: new Prisma.Decimal(1000), costo_real_gastos: new Prisma.Decimal(150) };
  assert.equal(String(formatViaje(base).utilidad), '850');
  assert.equal(String(formatViaje({ ...base, detalle_factura: {
    neto: new Prisma.Decimal(940), factura: { estado: 'FACTURADA' }
  } }).utilidad), '790');
  assert.equal(String(formatViaje({ ...base, detalle_factura: {
    neto: new Prisma.Decimal(940), factura: { estado: 'PREPARACION' }
  } }).utilidad), '850');
});
