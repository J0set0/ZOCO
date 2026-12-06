-- Quién administra la instalación: quien es propietario de la primera organización que se creó (la de la instalación inicial).
-- Solo esa persona puede actualizar el programa desde el panel. La propiedad se puede pasar a otra persona desde «Personas».
GRANT SELECT ON "memberships" TO zoco_acceso;
CREATE POLICY acceso_total ON "memberships" FOR SELECT TO zoco_acceso USING (true);

CREATE FUNCTION acceso_administra_la_instalacion(p_usuario uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    SELECT EXISTS (
      SELECT 1 FROM "memberships" m JOIN "roles" r ON r."id" = m."role_id"
      WHERE m."user_id" = p_usuario AND m."store_id" IS NULL AND r."key" = 'propietario' AND r."organization_id" IS NULL
        AND m."organization_id" = (SELECT o."id" FROM "organizations" o WHERE o."deleted_at" IS NULL ORDER BY o."created_at", o."id" LIMIT 1)
    )
  $$;

ALTER FUNCTION acceso_administra_la_instalacion(uuid) OWNER TO zoco_acceso;
REVOKE ALL ON FUNCTION acceso_administra_la_instalacion(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION acceso_administra_la_instalacion(uuid) TO zoco_app;
