/**
 * Carga rápida: presión (sistólica, diastólica, pulso) y glucosa en pocos toques.
 * Usa las mismas funciones de guardado que el formulario normal (Firestore.saveMedicion).
 * El pulso se guarda como campo nuevo "pulso" en la medición; las anteriores no cambian.
 */
(function () {
    'use strict';

    const css = `
.quick-card{background:var(--bg-primary);border:1px solid var(--surface-border);border-radius:var(--border-radius-lg,18px);padding:16px;margin:0 0 20px;box-shadow:var(--shadow)}
.quick-title{margin:0 0 12px;font-size:1.05rem;font-weight:700;color:var(--text-primary)}
.quick-btns{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.quick-btn{min-height:64px;border:2px solid var(--primary-color);background:var(--primary-soft);color:var(--primary-color);border-radius:var(--border-radius,14px);font-size:1.15rem;font-weight:700;cursor:pointer;font-family:inherit}
.quick-btn.active{background:var(--primary-color);color:#fff}
.quick-panel{margin-top:14px}
.quick-last{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:.9rem;color:var(--text-secondary);margin-bottom:12px}
.quick-last button{border:1px solid var(--surface-border);background:var(--bg-secondary);color:var(--text-primary);border-radius:999px;padding:8px 14px;font-weight:600;cursor:pointer;font-family:inherit;min-height:40px}
.quick-fields{display:grid;gap:10px}
.quick-fields.three{grid-template-columns:repeat(3,1fr)}
.quick-fields label{display:block;font-size:.78rem;font-weight:600;color:var(--text-secondary);margin-bottom:4px}
.quick-fields input{width:100%;box-sizing:border-box;min-height:60px;font-size:1.7rem;font-weight:700;text-align:center;border:2px solid var(--surface-border);background:var(--bg-secondary);color:var(--text-primary);border-radius:var(--border-radius,14px);font-family:inherit}
.quick-fields input:focus{outline:none;border-color:var(--primary-color)}
.quick-when{display:flex;align-items:center;gap:10px;margin:12px 0;font-size:.9rem;color:var(--text-secondary);flex-wrap:wrap}
.quick-when button{border:none;background:none;color:var(--primary-color);font-weight:600;cursor:pointer;padding:8px 0;font-family:inherit}
.quick-when input{border:1px solid var(--surface-border);background:var(--bg-secondary);color:var(--text-primary);border-radius:8px;padding:8px;font-family:inherit}
.quick-save{width:100%;min-height:56px;font-size:1.1rem;border:none;border-radius:var(--border-radius,14px);background:var(--primary-color);color:#fff;font-weight:700;cursor:pointer;font-family:inherit}
.quick-save:disabled{opacity:.5}
.quick-result{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px;padding:12px 14px;border-radius:var(--border-radius,14px);background:var(--bg-secondary);border-left:5px solid #94a3b8;font-weight:600;color:var(--text-primary)}
.quick-result.estado-card-ok{border-left-color:#10b981}.quick-result.estado-card-warn{border-left-color:#f59e0b}.quick-result.estado-card-alert{border-left-color:#ef4444}
.quick-result button{border:1px solid var(--surface-border);background:var(--bg-primary);color:var(--text-primary);border-radius:999px;padding:8px 16px;font-weight:700;cursor:pointer;min-height:40px;font-family:inherit}
.quick-err{color:#b91c1c;font-size:.88rem;margin-top:8px;min-height:1em}
.pulso-badge{display:inline-flex;margin:6px 0 0 8px;padding:4px 10px;border-radius:999px;font-size:.78rem;font-weight:600;background:var(--bg-tertiary);color:var(--text-secondary)}
`;

    const TIPOS = {
        presion: { label: 'Presión', match: 'presi' },
        glucosa: { label: 'Glucosa', match: 'gluc' }
    };
    let tipos = [], active = null, undoTimer = null, lastSaved = null, host;

    const $ = (s, r) => (r || host).querySelector(s);
    const tipoDe = k => tipos.find(t => (t.nombre || '').toLowerCase().includes(TIPOS[k].match));
    const fmt = d => new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const num = v => { const n = Number(String(v).replace(',', '.')); return isFinite(n) && String(v).trim() !== '' ? n : null; };

    function build() {
        const form = document.getElementById('medicion-form');
        if (!form || document.getElementById('quick-card')) return;
        const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
        host = document.createElement('div');
        host.id = 'quick-card'; host.className = 'quick-card';
        host.innerHTML = '<h3 class="quick-title">Carga rápida</h3>' +
            '<div class="quick-btns"><button type="button" class="quick-btn" data-k="presion">Presión</button>' +
            '<button type="button" class="quick-btn" data-k="glucosa">Glucosa</button></div>' +
            '<div class="quick-panel" id="quick-panel" hidden></div>';
        form.parentNode.insertBefore(host, form);
        host.querySelectorAll('.quick-btn').forEach(b => b.addEventListener('click', () => abrir(b.dataset.k)));
    }

    async function ultima(k) {
        const t = tipoDe(k);
        if (!t || !window.Firestore) return null;
        const r = await Firestore.getMediciones({ tipoId: t.id });
        return r.success && r.data.length ? r.data[0] : null;
    }

    async function abrir(k) {
        active = k;
        clearUndo();
        host.querySelectorAll('.quick-btn').forEach(b => b.classList.toggle('active', b.dataset.k === k));
        const p = $('#quick-panel'); p.hidden = false;
        const dos = k === 'presion';
        p.innerHTML = '<div class="quick-last" id="q-last"></div>' +
            '<div class="quick-fields ' + (dos ? 'three' : '') + '">' +
            (dos ? '<div><label for="q-sys">Sistólica</label><input id="q-sys" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="120" autocomplete="off"></div>' +
                   '<div><label for="q-dia">Diastólica</label><input id="q-dia" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="80" autocomplete="off"></div>' +
                   '<div><label for="q-pul">Pulso</label><input id="q-pul" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="70" autocomplete="off"></div>'
                 : '<div><label for="q-val">Glucosa (mg/dL)</label><input id="q-val" inputmode="decimal" maxlength="5" placeholder="95" autocomplete="off"></div>') +
            '</div>' +
            '<div class="quick-when"><span>Hora: <b id="q-when-txt">ahora</b></span><button type="button" id="q-when-btn">Cambiar</button>' +
            '<input type="datetime-local" id="q-when" hidden></div>' +
            '<button type="button" class="quick-save" id="q-save">Guardar</button><div class="quick-err" id="q-err"></div>' +
            '<div id="q-result"></div>';
        wire(dos);
        $(dos ? '#q-sys' : '#q-val').focus();
        const u = await ultima(k);
        const box = $('#q-last');
        if (!box) return;
        if (u) {
            const txt = dos ? u.valor + '/' + u.valor2 + (u.pulso ? ' · pulso ' + u.pulso : '') : u.valor + ' mg/dL';
            box.innerHTML = '<span>Última: <b>' + txt + '</b> (' + fmt(u.fechayhora) + ')</span><button type="button" id="q-repeat">Repetir</button>';
            $('#q-repeat').addEventListener('click', () => {
                if (dos) { $('#q-sys').value = u.valor; $('#q-dia').value = u.valor2; $('#q-pul').value = u.pulso || ''; $('#q-pul').focus(); }
                else { $('#q-val').value = u.valor; $('#q-val').focus(); }
            });
        } else box.textContent = 'Todavía no hay mediciones de este tipo.';
    }

    function wire(dos) {
        const when = $('#q-when');
        $('#q-when-btn').addEventListener('click', () => {
            when.hidden = !when.hidden;
            if (!when.hidden) { when.value = Utils.formatDateTimeLocal(); $('#q-when-txt').textContent = 'elegida'; }
            else $('#q-when-txt').textContent = 'ahora';
        });
        if (dos) {
            const [s, d, p] = ['#q-sys', '#q-dia', '#q-pul'].map(x => $(x));
            // Salta al próximo campo cuando el número ya no puede crecer (ej. 145, o 95 en diastólica).
            const auto = (el, next, min2) => el.addEventListener('input', () => {
                el.value = el.value.replace(/\D/g, '').slice(0, 3);
                const n = Number(el.value);
                if (el.value.length === 3 || (el.value.length === 2 && n >= min2)) next.focus();
            });
            auto(s, d, 30); auto(d, p, 20);
            p.addEventListener('input', () => { p.value = p.value.replace(/\D/g, '').slice(0, 3); });
            [s, d, p].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }));
        } else {
            $('#q-val').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } });
        }
        $('#q-save').addEventListener('click', guardar);
    }

    async function guardar() {
        const k = active, t = tipoDe(k), err = $('#q-err');
        err.textContent = '';
        if (!t) { err.textContent = 'No encontré el tipo "' + TIPOS[k].label + '". Usá el formulario de abajo.'; return; }
        let valor, valor2 = null, pulso = null;
        if (k === 'presion') {
            valor = num($('#q-sys').value); valor2 = num($('#q-dia').value); pulso = num($('#q-pul').value);
            if (valor === null || valor < 60 || valor > 250) { err.textContent = 'Revisá la sistólica (60 a 250).'; return; }
            if (valor2 === null || valor2 < 40 || valor2 > 150) { err.textContent = 'Revisá la diastólica (40 a 150).'; return; }
            if (valor2 >= valor) { err.textContent = 'La diastólica tiene que ser menor que la sistólica.'; return; }
            if (pulso !== null && (pulso < 30 || pulso > 220)) { err.textContent = 'Revisá el pulso (30 a 220), o dejalo vacío.'; return; }
        } else {
            valor = num($('#q-val').value);
            if (valor === null || valor < 20 || valor > 600) { err.textContent = 'Revisá el valor de glucosa.'; return; }
        }
        const w = $('#q-when');
        const fecha = !w.hidden && w.value ? new Date(w.value) : new Date();
        const med = {
            tipo_medicion_id: t.id, medicion_nombre: t.nombre, medicion_id: t.id,
            fechayhora: fecha.toISOString(), valor, valor2, medicion_observacion: ''
        };
        if (pulso !== null) med.pulso = pulso;
        const btn = $('#q-save'); btn.disabled = true;
        let r;
        try { r = await Firestore.saveMedicion(med); }
        catch (e) { console.error(e); r = { success: false, message: 'Error inesperado.' }; }
        finally { btn.disabled = false; }
        if (!r.success) { err.textContent = (r.message || 'No se pudo guardar.') + ' Probá de nuevo.'; return; }
        mostrarResultado(med, t, r);
        document.getElementById('btn-filtrar')?.click();
    }

    function mostrarResultado(med, tipo, r) {
        const e = window.SaludExtras?.evaluar(med, tipo);
        const txt = tipo.requiere_dos_valores ? med.valor + '/' + med.valor2 + (med.pulso ? ' · pulso ' + med.pulso : '') : med.valor + ' mg/dL';
        const box = $('#q-result');
        const cola = !!r.queued;
        box.innerHTML = '<div class="quick-result ' + (e ? 'estado-card-' + e.nivel : '') + '"><span>' + (cola ? 'EN COLA (sin conexión, se sube sola): ' : 'Guardado: ') + txt +
            (e ? ' · ' + e.texto : '') + '</span>' + (r.id && !r.queued ? '<button type="button" id="q-undo">Deshacer</button>' : '') + '</div>';
        ['#q-sys', '#q-dia', '#q-pul', '#q-val'].forEach(x => { const el = $(x); if (el) el.value = ''; });
        lastSaved = (!r.queued && r.id) || null;
        clearUndo(true);
        if (r.id && !r.queued) {
            $('#q-undo').addEventListener('click', async () => {
                const del = await Firestore.deleteMedicion(r.id);
                box.innerHTML = del.success ? '<div class="quick-result"><span>Deshecho</span></div>' : '<div class="quick-err">No se pudo deshacer.</div>';
                document.getElementById('btn-filtrar')?.click();
            });
            undoTimer = setTimeout(() => { const b = $('#q-undo'); if (b) b.remove(); }, 8000);
        }
    }

    function clearUndo(keep) { clearTimeout(undoTimer); undoTimer = null; if (!keep) { const r = $('#q-result'); if (r) r.innerHTML = ''; } }

    async function init() {
        build();
        // Los tipos se cargan cuando ya hay sesión; se reintenta hasta que existan.
        for (let i = 0; i < 40 && !tipos.length; i++) {
            if (window.Firestore && Auth.getCurrentUserId && Auth.getCurrentUserId()) {
                const r = await Firestore.getTiposMedicion();
                if (r.success && r.data.length) tipos = r.data;
            }
            if (!tipos.length) await new Promise(s => setTimeout(s, 500));
        }
        if (!tipos.length) return;
        Object.keys(TIPOS).forEach(k => { if (!tipoDe(k)) host.querySelector('[data-k="' + k + '"]').hidden = true; });
        const q = new URLSearchParams(location.search).get('rapido');
        if (TIPOS[q] && tipoDe(q)) { document.querySelector('[data-tab="registro"]')?.click(); abrir(q); }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
