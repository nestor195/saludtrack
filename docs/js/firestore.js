/**
 * Firestore Module
 * ================
 * Operaciones con Firestore.
 */

const Firestore = (function() {
    const COLLECTIONS = {
        TIPOS_MEDICION: 'tipos_medicion',
        USUARIOS: 'usuarios',
        MEDICIONES: 'mediciones'
    };

    const TIMEOUT_WRITE_MS = 15000;
    const TIMEOUT_READ_MS = 15000;

    /**
     * Rechaza con code 'timeout' si la promesa no termina a tiempo.
     * (No cancela la operación subyacente: por eso las escrituras son idempotentes.)
     */
    function withTimeout(promise, ms, label) {
        let timer;
        const t = new Promise((_, reject) => {
            timer = setTimeout(() => {
                const e = new Error('Tiempo de espera agotado: ' + (label || 'operación'));
                e.code = 'timeout';
                reject(e);
            }, ms);
        });
        return Promise.race([promise, t]).finally(() => clearTimeout(timer));
    }

    /** Id único global por operación (se genera una vez por medición y se reutiliza en reintentos). */
    function newOpId() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        const b = new Uint8Array(16);
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
        else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
        return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    }

    /**
     * Errores que justifican reintentar más tarde (red, servidor, timeout).
     * Cualquier otro (permisos, datos inválidos, sesión) NO se encola: se informa.
     */
    function isRetryable(error) {
        const code = (error && error.code) || '';
        return ['timeout', 'unavailable', 'deadline-exceeded', 'aborted', 'resource-exhausted',
                'internal', 'cancelled', 'unknown'].some(c => code === c || code === 'firestore/' + c);
    }

    function errorMessage(error) {
        const code = (error && error.code) || '';
        if (code.includes('permission-denied')) return 'Sin permiso para guardar. Cerrá sesión y volvé a entrar.';
        if (code.includes('unauthenticated')) return 'Tu sesión venció. Volvé a iniciar sesión.';
        if (code.includes('invalid-argument')) return 'Los datos no son válidos.';
        return 'No se pudo completar la operación.';
    }

    /** Campos que son solo de la cola local y nunca van a Firestore. */
    const LOCAL_ONLY = ['id', 'sincronizado', 'synced_at', 'op_id', 'creado_local', 'fallos', 'ultimo_error', 'bloqueado'];
    function cleanPayload(m) {
        const out = {};
        Object.keys(m).forEach(k => { if (!LOCAL_ONLY.includes(k) && m[k] !== undefined) out[k] = m[k]; });
        return out;
    }

    /**
     * Escritura idempotente: el documento se identifica con opId, así que repetirla
     * (reintento, otra pestaña, timeout con escritura ya aplicada) no duplica.
     */
    async function writeMedicion(userId, opId, data) {
        const db = getDb();
        const ref = db.collection(COLLECTIONS.USUARIOS).doc(userId)
            .collection(COLLECTIONS.MEDICIONES).doc(opId);
        const payload = {
            ...cleanPayload(data),
            user_id: userId,
            creado_en: firebase.firestore.FieldValue.serverTimestamp()
        };
        await withTimeout(ref.set(payload), TIMEOUT_WRITE_MS, 'guardar medición');
        return ref.id;
    }

    /**
     * Sube una medición de la cola local. Nunca vuelve a encolar.
     * Devuelve { success } o { success:false, retryable, error }.
     */
    async function pushPending(record) {
        const userId = Auth.getCurrentUserId();
        if (!userId) return { success: false, retryable: true, error: 'Usuario no autenticado' };
        if (record.user_id && record.user_id !== userId) {
            return { success: false, retryable: false, skipped: true, error: 'Pertenece a otra cuenta' };
        }
        if (!record.op_id) return { success: false, retryable: false, error: 'Falta op_id' };
        try {
            await writeMedicion(userId, record.op_id, record);
            return { success: true, id: record.op_id };
        } catch (error) {
            return { success: false, retryable: isRetryable(error), error };
        }
    }

    /**
     * Obtiene la referencia a Firestore
     */
    function getDb() {
        return window.firebaseApp.db;
    }

    /**
     * Guarda/actualiza datos del usuario
     */
    async function saveUser(user) {
        const db = getDb();
        const userRef = db.collection(COLLECTIONS.USUARIOS).doc(user.uid);
        
        const userData = {
            uid: user.uid,
            nombre: user.displayName || '',
            email: user.email,
            photo_url: user.photoURL || '',
            ultimo_login: firebase.firestore.FieldValue.serverTimestamp()
        };
        
        try {
            const doc = await userRef.get();
            
            if (!doc.exists) {
                // Nuevo usuario
                userData.creacion = firebase.firestore.FieldValue.serverTimestamp();
                await userRef.set(userData);
                console.log('Nuevo usuario creado:', user.email);
            } else {
                // Usuario existente - actualizar último login
                await userRef.update({
                    ultimo_login: firebase.firestore.FieldValue.serverTimestamp(),
                    nombre: userData.nombre,
                    photo_url: userData.photo_url
                });
                console.log('Usuario actualizado:', user.email);
            }
            
            return { success: true };
        } catch (error) {
            console.error('Error al guardar usuario:', error);
            return { success: false, error };
        }
    }

    /**
     * Obtiene los datos del usuario
     */
    async function getUser(uid) {
        const db = getDb();
        
        try {
            const doc = await db.collection(COLLECTIONS.USUARIOS).doc(uid).get();
            
            if (doc.exists) {
                return { success: true, data: { id: doc.id, ...doc.data() } };
            } else {
                return { success: false, error: 'Usuario no encontrado' };
            }
        } catch (error) {
            console.error('Error al obtener usuario:', error);
            return { success: false, error };
        }
    }

    // ================================
    // TIPOS DE MEDICIÓN
    // ================================

    /**
     * Obtiene todos los tipos de medición activos
     */
    async function getTiposMedicion() {
        const db = getDb();
        
        try {
            const snapshot = await withTimeout(db.collection(COLLECTIONS.TIPOS_MEDICION)
                .where('activo', '==', true)
                .orderBy('orden')
                .get(), TIMEOUT_READ_MS, 'tipos de medición');
            
            const tipos = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            
            // Guardar en caché local
            await IndexedDBManager.cacheTipos(tipos);
            
            return { success: true, data: tipos };
        } catch (error) {
            console.error('Error al obtener tipos de medición:', error);
            
            // Intentar obtener desde caché
            const cached = await IndexedDBManager.getCachedTipos();
            if (cached.length > 0) {
                return { success: true, data: cached, fromCache: true };
            }
            
            return { success: false, error };
        }
    }

    /**
     * Crea un nuevo tipo de medición
     */
    async function createTipoMedicion(data) {
        const db = getDb();
        
        try {
            const tipoData = {
                ...data,
                activo: true,
                creado_en: firebase.firestore.FieldValue.serverTimestamp()
            };
            
            const docRef = await db.collection(COLLECTIONS.TIPOS_MEDICION).add(tipoData);
            
            Utils.showToast('Tipo de medición creado', 'success');
            
            return { success: true, id: docRef.id };
        } catch (error) {
            console.error('Error al crear tipo de medición:', error);
            Utils.showToast('Error al crear tipo de medición', 'error');
            return { success: false, error };
        }
    }

    /**
     * Actualiza un tipo de medición
     */
    async function updateTipoMedicion(id, data) {
        const db = getDb();
        
        try {
            await db.collection(COLLECTIONS.TIPOS_MEDICION).doc(id).update({
                ...data,
                actualizado_en: firebase.firestore.FieldValue.serverTimestamp()
            });
            
            Utils.showToast('Tipo de medición actualizado', 'success');
            
            return { success: true };
        } catch (error) {
            console.error('Error al actualizar tipo de medición:', error);
            Utils.showToast('Error al actualizar tipo de medición', 'error');
            return { success: false, error };
        }
    }

    /**
     * Elimina (desactiva) un tipo de medición
     */
    async function deleteTipoMedicion(id) {
        const db = getDb();
        
        try {
            await db.collection(COLLECTIONS.TIPOS_MEDICION).doc(id).update({
                activo: false,
                eliminado_en: firebase.firestore.FieldValue.serverTimestamp()
            });
            
            Utils.showToast('Tipo de medición eliminado', 'success');
            
            return { success: true };
        } catch (error) {
            console.error('Error al eliminar tipo de medición:', error);
            Utils.showToast('Error al eliminar tipo de medición', 'error');
            return { success: false, error };
        }
    }

    // ================================
    // MEDICIONES DEL USUARIO
    // ================================

    /**
     * Guarda una nueva medición.
     * Resultados:
     *  - { success:true, id, queued:false }            guardada en Firestore
     *  - { success:true, queued:true, localId, opId }  en cola local (sin red / timeout), se sube sola después
     *  - { success:false, error, message }             error que no se arregla reintentando (permisos, datos, sesión)
     */
    async function saveMedicion(medicion) {
        const userId = Auth.getCurrentUserId();
        
        if (!userId) {
            return { success: false, error: 'Usuario no autenticado', message: 'Tu sesión venció. Volvé a iniciar sesión.' };
        }
        
        const opId = newOpId();
        const base = cleanPayload(medicion);
        
        const queue = async () => {
            try {
                const localId = await IndexedDBManager.savePendingMedicion({
                    ...base, user_id: userId, op_id: opId
                });
                Utils.showToast('Sin conexión: quedó en cola y se sincroniza cuando vuelva', 'warning');
                return { success: true, queued: true, offline: true, localId, opId };
            } catch (e) {
                console.error('No se pudo encolar la medición:', e);
                Utils.showToast('No se pudo guardar. Probá de nuevo.', 'error');
                return { success: false, error: e, message: 'No se pudo guardar en el dispositivo.' };
            }
        };
        
        if (!Utils.isOnline()) {
            return queue();
        }
        
        try {
            const id = await writeMedicion(userId, opId, base);
            Utils.showToast('Medición guardada correctamente', 'success');
            return { success: true, id, queued: false };
        } catch (error) {
            console.error('Error al guardar medición:', error);
            if (isRetryable(error)) {
                // Mismo opId: si la escritura llegó a aplicarse igual, el reintento no duplica.
                return queue();
            }
            const message = errorMessage(error);
            Utils.showToast(message, 'error');
            return { success: false, error, message };
        }
    }

    /**
     * Obtiene las mediciones del usuario
     */
    async function getMediciones(filters = {}) {
        const db = getDb();
        const userId = Auth.getCurrentUserId();
        
        if (!userId) {
            return { success: false, error: 'Usuario no autenticado' };
        }
        
        try {
            let query = db.collection(COLLECTIONS.USUARIOS)
                .doc(userId)
                .collection(COLLECTIONS.MEDICIONES)
                .orderBy('fechayhora', 'desc');
            
            // Aplicar filtros
            if (filters.tipoId) {
                query = query.where('medicion_id', '==', filters.tipoId);
            }
            
            // 'fechayhora' se guarda como texto ISO en UTC (new Date(...).toISOString()),
            // así que los filtros se comparan también como texto ISO: una fecha suelta
            // nunca coincide con ese campo. El día del filtro se toma en hora local
            // (new Date('2026-11-05') sería medianoche UTC, o sea el día anterior acá).
            const isoDelFiltro = (valor, finDelDia) => {
                const [anio, mes, dia] = String(valor).split('-').map(Number);
                const fecha = new Date(anio, mes - 1, dia);
                if (finDelDia) {
                    fecha.setHours(23, 59, 59, 999);
                } else {
                    fecha.setHours(0, 0, 0, 0);
                }
                return fecha.toISOString();
            };
            
            if (filters.fechaInicio) {
                query = query.where('fechayhora', '>=', isoDelFiltro(filters.fechaInicio, false));
            }
            
            if (filters.fechaFin) {
                query = query.where('fechayhora', '<=', isoDelFiltro(filters.fechaFin, true));
            }
            
            // Limitar resultados
            query = query.limit(100);
            
            const snapshot = await withTimeout(query.get(), TIMEOUT_READ_MS, 'mediciones');
            
            const mediciones = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            
            return { success: true, data: mediciones, truncated: mediciones.length >= 100 };
        } catch (error) {
            console.error('Error al obtener mediciones:', error);
            return { success: false, error, timeout: !!(error && error.code === 'timeout') };
        }
    }

    /**
     * Edita una medición existente (valores, fecha y observación)
     */
    async function updateMedicion(medicionId, data) {
        const db = getDb();
        const userId = Auth.getCurrentUserId();
        
        if (!userId) {
            return { success: false, error: 'Usuario no autenticado' };
        }
        
        try {
            const payload = {
                valor: data.valor,
                valor2: data.valor2 ?? null,
                fechayhora: data.fechayhora,
                medicion_observacion: data.medicion_observacion || '',
                editado_en: firebase.firestore.FieldValue.serverTimestamp()
            };
            await withTimeout(db.collection(COLLECTIONS.USUARIOS)
                .doc(userId)
                .collection(COLLECTIONS.MEDICIONES)
                .doc(medicionId)
                .update(payload), TIMEOUT_WRITE_MS, 'editar medición');
            
            Utils.showToast('Medición actualizada', 'success');
            return { success: true };
        } catch (error) {
            console.error('Error al editar medición:', error);
            Utils.showToast(errorMessage(error) || 'Error al editar medición', 'error');
            return { success: false, error };
        }
    }

    /**
     * Elimina una medición
     */
    async function deleteMedicion(medicionId) {
        const db = getDb();
        const userId = Auth.getCurrentUserId();
        
        if (!userId) {
            return { success: false, error: 'Usuario no autenticado' };
        }
        
        try {
            await withTimeout(db.collection(COLLECTIONS.USUARIOS)
                .doc(userId)
                .collection(COLLECTIONS.MEDICIONES)
                .doc(medicionId)
                .delete(), TIMEOUT_WRITE_MS, 'eliminar medición');
            
            Utils.showToast('Medición eliminada', 'success');
            
            return { success: true };
        } catch (error) {
            console.error('Error al eliminar medición:', error);
            Utils.showToast('Error al eliminar medición', 'error');
            return { success: false, error };
        }
    }

    /**
     * Obtiene estadísticas de mediciones
     */
    async function getEstadisticas(tipoId, dias = 30) {
        const db = getDb();
        const userId = Auth.getCurrentUserId();
        
        if (!userId) {
            return { success: false, error: 'Usuario no autenticado' };
        }
        
        const fechaInicio = new Date();
        fechaInicio.setDate(fechaInicio.getDate() - dias);
        
        try {
            const snapshot = await withTimeout(db.collection(COLLECTIONS.USUARIOS)
                .doc(userId)
                .collection(COLLECTIONS.MEDICIONES)
                .where('medicion_id', '==', tipoId)
                // 'fechayhora' es texto ISO, se compara con texto ISO
                .where('fechayhora', '>=', fechaInicio.toISOString())
                .orderBy('fechayhora', 'asc')
                .get(), TIMEOUT_READ_MS, 'estadísticas');
            
            const mediciones = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            
            // Calcular estadísticas
            const valores = mediciones.map(m => m.valor).filter(v => v !== null);
            const valores2 = mediciones.map(m => m.valor2).filter(v => v !== null && v !== undefined);
            
            const stats = {
                total: mediciones.length,
                promedio: valores.length > 0 ? valores.reduce((a, b) => a + b, 0) / valores.length : null,
                promedio2: valores2.length > 0 ? valores2.reduce((a, b) => a + b, 0) / valores2.length : null,
                minimo: valores.length > 0 ? Math.min(...valores) : null,
                minimo2: valores2.length > 0 ? Math.min(...valores2) : null,
                maximo: valores.length > 0 ? Math.max(...valores) : null,
                maximo2: valores2.length > 0 ? Math.max(...valores2) : null,
                ultima: mediciones.length > 0 ? mediciones[mediciones.length - 1] : null,
                primera: mediciones.length > 0 ? mediciones[0] : null
            };
            
            return { success: true, data: stats, mediciones };
        } catch (error) {
            console.error('Error al obtener estadísticas:', error);
            return { success: false, error };
        }
    }

    /**
     * Inicializa los tipos de medición predefinidos
     */
    async function initializeDefaultTipos() {
        const db = getDb();
        
        const tiposDefault = [
            {
                nombre: 'Presión Arterial',
                descripcion: 'Medición de presión sistólica y diastólica',
                unidad: 'mmHg',
                requiere_dos_valores: true,
                activo: true,
                orden: 1
            },
            {
                nombre: 'Glucosa',
                descripcion: 'Nivel de glucosa en sangre',
                unidad: 'mg/dL',
                requiere_dos_valores: false,
                activo: true,
                orden: 2
            },
            {
                nombre: 'Peso',
                descripcion: 'Peso corporal',
                unidad: 'kg',
                requiere_dos_valores: false,
                activo: true,
                orden: 3
            }
        ];
        
        try {
            // Verificar si ya existen tipos
            const snapshot = await db.collection(COLLECTIONS.TIPOS_MEDICION)
                .where('activo', '==', true)
                .limit(1)
                .get();
            
            if (snapshot.empty) {
                // Crear tipos por defecto
                for (const tipo of tiposDefault) {
                    await db.collection(COLLECTIONS.TIPOS_MEDICION).add({
                        ...tipo,
                        creado_en: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
                console.log('Tipos de medición por defecto creados');
            }
            
            return { success: true };
        } catch (error) {
            console.error('Error al inicializar tipos:', error);
            return { success: false, error };
        }
    }

    // API pública
    return {
        saveUser,
        getUser,
        getTiposMedicion,
        createTipoMedicion,
        updateTipoMedicion,
        deleteTipoMedicion,
        saveMedicion,
        pushPending,
        getMediciones,
        updateMedicion,
        deleteMedicion,
        getEstadisticas,
        initializeDefaultTipos,
        _internals: { withTimeout, isRetryable, cleanPayload, newOpId }
    };
})();

// Exportar para uso global
window.Firestore = Firestore;
