# Cambios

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
