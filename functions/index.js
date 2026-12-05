/**
 * Cloud Functions - SaludTrack
 * ============================
 * Gestión de API keys (callable) y API REST pública (HTTPS).
 *
 * Las API keys se guardan SOLO como hash SHA-256 en la colección
 * "api_keys". La key completa se muestra una única vez al crearla.
 *
 * Despliegue: firebase deploy --only functions
 * (requiere plan Blaze en el proyecto Firebase)
 */

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const crypto = require('crypto');

admin.initializeApp();
const db = admin.firestore();

const REGION = 'us-central1';
const KEY_PREFIX = 'st_';
const MAX_KEYS_POR_USUARIO = 10;
const API_KEYS = 'api_keys';
const USUARIOS = 'usuarios';
const MEDICIONES = 'mediciones';
const TIPOS = 'tipos_medicion';

function hashKey(key) {
    return crypto.createHash('sha256').update(key).digest('hex');
}

function timestampToISO(ts) {
    return ts && ts.toDate ? ts.toDate().toISOString() : null;
}

// ============================================================
// Callable: gestión de API keys desde la app (usuario logueado)
// ============================================================

/**
 * Genera una nueva API key. La key completa se devuelve UNA sola vez.
 * data: { nombre }
 */
exports.generateApiKey = functions.region(REGION).https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
    }

    const nombre = ((data && data.nombre) || '').toString().trim().slice(0, 60) || 'Sin nombre';

    const activas = await db.collection(API_KEYS)
        .where('uid', '==', context.auth.uid)
        .where('revocada', '==', false)
        .get();

    if (activas.size >= MAX_KEYS_POR_USUARIO) {
        throw new functions.https.HttpsError(
            'resource-exhausted',
            `Máximo ${MAX_KEYS_POR_USUARIO} API keys activas. Revocá alguna primero.`
        );
    }

    const key = KEY_PREFIX + crypto.randomBytes(32).toString('hex');
    const id = hashKey(key);

    await db.collection(API_KEYS).doc(id).set({
        uid: context.auth.uid,
        nombre,
        prefijo: key.slice(0, KEY_PREFIX.length + 8),
        creado_en: admin.firestore.FieldValue.serverTimestamp(),
        ultimo_uso: null,
        revocada: false
    });

    return { id, key, nombre, prefijo: key.slice(0, KEY_PREFIX.length + 8) };
});

/**
 * Lista las API keys del usuario (sin el hash).
 */
exports.listApiKeys = functions.region(REGION).https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
    }

    const snapshot = await db.collection(API_KEYS)
        .where('uid', '==', context.auth.uid)
        .get();

    const keys = snapshot.docs.map(doc => {
        const d = doc.data();
        return {
            id: doc.id,
            nombre: d.nombre,
            prefijo: d.prefijo,
            creado_en: timestampToISO(d.creado_en),
            ultimo_uso: timestampToISO(d.ultimo_uso),
            revocada: !!d.revocada
        };
    });

    keys.sort((a, b) => (b.creado_en || '').localeCompare(a.creado_en || ''));

    return { keys };
});

/**
 * Revoca una API key propia.
 * data: { id }
 */
exports.revokeApiKey = functions.region(REGION).https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
    }

    const id = ((data && data.id) || '').toString();
    if (!id) {
        throw new functions.https.HttpsError('invalid-argument', 'Falta el id de la key.');
    }

    const ref = db.collection(API_KEYS).doc(id);
    const doc = await ref.get();

    if (!doc.exists || doc.data().uid !== context.auth.uid) {
        throw new functions.https.HttpsError('not-found', 'API key no encontrada.');
    }

    await ref.update({
        revocada: true,
        revocado_en: admin.firestore.FieldValue.serverTimestamp()
    });

    return { success: true };
});

// ============================================================
// API REST pública (HTTPS, autenticada con API key)
// ============================================================

function setCors(res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
}

function sendError(res, status, message) {
    res.status(status).json({ ok: false, error: message });
}

