import { CONFIGURACION, type Configuracion } from "./configuracion.js";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { AppModulo } from "./app.modulo.js";
import { CABECERA_DE_IDIOMA, CABECERA_DE_NAVEGADOR, CABECERA_DE_NO_SEGUIR, CABECERA_DE_TEMA, CABECERA_DE_VISTA, peticionPublica } from "./nucleo/vista-previa.js";
import { TraduccionesServicio, type Traductor } from "./traducciones/traducciones.servicio.js";

const DE_UNA_TIENDA = /^\/api\/v1\/storefront\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/|$)/i;

export async function crearApi(): Promise<NestExpressApplication> {
  const api = await NestFactory.create<NestExpressApplication>(AppModulo, { logger: ["error", "warn"], rawBody: true });
  api.setGlobalPrefix("api/v1");
  api.enableShutdownHooks();
  // El panel llama a la API desde el mismo servidor: su dirección de internet real viene en una cabecera de confianza.
  api.set("trust proxy", "loopback");
  api.disable("x-powered-by");
  const traducciones = api.get(TraduccionesServicio);
  api.use((peticion: Request & { idDePeticion?: string }, respuesta: Response, siguiente: NextFunction) => {
    peticion.idDePeticion = randomUUID();
    respuesta.setHeader("X-Request-Id", peticion.idDePeticion);
    respuesta.setHeader("X-Content-Type-Options", "nosniff");
    respuesta.setHeader("Referrer-Policy", "no-referrer");
    if (!peticion.path.startsWith("/api/docs")) respuesta.setHeader("Cache-Control", "no-store");
    // La clave de vista previa solo cuenta en lo público de la tienda; el resto de la API la ignora.
    const vista = peticion.path.startsWith("/api/v1/storefront/") ? peticion.get(CABECERA_DE_VISTA) ?? null : null;
    const visitante = { ip: peticion.ip ?? null, navegador: peticion.get(CABECERA_DE_NAVEGADOR)?.slice(0, 300) ?? null, noSeguir: peticion.get(CABECERA_DE_NO_SEGUIR) === "1" };
    const pedido = vista ? peticion.get(CABECERA_DE_TEMA) : undefined;
    const tema = pedido && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedido) ? pedido.toLowerCase() : null;
    const seguir = (traductor?: Traductor) => peticionPublica.run({ vista, respuesta, usada: false, traductor, visitante, tema }, siguiente);
    // En lo público de una tienda, todo sale en el idioma en el que se está viendo (si la tienda lo tiene): también los avisos de error.
    const tienda = DE_UNA_TIENDA.exec(peticion.path)?.[1];
    if (!tienda) { seguir(); return; }
    respuesta.setHeader("Vary", CABECERA_DE_IDIOMA);
    traducciones.publico(tienda.toLowerCase(), peticion.get(CABECERA_DE_IDIOMA)).then(seguir, () => seguir());
  });
  const documento = SwaggerModule.createDocument(
    api,
    new DocumentBuilder().setTitle("ZOCO · API").setDescription("API de la plataforma ZOCO").setVersion(api.get<Configuracion>(CONFIGURACION).version).build(),
  );
  SwaggerModule.setup("api/docs", api, documento);
  return api;
}
