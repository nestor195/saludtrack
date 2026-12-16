/**
 * Dashboard - Main Dashboard Logic
 * =================================
 * Lógica principal para el panel de control.
 */

// import { ta } from "zod/v4/locales";

(function() {
    'use strict';

    // Estado de la aplicación
    const state = {
        tiposMedicion: [],
        mediciones: [],
        currentTab: 'registro',
        currentView: 'lista',
        chart: null,
        rango: 'semana',     // rango de tiempo del Historial: semana | mes | seisMeses (se recuerda en el dispositivo)
        desplazamiento: 0    // cuántos rangos hacia atrás está la ventana (0 = la actual)
    };

    // Referencias a elementos del DOM
    let elements = {};

    /**
     * Inicializa el dashboard
     */
    async function init() {
        console.log('Inicializando Dashboard...');
        
        // Inicializar IndexedDB
        await IndexedDBManager.init();
        
        // Capturar referencias a elementos
        cacheElements();
        
        // Configurar event listeners
        setupEventListeners();
        
        // Inicializar autenticación
        Auth.init();
        
        // Verificar estado de autenticación
        await checkAuthState();
        
        // Inicializar módulo de sincronización
        Sync.init();
        
        // En el celular el globo del gráfico no se cierra solo al levantar el dedo
        configurarGloboMovil();
    }

    /**
     * Cachea referencias a elementos del DOM
     */
    function cacheElements() {
        elements = {
            // Header
            userMenuBtn: document.getElementById('user-menu-btn'),
            userDropdown: document.getElementById('user-dropdown'),
            userAvatar: document.getElementById('user-avatar'),
            userName: document.getElementById('user-name'),
            dropdownAvatar: document.getElementById('dropdown-avatar'),
            dropdownName: document.getElementById('dropdown-name'),
            dropdownEmail: document.getElementById('dropdown-email'),
            logoutBtn: document.getElementById('logout-btn'),
            adminBtn: document.getElementById('admin-btn'),
            adminTabBtn: document.getElementById('admin-tab-btn'),
            
            // Navigation
            navTabs: document.querySelectorAll('.nav-tab'),
            
            // Tabs
            registroTab: document.getElementById('registro-tab'),
            historialTab: document.getElementById('historial-tab'),
            adminTabContent: document.getElementById('admin-tab'),
            
            // Form
            medicionForm: document.getElementById('medicion-form'),
            tipoMedicionSelect: document.getElementById('tipo-medicion'),
            fechaHoraInput: document.getElementById('fecha-hora'),
            valoresContainer: document.getElementById('valores-container'),
            observacionesInput: document.getElementById('observaciones'),
            
            // Filters
            filtroTipo: document.getElementById('filtro-tipo'),
            rangoBtns: document.querySelectorAll('.range-btn'),
            btnRangoAnterior: document.getElementById('btn-rango-anterior'),
            btnRangoSiguiente: document.getElementById('btn-rango-siguiente'),
            rangoEtiqueta: document.getElementById('rango-etiqueta'),
            emptyStateText: document.getElementById('empty-state-text'),
            chartEmptyText: document.getElementById('chart-empty-text'),
            
            // Views
            viewBtns: document.querySelectorAll('.view-btn'),
            listaView: document.getElementById('lista-view'),
            graficoView: document.getElementById('grafico-view'),
            medicionesList: document.getElementById('mediciones-list'),
            emptyState: document.getElementById('empty-state'),
            chartEmpty: document.getElementById('chart-empty'),
            
            // Admin
            btnNuevoTipo: document.getElementById('btn-nuevo-tipo'),
            tiposList: document.getElementById('tipos-list'),
            
            // Modal Tipo
            modalTipo: document.getElementById('modal-tipo'),
            modalTipoTitle: document.getElementById('modal-tipo-title'),
            tipoForm: document.getElementById('tipo-form'),
            tipoNombre: document.getElementById('tipo-nombre'),
            tipoDescripcion: document.getElementById('tipo-descripcion'),
            tipoUnidad: document.getElementById('tipo-unidad'),
            tipoDosValores: document.getElementById('tipo-dos-valores'),
            tipoOrden: document.getElementById('tipo-orden'),
            tipoId: document.getElementById('tipo-id'),
            btnCancelarTipo: document.getElementById('btn-cancelar-tipo'),
            btnGuardarTipo: document.getElementById('btn-guardar-tipo'),
            
            // Modal Confirm
            modalConfirm: document.getElementById('modal-confirm'),
            confirmMessage: document.getElementById('confirm-message'),
            btnCancelarConfirm: document.getElementById('btn-cancelar-confirm'),
            btnConfirmarEliminar: document.getElementById('btn-confirmar-eliminar'),
            
            // Chart
            medicionesChart: document.getElementById('mediciones-chart'),
            chartContainer: document.querySelector('#grafico-view .chart-container')
        };
    }

    /**
     * Configura event listeners
     */
    function setupEventListeners() {
        // User menu
        elements.userMenuBtn?.addEventListener('click', toggleUserDropdown);
        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleMenuKeydown);
        elements.logoutBtn?.addEventListener('click', handleLogout);
        elements.adminBtn.addEventListener('click', () => {
            switchTab('admin');
            handleOutsideClick({ target: elements.adminTabBtn });
        });
        
        // Navigation
        elements.navTabs.forEach(tab => {
            tab.addEventListener('click', () => switchTab(tab.dataset.tab));
        });
        
        // Form
        elements.tipoMedicionSelect?.addEventListener('change', handleTipoMedicionChange);
        elements.medicionForm?.addEventListener('submit', handleMedicionSubmit);
        
        // Editar / eliminar mediciones (delegación: la lista se vuelve a dibujar)
        elements.medicionesList?.addEventListener('click', (e) => {
            const delBtn = e.target.closest('[data-delete-id]');
            if (delBtn) { deleteMedicion(delBtn.getAttribute('data-delete-id')); return; }
            const editBtn = e.target.closest('[data-edit-id]');
            if (editBtn) { openEditMedicion(editBtn.getAttribute('data-edit-id')); }
        });
        document.getElementById('btn-guardar-edit')?.addEventListener('click', handleGuardarEdicion);
        document.getElementById('btn-cancelar-edit')?.addEventListener('click', () => closeModal('modal-medicion'));
        document.getElementById('medicion-edit-form')?.addEventListener('submit', (e) => { e.preventDefault(); handleGuardarEdicion(); });
        
        // Set default date/time
        if (elements.fechaHoraInput) {
            elements.fechaHoraInput.value = Utils.formatDateTimeLocal();
        }
        
        // Filtros del Historial: el tipo se recuerda y el rango se mueve con los botones
        elements.filtroTipo?.addEventListener('change', () => {
            guardarTipoFiltro(elements.filtroTipo.value);
            handleFilter();
        });
        elements.rangoBtns.forEach(btn => {
            btn.addEventListener('click', () => cambiarRango(btn.dataset.rango));
        });
        elements.btnRangoAnterior?.addEventListener('click', () => moverRango(1));
        elements.btnRangoSiguiente?.addEventListener('click', () => moverRango(-1));
        state.rango = rangoGuardado();
        actualizarControlesRango();
        
        // View toggle
        elements.viewBtns.forEach(btn => {
            btn.addEventListener('click', () => switchView(btn.dataset.view));
        });
        
        // Admin
        elements.btnNuevoTipo?.addEventListener('click', () => openTipoModal());
        elements.btnGuardarTipo?.addEventListener('click', handleGuardarTipo);
        elements.btnCancelarTipo?.addEventListener('click', () => closeModal('modal-tipo'));
        
        // Modal close buttons
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                if (modal) modal.classList.add('hidden');
            });
        });
        
        // Modal backdrop click
        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
            backdrop.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                if (modal) modal.classList.add('hidden');
            });
        });
        
        // Confirm modal
        elements.btnCancelarConfirm?.addEventListener('click', () => closeModal('modal-confirm'));
        
        // Hash navigation
        handleHashNavigation();
        window.addEventListener('hashchange', handleHashNavigation);
    }

    /**
     * Verifica el estado de autenticación
     */
    async function checkAuthState() {
        return new Promise((resolve) => {
            const unsubscribe = firebase.auth().onAuthStateChanged(async (user) => {
                unsubscribe();
                
                if (user) {
                    // Usuario autenticado
                    await loadUserData(user);
                    Utils.hideSplash();
                    resolve(true);
                } else {
                    // No autenticado - redirigir a login
                    window.location.href = 'index.html';
                    resolve(false);
                }
            });
        });
    }

    /**
     * Carga los datos del usuario
     */
    async function loadUserData(user) {
        console.log('user:',user);
        // Actualizar UI con datos del usuario
        updateUserUI(user);
        
        // Cargar tipos de medición
        await loadTiposMedicion();
        
        // Cargar mediciones con el tipo y el rango que se están viendo
        await handleFilter();
        
        // Verificar si es admin (mostrar tab de admin)
        if (Auth.isAdmin()) {
            elements.adminTabBtn.style.display = 'flex';
            elements.adminBtn.classList.remove('hidden');
        }
        
        // Inicializar tipos predefinidos si es necesario
        if (Auth.isAdmin()) {
            await Firestore.initializeDefaultTipos();
        }
        await loadTiposMedicion();
    }

    /**
     * Actualiza la UI con datos del usuario
     */
    function updateUserUI(user) {
        if (elements.userAvatar) {
            elements.userAvatar.src = user.photoURL || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%2394a3b8"%3E%3Cpath d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/%3E%3C/svg%3E';
        }
        if (elements.userName) {
            elements.userName.textContent = user.displayName?.split(' ')[0] || 'Usuario';
        }
        if (elements.dropdownAvatar) {
            elements.dropdownAvatar.src = user.photoURL || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%2394a3b8"%3E%3Cpath d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/%3E%3C/svg%3E';
        }
        if (elements.dropdownName) {
            elements.dropdownName.textContent = user.displayName || 'Usuario';
        }
        if (elements.dropdownEmail) {
            elements.dropdownEmail.textContent = user.email || '';
        }
    }

    /**
     * Toggle del menú de usuario
     */
    function toggleUserDropdown(e) {
        e.stopPropagation();
        if (elements.userDropdown.classList.contains('hidden')) openUserDropdown();
        else closeUserDropdown();
    }

    /**
     * Abre el menú de usuario como modal: nada de atrás se puede tocar
     */
    function openUserDropdown() {
        var dd = elements.userDropdown;
        if (!dd) return;
        dd.classList.remove('hidden');
        dd.setAttribute('role', 'dialog');
        dd.setAttribute('aria-modal', 'true');
        elements.userMenuBtn?.setAttribute('aria-expanded', 'true');
        var scrim = document.getElementById('user-menu-scrim');
        if (!scrim) {
            scrim = document.createElement('div');
            scrim.id = 'user-menu-scrim';
            scrim.className = 'user-menu-scrim';
            document.body.appendChild(scrim);
        }
        scrim.classList.remove('hidden');
        // Inertiza todo lo que no sea el menú (y sus ancestros)
        var keep = elements.userMenuBtn ? elements.userMenuBtn.parentElement : dd.parentElement;
        var node = dd;
        while (node && node !== document.body) {
            var parent = node.parentElement;
            if (parent) {
                Array.prototype.forEach.call(parent.children, function (sib) {
                    if (sib !== node && sib !== scrim && sib.tagName !== 'SCRIPT' && !sib.hasAttribute('inert')) {
                        sib.setAttribute('inert', '');
                        sib.setAttribute('data-menu-inert', '');
                    }
                });
            }
            node = parent;
        }
        document.body.classList.add('menu-open');
        var first = dd.querySelector('button:not(.hidden)');
        if (first) first.focus();
    }

    window.closeUserMenu = function () { closeUserDropdown(); };

    function closeUserDropdown() {
        var dd = elements.userDropdown;
        if (!dd || dd.classList.contains('hidden')) return;
        dd.classList.add('hidden');
        elements.userMenuBtn?.setAttribute('aria-expanded', 'false');
        document.querySelectorAll('[data-menu-inert]').forEach(function (el) {
            el.removeAttribute('inert');
            el.removeAttribute('data-menu-inert');
        });
        document.getElementById('user-menu-scrim')?.classList.add('hidden');
        document.body.classList.remove('menu-open');
        elements.userMenuBtn?.focus();
    }

    /**
     * Maneja clicks fuera del dropdown
     */
    function handleOutsideClick(e) {
        if (!elements.userMenuBtn?.contains(e.target) && !elements.userDropdown?.contains(e.target)) {
            closeUserDropdown();
        }
    }

    /**
     * Escape cierra el menú; Tab queda dentro del menú
     */
    function handleMenuKeydown(e) {
        if (elements.userDropdown?.classList.contains('hidden')) return;
        if (e.key === 'Escape') { e.preventDefault(); closeUserDropdown(); return; }
        if (e.key === 'Tab') {
            var items = Array.prototype.slice.call(elements.userDropdown.querySelectorAll('button:not(.hidden)'));
            if (!items.length) return;
            var i = items.indexOf(document.activeElement);
            e.preventDefault();
            items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
        }
    }

    /**
     * Maneja el cierre de sesión
     */
    async function handleLogout() {
        await Auth.signOut();
    }

    /**
     * Cambia de pestaña
     */
    function switchTab(tabName) {
        if (tabName === 'admin' && !Auth.isAdmin()) tabName = 'registro';
        state.currentTab = tabName;
        
        // Actualizar tabs
        elements.navTabs.forEach(tab => {
            tab.classList.toggle('active', tab.dataset.tab === tabName);
        });
        
        // Mostrar contenido
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        
        const tabContent = document.getElementById(`${tabName}-tab`);
        if (tabContent) {
            tabContent.classList.add('active');
        }
        
        // Actualizar hash
        Utils.setUrlHash(tabName);
        
        // Cargar datos según la pestaña
        if (tabName === 'historial') {
            handleFilter();
        } else if (tabName === 'admin') {
            loadTiposAdmin();
        }
    }

    /**
     * Maneja navegación por hash
     */
    function handleHashNavigation() {
        const hash = Utils.getUrlHash();
        if (hash && ['registro', 'historial', 'admin'].includes(hash)) {
            switchTab(hash);
        }
    }

    /**
     * Carga los tipos de medición
     */
    async function loadTiposMedicion() {
        const result = await Firestore.getTiposMedicion();
        
        if (result.success) {
            state.tiposMedicion = result.data;
            
            // Llenar select de tipos
            populateTipoSelect(elements.tipoMedicionSelect, 'Selecciona un tipo...');
            populateFiltroTipo();
            
            // Actualizar valores del formulario
            handleTipoMedicionChange();
        }
    }

    /**
     * Llena un select con los tipos de medición
     */
    function populateTipoSelect(select, defaultOption) {
        if (!select) return;
        
        select.innerHTML = `<option value="">${defaultOption}</option>`;
        
        state.tiposMedicion.forEach(tipo => {
            const option = document.createElement('option');
            option.value = tipo.id;
            option.textContent = `${tipo.nombre} (${tipo.unidad})`;
            select.appendChild(option);
        });
    }

    const CLAVE_TIPO = 'saludtrack-filtro-tipo';
    const CLAVE_RANGO = 'saludtrack-filtro-rango';
    const RANGO_POR_DEFECTO = 'semana';

    // Tamaños del rango de tiempo del Historial
    const RANGOS = {
        semana: { dias: 7 },
        mes: { meses: 1 },
        seisMeses: { meses: 6 }
    };

    function tipoGuardado() {
        try { return localStorage.getItem(CLAVE_TIPO); } catch (e) { return null; }
    }

    function guardarTipoFiltro(id) {
        try { localStorage.setItem(CLAVE_TIPO, id || ''); } catch (e) { /* sin localStorage no se recuerda */ }
    }

    /**
     * Rango recordado en este dispositivo; si no hay nada guardado (o el valor
     * guardado ya no es válido) se usa 1 semana
     */
    function rangoGuardado() {
        try {
            const guardado = localStorage.getItem(CLAVE_RANGO);
            return RANGOS[guardado] ? guardado : RANGO_POR_DEFECTO;
        } catch (e) {
            return RANGO_POR_DEFECTO;
        }
    }

    function guardarRangoFiltro(rango) {
        try { localStorage.setItem(CLAVE_RANGO, rango); } catch (e) { /* sin localStorage no se recuerda */ }
    }

    /**
     * Llena el filtro de tipo sin la opción "todos los tipos": se muestra el
     * último tipo elegido en este dispositivo y, si no hay ninguno guardado,
     * el primero de la lista.
     */
    function populateFiltroTipo() {
        const select = elements.filtroTipo;
        if (!select) return;
        
        select.innerHTML = '';
        state.tiposMedicion.forEach(tipo => {
            const option = document.createElement('option');
            option.value = tipo.id;
            option.textContent = `${tipo.nombre} (${tipo.unidad})`;
            select.appendChild(option);
        });
        
        const guardado = tipoGuardado();
        if (guardado && state.tiposMedicion.some(t => t.id === guardado)) {
            select.value = guardado;
        } else if (state.tiposMedicion.length > 0) {
            select.value = state.tiposMedicion[0].id;
        }
        guardarTipoFiltro(select.value);
    }

    /**
     * Resta días o meses a una fecha (los meses se recortan al último día del mes)
     */
    function restarPeriodo(fecha, rango, veces) {
        const f = new Date(fecha.getTime());
        if (rango.dias) {
            f.setDate(f.getDate() - rango.dias * veces);
            return f;
        }
        const dia = f.getDate();
        f.setDate(1);
        f.setMonth(f.getMonth() - rango.meses * veces);
        const ultimoDia = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
        f.setDate(Math.min(dia, ultimoDia));
        return f;
    }

    /**
     * Ventana de fechas que se está viendo: el rango elegido terminando hoy,
     * corrido hacia atrás "desplazamiento" veces. Las ventanas quedan pegadas
     * (si la actual es 12 nov – 11 dic, la anterior es 12 oct – 11 nov).
     */
    function ventanaDeRango() {
        const rango = RANGOS[state.rango] || RANGOS.mes;
        const fin = new Date();
        fin.setHours(0, 0, 0, 0);
        let inicio = new Date(fin.getTime());
        
        for (let i = 0; i <= state.desplazamiento; i++) {
            inicio = restarPeriodo(fin, rango, 1);
            inicio.setDate(inicio.getDate() + 1);
            if (i < state.desplazamiento) {
                fin.setTime(inicio.getTime());
                fin.setDate(fin.getDate() - 1);
            }
        }
        
        return { inicio, fin };
    }

    function etiquetaDeRango(inicio, fin) {
        const opciones = { day: 'numeric', month: 'short' };
        const desde = inicio.toLocaleDateString('es-ES', opciones);
        const hasta = fin.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
        return `${desde} – ${hasta}`;
    }

    function descripcionRango() {
        const { inicio, fin } = ventanaDeRango();
        return etiquetaDeRango(inicio, fin);
    }

    function nombreTipoFiltrado() {
        const tipo = state.tiposMedicion.find(t => t.id === elements.filtroTipo?.value);
        return tipo ? tipo.nombre : '';
    }

    /**
     * Marca el preset activo, escribe las fechas del rango y apaga el botón de
     * avanzar cuando ya se está en el rango actual
     */
    function actualizarControlesRango() {
        const { inicio, fin } = ventanaDeRango();
        
        elements.rangoBtns.forEach(btn => {
            const activo = btn.dataset.rango === state.rango;
            btn.classList.toggle('active', activo);
            btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
        });
        if (elements.rangoEtiqueta) {
            elements.rangoEtiqueta.textContent = etiquetaDeRango(inicio, fin);
        }
        if (elements.btnRangoSiguiente) {
            elements.btnRangoSiguiente.disabled = state.desplazamiento === 0;
        }
    }

    function cambiarRango(rango) {
        if (!RANGOS[rango] || rango === state.rango) return;
        state.rango = rango;
        state.desplazamiento = 0;
        guardarRangoFiltro(rango);
        handleFilter();
    }

    /**
     * Mueve la ventana un rango hacia atrás (1) o hacia adelante (-1)
     */
    function moverRango(pasos) {
        const nuevo = state.desplazamiento + pasos;
        if (nuevo < 0) return;
        state.desplazamiento = nuevo;
        handleFilter();
    }

    /**
     * Maneja el cambio de tipo de medición
     */
    function handleTipoMedicionChange() {
        const tipoId = elements.tipoMedicionSelect?.value;
        const tipo = state.tiposMedicion.find(t => t.id === tipoId);
        
        if (!elements.valoresContainer) return;
        
        if (!tipo) {
            elements.valoresContainer.innerHTML = '';
            return;
        }
        
        let html = '';
        
        if (tipo.requiere_dos_valores) {
            html = `
                <div class="form-group">
                    <label class="form-label">Valor Sistólico *</label>
                    <div class="valor-input-group">
                        <input type="number" id="valor-sistolica" class="form-input" 
                               placeholder="120" required min="60" max="250">
                        <span class="valor-unidad">${Utils.escapeHtml(tipo.unidad)}</span>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Valor Diastólico *</label>
                    <div class="valor-input-group">
                        <input type="number" id="valor-diastolica" class="form-input" 
                               placeholder="80" required min="40" max="150">
                        <span class="valor-unidad">${Utils.escapeHtml(tipo.unidad)}</span>
                    </div>
                </div>
            `;
        } else {
            html = `
                <div class="form-group">
                    <label class="form-label">Valor *</label>
                    <div class="valor-input-group">
                        <input type="number" id="valor" class="form-input" 
                               placeholder="Ingresa el valor" required step="0.1">
                        <span class="valor-unidad">${Utils.escapeHtml(tipo.unidad)}</span>
                    </div>
                </div>
            `;
        }
        
        elements.valoresContainer.innerHTML = html;
    }

    /**
     * Maneja el envío del formulario de medición
     */
    async function handleMedicionSubmit(e) {
        e.preventDefault();
        
        const tipoId = elements.tipoMedicionSelect.value;
        if (!tipoId) {
            Utils.showToast('Selecciona un tipo de medición', 'error');
            return;
        }
        
        const tipo = state.tiposMedicion.find(t => t.id === tipoId);
        
        // Obtener valores
        let valor, valor2;
        
        if (tipo.requiere_dos_valores) {
            const sistolica = document.getElementById('valor-sistolica');
            const diastolica = document.getElementById('valor-diastolica');
            
            const validacionSistolica = Utils.validateNumber(sistolica.value, 60, 250);
            const validacionDiastolica = Utils.validateNumber(diastolica.value, 40, 150);
            
            if (!validacionSistolica.valid) {
                Utils.showToast(validacionSistolica.error, 'error');
                return;
            }
            if (!validacionDiastolica.valid) {
                Utils.showToast(validacionDiastolica.error, 'error');
                return;
            }
            
            valor = validacionSistolica.value;
            valor2 = validacionDiastolica.value;
        } else {
            const valorInput = document.getElementById('valor');
            const validacion = Utils.validateNumber(valorInput.value);
            
            if (!validacion.valid) {
                Utils.showToast(validacion.error, 'error');
                return;
            }
            
            valor = validacion.value;
        }
        
        // Crear objeto de medición
        const medicion = {
            tipo_medicion_id: tipoId,
            medicion_nombre: tipo.nombre,
            medicion_id: tipoId,
            fechayhora: new Date(elements.fechaHoraInput.value).toISOString(),
            valor: valor,
            valor2: valor2 || null,
            medicion_observacion: elements.observacionesInput?.value || ''
        };
        
        // Guardar
        const result = await Firestore.saveMedicion(medicion);
        
        if (result.success) {
            // Resetear formulario
            elements.medicionForm.reset();
            elements.fechaHoraInput.value = Utils.formatDateTimeLocal();
            elements.valoresContainer.innerHTML = '';
            elements.tipoMedicionSelect.value = '';
            
            // Recargar mediciones
            await handleFilter();
        }
    }

    /**
     * Carga las mediciones del usuario
     */
    let loadSeq = 0;
    async function loadMediciones(filters = {}) {
        const seq = ++loadSeq;
        const result = await Firestore.getMediciones(filters);
        
        // Ignora respuestas viejas que llegan después de una consulta más nueva
        if (seq !== loadSeq) return;
        
        if (result.success) {
            state.mediciones = result.data;
            renderMediciones();
            if (result.truncated) {
                Utils.showToast('Se muestran las 100 mediciones más recientes del rango. Elegí un rango más corto para ver otras.', 'info', 5000);
            }
        } else {
            // Un error no es "sin datos": se conserva lo que ya se mostraba y se avisa
            Utils.showToast(result.timeout ? 'La carga tardó demasiado. Revisá tu conexión y reintentá.' : 'No se pudieron cargar las mediciones.', 'error', 5000);
        }
    }

    /**
     * Renderiza la lista de mediciones
     */
    function renderMediciones() {
        if (!elements.medicionesList) return;
        
        if (state.mediciones.length === 0) {
            elements.medicionesList.innerHTML = '';
            elements.emptyState?.classList.remove('hidden');
            elements.chartEmpty?.classList.remove('hidden');
            elements.chartContainer?.classList.add('hidden');
            if (state.chart) { state.chart.destroy(); state.chart = null; }
            const tipoNombre = nombreTipoFiltrado();
            if (elements.emptyStateText) {
                elements.emptyStateText.textContent = tipoNombre
                    ? `No hay mediciones de ${tipoNombre} en el rango ${descripcionRango()}. Probá con otro rango o volvé con la flecha de la izquierda.`
                    : 'No tienes mediciones registradas aún';
            }
            document.dispatchEvent(new CustomEvent('saludtrack:mediciones', { detail: { mediciones: state.mediciones, tipos: state.tiposMedicion } }));
            return;
        }
        
        elements.emptyState?.classList.add('hidden');
        elements.chartEmpty?.classList.add('hidden');
        
        elements.medicionesList.innerHTML = state.mediciones.map(med => {
            const tipo = state.tiposMedicion.find(t => t.id === med.medicion_id);
            const requiereDosValores = tipo?.requiere_dos_valores;
            
            return `
                <div class="medicion-card" data-id="${Utils.escapeHtml(String(med.id))}">
                    <div class="medicion-header">
                        <span class="medicion-tipo" style="background: ${Utils.getMedicionColor(med.medicion_nombre)}">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                ${Utils.getMedicionIcon(med.medicion_nombre)}
                            </svg>
                            ${Utils.escapeHtml(med.medicion_nombre)}
                        </span>
                        <span class="medicion-fecha">${Utils.formatDate(med.fechayhora)}</span>
                    </div>
                    <div class="medicion-valores">
                        ${requiereDosValores ? `
                            <div class="medicion-valor">
                                <span class="valor">${Utils.escapeHtml(String(med.valor ?? ''))}</span>
                                <span class="etiqueta">Sistólica (${tipo?.unidad || ''})</span>
                            </div>
                            <div class="medicion-valor">
                                <span class="valor">${Utils.escapeHtml(String(med.valor2 ?? ''))}</span>
                                <span class="etiqueta">Diastólica (${tipo?.unidad || ''})</span>
                            </div>
                        ` : `
                            <div class="medicion-valor">
                                <span class="valor">${Utils.formatNumber(med.valor, 1)}</span>
                                <span class="etiqueta">${tipo?.unidad || ''}</span>
                            </div>
                        `}
                    </div>
                    ${med.medicion_observacion ? `
                        <p class="medicion-observacion">${Utils.escapeHtml(med.medicion_observacion)}</p>
                    ` : ''}
                    <div class="medicion-actions">
                        <button class="btn-icon-sm edit" data-edit-id="${Utils.escapeHtml(String(med.id))}" title="Editar" aria-label="Editar medición">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M12 20h9"/>
                                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
                            </svg>
                        </button>
                        <button class="btn-icon-sm delete" aria-label="Eliminar medición" data-delete-id="${Utils.escapeHtml(String(med.id))}" title="Eliminar">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
        
        document.dispatchEvent(new CustomEvent('saludtrack:mediciones', { detail: { mediciones: state.mediciones, tipos: state.tiposMedicion } }));
        
        // Actualizar gráfico si está visible
        if (state.currentView === 'grafico') {
            updateChart();
        }
    }

    /**
     * Abre el modal para editar una medición
     */
    let editingId = null;
    function openEditMedicion(id) {
        const med = state.mediciones.find(m => String(m.id) === String(id));
        if (!med) return;
        const tipo = state.tiposMedicion.find(t => t.id === med.medicion_id);
        editingId = med.id;
        
        const unidad = Utils.escapeHtml(tipo?.unidad || '');
        const val = (v) => Utils.escapeHtml(String(v ?? ''));
        const dos = !!(tipo?.requiere_dos_valores) || (med.valor2 !== null && med.valor2 !== undefined);
        document.getElementById('modal-medicion-title').textContent = 'Editar ' + (med.medicion_nombre || 'medición');
        document.getElementById('edit-valores').innerHTML = dos ? `
            <div class="form-group">
                <label class="form-label" for="edit-valor">Valor Sistólico *</label>
                <div class="valor-input-group">
                    <input type="number" id="edit-valor" class="form-input" required min="60" max="250" step="any" value="${val(med.valor)}">
                    <span class="valor-unidad">${unidad}</span>
                </div>
            </div>
            <div class="form-group">
                <label class="form-label" for="edit-valor2">Valor Diastólico *</label>
                <div class="valor-input-group">
                    <input type="number" id="edit-valor2" class="form-input" required min="40" max="150" step="any" value="${val(med.valor2)}">
                    <span class="valor-unidad">${unidad}</span>
                </div>
            </div>` : `
            <div class="form-group">
                <label class="form-label" for="edit-valor">Valor *</label>
                <div class="valor-input-group">
                    <input type="number" id="edit-valor" class="form-input" required step="0.1" value="${val(med.valor)}">
                    <span class="valor-unidad">${unidad}</span>
                </div>
            </div>`;
        document.getElementById('edit-fecha-hora').value = Utils.formatDateTimeLocal(med.fechayhora);
        document.getElementById('edit-observacion').value = med.medicion_observacion || '';
        document.getElementById('modal-medicion').classList.remove('hidden');
    }

    /**
     * Guarda los cambios de la medición editada
     */
    let savingEdit = false;
    async function handleGuardarEdicion() {
        if (savingEdit || editingId === null) return;
        const med = state.mediciones.find(m => String(m.id) === String(editingId));
        if (!med) return;
        const tipo = state.tiposMedicion.find(t => t.id === med.medicion_id);
        const dos = !!(tipo?.requiere_dos_valores) || (med.valor2 !== null && med.valor2 !== undefined);
        
        const v1 = dos ? Utils.validateNumber(document.getElementById('edit-valor').value, 60, 250)
                       : Utils.validateNumber(document.getElementById('edit-valor').value);
        if (!v1.valid) { Utils.showToast(v1.error, 'error'); return; }
        let v2 = null;
        if (dos) {
            const r = Utils.validateNumber(document.getElementById('edit-valor2').value, 40, 150);
            if (!r.valid) { Utils.showToast(r.error, 'error'); return; }
            v2 = r.value;
        }
        const fechaVal = document.getElementById('edit-fecha-hora').value;
        const fecha = new Date(fechaVal);
        if (!fechaVal || isNaN(fecha.getTime())) { Utils.showToast('Fecha y hora inválidas', 'error'); return; }
        
        savingEdit = true;
        const btn = document.getElementById('btn-guardar-edit');
        if (btn) btn.disabled = true;
        try {
            const result = await Firestore.updateMedicion(editingId, {
                valor: v1.value,
                valor2: v2,
                fechayhora: fecha.toISOString(),
                medicion_observacion: document.getElementById('edit-observacion').value.trim()
            });
            if (result.success) {
                closeModal('modal-medicion');
                editingId = null;
                await handleFilter();
            }
        } finally {
            savingEdit = false;
            if (btn) btn.disabled = false;
        }
    }

    /**
     * Elimina una medición
     */
    async function deleteMedicion(id) {
        if (!(await Utils.confirmDialog('¿Estás seguro de eliminar esta medición?', { title: 'Eliminar medición', okText: 'Eliminar', danger: true }))) return;
        
        const result = await Firestore.deleteMedicion(id);
        
        if (result.success) {
            await handleFilter();
        }
    }

    /**
     * Maneja los filtros
     */
    async function handleFilter() {
        const filters = {};
        
        if (elements.filtroTipo?.value) {
            filters.tipoId = elements.filtroTipo.value;
        }
        
        const { inicio, fin } = ventanaDeRango();
        filters.fechaInicio = Utils.formatDateInput(inicio);
        filters.fechaFin = Utils.formatDateInput(fin);
        actualizarControlesRango();

        await loadMediciones(filters);
    }

    /**
     * Cambia la vista (lista/gráfico)
     */
    function switchView(view) {
        state.currentView = view;
        
        elements.viewBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === view);
        });
        
        elements.listaView?.classList.toggle('hidden', view !== 'lista');
        elements.graficoView?.classList.toggle('hidden', view !== 'grafico');
        
        if (view === 'grafico') {
            updateChart();
        }
    }

    /**
     * Oculta el globo del gráfico unos segundos después de levantar el dedo,
     * si no, en el celular queda tapando los datos hasta que se toca otra cosa
     */
    let temporizadorGlobo = null;
    function configurarGloboMovil() {
        const canvas = elements.medicionesChart;
        if (!canvas) return;
        
        canvas.addEventListener('touchstart', () => {
            clearTimeout(temporizadorGlobo);
            temporizadorGlobo = null;
        }, { passive: true });
        
        canvas.addEventListener('touchend', () => {
            clearTimeout(temporizadorGlobo);
            temporizadorGlobo = setTimeout(() => {
                temporizadorGlobo = null;
                if (!state.chart) return;
                state.chart.tooltip.setActiveElements([], { x: 0, y: 0 });
                state.chart.update('none');
            }, 2500);
        });
    }

    /**
     * Actualiza el gráfico
     */
    function updateChart() {
        const tipoId = elements.filtroTipo?.value;
        const tipo = state.tiposMedicion.find(t => t.id === tipoId);
        const medicionesFiltradas = tipoId ? state.mediciones.filter(m => m.medicion_id === tipoId) : [];
        
        if (!tipo || medicionesFiltradas.length === 0) {
            if (elements.chartEmptyText) {
                elements.chartEmptyText.textContent = tipo
                    ? `No hay mediciones de ${tipo.nombre} en el rango ${descripcionRango()}. Probá con otro rango o volvé con la flecha de la izquierda.`
                    : 'No hay mediciones en el rango elegido';
            }
            elements.chartEmpty?.classList.remove('hidden');
            elements.chartContainer?.classList.add('hidden');
            if (state.chart) { state.chart.destroy(); state.chart = null; }
            return;
        }
        
        elements.chartEmpty?.classList.add('hidden');
        elements.chartContainer?.classList.remove('hidden');
        
        // Cada punto se ubica en el eje X segun su fecha y hora reales: la distancia
        // entre dos mediciones es proporcional al tiempo transcurrido entre ellas.
        const ordenadas = [...medicionesFiltradas].sort((a, b) => new Date(a.fechayhora) - new Date(b.fechayhora));
        const aPunto = (m, valor) => ({ x: new Date(m.fechayhora).getTime(), y: valor });
        const datos = ordenadas.map(m => aPunto(m, m.valor));
        const datos2 = ordenadas.map(m => aPunto(m, m.valor2));
        
        // Destruir gráfico anterior
        if (state.chart) {
            state.chart.destroy();
            state.chart = null;
        }
        
        const color = Utils.getMedicionColor(tipo.nombre);
        const datasets = [{
            label: tipo.requiere_dos_valores ? 'Sistólica' : tipo.nombre,
            data: datos,
            borderColor: color,
            backgroundColor: color + '20',
            tension: 0.3,
            fill: true
        }];
        
        if (tipo.requiere_dos_valores) {
            datasets.push({
                label: 'Diastólica',
                data: datos2,
                borderColor: '#10b981',
                backgroundColor: '#10b98120',
                tension: 0.3,
                fill: true
            });
        }
        
        // Al pasar el dedo (o el mouse) por el gráfico se marca la medición más cercana
        // en horizontal y el globo la sigue, sin necesidad de tocar el punto justo
        const opcionesBase = {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        };
        
        // Una línea del globo por cada valor de la medición (con su unidad)
        const etiquetaValor = (item) => {
            const unidad = tipo.unidad ? ' ' + tipo.unidad : '';
            const numero = tipo.requiere_dos_valores ? String(item.parsed.y) : Utils.formatNumber(item.parsed.y, 1);
            return item.dataset.label + ': ' + numero + unidad;
        };
        
        const tooltipTiempo = {
            callbacks: {
                title: (items) => items.length ? Utils.formatDate(new Date(items[0].parsed.x)) : '',
                label: etiquetaValor
            }
        };
        
        const tooltipCategoria = {
            callbacks: {
                label: etiquetaValor
            }
        };
        
        // Línea vertical punteada que marca la medición señalada con el dedo o el mouse
        const guiaVertical = {
            id: 'guiaVertical',
            afterDatasetsDraw(chart) {
                const tooltip = chart.tooltip;
                if (!tooltip || tooltip.opacity === 0 || tooltip.getActiveElements().length === 0) return;
                const x = tooltip.caretX;
                const { top, bottom } = chart.chartArea;
                const ctx = chart.ctx;
                const oscuro = document.documentElement.dataset.theme === 'dark';
                ctx.save();
                ctx.beginPath();
                ctx.setLineDash([4, 4]);
                ctx.lineWidth = 1;
                ctx.strokeStyle = oscuro ? 'rgba(165, 174, 199, 0.55)' : 'rgba(85, 97, 122, 0.35)';
                ctx.moveTo(x, top);
                ctx.lineTo(x, bottom);
                ctx.stroke();
                ctx.restore();
            }
        };
        
        // El eje cubre el rango elegido completo (1 semana, 1 mes o 6 meses),
        // aunque falten días sin mediciones: así se ve el hueco en vez de estirar
        // la línea de la primera a la última medición
        const { inicio: inicioDelEje, fin: finDelRango } = ventanaDeRango();
        const finDelEje = new Date(finDelRango.getTime());
        finDelEje.setHours(23, 59, 59, 999);
        const diasDelEje = (finDelEje.getTime() - inicioDelEje.getTime()) / (24 * 60 * 60 * 1000);
        // Paso del eje según el rango: un día, una semana o un mes por marca
        const unidadDelEje = diasDelEje <= 10 ? 'day' : diasDelEje <= 45 ? 'week' : 'month';
        
        // Eje temporal: las fechas de las mediciones marcan la posición en el eje
        const ejeTiempo = {
            type: 'time',
            time: {
                tooltipFormat: 'dd/MM/yyyy HH:mm',
                minUnit: 'minute',
                unit: unidadDelEje,
                stepSize: 1
            },
            min: inicioDelEje.getTime(),
            max: finDelEje.getTime(),
            ticks: {
                font: { size: 10 },
                maxRotation: 45,
                autoSkip: true,
                maxTicksLimit: 8,
                callback: function (valor) {
                    const d = new Date(valor);
                    const partes = Utils.formatDateShortParts(d);
                    // En un eje de varios días alcanza con la fecha; en uno de horas,
                    // fecha y hora (salvo en el corte de día)
                    const soloFecha = diasDelEje >= 2 || (d.getHours() === 0 && d.getMinutes() === 0);
                    return soloFecha ? partes[0] : partes;
                }
            }
        };
        
        try {
            state.chart = new Chart(elements.medicionesChart, {
                type: 'line',
                data: { datasets },
                plugins: [guiaVertical],
                options: {
                    ...opcionesBase,
                    plugins: {
                        ...opcionesBase.plugins,
                        tooltip: tooltipTiempo
                    },
                    scales: {
                        x: ejeTiempo,
                        y: { beginAtZero: false }
                    }
                }
            });
        } catch (error) {
            // Sin el adaptador de fechas el eje temporal no se puede dibujar: el gráfico
            // se muestra igual, con las mediciones una al lado de la otra (como antes)
            console.warn('Eje temporal no disponible, se usa un eje por medición:', error);
            // El gráfico fallido deja la canvas tomada: hay que soltarla antes de reintentar
            const fallido = (window.Chart && Chart.getChart) ? Chart.getChart(elements.medicionesChart) : null;
            if (fallido) fallido.destroy();
            if (state.chart) {
                state.chart.destroy();
                state.chart = null;
            }
            const labels = ordenadas.map(m => Utils.formatDateShortParts(m.fechayhora));
            state.chart = new Chart(elements.medicionesChart, {
                type: 'line',
                data: {
                    labels,
                    datasets: datasets.map(ds => ({ ...ds, data: ds.data.map(p => p.y) }))
                },
                plugins: [guiaVertical],
                options: {
                    ...opcionesBase,
                    plugins: {
                        ...opcionesBase.plugins,
                        tooltip: tooltipCategoria
                    },
                    scales: {
                        x: {
                            ticks: {
                                font: { size: 10 },
                                maxRotation: 45
                            }
                        },
                        y: { beginAtZero: false }
                    }
                }
            });
        }
    }

    // ================================
    // ADMIN FUNCTIONS
    // ================================

    /**
     * Carga los tipos de medición para administración
     */
    async function loadTiposAdmin() {
        if (!elements.tiposList) return;
        
        elements.tiposList.innerHTML = state.tiposMedicion.map(tipo => `
            <div class="tipo-card" data-id="${tipo.id}">
                <div class="tipo-info">
                    <h4>
                        ${Utils.escapeHtml(tipo.nombre)}
                        ${tipo.requiere_dos_valores ? '<span class="tipo-badge">2 valores</span>' : ''}
                    </h4>
                    <p>${Utils.escapeHtml(tipo.descripcion || 'Sin descripción')} - Unidad: ${Utils.escapeHtml(tipo.unidad)}</p>
                </div>
                <div class="tipo-actions">
                    <button class="btn-icon-sm" onclick="Dashboard.editTipo('${tipo.id}')" title="Editar">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                    </button>
                    <button class="btn-icon-sm delete" onclick="Dashboard.confirmDeleteTipo('${tipo.id}', '${Utils.escapeHtml(tipo.nombre)}')" title="Eliminar">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                    </button>
                </div>
            </div>
        `).join('');
    }

    /**
     * Abre el modal de tipo de medición
     */
    function openTipoModal(tipo = null) {
        elements.modalTipoTitle.textContent = tipo ? 'Editar Tipo de Medición' : 'Nuevo Tipo de Medición';
        
        // Limpiar formulario
        elements.tipoForm.reset();
        elements.tipoId.value = tipo?.id || '';
        
        if (tipo) {
            elements.tipoNombre.value = tipo.nombre || '';
            elements.tipoDescripcion.value = tipo.descripcion || '';
            elements.tipoUnidad.value = tipo.unidad || '';
            elements.tipoDosValores.checked = tipo.requiere_dos_valores || false;
            elements.tipoOrden.value = tipo.orden || 1;
        }
        
        elements.modalTipo.classList.remove('hidden');
    }

    /**
     * Cierra un modal
     */
    function closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('hidden');
    }

    /**
     * Edita un tipo de medición
     */
    function editTipo(id) {
        const tipo = state.tiposMedicion.find(t => t.id === id);
        if (tipo) {
            openTipoModal(tipo);
        }
    }

    /**
     * Guarda un tipo de medición
     */
    async function handleGuardarTipo() {
        const data = {
            nombre: elements.tipoNombre.value.trim(),
            descripcion: elements.tipoDescripcion.value.trim(),
            unidad: elements.tipoUnidad.value.trim(),
            requiere_dos_valores: elements.tipoDosValores.checked,
            orden: parseInt(elements.tipoOrden.value) || 1
        };
        
        if (!data.nombre || !data.unidad) {
            Utils.showToast('Nombre y unidad son obligatorios', 'error');
            return;
        }
        
        let result;
        const id = elements.tipoId.value;
        
        if (id) {
            result = await Firestore.updateTipoMedicion(id, data);
        } else {
            result = await Firestore.createTipoMedicion(data);
        }
        
        if (result.success) {
            closeModal('modal-tipo');
            await loadTiposMedicion();
            await loadTiposAdmin();
        }
    }

    /**
     * Confirma eliminación de tipo
     */
    function confirmDeleteTipo(id, nombre) {
        elements.confirmMessage.textContent = `¿Estás seguro de eliminar el tipo "${nombre}"?`;
        elements.btnConfirmarEliminar.onclick = async () => {
            const result = await Firestore.deleteTipoMedicion(id);
            if (result.success) {
                closeModal('modal-confirm');
                await loadTiposMedicion();
                await loadTiposAdmin();
            }
        };
        elements.modalConfirm.classList.remove('hidden');
    }

    // Exponer funciones globalmente
    window.Dashboard = {
        deleteMedicion,
        editTipo,
        confirmDeleteTipo
    };

    // Inicializar cuando el DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
