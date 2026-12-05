# SaludTrack

PWA para registrar y seguir mediciones de salud personales: presión arterial, glucosa y peso. Funciona sin conexión y sincroniza con la nube cuando vuelve internet.

**Demo en vivo:** https://nestor195.github.io/saludtrack/

## Capturas

<p align="center">
  <img src="docs/screenshots/registrar.svg" alt="Pantalla Registrar" width="30%">
  <img src="docs/screenshots/historial.svg" alt="Pantalla Historial" width="30%">
  <img src="docs/screenshots/admin.svg" alt="Pantalla Admin" width="30%">
</p>

Registrar una medición, historial con filtros y administración de tipos de medición.

## Qué hace

- Login con Google (Firebase Authentication).
- Registro de mediciones con formulario que cambia según el tipo (presión con sistólica y diastólica, glucosa, peso) y observaciones opcionales.
- Historial en lista y en gráficos (Chart.js), con filtros por tipo y rango de fechas.
- Funciona offline: guarda en IndexedDB y sincroniza con Firestore al recuperar la conexión.
- Instalable en el celular o la computadora como app (manifest y service worker).
- API REST con API keys generadas desde la app, para consultar y cargar mediciones desde otras aplicaciones.

## Tecnologías

- HTML, CSS y JavaScript sin framework
- Firebase: Authentication y Firestore
- IndexedDB y Service Worker
- Chart.js

## Estructura

La app completa está en la carpeta `docs/`, que es lo que publica GitHub Pages.

```
functions/           # Cloud Functions: API REST y gestión de API keys
firebase.json        # config de Firebase CLI
firestore.rules      # reglas de Firestore recomendadas
docs/
├── index.html          # login
├── dashboard.html      # panel principal
├── manifest.json
├── service-worker.js
├── offline.html
├── css/
├── js/                 # auth, firestore, sync, dashboard, utilidades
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

## API REST

La app incluye una API para leer y cargar datos desde otros programas (scripts, integraciones, etc.). Cada usuario genera sus propias API keys desde la pestaña **API** del dashboard; las keys se guardan solo como hash y se pueden revocar en cualquier momento.

**Base URL** (después del despliegue): `https://us-central1-carga-de-datos-e6203.cloudfunctions.net/api/v1`

| Método | Ruta | Qué hace |
|--------|------|----------|
| GET | `/tipos` | Lista los tipos de medición |
| GET | `/mediciones?tipo=&desde=&hasta=&limite=` | Lista tus mediciones |
| POST | `/mediciones` | Carga una medición |
| DELETE | `/mediciones/{id}` | Elimina una medición |

Ejemplo:

```bash
curl -H "X-API-Key: TU_API_KEY" \
  "https://us-central1-carga-de-datos-e6203.cloudfunctions.net/api/v1/mediciones?limite=10"
```

Las respuestas son JSON con la forma `{"ok": true, "data": ...}`. La pestaña API de la app muestra estos ejemplos con la URL lista para copiar.

### Desplegar la API (Cloud Functions)

La API corre como Cloud Functions del proyecto Firebase. Esto lo hace el dueño del proyecto una sola vez:

1. Pasar el proyecto a **plan Blaze** en [Firebase Console](https://console.firebase.google.com/project/carga-de-datos-e6203/usage/details) (pide tarjeta; las funciones tienen capa gratuita de 2 millones de invocaciones por mes, así que el uso normal debería costar $0).
2. Instalar la CLI: `npm install -g firebase-tools` y hacer `firebase login`.
3. En la raíz del repo: `cd functions && npm install && cd ..`.
4. `firebase deploy --only functions,firestore` (sube las funciones, las reglas y los índices).

Listo: la pestaña API del dashboard empieza a funcionar.

## Instalar como app

- **Android (Chrome):** menú, "Añadir a pantalla de inicio".
- **iOS (Safari):** compartir, "Añadir a pantalla de inicio".
- **Escritorio (Chrome/Edge):** ícono de instalar en la barra de direcciones.

## Licencia

MIT. Ver [LICENSE](LICENSE).
