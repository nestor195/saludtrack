# Cambios

## v1.6.1 (2026-12-16)
- Historial, vista Gráfico: el eje ahora cubre el rango elegido completo (1 semana, 1 mes o 6 meses), aunque haya días sin mediciones. Antes arrancaba en la primera medición y terminaba en la última, así que una semana con dos mediciones se veía estirada de punta a punta; ahora los huecos se ven tal cual y las mediciones quedan donde corresponde dentro del rango.
- Las marcas del eje se reparten por el rango en vez de seguir a las mediciones: un día por marca con 1 semana, una semana con 1 mes y un mes con 6 meses.

## v1.6.0 (2026-12-11)
- Historial: el selector de tipo ya no tiene la opción "Todos los tipos". Siempre hay un tipo elegido y la app recuerda el último que usaste en ese dispositivo; si es la primera vez, muestra el primero de la lista.
- Historial: el rango de fechas ahora se elige con tres opciones (1 semana, 1 mes, 6 meses) en lugar de las dos fechas Desde/Hasta, y dos flechas corren la ventana hacia atrás y hacia adelante de a un rango por vez (con 1 mes elegido, un toque va al mes anterior). Entre las flechas se ve el rango concreto que estás viendo; el rango también se recuerda en el dispositivo y, si nunca elegiste uno, arranca en 1 semana.
- Si el rango elegido no tiene mediciones, el cartel lo explica y sugiere volver con la flecha de la izquierda.

## v1.5.0 (2026-12-10)
- Historial, vista Gráfico: la separación entre mediciones ahora es proporcional al tiempo transcurrido entre ellas. Si dos mediciones son del mismo día quedan juntas, y si pasó una semana entre dos, queda el hueco de una semana; el eje horizontal es una línea de tiempo real, no una fila de puntos equidistantes.
- El eje de fechas se adapta solo al rango que se está viendo (días, semanas o meses) y las etiquetas siguen siendo cortas ("9 dic" y, cuando corresponde, la hora en un segundo renglón). Al tocar un punto, el globo muestra la fecha y hora completas.
- Si el adaptador de fechas no carga (por ejemplo sin internet la primera vez), el gráfico se sigue viendo como antes, con los puntos uno al lado del otro.
- Gráfico del Historial: al pasar el dedo por el gráfico (o el mouse en la computadora) se marca la medición más cercana con una línea punteada y aparece el globo con el resumen: fecha y hora completas y el valor o los valores con su unidad. El globo sigue el dedo al arrastrar, sin necesidad de tocar justo el punto, y en el celular se cierra solo a los 2,5 segundos de levantar el dedo.
- Corrección: los filtros Desde/Hasta del Historial no devolvían nada. La fecha de cada medición se guarda como texto ISO y el filtro la comparaba como fecha, así que nunca coincidía; ahora se compara en ISO y tomando el día en hora local (antes además se corría un día fuera de UTC). Filtrar un solo día devuelve las mediciones de ese día.

## v1.4.5 (2026-12-09)
- Gráfico del Historial: las fechas del eje ahora van en orden cronológico (de la más vieja a la más nueva) y se muestran cortas, con la fecha y la hora en dos renglones ("9 dic" / "20:11"), así se distinguen las mediciones del mismo día, no dejan un espacio en blanco grande y se leen sin rotarse.

## v1.4.4 (2026-12-07)
- Corrección: el celular seguía mostrando la versión anterior porque el service worker guardaba los archivos en caché y no los renovaba (la corrección del gráfico de v1.4.3 no llegaba). Ahora la app busca primero la versión nueva en la red y usa la caché solo sin conexión, y la caché cambió de nombre para que el celular se actualice solo.

## v1.4.3 (2026-12-07)
- Corrección: en el Historial, la vista Gráfico sin datos dejaba un espacio vacío grande arriba del cartel "Sin datos para mostrar" (el contenedor del gráfico conservaba su altura aunque estuviera vacío); ahora ese espacio se oculta cuando no hay datos y vuelve cuando hay algo para graficar.

## v1.4.2 (2026-12-06)
- Corrección: en el celular, el pie de versión y el espacio de la barra inferior sumaban unos 40 px de scroll de más en Registrar. Ahora el espacio para la barra va al final del contenido y el pie se oculta en pantallas chicas (la versión sigue en Acerca de).

## v1.4.1 (2026-12-06)
- Corrección: la altura mínima de la página usaba 100vh, que en el celular (Chrome/Safari con la barra de direcciones visible) es más alto que la pantalla y activaba un scroll innecesario en todas las páginas; ahora usa 100dvh, la altura real visible.
- Registrar: tarjeta de carga rápida un poco más compacta para que el formulario entre sin scroll.

## v1.4.0 (2026-12-06)
- Los avisos (alert) y la confirmación de borrar ahora son modales de la app, no cuadros del navegador.
- Todos los modales quedan centrados en la página (incluidos Acerca de y Contraseña; el menú de la cuenta queda donde estaba).
- Filtros del Historial minimalistas: una sola fila compacta que filtra al cambiar, con botón para quitarlos.
- Corrección: ya no sobra espacio debajo del último elemento en Registrar, Historial y Admin; la página solo hace scroll si el contenido no entra.

## v1.3.0 (2026-12-06)
- Se pueden editar las mediciones (valores, fecha y hora) y cargar una observación al editar.
- Corrección: el botón de eliminar medición no respondía; ahora funciona (pide confirmación).

## v1.2.2 (2026-12-06)
- Corrección: el dueño se identifica por su cuenta (uid), no por mail verificado, así que Admin también aparece al entrar con mail y contraseña.

## v1.2.1 (2026-12-06)
- El menú de la cuenta ahora es modal: con el menú abierto no se puede tocar nada de atrás (se cierra con Escape o tocando afuera).
- Solo el dueño puede ver y usar la administración de tipos de medición; los demás usuarios solo los ven.

## v1.2.0 (2026-12-06)
- Quien ya entró con Google puede crear una contraseña y luego ingresar con mail y contraseña.
- No hay registro con mail y contraseña: solo se puede si ya existe la cuenta de Google.
- Recuperación de contraseña por mail.

## v1.1.0 (2026-12-06)
- Sincronización offline sin duplicados (id de operación único por medición).
- Carga rápida distingue "Guardado" de "En cola".
- Timeouts, reintentos con espera creciente y bloqueo entre pestañas.
- Historial: valores escapados y avisos de error/límite de 100.
- Versión visible en el pie y en "Acerca de".
