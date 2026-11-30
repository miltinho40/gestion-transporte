import { Prisma } from '@prisma/client';

// Viaticos is a breakdown of the agreed total, not an additional supplier cost.
export const calcularUtilidadProveedor = (
  ingreso: Prisma.Decimal.Value,
  totalPagarProveedor: Prisma.Decimal.Value
) => new Prisma.Decimal(ingreso).minus(totalPagarProveedor).toDecimalPlaces(2);