function sendOk(res, data, status = 200) {
    res.status(status).json({ ok: true, data });
}

/**
 * Valida la API key del encabezado X-API-Key o Authorization: Bearer.
 * Devuelve el uid del dueño o null.
 */
async function autenticarApiKey(req) {
    let key = req.get('x-api-key') || '';
    const authHeader = req.get('authorization') || '';
    if (!key && authHeader.toLowerCase().startsWith('bearer ')) {
        key = authHeader.slice(7).trim();
    }
    if (!key || !key.startsWith(KEY_PREFIX)) {
        return null;
    }

    const ref = db.collection(API_KEYS).doc(hashKey(key));
    const doc = await ref.get();
    if (!doc.exists || doc.data().revocada) {
        return null;
    }

    // Actualizar último uso sin bloquear la respuesta
    ref.update({ ultimo_uso: admin.firestore.FieldValue.serverTimestamp() })
        .catch(err => console.error('Error al actualizar ultimo_uso:', err));

    return doc.data().uid;
}

function medicionToJSON(doc) {
    const d = doc.data();
    return {
        id: doc.id,
        medicion_id: d.medicion_id,
        fechayhora: timestampToISO(d.fechayhora),
        valor: d.valor !== undefined ? d.valor : null,
        valor2: d.valor2 !== undefined ? d.valor2 : null,
        observaciones: d.observaciones || '',
        creado_en: timestampToISO(d.creado_en)
    };
}

async function handleGetTipos(res) {
    const snapshot = await db.collection(TIPOS).where('activo', '==', true).get();
    const tipos = snapshot.docs.map(doc => {
        const d = doc.data();
        return {
            id: doc.id,
            nombre: d.nombre,
            descripcion: d.descripcion || '',
            unidad: d.unidad,
            requiere_dos_valores: !!d.requiere_dos_valores,
            orden: d.orden || 0
        };
    });
    tipos.sort((a, b) => a.orden - b.orden);
    sendOk(res, tipos);
}

async function handleGetMediciones(req, res, uid) {
    const limite = Math.min(parseInt(req.query.limite, 10) || 100, 500);
    const tipo = (req.query.tipo || '').toString();
    const desde = req.query.desde ? new Date(req.query.desde) : null;
    const hasta = req.query.hasta ? new Date(req.query.hasta) : null;

    if ((req.query.desde && isNaN(desde)) || (req.query.hasta && isNaN(hasta))) {
        return sendError(res, 400, 'Fechas inválidas. Usá formato ISO 8601 (ej: 2026-01-31).');
    }

    let query = db.collection(USUARIOS).doc(uid).collection(MEDICIONES)
        .orderBy('fechayhora', 'desc');

    if (desde) query = query.where('fechayhora', '>=', admin.firestore.Timestamp.fromDate(desde));
    if (hasta) query = query.where('fechayhora', '<=', admin.firestore.Timestamp.fromDate(hasta));

    const snapshot = await query.limit(tipo ? 500 : limite).get();
    let mediciones = snapshot.docs.map(medicionToJSON);

    if (tipo) {
        mediciones = mediciones.filter(m => m.medicion_id === tipo).slice(0, limite);
    }

    sendOk(res, mediciones);
}

