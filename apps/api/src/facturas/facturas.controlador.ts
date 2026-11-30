import { Controller, Get, Headers, Param, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Llama, Permiso, type Quien } from "../nucleo/acceso.js";
import { Identificador, Pagina } from "../nucleo/comun.js";
import { Idempotencia } from "../nucleo/idempotencia.js";
import { leer, z } from "../nucleo/validar.js";
import { FacturasServicio } from "./facturas.servicio.js";

const DeFacturas = Pagina.extend({ kind: z.enum(["invoice", "credit_note"], { error: "Ese tipo de factura no existe" }).optional() });
const id = (valor: string) => leer(Identificador, valor);

@ApiTags("Pedidos")
@Controller("stores/:storeId")
export class FacturasControlador {
  constructor(private readonly facturas: FacturasServicio, private readonly idempotencia: Idempotencia) {}

  @Get("orders/:orderId/invoices") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Facturas de un pedido" })
  dePedido(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string) { return this.facturas.dePedido(q, id(t), id(p)); }

  @Post("orders/:orderId/invoices") @Permiso("facturas.emitir")
  @ApiOperation({ summary: "Emitir la factura de un pedido" })
  emitir(@Llama() q: Quien, @Param("storeId") t: string, @Param("orderId") p: string, @Headers("idempotency-key") clave?: string) {
    const tienda = id(t), pedido = id(p);
    return this.idempotencia.unaVez(q, "factura.emitir:" + pedido, clave, {}, () => this.facturas.emitirAMano(q, tienda, pedido));
  }

  @Get("invoices") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Facturas de la tienda" })
  deTienda(@Llama() q: Quien, @Param("storeId") t: string, @Query() consulta: unknown) { const { kind, ...pagina } = leer(DeFacturas, consulta); return this.facturas.deTienda(q, id(t), pagina, kind); }

  @Get("invoices/:invoiceId") @Permiso("pedidos.ver")
  @ApiOperation({ summary: "Ver una factura" })
  una(@Llama() q: Quien, @Param("storeId") t: string, @Param("invoiceId") f: string) { return this.facturas.una(q, id(t), id(f)); }
}
