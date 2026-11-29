import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { INestApplication } from "@nestjs/common";
import { AppModulo } from "./app.modulo.js";

export async function crearApi(): Promise<INestApplication> {
  const api = await NestFactory.create(AppModulo, { logger: ["error", "warn"] });
  api.setGlobalPrefix("api/v1");
  api.enableShutdownHooks();
  const documento = SwaggerModule.createDocument(
    api,
    new DocumentBuilder().setTitle("ZOCO · API").setDescription("API de la plataforma ZOCO").setVersion("0.1.0").build(),
  );
  SwaggerModule.setup("api/docs", api, documento);
  return api;
}
