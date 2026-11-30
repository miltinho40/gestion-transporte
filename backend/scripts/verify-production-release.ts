import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Explicit tunnel and release guard: never use a local .env implicitly.
assert.equal(process.env.PRODUCTION_RELEASE_CHECK, '20261130-b065069');
const url = new URL(process.env.DATABASE_URL!);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.port, '55433');
assert.equal(url.pathname, '/transporte');
const mode = process.argv[2];
assert.ok(mode === 'before' || mode === 'after');
const directory = resolve(process.argv[3]!);
assert.ok(directory.startsWith(resolve('../backups') + sep));
const prisma = new PrismaClient({ log: ['error'] });
try {
  const snapshot = await prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const tables = await tx.$queryRaw<{ name: string }[]>`SELECT tablename AS name
      FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename`;
    const records: Record<string, unknown> = {};
    for (const { name } of tables) {
      assert.ok(/^[a-z_]+$/.test(name));
      const exclude = name === 'viajes_proveedor' ? " - 'utilidad'" : '';
      records[name] = await tx.$queryRawUnsafe(`SELECT count(*)::text AS rows,
        md5(COALESCE(jsonb_agg(to_jsonb(t)${exclude} ORDER BY t.id)::text, '[]')) AS hash
        FROM public."${name}" t`);
    }
    const invalid = await tx.$queryRaw<{ total: bigint }[]>`SELECT count(*) AS total FROM viajes_proveedor v
      WHERE utilidad IS DISTINCT FROM ROUND(COALESCE(
        (SELECT d.neto FROM detalles_facturas_transporte d
         JOIN facturas_transporte f ON f.id = d.factura_id
         WHERE d.viaje_proveedor_id = v.id AND f.estado = 'FACTURADA'),
        v.valor_a_facturar) - v.precio_pagar_proveedor, 2)`;
    const migrations = await tx.$queryRaw`SELECT migration_name, finished_at IS NOT NULL AS finished,
      rolled_back_at IS NOT NULL AS rolled_back FROM _prisma_migrations ORDER BY migration_name`;
    return { records, invalid_profits: String(invalid[0]!.total), migrations };
  }, { isolationLevel: 'RepeatableRead', timeout: 60000 });
  writeFileSync(resolve(directory, `verified-${mode}.json`), JSON.stringify(snapshot, null, 2));
  if (mode === 'after') {
    const before = JSON.parse(readFileSync(resolve(directory, 'verified-before.json'), 'utf8'));
    assert.deepEqual(snapshot.records, before.records, 'Cambios inesperados fuera de utilidad de proveedores');
    assert.equal(snapshot.invalid_profits, '0');
    console.log('OK: las 39 tablas conservan registros y campos protegidos; todas las utilidades de proveedores son correctas.');
  } else console.log(`OK: inventario protegido capturado; ${snapshot.invalid_profits} utilidades necesitan correccion.`);
} finally { await prisma.$disconnect(); }
