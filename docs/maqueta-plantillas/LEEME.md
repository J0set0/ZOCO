# Maqueta de las plantillas de la tienda

Fuentes de la maqueta navegable de las ocho plantillas de la tienda pública (Lujo sereno, Vende rápido, Gran catálogo, Moda editorial, Imagen y movimiento, Belleza, Tecnología y Alegre y de barrio), publicada como lienzo de diseño «Plantillas de la tienda ZOCO».

- `generar.py` crea cada pantalla dos veces: como tablero del lienzo (`salida/project/*.dc.html`) y como página normal (`local/*.html`) para medirla.
- `medir.py` abre cada pantalla en un navegador en 360, 390, 768 y 1440 px, busca desbordes, textos cortados y botones de menos de 44 px, guarda una captura y apunta el alto de cada pantalla en `altos.json`.
- `inicio.py` crea la pantalla de entrada con las cuatro plantillas.
- Los productos son dibujos de ejemplo, no fotos. Las tiendas (Casa Albar, Voltio, Almacenes Mancha, Lino Sur, Cierzo, Brote, Núcleo y La Despensa de Rosa) son inventadas.

Es una maqueta para elegir el aspecto (decisión 102); el motor de plantillas de verdad llega en la fase 2.
