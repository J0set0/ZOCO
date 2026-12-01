-- ZOCO · Migración 21: el correo de «tu pedido ha salido».

-- Cuándo se avisó a quien compró de que este paquete había salido: así el correo sale una sola vez por paquete.
ALTER TABLE "shipments" ADD COLUMN "notified_at" TIMESTAMPTZ(6);

-- Los paquetes de pedidos de la tienda que han salido desde p_desde y aún no se han avisado. Como con los pagos, el aviso no es de
-- ninguna organización: zoco_escaparate solo puede leer lo justo para responder a quién avisar.
GRANT SELECT ("id", "organization_id", "store_id", "order_id", "shipped_at", "notified_at") ON "shipments" TO zoco_escaparate;
CREATE POLICY escaparate_leer_envios ON "shipments" FOR SELECT TO zoco_escaparate USING (true);
CREATE FUNCTION envios_por_avisar(p_desde timestamptz)
  RETURNS TABLE (organization_id uuid, store_id uuid, shipment_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$
  SELECT s."organization_id", s."store_id", s."id"
  FROM "shipments" s
  JOIN "orders" o ON o."id" = s."order_id"
  WHERE o."source" = 'web' AND o."status" <> 'cancelled' AND s."shipped_at" >= p_desde AND s."notified_at" IS NULL
  ORDER BY s."shipped_at"
  LIMIT 200
$$;
ALTER FUNCTION envios_por_avisar(timestamptz) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION envios_por_avisar(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION envios_por_avisar(timestamptz) TO zoco_app;
