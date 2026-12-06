/**
 * Contraseña opcional (sin servidor propio, usa Firebase Auth).
 * - Solo quien ya entró con Google puede crear una contraseña (se vincula a su cuenta).
 * - No hay registro con mail y contraseña: el formulario solo inicia sesión.
 * - Una cuenta sin Google vinculado se rechaza y se cierra la sesión.
 */
(function () {
    'use strict';
    var GOOGLE = 'google.com', PASSWORD = 'password';

    function hasProvider(user, id) {
        return !!user && (user.providerData || []).some(function (p) { return p.providerId === id; });
    }
    function toast(msg, type) {
        if (window.Utils && Utils.showToast) Utils.showToast(msg, type || 'error'); else alert(msg);
    }
    function $(id) { return document.getElementById(id); }

    /* Cuenta sin Google: no se permite el acceso */
    function guard() {
        firebase.auth().onAuthStateChanged(function (user) {
            if (user && !hasProvider(user, GOOGLE)) {
                firebase.auth().signOut().then(function () {
                    toast('Solo pueden ingresar usuarios que ya tienen cuenta con Google.');
                    if (!/index\.html$|\/$/.test(location.pathname)) location.href = 'index.html';
                });
            }
        });
    }

    /* ---- Login con mail y contraseña (index.html) ---- */
    function setupLogin() {
        var form = $('password-login-form');
        if (!form) return;
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var btn = $('password-login-btn');
            var email = $('pw-email').value.trim(), pw = $('pw-password').value;
            btn.disabled = true;
            firebase.auth().signInWithEmailAndPassword(email, pw).then(function (res) {
                if (!hasProvider(res.user, GOOGLE)) return firebase.auth().signOut();
                // la redirección la hace app.js al detectar el usuario
            }).catch(function (err) {
                var m = 'Mail o contraseña incorrectos.';
                if (err.code === 'auth/too-many-requests') m = 'Demasiados intentos. Probá más tarde.';
                if (err.code === 'auth/network-request-failed') m = 'Error de conexión.';
                if (err.code === 'auth/operation-not-allowed') m = 'El acceso con contraseña todavía no está habilitado.';
                toast(m);
            }).then(function () { btn.disabled = false; });
        });
        var reset = $('pw-reset-btn');
        if (reset) reset.addEventListener('click', function () {
            var email = $('pw-email').value.trim();
            if (!email) return toast('Escribí tu mail arriba para recuperar la contraseña.');
            // Mensaje siempre igual: no revela si el mail existe
            firebase.auth().sendPasswordResetEmail(email).catch(function () {}).then(function () {
                toast('Si el mail tiene una contraseña creada, te enviamos un enlace.', 'success');
            });
        });
    }

    /* ---- Crear contraseña (dashboard.html) ---- */
    function setupCreate() {
        var btn = $('password-btn'), dlg = $('password-dialog');
        if (!btn || !dlg) return;
        function refresh(user) {
            var ok = hasProvider(user, GOOGLE);
            btn.classList.toggle('hidden', !ok);
            var has = hasProvider(user, PASSWORD);
            $('password-btn-label').textContent = has ? 'Cambiar contraseña' : 'Crear contraseña';
            $('password-dialog-title').textContent = has ? 'Cambiar contraseña' : 'Crear contraseña';
            $('password-dialog-email').textContent = user ? user.email : '';
        }
        firebase.auth().onAuthStateChanged(refresh);
        btn.addEventListener('click', function () {
            var dd = $('user-dropdown'); if (dd) dd.classList.add('hidden');
            $('pw-new').value = ''; $('pw-new2').value = '';
            if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
        });
        $('pw-cancel').addEventListener('click', function () { dlg.close(); });
        $('password-form').addEventListener('submit', function (e) {
            e.preventDefault();
            var user = firebase.auth().currentUser;
            var p1 = $('pw-new').value, p2 = $('pw-new2').value;
            if (!hasProvider(user, GOOGLE)) return toast('Necesitás una cuenta de Google.');
            if (p1.length < 8) return toast('La contraseña debe tener al menos 8 caracteres.');
            if (p1 !== p2) return toast('Las contraseñas no coinciden.');
            var save = $('pw-save'); save.disabled = true;
            function run() {
                if (hasProvider(user, PASSWORD)) return user.updatePassword(p1);
                return user.linkWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, p1));
            }
            run().catch(function (err) {
                if (err.code === 'auth/requires-recent-login') {
                    // Reautenticar con Google y reintentar
                    return user.reauthenticateWithPopup(window.firebaseApp.googleProvider).then(run);
                }
                throw err;
            }).then(function () {
                dlg.close();
                toast('Listo. Ya podés entrar con tu mail y contraseña.', 'success');
                refresh(firebase.auth().currentUser);
            }).catch(function (err) {
                var m = 'No se pudo guardar la contraseña.';
                if (err.code === 'auth/weak-password') m = 'La contraseña es muy débil.';
                if (err.code === 'auth/operation-not-allowed') m = 'El acceso con contraseña todavía no está habilitado.';
                if (err.code === 'auth/popup-closed-by-user') m = 'Cancelaste la verificación con Google.';
                toast(m);
            }).then(function () { save.disabled = false; });
        });
    }

    function init() {
        if (!window.firebase) return;
        guard(); setupLogin(); setupCreate();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