async function handlePostMedicion(req, res, uid) {
    const body = req.body || {};
    const medicionId = (body.medicion_id || '').toString().trim();
    const valor = Number(body.valor);
    const valor2 = body.valor2 !== undefined && body.valor2 !== null ? Number(body.valor2) : null;
    const observaciones = (body.observaciones || '').toString().slice(0, 1000);

    if (!medicionId) {
        return sendError(res, 400, 'Falta medicion_id (el id del tipo de medición).');
    }
    if (isNaN(valor)) {
        return sendError(res, 400, 'Falta valor numérico.');
    }
    if (body.valor2 !== undefined && body.valor2 !== null && isNaN(valor2)) {
        return sendError(res, 400, 'valor2 debe ser numérico.');
    }

    // Validar contra el tipo de medición si existe
    const tipoDoc = await db.collection(TIPOS).doc(medicionId).get();
    if (tipoDoc.exists) {
        const tipo = tipoDoc.data();
        if (tipo.requiere_dos_valores && valor2 === null) {
            return sendError(res, 400, `El tipo "${tipo.nombre}" requiere valor y valor2.`);
        }
    }

    let fechayhora = admin.firestore.Timestamp.now();
    if (body.fechayhora) {
        const fecha = new Date(body.fechayhora);
        if (isNaN(fecha)) {
            return sendError(res, 400, 'fechayhora inválida. Usá formato ISO 8601.');
        }
        fechayhora = admin.firestore.Timestamp.fromDate(fecha);
    }

    const docRef = await db.collection(USUARIOS).doc(uid).collection(MEDICIONES).add({
        medicion_id: medicionId,
        fechayhora,
        valor,
        valor2,
        observaciones,
        user_id: uid,
        origen: 'api',
        creado_en: admin.firestore.FieldValue.serverTimestamp()
    });

    sendOk(res, { id: docRef.id }, 201);
}

async function handleDeleteMedicion(res, uid, medicionId) {
    const ref = db.collection(USUARIOS).doc(uid).collection(MEDICIONES).doc(medicionId);
    const doc = await ref.get();
    if (!doc.exists) {
        return sendError(res, 404, 'Medición no encontrada.');
    }
    await ref.delete();
    sendOk(res, { id: medicionId, eliminada: true });
}

/**
 * API REST. Base URL (tras el despliegue):
 * https://us-central1-<PROJECT_ID>.cloudfunctions.net/api
 *
 * Rutas:
 *   GET    /v1/tipos
 *   GET    /v1/mediciones?tipo=&desde=&hasta=&limite=
 *   POST   /v1/mediciones
 *   DELETE /v1/mediciones/{id}
 */
exports.api = functions.region(REGION).https.onRequest(async (req, res) => {
    setCors(res);

    if (req.method === 'OPTIONS') {
        return res.status(204).send('');
    }

    const partes = req.path.split('/').filter(Boolean); // ej: ['v1', 'mediciones', 'abc']

    // Info de la API (sin autenticación)
    if (partes.length === 0 || (partes.length === 1 && partes[0] === 'v1')) {
        return sendOk(res, {
            nombre: 'SaludTrack API',
            version: 'v1',
            endpoints: [
                'GET /v1/tipos',
                'GET /v1/mediciones',
                'POST /v1/mediciones',
                'DELETE /v1/mediciones/{id}'
            ]
        });
    }

    // Autenticación con API key
    let uid;
    try {
        uid = await autenticarApiKey(req);
    } catch (err) {
        console.error('Error al validar API key:', err);
        return sendError(res, 500, 'Error interno al validar la API key.');
    }
    if (!uid) {
        return sendError(res, 401, 'API key inválida o revocada. Enviá la key en el encabezado X-API-Key.');
    }

    try {
        if (partes[0] === 'v1' && partes[1] === 'tipos' && partes.length === 2) {
            if (req.method !== 'GET') return sendError(res, 405, 'Método no permitido.');
            return await handleGetTipos(res);
        }

        if (partes[0] === 'v1' && partes[1] === 'mediciones') {
            if (partes.length === 2 && req.method === 'GET') {
                return await handleGetMediciones(req, res, uid);
            }
            if (partes.length === 2 && req.method === 'POST') {
                return await handlePostMedicion(req, res, uid);
            }
            if (partes.length === 3 && req.method === 'DELETE') {
                return await handleDeleteMedicion(res, uid, partes[2]);
            }
            return sendError(res, 405, 'Método no permitido.');
        }

        return sendError(res, 404, 'Ruta no encontrada.');
    } catch (err) {
        console.error('Error en API:', err);
        return sendError(res, 500, 'Error interno del servidor.');
    }
});
