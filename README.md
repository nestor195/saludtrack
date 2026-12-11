# SaludTrack

PWA para registrar y seguir mediciones de salud personales: presión arterial, glucosa y peso. Funciona sin conexión y sincroniza con la nube cuando vuelve internet.

**Versión actual:** v1.6.0 (ver [CHANGELOG](CHANGELOG.md))

**Demo en vivo:** https://nestor195.github.io/saludtrack/

## Capturas

<p align='center'>
  <img src='docs/screenshots/registrar.svg' alt='Pantalla Nueva Medición' width='30%'>
  <img src='docs/screenshots/historial.svg' alt='Pantalla Historial' width='30%'>
  <img src='docs/screenshots/splash.svg' alt='Pantalla de inicio' width='30%'>
</p>

Nueva medición, historial con filtros y pantalla de inicio.

## Qué hace

- Login con Google o con mail y contraseña (Firebase Authentication).
- Registro de mediciones con formulario que cambia según el tipo (presión con sistólica y diastólica, glucosa, peso) y observaciones opcionales.
- Historial en lista y en gráficos (Chart.js). Se ve un tipo por vez y la app recuerda el que elegiste; el rango de tiempo se elige entre 1 semana, 1 mes y 6 meses, con flechas para correr la ventana hacia atrás y hacia adelante. El gráfico usa un eje de tiempo real: la distancia entre mediciones es proporcional al tiempo transcurrido. Al pasar el dedo o el mouse por el gráfico se marca la medición más cercana y se muestra su resumen (fecha, hora y valores).
- Colores según rangos de referencia: cada medición lleva borde y etiqueta de color (normal, atención, fuera de rango).
- Exportar a Excel (.xlsx) y a PDF lo que está filtrado en pantalla.
- Diseño renovado con modo claro y modo oscuro (sigue el tema del sistema y se puede cambiar con el botón del encabezado).
- Funciona offline: guarda en IndexedDB y sincroniza con Firestore al recuperar la conexión.
- Instalable en el celular o la computadora como app (manifest y service worker). El service worker busca primero la versión nueva en la red y usa la caché solo sin conexión, así que las actualizaciones llegan solas.

## Rangos de referencia

Los colores usan criterios generales para adultos. Son orientativos y no reemplazan la opinión del médico. La app no sabe si te mediste en ayunas.

| Medición | Normal | Atención | Fuera de rango |
| --- | --- | --- | --- |
| Presión arterial | menor a 120/80 | desde 120/80 | desde 140/90, o menor a 90/60 |
| Glucosa (mg/dL) | 70 a 99 | 100 a 125 | desde 126, o menor a 70 |
| Peso | sin color | sin color | sin color |

## Exportar

Arriba de la lista del historial hay dos botones:

- **Excel:** genera un `.xlsx` con [ExcelJS](https://github.com/exceljs/exceljs). Trae encabezado fijo, autofiltro, fechas y valores como datos reales de Excel, y una columna Estado con el color del rango.
- **PDF:** genera un PDF con la lista filtrada.

ExcelJS se carga desde jsDelivr la primera vez que tocás Excel, así que ese primer uso necesita internet. Después el navegador lo guarda. El resto de la app funciona sin conexión.

## Tecnologías

- HTML, CSS y JavaScript sin framework
- Firebase: Authentication y Firestore
- IndexedDB y Service Worker
- Chart.js (con adaptador de fechas chartjs-adapter-date-fns)
- ExcelJS (exportar a Excel)

## Estructura

La app completa está en la carpeta `docs/`, que es lo que publica GitHub Pages.

```
docs/
├── index.html          # login
├── dashboard.html      # panel principal
├── manifest.json
├── service-worker.js
├── offline.html
├── css/
├── js/                 # auth, firestore, sync, dashboard, extras (rangos y exportar), utilidades
├── lib/indexeddb.js
└── assets/icons/
```

## Correrlo en local

1. Cloná el repo.
2. Creá un proyecto en [Firebase Console](https://console.firebase.google.com/), activá Authentication con Google y Firestore, y registrá una app web.
3. Poné tu configuración en `docs/js/firebase-config.js`.
4. Configurá las reglas de Firestore para que cada usuario solo lea y escriba sus propios datos (`usuarios/{uid}`).
5. Serví la carpeta `docs/` con cualquier servidor estático, por ejemplo `python -m http.server 8080 --directory docs`.

Más detalle en [docs/README.md](docs/README.md).

## Instalar como app

- **Android (Chrome):** menú, "Añadir a pantalla de inicio".
- **iOS (Safari):** compartir, "Añadir a pantalla de inicio".
- **Escritorio (Chrome/Edge):** ícono de instalar en la barra de direcciones.

## Licencia

MIT. Ver [LICENSE](LICENSE).
