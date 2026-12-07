/** Versión de la app: único lugar donde se cambia. */
window.APP_VERSION = '1.4.3';
window.APP_VERSION_DATE = '2026-12-07';
(function () {
    function init() {
        var v = 'v' + window.APP_VERSION;
        document.querySelectorAll('[data-app-version]').forEach(function (el) { el.textContent = v; });
        var d = document.getElementById('about-date');
        if (d) d.textContent = window.APP_VERSION_DATE;
        var btn = document.getElementById('about-btn');
        var dlg = document.getElementById('about-dialog');
        if (btn && dlg) {
            btn.addEventListener('click', function () {
                if (window.closeUserMenu) window.closeUserMenu();
                if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
            });
            dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
