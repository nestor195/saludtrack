/**
 * Extras: rangos de referencia (colores) y exportación Excel / PDF.
 * No modifica datos ni Firebase: solo lee lo que dashboard.js ya cargó.
 * Los rangos son orientativos y no reemplazan la opinión del médico.
 */
(function () {
    'use strict';

    let current = { mediciones: [], tipos: [] };

    const LABEL = {
        ok: 'Normal', warn: 'Atención', alert: 'Fuera de rango'
    };

    // Devuelve { nivel: 'ok'|'warn'|'alert', texto } o null si no hay referencia.
    function evaluar(med, tipo) {
        const nombre = (med.medicion_nombre || tipo?.nombre || '').toLowerCase();
        const unidad = (tipo?.unidad || '').toLowerCase();
        const v = Number(med.valor);
        if (!isFinite(v)) return null;

        if (nombre.includes('presi')) {
            const d = Number(med.valor2);
            if (!isFinite(d)) return null;
            if (v >= 140 || d >= 90) return { nivel: 'alert', texto: 'Alta' };
            if (v < 90 || d < 60) return { nivel: 'alert', texto: 'Baja' };
            if (v >= 120 || d >= 80) return { nivel: 'warn', texto: 'Elevada' };
            return { nivel: 'ok', texto: 'Normal' };
        }
        if (nombre.includes('gluc')) {
            if (unidad && !unidad.includes('mg')) return null;
            if (v < 70) return { nivel: 'alert', texto: 'Baja' };
            if (v >= 126) return { nivel: 'alert', texto: 'Alta' };
            if (v >= 100) return { nivel: 'warn', texto: 'Elevada' };
            return { nivel: 'ok', texto: 'Normal' };
        }
        return null;
    }

    function pintar() {
        const list = document.getElementById('mediciones-list');
        if (!list) return;
        let hayRango = false;
        current.mediciones.forEach(med => {
            const card = list.querySelector('.medicion-card[data-id="' + CSS.escape(med.id) + '"]');
            if (!card) return;
            const tipo = current.tipos.find(t => t.id === med.medicion_id);
            const e = evaluar(med, tipo);
            if (!e) return;
            hayRango = true;
            if (med.pulso) {
                const pb = document.createElement('span');
                pb.className = 'pulso-badge';
                pb.textContent = 'Pulso ' + med.pulso;
                (card.querySelector('.medicion-valores') || card).insertAdjacentElement('afterend', pb);
            }
            card.classList.add('estado-card-' + e.nivel);
            const b = document.createElement('span');
            b.className = 'estado-badge estado-' + e.nivel;
            b.textContent = e.texto;
            const valores = card.querySelector('.medicion-valores');
            if (valores) valores.insertAdjacentElement('afterend', b);
        });
        let note = document.getElementById('ranges-note');
        if (hayRango && !note) {
            note = document.createElement('p');
            note.id = 'ranges-note';
            note.className = 'ranges-note';
            note.textContent = 'Colores orientativos: presión (normal menor a 120/80, alta desde 140/90) y glucosa en ayunas (70 a 99 mg/dL normal). No reemplazan la opinión de tu médico.';
            list.parentNode.insertBefore(note, list);
        } else if (!hayRango && note) {
            note.remove();
        }
    }

    function filas() {
        return current.mediciones.map(med => {
            const tipo = current.tipos.find(t => t.id === med.medicion_id);
            const e = evaluar(med, tipo);
            const dos = !!tipo?.requiere_dos_valores;
            return {
                fecha: new Date(med.fechayhora).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
                tipo: med.medicion_nombre || tipo?.nombre || '',
                valor: dos ? med.valor + '/' + med.valor2 : String(med.valor),
                unidad: tipo?.unidad || '',
                pulso: med.pulso ? String(med.pulso) : '',
                estado: e ? e.texto : '',
                obs: med.medicion_observacion || ''
            };
        });
    }

    let excelJsPromise = null;
    function cargarExcelJs() {
        if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
        if (!excelJsPromise) {
            excelJsPromise = new Promise((resolve, reject) => {
                const sc = document.createElement('script');
                sc.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
                sc.onload = () => resolve(window.ExcelJS);
                sc.onerror = () => { excelJsPromise = null; reject(new Error('No se pudo cargar exceljs')); };
                document.head.appendChild(sc);
            });
        }
        return excelJsPromise;
    }

    // Excel guarda la hora sin zona: se pasa la hora local como si fuera UTC para que no se corra.
    function horaLocal(d) {
        return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
    }

    async function exportExcel() {
        const items = current.mediciones.map(med => {
            const tipo = current.tipos.find(t => t.id === med.medicion_id);
            return { med, tipo, e: evaluar(med, tipo) };
        });
        if (!items.length) return Utils.showAlert('No hay mediciones para exportar.');
        let ExcelJS;
        try { ExcelJS = await cargarExcelJs(); }
        catch (err) { return Utils.showAlert('No se pudo preparar el Excel. Revisá tu conexión e intentá de nuevo.'); }

        const wb = new ExcelJS.Workbook();
        wb.creator = 'SaludTrack';
        wb.created = new Date();
        const ws = wb.addWorksheet('Mediciones', { views: [{ state: 'frozen', ySplit: 1 }] });
        ws.columns = [
            { header: 'Fecha', key: 'fecha', width: 18, style: { numFmt: 'dd/mm/yyyy hh:mm' } },
            { header: 'Tipo', key: 'tipo', width: 20 },
            { header: 'Valor', key: 'valor', width: 12 },
            { header: 'Unidad', key: 'unidad', width: 10 },
            { header: 'Pulso (lpm)', key: 'pulso', width: 12 },
            { header: 'Estado', key: 'estado', width: 16 },
            { header: 'Observación', key: 'obs', width: 40 }
        ];
        const head = ws.getRow(1);
        head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
        head.alignment = { vertical: 'middle' };
        const FILL = { ok: 'FFD1FAE5', warn: 'FFFEF3C7', alert: 'FFFEE2E2' };
        const FONT = { ok: 'FF047857', warn: 'FFB45309', alert: 'FFB91C1C' };

        items.forEach(({ med, tipo, e }) => {
            const dos = !!tipo?.requiere_dos_valores;
            const num = Number(med.valor);
            const row = ws.addRow({
                fecha: horaLocal(new Date(med.fechayhora)),
                tipo: med.medicion_nombre || tipo?.nombre || '',
                // Un solo valor: número real (se puede graficar). Presión: texto "120/80".
                valor: dos ? med.valor + '/' + med.valor2 : (isFinite(num) ? num : String(med.valor ?? '')),
                unidad: tipo?.unidad || '',
                pulso: med.pulso ? Number(med.pulso) : null,
                estado: e ? e.texto : '',
                obs: med.medicion_observacion || ''
            });
            row.getCell('pulso').alignment = { horizontal: 'right' };
            row.getCell('valor').alignment = { horizontal: 'right' };
            row.getCell('obs').alignment = { wrapText: true, vertical: 'top' };
            if (e) {
                const c = row.getCell('estado');
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[e.nivel] } };
                c.font = { bold: true, color: { argb: FONT[e.nivel] } };
            }
        });
        ws.autoFilter = { from: 'A1', to: 'G' + (items.length + 1) };

        const buf = await wb.xlsx.writeBuffer();
        const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'saludtrack-' + new Date().toISOString().slice(0, 10) + '.xlsx';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function exportPdf() {
        const rows = filas();
        if (!rows.length) return Utils.showAlert('No hay mediciones para exportar.');
        const color = { Normal: '#047857', Elevada: '#b45309', Alta: '#b91c1c', Baja: '#b91c1c' };
        const body = rows.map(r => '<tr><td>' + esc(r.fecha) + '</td><td>' + esc(r.tipo) + '</td><td><b>' + esc(r.valor) +
            '</b> ' + esc(r.unidad) + '</td><td>' + esc(r.pulso) + '</td><td style="color:' + (color[r.estado] || '#333') + ';font-weight:600">' +
            esc(r.estado) + '</td><td>' + esc(r.obs) + '</td></tr>').join('');
        const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>SaludTrack - Mediciones</title><style>' +
            'body{font-family:Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px;margin:0 0 4px}p{color:#555;font-size:12px;margin:0 0 14px}' +
            'table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}th{background:#eef0f7}' +
            'tr{page-break-inside:avoid}</style></head><body><h1>SaludTrack - Mediciones</h1><p>Generado el ' +
            esc(new Date().toLocaleDateString('es-AR')) + '. Estados orientativos, no reemplazan la opinión médica.</p>' +
            '<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Valor</th><th>Pulso</th><th>Estado</th><th>Observación</th></tr></thead><tbody>' +
            body + '</tbody></table></body></html>';
        const w = window.open('', '_blank');
        if (!w) return Utils.showAlert('El navegador bloqueó la ventana. Permití ventanas emergentes para exportar el PDF.');
        w.document.open();
        w.document.write(html);
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 300);
    }

    document.addEventListener('saludtrack:mediciones', e => {
        current = e.detail;
        pintar();
    });
    const init = () => {
        document.getElementById('btn-export-xlsx')?.addEventListener('click', exportExcel);
        document.getElementById('btn-export-pdf')?.addEventListener('click', exportPdf);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

    window.SaludExtras = { evaluar };
})();
