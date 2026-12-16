import { expect, test } from '@playwright/test';

test('mantenimientos identifica la semana en web y movil', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile-chromium';
  const vehicle = { id: '1', placa: 'OAA1227', marca: 'TEST', modelo: 'TEST' };
  const maintenanceType = { id: '1', nombre: 'Cambio de aceite' };
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    if (path === '/auth/refresh') return route.fulfill({ json: {
      token: 'test-local-only', usuario: { id: '1', nombre: 'Prueba', es_super_admin: true },
      contexto: { propietario_id: '1', rol: 'admin', es_propietario: true, es_intermediario: true }, propietarios: []
    } });
    if (path === '/vehiculos') return route.fulfill({ json: [vehicle] });
    if (path === '/tipos-mantenimiento') return route.fulfill({ json: [maintenanceType] });
    if (path === '/mantenimientos') return route.fulfill({ json: [{
      id: '1', vehiculo_id: '1', tipo_mantenimiento_id: '1', vehiculo: vehicle,
      tipo_mantenimiento: maintenanceType, fecha_mantenimiento: '2026-12-16T00:00:00.000Z',
      descripcion: 'Mantenimiento de prueba', estado: 'realizado', costo_total: 150,
      kilometraje_actual_vehiculo: 15000, repuestos: []
    }] });
    return route.fulfill({ json: [] });
  });
  await page.goto(mobile ? '/movil/mantenimientos' : '/app/mantenimientos');
  if (mobile) await expect(page.getByText('Sem. 51', { exact: true })).toBeVisible();
  else {
    await expect(page.getByRole('columnheader', { name: 'Sem.', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '51', exact: true })).toBeVisible();
  }
  await expect(page.getByText('2026-12-16', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('mantenimientos-semana.png'), fullPage: true });
});

test('facturas muestra clientes y elimina agregar viajes del modal', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium');
  const company = { id: '2', nombre: 'TRASOSA', porcentaje_comision: 2,
    configuracion_facturacion: { ir_empresa: true, modalidad_comision: 'AL_PAGAR' } };
  const trip = { id: '1', tipo: 'propio', cliente_id: '1', cliente: 'Jimmy Calderon',
    fecha: '2026-12-15', fecha_entrega: '2026-12-16', placa: 'OAA1227',
    ruta: 'MACHALA - VINCES', destino: 'VINCES', guias: ['123'], precio: 100,
    comision_cliente: 0, ir_cliente: false, destinatario_id: '2' };
  const amounts = { precio: 100, a_facturar: 100, neto: 97, comision_empresa: 2, ir_empresa: 1,
    monto_comision_cliente: 0, monto_ir_cliente: 0, cliente_nombre: trip.cliente, ruta: trip.ruta };
  const invoice = { id: '1', numero: null, fecha: '2026-12-16', estado: 'PREPARACION', version: 0,
    destinatario: company, clientes: ['Frutarica', 'Jimmy Calderon'], viajes: [trip], detalles: [amounts],
    total_facturar: 100, total_comision: 2, total_ir: 1, neto: 97, saldo: 97, recibido: 0,
    comision_empresa: 2, ir_empresa: true, modalidad_comision: 'AL_PAGAR', abonos: [] };
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    if (path === '/auth/refresh') return route.fulfill({ json: {
      token: 'test-local-only', usuario: { id: '1', nombre: 'Prueba', es_super_admin: true },
      contexto: { propietario_id: '1', rol: 'admin', es_propietario: true, es_intermediario: true }, propietarios: []
    } });
    if (path === '/facturacion') return route.fulfill({ json: { items: [invoice], total: 1 } });
    if (path === '/facturacion/1' || path === '/facturacion/previsualizar') return route.fulfill({ json: invoice });
    if (path === '/facturacion/viajes') return route.fulfill({ json: { items: [], total: 0 } });
    if (path === '/facturacion/configuracion' || path === '/clientes') return route.fulfill({ json: [company] });
    if (path === '/facturacion/borradores') return route.fulfill({ json: [{ id: '1', numero: null, version: 0 }] });
    return route.fulfill({ json: [] });
  });
  await page.goto('/app/facturacion');
  await page.getByRole('button', { name: 'Facturas y cobros', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Clientes', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Frutarica, Jimmy Calderon', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('facturas-clientes.png'), fullPage: true });
  await page.getByRole('button', { name: 'Editar factura', exact: true }).click();
  await expect(page.getByRole('cell', { name: trip.ruta, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Agregar viajes', exact: true })).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: 'Buscar viajes disponibles' })).toHaveCount(0);
});
