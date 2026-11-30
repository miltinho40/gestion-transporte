import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { assertFacturaEditable } from './facturacion.edicion.js';
import { calcularUtilidadProveedor } from '../viajes-proveedor/viajes-proveedor.calculo.js';

test('solo permite editar facturas cerradas sin abonos y con neto positivo', () => {
  const invoice = { estado: 'FACTURADA', abonos: [], neto: new Prisma.Decimal(100) };
  assert.doesNotThrow(() => assertFacturaEditable(invoice));
  assert.throws(() => assertFacturaEditable({ ...invoice, abonos: [{ monto: 1 }] }), /abonos/);
  assert.throws(() => assertFacturaEditable({ ...invoice, neto: new Prisma.Decimal(0) }), /pagos/);
  assert.throws(() => assertFacturaEditable({ ...invoice, estado: 'PREPARACION' }), /cerradas/);
});

test('150 a pagar incluye los 50 de viaticos: no descuenta 200', () => {
  assert.equal(calcularUtilidadProveedor(250, 150).toFixed(2), '100.00');
  assert.equal(calcularUtilidadProveedor('194.00', '150.00').toFixed(2), '44.00');
});
