import { AppError } from '../../utils/app-error.js';

export const assertFacturaEditable = (invoice: {
  estado: string;
  abonos: unknown[];
  neto: { lte(value: number): boolean };
}) => {
  if (invoice.estado !== 'FACTURADA') throw new AppError('Solo se pueden editar facturas cerradas.', 409);
  if (invoice.abonos.length || invoice.neto.lte(0)) {
    throw new AppError('No se puede editar una factura con abonos o pagos registrados.', 409);
  }
};
