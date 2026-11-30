-- Only profit changes. Keep agreed prices, per-diem breakdowns and payment states.
UPDATE viajes_proveedor v
SET utilidad = ROUND(COALESCE(
  (SELECT d.neto FROM detalles_facturas_transporte d
   JOIN facturas_transporte f ON f.id = d.factura_id
   WHERE d.viaje_proveedor_id = v.id AND f.estado = 'FACTURADA'),
  v.valor_a_facturar
) - v.precio_pagar_proveedor, 2)
WHERE utilidad IS DISTINCT FROM ROUND(COALESCE(
  (SELECT d.neto FROM detalles_facturas_transporte d
   JOIN facturas_transporte f ON f.id = d.factura_id
   WHERE d.viaje_proveedor_id = v.id AND f.estado = 'FACTURADA'),
  v.valor_a_facturar
) - v.precio_pagar_proveedor, 2);
