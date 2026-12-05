/**
 * API Keys Module
 * ===============
 * Gestión de API keys desde el dashboard: generar, listar y revocar.
 * Usa las Cloud Functions callable (generateApiKey, listApiKeys, revokeApiKey).
 */

const ApiKeys = (function() {
    const REGION = 'us-central1';

    let functionsInstance = null;
    let loaded = false;

    function getFunctions() {
        if (!functionsInstance) {
            functionsInstance = firebase.app().functions(REGION);
        }
        return functionsInstance;
    }

    function getBaseUrl() {
        return `https://${REGION}-${firebaseConfig.projectId}.cloudfunctions.net/api/v1`;
    }

    /**
     * Se llama cada vez que se abre la pestaña API
     */
    async function onTabOpen() {
        renderDocs();
        if (!loaded) {
            await loadKeys();
        }
    }

    /**
     * Carga las API keys del usuario
     */
    async function loadKeys() {
        const list = document.getElementById('api-keys-list');
        if (!list) return;

        list.innerHTML = '<p class="api-keys-loading">Cargando...</p>';

        try {
            const result = await getFunctions().httpsCallable('listApiKeys')();
            loaded = true;
            renderKeys(result.data.keys || []);
        } catch (error) {
            console.error('Error al cargar API keys:', error);
            list.innerHTML = '';
            if (error.code === 'functions/not-found' || (error.message || '').includes('NOT_FOUND')) {
                Utils.showToast('Las Cloud Functions todavía no están desplegadas. Ver README sección API.', 'warning', 6000);
            } else {
                Utils.showToast('Error al cargar las API keys', 'error');
            }
        }
    }

    /**
     * Dibuja la lista de keys
     */
    function renderKeys(keys) {
        const list = document.getElementById('api-keys-list');
        if (!list) return;

        if (keys.length === 0) {
            list.innerHTML = '<p class="api-keys-empty">No tenés API keys todavía.</p>';
            return;
        }

        list.innerHTML = keys.map(key => `
            <div class="tipo-card ${key.revocada ? 'api-key-revocada' : ''}" data-id="${key.id}">
                <div class="tipo-info">
                    <h4>
                        ${Utils.escapeHtml(key.nombre)}
                        ${key.revocada ? '<span class="tipo-badge">revocada</span>' : ''}
                    </h4>
                    <p>
                        <code>${Utils.escapeHtml(key.prefijo)}...</code>
                        · Creada: ${key.creado_en ? Utils.formatDate(new Date(key.creado_en)) : '-'}
                        ${key.ultimo_uso ? `<br>Último uso: ${Utils.formatDate(new Date(key.ultimo_uso))}` : ''}
                    </p>
                </div>
                ${!key.revocada ? `
                <div class="tipo-actions">
                    <button class="btn-icon-sm delete" onclick="ApiKeys.revoke('${key.id}', '${Utils.escapeHtml(key.nombre)}')" title="Revocar">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                    </button>
                </div>` : ''}
            </div>
        `).join('');
    }

    /**
     * Genera una nueva API key
     */
    async function generate() {
        const nombreInput = document.getElementById('api-key-nombre');
        const btn = document.getElementById('btn-generar-api-key');
        const nombre = (nombreInput.value || '').trim();

        btn.disabled = true;

        try {
            const result = await getFunctions().httpsCallable('generateApiKey')({ nombre });
            const key = result.data.key;

            // Mostrar la key completa UNA sola vez
            const panel = document.getElementById('api-key-nueva');
            document.getElementById('api-key-valor').value = key;
            panel.classList.remove('hidden');

            nombreInput.value = '';
            Utils.showToast('API key generada. Copiala ahora, no se vuelve a mostrar.', 'success', 5000);

            await loadKeys();
        } catch (error) {
            console.error('Error al generar API key:', error);
            Utils.showToast(error.message || 'Error al generar la API key', 'error');
        } finally {
            btn.disabled = false;
        }
    }

    /**
     * Copia la key recién generada
     */
    async function copyNew() {
        const valor = document.getElementById('api-key-valor').value;
        if (!valor) return;
        await Utils.copyToClipboard(valor);
    }

    /**
     * Revoca una API key
     */
    async function revoke(id, nombre) {
        if (!window.confirm(`¿Revocar la API key "${nombre}"? Las aplicaciones que la usen van a dejar de funcionar.`)) {
            return;
        }

        try {
            await getFunctions().httpsCallable('revokeApiKey')({ id });
            Utils.showToast('API key revocada', 'success');
            await loadKeys();
        } catch (error) {
            console.error('Error al revocar API key:', error);
            Utils.showToast('Error al revocar la API key', 'error');
        }
    }

    /**
     * Documentación rápida con ejemplos
     */
    function renderDocs() {
        const docs = document.getElementById('api-docs');
        if (!docs || docs.dataset.rendered) return;
        docs.dataset.rendered = 'true';

        const base = getBaseUrl();

        docs.innerHTML = `
            <h3>Cómo usar la API</h3>
            <p>Enviá tu API key en el encabezado <code>X-API-Key</code> en cada pedido.</p>

            <h4>Tipos de medición</h4>
            <pre class="code-block">curl -H "X-API-Key: TU_API_KEY" \\
  ${base}/tipos</pre>

            <h4>Consultar mediciones</h4>
            <pre class="code-block">curl -H "X-API-Key: TU_API_KEY" \\
  "${base}/mediciones?limite=50&amp;desde=2026-01-01"</pre>

            <h4>Cargar una medición</h4>
            <pre class="code-block">curl -X POST -H "X-API-Key: TU_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"medicion_id":"ID_DEL_TIPO","valor":120,"valor2":80,"observaciones":"desde la API"}' \\
  ${base}/mediciones</pre>

            <h4>Eliminar una medición</h4>
            <pre class="code-block">curl -X DELETE -H "X-API-Key: TU_API_KEY" \\
  ${base}/mediciones/ID_DE_LA_MEDICION</pre>

            <p class="api-docs-nota">Los <code>medicion_id</code> son los ids de tus tipos de medición (los devuelve <code>GET /tipos</code>).
            Las respuestas son JSON con la forma <code>{"ok": true, "data": ...}</code>.</p>
        `;
    }

    /**
     * Inicializa los event listeners
     */
    function init() {
        document.getElementById('btn-generar-api-key')?.addEventListener('click', generate);
        document.getElementById('btn-copiar-api-key')?.addEventListener('click', copyNew);
    }

    // Inicializar cuando el DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        onTabOpen,
        generate,
        copyNew,
        revoke
    };
})();

window.ApiKeys = ApiKeys;
