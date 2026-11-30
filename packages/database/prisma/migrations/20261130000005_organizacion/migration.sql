-- ZOCO · Migración 5: lo que necesita la organización para invitar personas y usar claves de la API.
-- Una invitación y una clave se reconocen por su huella ANTES de saber de qué organización son:
-- por eso hacen falta dos funciones de acceso más. Solo leen; lo demás lo hace la aplicación ya dentro de la organización.

GRANT SELECT ON "invitations", "organizations", "roles" TO zoco_acceso;
GRANT SELECT, UPDATE ON "api_keys" TO zoco_acceso;
CREATE POLICY acceso_total ON "invitations" FOR SELECT TO zoco_acceso USING (true);
CREATE POLICY acceso_total ON "organizations" FOR SELECT TO zoco_acceso USING (true);
CREATE POLICY acceso_total ON "roles" FOR SELECT TO zoco_acceso USING (true);
CREATE POLICY acceso_total ON "api_keys" TO zoco_acceso USING (true) WITH CHECK (true);

-- Una invitación por la huella de su enlace, con el nombre de la organización y del rol, y si ese correo ya tiene cuenta.
CREATE FUNCTION acceso_invitacion(p_huella text)
  RETURNS TABLE (id uuid, organization_id uuid, organization_name text, email citext, role_id uuid, role_name text, store_id uuid,
                 expires_at timestamptz, accepted_at timestamptz, revoked_at timestamptz, user_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    SELECT i."id", i."organization_id", o."name", i."email", i."role_id", r."name", i."store_id", i."expires_at", i."accepted_at", i."revoked_at",
           (SELECT u."id" FROM "users" u WHERE u."email" = i."email")
    FROM "invitations" i JOIN "organizations" o ON o."id" = i."organization_id" JOIN "roles" r ON r."id" = i."role_id"
    WHERE i."token_hash" = p_huella AND o."deleted_at" IS NULL
  $$;

-- Una clave de la API por su huella, solo si sigue viva. De paso apunta cuándo se usó por última vez (como mucho una vez por minuto).
CREATE FUNCTION acceso_clave_de_api(p_huella text)
  RETURNS TABLE (id uuid, organization_id uuid, store_id uuid, scopes text[], name text)
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH viva AS (
      SELECT k."id", k."organization_id", k."store_id", k."scopes", k."name" FROM "api_keys" k JOIN "organizations" o ON o."id" = k."organization_id"
      WHERE k."key_hash" = p_huella AND k."revoked_at" IS NULL AND (k."expires_at" IS NULL OR k."expires_at" > now()) AND o."deleted_at" IS NULL
    ), usada AS (
      UPDATE "api_keys" k SET "last_used_at" = now() FROM viva
      WHERE k."id" = viva."id" AND (k."last_used_at" IS NULL OR k."last_used_at" < now() - interval '1 minute')
    )
    SELECT * FROM viva
  $$;

ALTER FUNCTION acceso_invitacion(text) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_clave_de_api(text) OWNER TO zoco_acceso;
REVOKE ALL ON FUNCTION acceso_invitacion(text), acceso_clave_de_api(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION acceso_invitacion(text), acceso_clave_de_api(text) TO zoco_app;

-- Una persona no puede estar dos veces en la misma organización, ni haber dos invitaciones vivas para el mismo correo.
CREATE UNIQUE INDEX "memberships_organization_id_user_id_key" ON "memberships" ("organization_id", "user_id");
CREATE UNIQUE INDEX "invitations_una_viva_por_correo" ON "invitations" ("organization_id", "email") WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
