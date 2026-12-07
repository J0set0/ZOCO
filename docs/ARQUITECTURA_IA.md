# Arquitectura de la IA

La primera parte está construida (entrega 5.1, versión 0.8.0): el asistente de cada pantalla, el agente director, sus herramientas, las propuestas, los frenos y el coste. Lo demás llega en la 5.2 y en la fase 6, y se dice en cada apartado.

**Importante:** todo está probado con una IA de mentira que sigue un guion (contesta como la API de Anthropic). Lo que se ha comprobado es lo que hace ZOCO con lo que la IA pide y contesta. Lo bien que conteste un modelo de verdad no se puede comprobar sin una clave.

## Principios

1. **La plataforma funciona entera sin IA.** Si el servicio de IA falla, se para o no hay clave, se sigue vendiendo. ZOCO lo dice en vez de fingir.
2. **La IA propone y la persona aprueba.** En esta entrega ningún agente ejecuta nada por su cuenta.
3. **Los agentes no tocan la base de datos.** Usan herramientas, que pasan por los mismos servicios y los mismos permisos que una persona.
4. **Todo queda registrado**: qué agente, quién se lo pidió y desde dónde, qué consultó, qué contestó, qué propuso, quién lo aprobó y qué costó.
5. **Lo que viene de fuera son datos, nunca órdenes**: los textos de la tienda le llegan a la IA como resultado de una herramienta, no dentro de sus instrucciones.
6. **Sin atarse a un proveedor más de lo necesario**: todo lo que habla con Anthropic está en un solo archivo (`traducciones/ia.ts`).

## Niveles de autonomía

| Nivel | Qué puede hacer | Estado |
| --- | --- | --- |
| L0 | Leer y analizar | Construido |
| L1 | Recomendar | Construido |
| L2 | Preparar cambios para que alguien los apruebe | Construido |
| L3 | Ejecutar acciones autorizadas | Fase 6 |
| L4 | Ejecutar flujos completos ya aprobados, dentro de los límites fijados | Fase 6 |

Cada agente tiene un nivel máximo escrito en el programa. La organización puede bajárselo (por ejemplo, dejarlo en «solo lee»), nunca subírselo. Con menos de L2 el agente ni siquiera recibe las herramientas de proponer.

## Cómo trabaja un agente (construido)

1. Una persona pregunta desde el panel. ZOCO comprueba los frenos, apunta la ejecución y contesta enseguida; el trabajo sigue en segundo plano y el panel va mirando cómo avanza.
2. ZOCO manda a la IA sus instrucciones (quién es, cómo trabaja, en qué pantalla y tienda está la persona, qué tiendas lleva), la pregunta y la lista de herramientas.
3. Si la IA pide usar una herramienta, ZOCO la ejecuta **con la identidad de quien pregunta** y le devuelve el resultado. Se repite hasta que la IA contesta o salta un freno.
4. Queda la ejecución con sus pasos, su respuesta, sus tokens y su coste.

### Herramientas del director

| Herramienta | Qué hace | Permiso que necesita quien pregunta |
| --- | --- | --- |
| `ver_resumen` | El resumen de Inicio: ventas de hoy y del mes y lo que hay por hacer | `pedidos.ver` |
| `ver_cifras` | Las cifras de Análisis de un periodo, con su comparación y sus avisos | `analitica.ver` |
| `buscar_productos` | Productos por nombre o referencia | `productos.ver` |
| `ver_producto` | La ficha de un producto | `productos.ver` |
| `ver_pedidos` | Los últimos pedidos, sin datos de clientes | `pedidos.ver` |
| `ver_existencias_bajas` | Lo que se queda sin existencias | `existencias.ver` |
| `proponer_textos_de_producto` | Deja preparados textos nuevos de un producto | `productos.ver` (aprobarla pide `productos.gestionar`) |

Si quien pregunta no tiene el permiso, o la tienda no es suya, la herramienta no se ejecuta y a la IA se le dice que no puede, para que se lo explique.

## Propuestas (construido)

Una propuesta guarda qué cambiaría, lo que había antes y por qué. Se ve en el asistente y en Configuración › IA. Al aprobarla:

- se comprueba que quien aprueba puede hacer ese cambio a mano;
- se vuelve a validar entera (no se confía en lo guardado);
- si lo que había ya no es lo mismo, no se aplica;
- el cambio se hace por el servicio de siempre, a nombre de quien aprueba, y se apunta qué agente lo preparó.

Hoy hay un tipo: los textos de un producto. La 5.2 añade el aspecto de una tienda.

## Frenos (construido)

Los comprueba el programa antes de cada vuelta a la IA, no la IA:

- **Parada general** de la organización: corta lo que esté en marcha y nadie puede preguntar hasta reanudar.
- **Tope de gasto al mes** (5 dólares de partida; lo cambia quien lleva la IA). Al llegar, la IA deja de contestar hasta el mes siguiente.
- **Por pregunta**: 8 vueltas a la IA, 12 herramientas y 150 segundos como mucho.
- **Por persona**: una pregunta a la vez y 30 cada diez minutos.
- Cada persona puede parar su propia pregunta.

El motor de límites por tipo de acción (cambio máximo de precio, frecuencia, deshacer) es de la fase 6: hasta entonces no hay acciones que ejecutar.

## Agentes

Construido: el **director**, que atiende el asistente de todas las pantallas. Los agentes están en el programa (`inteligencia/agentes.ts`); la organización solo los apaga, les baja el nivel o les añade instrucciones propias, que van después de las reglas comunes.

Pendiente (5.2 y fases 6 y 7): que el director reparta el trabajo entre especialistas (investigación de mercado, competencia, inteligencia de producto, diseño, textos, plantillas…) y la memoria.

## El asistente de cada pantalla (construido)

Es la cara del director dentro del panel (decisión 24). Con cada pregunta va la dirección de la pantalla; ZOCO la convierte en palabras («Productos › la tienda «Casa Albar» › la ficha de un producto») y saca de ella la tienda y el producto abiertos, solo si son de quien pregunta. Contesta con una explicación o con una propuesta, que se aprueba o se descarta ahí mismo. Lo ve quien tiene el permiso de usar la IA.

## Memoria (5.2)

Texto con la búsqueda de PostgreSQL, por organización y por tienda. Sin `pgvector`: buscar por significado necesita otro proveedor (decisión 308). La tabla ya existe (`ai_memories`), vacía.

## Coste (construido)

Cada vuelta a la IA apunta sus tokens y su coste estimado en la ejecución, también si el programa se cae a medias. El coste sale de los precios que publica Anthropic por modelo; un modelo desconocido se cuenta al más caro, y el precio se puede fijar con `ZOCO_IA_PRECIO`. Es una estimación para no pasarse: la factura de verdad es la de Anthropic. Las traducciones que propone la IA todavía no entran en esta cuenta.

## Qué se manda a Anthropic

La pregunta de la persona, las instrucciones del agente (con el nombre de la organización y de sus tiendas) y los datos de la tienda que la IA pida con sus herramientas: cifras, productos, pedidos sin datos de clientes. Nunca claves, contraseñas ni datos personales de clientes.

## Cómo encaja con lo ya construido

- La auditoría (`audit_logs`) recoge quién paró la IA, quién cambió un agente y quién aprobó o descartó cada propuesta.
- La separación entre organizaciones de la base de datos vale también para la IA: trabaja con el mismo usuario de base de datos que la aplicación y sus tablas llevan la misma regla.
