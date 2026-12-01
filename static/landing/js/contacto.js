/*
 * Formulario de contacto: se envía sin recargar la página (landing:contacto)
 * y la consulta entra al CRM. Los errores se marcan en cada campo.
 */
(function () {
    const form = document.querySelector('[data-form-contacto]');
    if (!form) return;
    const panel = document.querySelector('[data-form-panel]');
    const enviado = document.querySelector('[data-form-enviado]');
    const nombre = document.querySelector('[data-form-nombre]');
    const otra = document.querySelector('[data-form-otra]');
    const error = form.querySelector('[data-form-error]');
    const boton = form.querySelector('button[type=submit]');
    const textoBoton = boton.innerHTML;

    function mostrarError(msg) {
        error.textContent = msg || '';
        error.hidden = !msg;
    }

    function limpiarMarcas() {
        form.querySelectorAll('.con-error').forEach((c) => c.classList.remove('con-error'));
    }

    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        mostrarError('');
        limpiarMarcas();

        // Primero lo que el navegador ya sabe revisar (obligatorios, correo)
        if (!form.checkValidity()) {
            form.querySelectorAll(':invalid').forEach((c) => {
                const campo = c.closest('.campo');
                if (campo) campo.classList.add('con-error');
            });
            mostrarError('Revisa los campos marcados y la autorización de datos.');
            form.querySelector(':invalid').focus();
            return;
        }

        boton.disabled = true;
        boton.textContent = 'Enviando…';
        try {
            const r = await fetch(form.action, {
                method: 'POST',
                headers: { 'X-CSRFToken': form.querySelector('[name=csrfmiddlewaretoken]').value },
                body: new FormData(form),
            });
            let datos;
            try { datos = await r.json(); } catch (e) { datos = { error: 'Algo salió mal. Recarga la página e intenta de nuevo.' }; }
            if (r.ok) {
                nombre.textContent = datos.nombre;
                if (window.hadmindEvento) window.hadmindEvento('generate_lead', { metodo: 'formulario' });
                panel.hidden = true;
                enviado.hidden = false;
                enviado.scrollIntoView({ block: 'center' });
                return;
            }
            if (datos.errores) {
                Object.keys(datos.errores).forEach((n) => {
                    const c = form.querySelector('[name=' + n + ']');
                    if (c && c.closest('.campo')) c.closest('.campo').classList.add('con-error');
                });
                mostrarError(Object.values(datos.errores).join(' '));
            } else {
                mostrarError(datos.error);
            }
        } catch (e) {
            mostrarError('No hay conexión. Revisa tu internet e intenta de nuevo.');
        } finally {
            boton.disabled = false;
            boton.innerHTML = textoBoton;
        }
    });

    otra.addEventListener('click', () => {
        form.reset();
        limpiarMarcas();
        mostrarError('');
        enviado.hidden = true;
        panel.hidden = false;
        form.querySelector('select, input:not([name=sitio_web])').focus();
    });
})();
