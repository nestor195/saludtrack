/**
 * Sync Module
 * ===========
 * Sincronización de datos offline con Firestore.
 */

const Sync = (function() {
    let isSyncing = false;
    let syncInterval = null;
    const SYNC_INTERVAL_MS = 30000; // 30 segundos
    const BACKOFF_MAX_MS = 5 * 60 * 1000;
    let failStreak = 0;
    let nextAllowedAt = 0;

    /** Espera creciente tras fallos seguidos: 0, 1, 2, 4, 5 min (tope). */
    function backoffMs(streak) {
        if (streak <= 0) return 0;
        return Math.min(60000 * Math.pow(2, streak - 1), BACKOFF_MAX_MS);
    }

    /**
     * Inicializa el módulo de sincronización
     */
    function init() {
        // Escuchar cambios de conexión
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        
        // Verificar estado inicial
        if (Utils.isOnline()) {
            // Intentar sincronizar datos pendientes
            syncPendingData();
        } else {
            Utils.showOfflineIndicator(true);
        }
        
        // Configurar sincronización periódica
        startPeriodicSync();
        
        console.log('Módulo de sincronización inicializado');
    }

    /**
     * Maneja el evento de conexión recuperada
     */
    async function handleOnline() {
        console.log('Conexión recuperada');
        Utils.showOfflineIndicator(false);
        Utils.showToast('Conexión recuperada', 'success');
        
        // Sincronizar datos pendientes
        await syncPendingData();
    }

    /**
     * Maneja el evento de pérdida de conexión
     */
    function handleOffline() {
        console.log('Sin conexión');
        Utils.showOfflineIndicator(true);
        Utils.showToast('Sin conexión - Los datos se guardarán localmente', 'warning');
    }

    /**
     * Inicia la sincronización periódica
     */
    function startPeriodicSync() {
        if (syncInterval) {
            clearInterval(syncInterval);
        }
        
        syncInterval = setInterval(async () => {
            if (Utils.isOnline() && Auth.isAuthenticated() && !isSyncing && Date.now() >= nextAllowedAt) {
                const pendingCount = await IndexedDBManager.getPendingCount();
                if (pendingCount > 0) {
                    syncPendingData();
                }
            }
        }, SYNC_INTERVAL_MS);
    }

    /**
     * Detiene la sincronización periódica
     */
    function stopPeriodicSync() {
        if (syncInterval) {
            clearInterval(syncInterval);
            syncInterval = null;
        }
    }

    function newOpId() {
        return Firestore._internals.newOpId();
    }

    /**
     * Sincroniza datos pendientes con Firestore.
     * Cada registro se sube con su op_id como id de documento: reintentar nunca duplica.
     * Solo se sincronizan registros de la cuenta actual. Los errores no reintentables
     * (permisos, datos inválidos) se marcan como bloqueados y se avisan una vez.
     */
    async function syncPendingData() {
        if (isSyncing || !Utils.isOnline() || !Auth.isAuthenticated()) {
            return;
        }
        
        isSyncing = true;
        Utils.showSyncIndicator(true);
        
        let release = null;
        try {
            // Evita que dos pestañas sincronicen a la vez (si el navegador lo soporta).
            if (navigator.locks && navigator.locks.request) {
                const got = await new Promise(resolve => {
                    navigator.locks.request('saludtrack-sync', { ifAvailable: true }, lock => {
                        if (!lock) { resolve(false); return undefined; }
                        return new Promise(r => { release = r; resolve(true); });
                    });
                });
                if (!got) return;
            }
            
            const pendingMediciones = (await IndexedDBManager.getPendingMediciones()).filter(m => !m.bloqueado);
            
            if (pendingMediciones.length === 0) {
                console.log('No hay datos pendientes para sincronizar');
                failStreak = 0;
                return;
            }
            
            console.log(`Sincronizando ${pendingMediciones.length} mediciones pendientes...`);
            
            let synced = 0, retry = 0, blocked = 0;
            
            for (let medicion of pendingMediciones) {
                try {
                    if (!medicion.op_id) {
                        // Registro creado por una versión anterior: se le asigna id y se guarda ANTES de enviar.
                        medicion = await IndexedDBManager.updatePendingMedicion(medicion.id, { op_id: newOpId() }) || medicion;
                    }
                    const result = await Firestore.pushPending(medicion);
                    
                    if (result.success) {
                        await IndexedDBManager.markMedicionSynced(medicion.id);
                        synced++;
                    } else if (result.skipped) {
                        // Otra cuenta: se conserva sin tocar.
                    } else if (result.retryable) {
                        retry++;
                        await IndexedDBManager.updatePendingMedicion(medicion.id, {
                            fallos: (medicion.fallos || 0) + 1,
                            ultimo_error: (result.error && result.error.code) || 'error'
                        });
                    } else {
                        blocked++;
                        console.error('Medición bloqueada (error no reintentable):', result.error);
                        await IndexedDBManager.updatePendingMedicion(medicion.id, {
                            bloqueado: true,
                            ultimo_error: (result.error && result.error.code) || 'error'
                        });
                    }
                } catch (error) {
                    console.error('Error al sincronizar medición:', error);
                    retry++;
                }
            }
            
            if (synced > 0) {
                Utils.showToast(`${synced} mediciones sincronizadas`, 'success');
            }
            if (retry > 0) {
                Utils.showToast(`${retry} mediciones pendientes de sincronizar`, 'warning');
            }
            if (blocked > 0) {
                Utils.showToast(`${blocked} mediciones no se pudieron subir (permisos o datos). Se conservan en el dispositivo.`, 'error', 6000);
            }
            
            failStreak = retry > 0 && synced === 0 ? failStreak + 1 : 0;
            nextAllowedAt = Date.now() + backoffMs(failStreak);
            console.log(`Sincronización completada: ${synced} exitosas, ${retry} a reintentar, ${blocked} bloqueadas`);
            
        } catch (error) {
            console.error('Error en sincronización:', error);
            failStreak++;
            nextAllowedAt = Date.now() + backoffMs(failStreak);
        } finally {
            if (release) release();
            isSyncing = false;
            Utils.showSyncIndicator(false);
        }
    }

    /**
     * Fuerza la sincronización inmediata
     */
    async function forceSync() {
        if (!Utils.isOnline()) {
            Utils.showToast('No hay conexión a internet', 'error');
            return { success: false, reason: 'offline' };
        }
        
        if (!Auth.isAuthenticated()) {
            Utils.showToast('Debes iniciar sesión primero', 'error');
            return { success: false, reason: 'unauthenticated' };
        }
        
        nextAllowedAt = 0;
        await syncPendingData();
        
        const pendingCount = await IndexedDBManager.getPendingCount();
        return { 
            success: pendingCount === 0, 
            pendingCount 
        };
    }

    /**
     * Obtiene el número de mediciones pendientes
     */
    async function getPendingCount() {
        return await IndexedDBManager.getPendingCount();
    }

    /**
     * Verifica si hay sincronización en proceso
     */
    function isInSyncing() {
        return isSyncing;
    }

    /**
     * Limpia datos sincronizados antiguos de IndexedDB
     */
    async function cleanOldData() {
        // Esta función puede expandirse para limpiar datos antiguos
        // que ya fueron sincronizados y no son necesarios localmente
        console.log('Limpieza de datos antiguos completada');
    }

    // API pública
    return {
        init,
        forceSync,
        getPendingCount,
        isInSyncing,
        syncPendingData,
        startPeriodicSync,
        stopPeriodicSync,
        cleanOldData
    };
})();

// Exportar para uso global
window.Sync = Sync;
