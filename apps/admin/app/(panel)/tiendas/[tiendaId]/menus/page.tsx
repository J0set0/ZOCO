import { leerDatos } from "../../../../servidor";
import type { Categoria, ProductoEnLista } from "../../../../../componentes/catalogo";
import type { Pagina } from "../paginas/comun";
import { leerTienda } from "../tienda";
import { Menus, type Menu } from "./Menus";

export const dynamic = "force-dynamic";

export default async function PaginaDeMenus({ params }: { params: Promise<{ tiendaId: string }> }) {
  const datos = await leerTienda((await params).tiendaId);
  if (!datos) return null;
  const t = datos.tienda.id;
  const [menus, paginas, productos, categorias] = await Promise.all([
    leerDatos<{ data: Menu[] }>(`/stores/${t}/menus`),
    leerDatos<{ data: Pagina[] }>(`/stores/${t}/pages`),
    leerDatos<{ data: ProductoEnLista[] }>(`/stores/${t}/products?limit=100`),
    leerDatos<{ data: Categoria[] }>(`/stores/${t}/categories?limit=100`),
  ]);
  return (
    <Menus tienda={datos.tienda} menus={menus?.data ?? []} puedo={datos.disena && datos.tienda.status !== "archived"}
      destinos={{
        page: (paginas?.data ?? []).map((p) => ({ valor: p.id, nombre: p.status === "published" ? p.title : `${p.title} (sin publicar)` })),
        product: (productos?.data ?? []).filter((p) => p.status !== "archived").map((p) => ({ valor: p.id, nombre: p.status === "active" ? p.title : `${p.title} (no está a la venta)` })),
        category: (categorias?.data ?? []).map((c) => ({ valor: c.id, nombre: c.name })),
      }} />
  );
}
