import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { FacturacionApiService } from './facturacion-api.service';
import { FacturacionTripListComponent } from './facturacion-trip-list.component';
import { FacturacionPreparationModalComponent } from './facturacion-preparation-modal.component';
import { FacturacionDetailModalComponent } from './facturacion-detail-modal.component';
import type { Invoice, Trip } from './facturacion.models';

const trip: Trip = {
  id: '1', tipo: 'propio', cliente_id: '1', cliente: 'Cliente',
  fecha: '2026-11-24', placa: 'OAA1227', ruta: 'VINCES - MACHALA', destino: 'MACHALA',
  proveedor_id: null, proveedor: null, guias: [], precio: 100,
  comision_cliente: 0, ir_cliente: false, destinatario_id: '2', retorno: true
};
const amount = {
  precio: 100, a_facturar: 100, comision_empresa: 0, ir_empresa: 0,
  neto: 100, monto_comision_cliente: 0, monto_ir_cliente: 0,
  cliente_nombre: 'Cliente', ruta: trip.ruta
};
const invoice: Invoice = {
  id: '9', numero: 'FAC-9', fecha: trip.fecha, estado: 'FACTURADA', version: 1,
  destinatario: { id: '2', nombre: 'Empresa', porcentaje_comision: 0,
    configuracion_facturacion: { destinatario_id: null, comision_cliente: 0, ir_cliente: false,
      comision_empresa: 0, ir_empresa: false, modalidad_comision: 'AL_PAGAR' } },
  saldo: 100, recibido: 0, comision_empresa: 0, ir_empresa: false,
  modalidad_comision: 'AL_PAGAR', viajes: [trip], abonos: [], detalles: [amount],
  total_facturar: 100, total_comision: 0, total_ir: 0, neto: 100
};

describe('Facturación: identificación visual de retornos', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [
    { provide: ApiService, useValue: { get: () => of([]) } }, {
    provide: FacturacionApiService,
    useValue: { invoice: () => of(invoice), drafts: () => of([]), preview: () => of(invoice) }
  }] }));

  it('solo identifica los retornos en viajes disponibles', () => {
    const fixture = TestBed.createComponent(FacturacionTripListComponent);
    fixture.componentRef.setInput('trips', [trip, { ...trip, id: '2', retorno: false }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-trip-return-badge').length).toBe(1);
    expect(fixture.nativeElement.querySelector('app-trip-return-badge').textContent).toContain('Retorno');
  });

  it('conserva la etiqueta al preparar o editar una factura', () => {
    const fixture = TestBed.createComponent(FacturacionPreparationModalComponent);
    fixture.componentRef.setInput('initialInvoice', invoice);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-trip-return-badge').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.billing-available')).toBeNull();
  });

  it('permite anexar seleccionados de la pantalla principal a un borrador sin buscarlos en el modal', () => {
    const draft: Invoice = { ...invoice, estado: 'PREPARACION' };
    spyOn(TestBed.inject(FacturacionApiService), 'invoice').and.returnValue(of(draft));
    const fixture = TestBed.createComponent(FacturacionPreparationModalComponent);
    fixture.componentRef.setInput('initialInvoice', draft);
    fixture.componentRef.setInput('initialSelected', [{ ...trip, id: '2' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.billingRows().map((t) => t.id)).toEqual(['1', '2']);
    expect(fixture.nativeElement.querySelector('.billing-available')).toBeNull();
    expect(fixture.componentInstance.payload().detalles.length).toBe(2);
  });

  it('muestra retornos en el detalle de facturas cerradas', () => {
    const fixture = TestBed.createComponent(FacturacionDetailModalComponent);
    fixture.componentRef.setInput('invoice', invoice);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-trip-return-badge').length).toBe(1);
  });
});
