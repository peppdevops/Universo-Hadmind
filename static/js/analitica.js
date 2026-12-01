/*
 * Google Analytics con consentimiento.
 * - Sin decisión guardada: se muestra el aviso; Google no se carga.
 * - "Aceptar": se carga Google Analytics y se recuerda (localStorage).
 * - "Rechazar": no se carga nada y se recuerda.
 * - El botón "Cookies" del pie vuelve a mostrar el aviso para cambiar de idea.
 * window.hadmindEvento(nombre, datos) registra una acción (diagnóstico del
 * asistente, formulario enviado) solo si Google Analytics está cargado.
 */
(function () {
    const script = document.currentScript;
    const id = script.dataset.gaId;
    const aviso = document.querySelector('[data-aviso-cookies]');
    const CLAVE = 'hadmind-cookies';
    let cargado = false;

    window.hadmindEvento = function (nombre, datos) {
        if (cargado && window.gtag) window.gtag('event', nombre, datos || {});
    };

    function leer() {
        try { return localStorage.getItem(CLAVE); } catch (e) { return null; }
    }

    function guardar(valor) {
        try { localStorage.setItem(CLAVE, valor); } catch (e) { /* modo privado */ }
    }

    function cargar() {
        if (cargado) return;
        cargado = true;
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag('js', new Date());
        window.gtag('config', id);
        const s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
        document.head.appendChild(s);
    }

    // Si rechaza después de haber aceptado, se borran las cookies de Google
    function borrarCookiesGoogle() {
        const dominio = location.hostname.replace(/^www\./, '');
        document.cookie.split(';').forEach((c) => {
            const nombre = c.split('=')[0].trim();
            if (nombre.indexOf('_ga') === 0) {
                document.cookie = nombre + '=; Max-Age=0; path=/';
                document.cookie = nombre + '=; Max-Age=0; path=/; domain=.' + dominio;
            }
        });
    }

    function decidir(valor) {
        guardar(valor);
        aviso.hidden = true;
        if (valor === 'si') {
            cargar();
        } else if (cargado) {
            borrarCookiesGoogle();
            location.reload();
        }
    }

    aviso.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-cookies]');
        if (boton) decidir(boton.dataset.cookies);
    });

    const preferencias = document.querySelector('[data-cookies-preferencias]');
    if (preferencias) preferencias.addEventListener('click', () => { aviso.hidden = false; });

    const decision = leer();
    if (decision === 'si') cargar();
    else if (decision !== 'no') aviso.hidden = false;
})();
