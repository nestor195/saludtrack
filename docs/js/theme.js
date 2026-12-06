/**
 * SaludTrack - Cambio de tema (claro/oscuro)
 * La preferencia se guarda en localStorage ('saludtrack-theme').
 * El tema inicial se aplica desde un script inline en <head>
 * para evitar parpadeos; este archivo maneja el botón.
 */
(function () {
    var META_COLORS = { light: '#4f46e5', dark: '#0b1120' };

    function currentTheme() {
        return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    }

    function applyMeta(theme) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', META_COLORS[theme]);
        // Chart.js: colores por defecto legibles en cada tema
        if (window.Chart) {
            window.Chart.defaults.color = theme === 'dark' ? '#a5aec7' : '#55617a';
            window.Chart.defaults.borderColor = theme === 'dark'
                ? 'rgba(165, 174, 199, 0.15)'
                : 'rgba(85, 97, 122, 0.12)';
        }
    }

    function setTheme(theme) {
        document.documentElement.dataset.theme = theme;
        try { localStorage.setItem('saludtrack-theme', theme); } catch (e) {}
        applyMeta(theme);
    }

    document.addEventListener('DOMContentLoaded', function () {
        applyMeta(currentTheme());

        var btn = document.getElementById('theme-toggle');
        if (!btn) return;

        btn.addEventListener('click', function () {
            setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
        });
    });
})();
