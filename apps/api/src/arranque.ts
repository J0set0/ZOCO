import { CONFIGURACION, type Configuracion } from "./configuracion.js";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { AppModulo } from "./app.modulo.js";
import { CABECERA_DE_VISTA, peticionPublica } from "./nucleo/vista-previa.js";

export async function crearApi(): Promise<NestExpressApplication> {
  const api = await NestFactory.create<NestExpressApplication>(AppModulo, { logger: ["error", "warn"], rawBody: true });
  api.setGlobalPrefix("api/v1");
  api.enableShutdownHooks();
  // El panel llama a la API desde el mismo servidor: su dirección de internet real viene en una cabecera de confianza.
  api.set("trust proxy", "loopback");
  api.disable("x-powered-by");
  api.use((peticion: Request & { idDePeticion?: string }, respuesta: Response, siguiente: NextFunction) => {
    peticion.idDePeticion = randomUUID();
    respuesta.setHeader("X-Request-Id", peticion.idDePeticion);
    respuesta.setHeader("X-Content-Type-Options", "nosniff");
    respuesta.setHeader("Referrer-Policy", "no-referrer");
    if (!peticion.path.startsWith("/api/docs")) respuesta.setHeader("Cache-Control", "no-store");
    // La clave de vista previa solo cuenta en lo público de la tienda; el resto de la API la ignora.
    const vista = peticion.path.startsWith("/api/v1/storefront/") ? peticion.get(CABECERA_DE_VISTA) ?? null : null;
    peticionPublica.run({ vista, respuesta, usada: false }, siguiente);
  });
  const documento = SwaggerModule.createDocument(
    api,
    new DocumentBuilder().setTitle("ZOCO · API").setDescription("API de la plataforma ZOCO").setVersion(api.get<Configuracion>(CONFIGURACION).version).build(),
  );
  SwaggerModule.setup("api/docs", api, documento);
  return api;
}
