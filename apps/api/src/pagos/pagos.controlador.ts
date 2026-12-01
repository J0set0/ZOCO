// ZOCO · Las direcciones del pago en línea: ir a pagar un pedido desde la tienda, comprobar cómo ha ido al volver, y los avisos
// firmados que mandan Stripe, Redsys y GoCardless (llegan por la dirección pública de las tiendas, que los pasa tal cual).
import { Controller, Header, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Publico, type Peticion } from "../nucleo/acceso.js";
import { Identificador } from "../nucleo/comun.js";
import { noEncontrado, Problema } from "../nucleo/errores.js";
import { TOPES } from "../nucleo/servicios.js";
import { leer } from "../nucleo/validar.js";
import { PagosServicio } from "./pagos.servicio.js";

const id = (valor: string) => leer(Identificador, valor);
const clave = (valor: string) => { if (!/^[A-Za-z0-9_-]{43}$/.test(valor)) throw noEncontrado("Ese pedido"); return valor; };

@ApiTags("Pagos")
@Controller()
export class PagosControlador {
  constructor(private readonly pagos: PagosServicio) {}

  @Post("storefront/:storeId/orders/:orderToken/pay") @HttpCode(200) @Publico(TOPES.pago) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Empezar (o volver a intentar) el pago en línea de un pedido: devuelve adónde mandar a quien compra" })
  empezar(@Param("storeId") t: string, @Param("orderToken") c: string) { return this.pagos.empezar(id(t), clave(c)); }

  @Post("storefront/:storeId/orders/:orderToken/pay/check") @HttpCode(200) @Publico(TOPES.carrito) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Preguntar al proveedor cómo va el pago de un pedido (al volver de su página)" })
  comprobar(@Param("storeId") t: string, @Param("orderToken") c: string) { return this.pagos.comprobar(id(t), clave(c)); }

  @Post("payments/webhooks/:provider") @HttpCode(200) @Publico(TOPES.aviso) @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Aviso del proveedor de pagos. Se comprueba su firma y no se atiende dos veces" })
  aviso(@Param("provider") proveedor: string, @Query("store") tienda: string | undefined, @Req() peticion: Peticion & { rawBody?: Buffer }) {
    const cuerpo = peticion.rawBody;
    if (!cuerpo?.length) throw new Problema(400, "pago.aviso_vacio", "El aviso llega vacío");
    const cabeceras: Record<string, string | undefined> = {};
    for (const nombre of ["stripe-signature", "webhook-signature"]) cabeceras[nombre] = peticion.get(nombre) ?? undefined;
    return this.pagos.aviso(proveedor, tienda ?? "", cuerpo, cabeceras);
  }
}
