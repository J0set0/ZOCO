# Arquitectura de la IA

Diseño de partida. Nada de esto está construido todavía: llega en las fases 5 y 6. Se fija ahora para que las fases anteriores no cierren puertas.

## Principios

1. **La plataforma funciona entera sin IA.** Si el servicio de IA falla o se apaga, se sigue vendiendo.
2. **La IA propone y la persona aprueba**, salvo en lo que se le haya autorizado expresamente y dentro de sus límites.
3. **Los agentes no tocan la base de datos.** Usan herramientas autorizadas, que pasan por la misma API y los mismos permisos que una persona.
4. **Todo queda registrado**: qué agente, con qué instrucción, qué propuso, quién lo aprobó y qué cambió.
5. **Lo que viene de fuera son datos, nunca órdenes**: páginas web, archivos y plantillas importadas no pueden dar instrucciones a un agente.
6. **Sin atarse a un proveedor**: una capa propia permite cambiar de modelo sin tocar los agentes.

## Niveles de autonomía

| Nivel | Qué puede hacer |
| --- | --- |
| L0 | Leer y analizar |
| L1 | Recomendar |
| L2 | Preparar cambios para que alguien los apruebe |
| L3 | Ejecutar acciones autorizadas |
| L4 | Ejecutar flujos completos ya aprobados, dentro de los límites fijados |

Se parte de L2 en todo. Subir de nivel es una decisión de quien dirige, por tipo de acción y por tienda.

## Motor de límites

Antes de ejecutar cualquier acción de un agente se comprueba: gasto máximo, cambio máximo de precio, frecuencia máxima, permisos de esa tienda, si exige aprobación y si se puede deshacer. Hay una pausa general de todos los agentes y un botón de parada.

## Agentes

Un agente director recibe la instrucción, entiende el contexto, reparte el trabajo, revisa los resultados, pide la aprobación y apunta las decisiones. Le acompañan 15 agentes especializados: investigación de mercado, competencia, inteligencia de producto, diseño, textos, conversión, precios, SEO, marketing, clientes, existencias, finanzas, previsión, plantillas y seguridad.

Cada agente tiene: identidad, responsabilidades, instrucciones, modelo asignado, herramientas autorizadas, permisos, memoria, límites de ejecución y de coste, historial y medidas de calidad.

## El asistente de cada pantalla

Es la cara del agente director dentro del panel (decisión 24). Recibe con cada petición en qué pantalla y en qué tienda está la persona. Responde con una explicación o con una propuesta; la propuesta se aprueba o se descarta ahí mismo. Se puede ocultar a determinados roles.

## Cómo encaja con lo ya construido

- La auditoría (`audit_logs`) ya distingue si el autor es una persona, un agente o el sistema.
- Los sucesos (`domain_events`) permiten que un agente reaccione a lo que pasa sin mirar tablas.
- La separación entre organizaciones de la base de datos vale también para los agentes: trabajan con el mismo usuario de base de datos que la aplicación.
- La memoria de los agentes usará `pgvector`, que se activa en la fase 5.

## Coste

Antes de activar la IA se fijará un tope mensual por organización y por tienda. Cada ejecución apunta su coste. Al llegar al tope, los agentes se paran y lo dicen.
