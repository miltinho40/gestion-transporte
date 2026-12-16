import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

test('facturas: borradores, pendientes y cobradas se ordenan antes de paginar', {
  skip: process.env.RUN_DB_INTEGRATION_TESTS !== 'true'
}, async () => {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname));
  const { prisma } = await import('../../config/prisma.js');
  const { listFacturas } = await import('./facturacion.service.js');
  const marker = randomUUID();
  const owner = await prisma.propietario.create({ data: { nombre: 'TEST-LISTADO-' + marker, ruc_cedula: marker.slice(0, 20) } });
  try {
    const client = await prisma.cliente.create({ data: {
      propietario_id: owner.id, nombre: 'EMPRESA-' + marker, ruc_cedula: marker.slice(0, 20)
    } });
    const base = { propietario_id: owner.id, destinatario_id: client.id, fecha: new Date('2026-01-01'),
      comision_empresa: 0, ir_empresa: false, total_facturar: 100, total_comision: 0, total_ir: 0, neto: 100 };
    await prisma.facturaTransporte.createMany({ data: Array.from({ length: 26 }, (_, i) => ({
      ...base, numero: 'BORRADOR-' + i, estado: 'PREPARACION'
    })) });
    const pending = await prisma.facturaTransporte.create({ data: { ...base, numero: 'PENDIENTE', fecha: new Date('2026-12-16') } });
    const partial = await prisma.facturaTransporte.create({ data: { ...base, numero: 'PARCIAL', fecha: new Date('2026-12-15') } });
    const paid = await prisma.facturaTransporte.create({ data: { ...base, numero: 'COBRADA', fecha: new Date('2026-12-31') } });
    await prisma.abonoFacturaTransporte.createMany({ data: [
      { factura_id: partial.id, monto: 25, fecha: new Date('2026-12-16'), soporte: 'TEST' },
      { factura_id: paid.id, monto: 40, fecha: new Date('2026-12-31'), soporte: 'TEST' },
      { factura_id: paid.id, monto: 60, fecha: new Date('2026-12-31'), soporte: 'TEST' }
    ] });
    const first = await listFacturas(owner.id, { page: 1, search: '' });
    assert.equal(first.total, 29);
    assert.equal(first.items.length, 25);
    assert.ok(first.items.every((f) => f.estado === 'PREPARACION'));
    const second = await listFacturas(owner.id, { page: 2, search: '' });
    assert.equal(second.items[0]!.estado, 'PREPARACION');
    assert.deepEqual(second.items.slice(1).map((f) => f.id), [pending.id, partial.id, paid.id]);
    assert.equal(String(second.items[2]!.saldo), '75');
    assert.equal(String(second.items[3]!.saldo), '0');
    assert.equal((await listFacturas(owner.id, { page: 1, search: 'COBRADA' })).items[0]!.id, paid.id);
    assert.equal((await listFacturas(owner.id, { page: 1, search: client.nombre })).total, 29);
    assert.equal((await listFacturas(owner.id + 1000000n, { page: 1, search: '' })).total, 0);
  } finally {
    const ids = (await prisma.facturaTransporte.findMany({ where: { propietario_id: owner.id }, select: { id: true } })).map((f) => f.id);
    await prisma.abonoFacturaTransporte.deleteMany({ where: { factura_id: { in: ids } } });
    await prisma.facturaTransporte.deleteMany({ where: { propietario_id: owner.id } });
    await prisma.cliente.deleteMany({ where: { propietario_id: owner.id } });
    await prisma.propietario.delete({ where: { id: owner.id } });
    await prisma.$disconnect();
  }
});
