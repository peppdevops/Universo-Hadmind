/*
 * Asistente HADMIND en la landing (section#asistente), como en el boceto.
 *
 * Robot:
 * - Flota, parpadea, mira el ratón, saluda al aparecer y se ríe al pasarle
 *   el ratón. Al tocarlo da un brinco.
 * - Mientras la IA piensa, "piensa" (mira arriba, puntos sobre la cabeza);
 *   cuando responde, se alegra y "habla".
 * - Si la sección está más abajo en la página, el robot se encoge y viaja a
 *   la esquina inferior derecha; al llegar a la sección vuelve a su sitio.
 *   Sobre él aparece "¿Te ayudo con tu proyecto?" y al tocarlo lleva al chat.
 *
 * Chat: habla con /asistente/mensaje/ (OpenAI). Cuando el bot tiene lo
 * necesario pide los datos dentro del chat y muestra el diagnóstico.
 * Todo lo que escribe la IA o la persona se pone con textContent: nunca se
 * interpreta como HTML. El diagnóstico llega como HTML armado por Django.
 */
(function () {
    const seccion = document.querySelector('[data-asistente]');
    if (!seccion) return;

    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const $ = (sel, raiz) => (raiz || seccion).querySelector(sel);

    // ======================================================================
    // Robot
    // ======================================================================
    const escena = $('[data-robot-escena]');
    const muelle = $('[data-robot-muelle]');
    const cuerpo = $('[data-robot]');
    const cabeza = $('[data-robot-cabeza]');
    const ojos = seccion.querySelectorAll('[data-robot-ojo]');
    const boca = $('[data-robot-boca]');
    const mejillas = seccion.querySelectorAll('[data-robot-mejilla]');
    const antena = $('[data-robot-antena]');
    const brazoIzq = $('[data-robot-brazo-izq]');
    const brazoDer = $('[data-robot-brazo-der]');
    const pensandoEl = $('[data-robot-pensando]');
    const punto = $('[data-robot-punto]');
    const pecho = $('[data-robot-pecho]');
    const resplandor = $('[data-robot-resplandor]');
    const sombra = $('[data-robot-sombra]');

    const robot = {
        modo: 'idle',          // idle | listening | thinking | happy
        encima: false,
        saludado: false,
        brincoHasta: 0, saludoHasta: 0, hablaHasta: 0,
        mirar: { x: 0, y: 0 }, mirarAct: { x: 0, y: 0 },
        proxParpadeo: 0, doble: false,
        brazoI: null, brazoD: null,
        dockP: null, enSitio: 1,  // 1 = en la sección; 0 = en la esquina
    };

    function alegrar() {
        robot.hablaHasta = performance.now() + 1300;
        robot.modo = 'happy';
        clearTimeout(robot.temporizador);
        robot.temporizador = setTimeout(() => { robot.modo = 'idle'; }, 1600);
    }

    function brincar() {
        const n = performance.now();
        robot.brincoHasta = n + 900;
        robot.hablaHasta = n + 1100;
        robot.saludoHasta = n + 1600;
    }

    // Encoge el robot y lo lleva a la esquina según dónde esté la sección
    function acoplar() {
        const r = escena.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight, movil = vw < 768;
        const nx = r.left + r.width / 2, ny = r.top + r.height / 2;
        const crudo = Math.min(1, Math.max(0, (vh * 1.05 - ny) / (vh * 0.5)));
        robot.dockP = robot.dockP === null ? crudo : robot.dockP + (crudo - robot.dockP) * 0.1;
        if (Math.abs(crudo - robot.dockP) < 0.001) robot.dockP = crudo;
        const q = robot.dockP, p = q * q * (3 - 2 * q);
        // En celular, en su sitio, el robot va al 62 %: si no, ocupa media pantalla antes del chat
        const s0 = movil ? 0.22 : 0.3, tamano = movil ? 0.62 : 1, escala = s0 + (tamano - s0) * p, m = movil ? 8 : 14;
        const tx = vw - m - (movil ? 14 : 24) - 160 * s0, ty = vh - m - (movil ? 12 : 20) - 200 * s0;
        muelle.style.transform = `translate3d(${(tx - nx) * (1 - p)}px, ${(ty - ny) * (1 - p)}px, 0) scale(${escala})`;
        // Pequeño, el borde se dibuja más grueso y oscuro para que se distinga
        cuerpo.style.setProperty('--rb', (1.5 + (2.2 / escala - 1.5) * (1 - p)).toFixed(2) + 'px');
        cuerpo.style.setProperty('--ra', (0.32 + 0.45 * (1 - p)).toFixed(3));
        robot.enSitio = p;
    }

    function animarRobot(ahora) {
        const t = ahora / 1000, m = robot.modo, encima = robot.encima;
        if (!robot.saludado) {
            const rc = cuerpo.getBoundingClientRect();
            if (rc.top < window.innerHeight * 0.75 && rc.bottom > 0) {
                robot.saludado = true;
                robot.saludoHasta = ahora + 2400;
                robot.hablaHasta = ahora + 1000;
            }
        }
        const brinco = ahora < robot.brincoHasta, saluda = ahora < robot.saludoHasta, habla = ahora < robot.hablaHasta;

        // Flotar
        let fy = Math.sin(t * 1.6) * 7;
        if (m === 'happy') fy -= Math.abs(Math.sin(t * 7)) * 9;
        if (brinco) { const p = 1 - (robot.brincoHasta - ahora) / 900; fy -= Math.sin(p * Math.PI) * 28; }
        cuerpo.style.transform = `translate3d(0, ${fy}px, 0)`;
        const k = Math.max(0.55, 1 + fy / 70);
        sombra.style.transform = `scale(${k}, ${k})`;
        sombra.style.opacity = String(k * robot.enSitio);

        // Mirada y cabeza
        robot.mirarAct.x += (robot.mirar.x - robot.mirarAct.x) * 0.1;
        robot.mirarAct.y += (robot.mirar.y - robot.mirarAct.y) * 0.1;
        let lx = robot.mirarAct.x, ly = robot.mirarAct.y;
        if (m === 'thinking') { lx = 7 + Math.sin(t * 1.3) * 3; ly = -7; }
        let giro = lx * 0.8;
        if (m === 'listening') giro += -6 + Math.sin(t * 1.1) * 1.5;
        if (m === 'thinking') giro = 9 + Math.sin(t * 1.3) * 2;
        if (m === 'happy') giro = Math.sin(t * 7) * 5;
        if (brinco) giro = Math.sin(t * 30) * 4;
        cabeza.style.transform = `rotate(${giro}deg) translate3d(${lx * 0.5}px, ${ly * 0.35}px, 0)`;

        // Ojos (con parpadeo)
        let w = 32, h = 44, radio = '16px';
        const feliz = m === 'happy' || (encima && m === 'idle' && !brinco);
        if (m === 'listening') { w = 34; h = 48; }
        if (feliz) { h = 18; radio = '16px 16px 6px 6px'; }
        if (brinco) { w = 44; h = 44; radio = '50%'; }
        if (m === 'thinking') h = 34;
        if (!robot.proxParpadeo) robot.proxParpadeo = ahora + 2500;
        if (ahora > robot.proxParpadeo && !feliz && !brinco) {
            const d = ahora - robot.proxParpadeo;
            if (d < 130) h = 4;
            else if (robot.doble && d > 220 && d < 350) h = 4;
            else if (d > (robot.doble ? 400 : 160)) {
                robot.proxParpadeo = ahora + 2200 + Math.random() * 3000;
                robot.doble = Math.random() < 0.3;
            }
        }
        ojos.forEach((o) => {
            o.style.width = w + 'px';
            o.style.height = h + 'px';
            o.style.borderRadius = radio;
            o.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
        });

        // Boca
        let mw = 28, mh = 10, mr = '0 0 20px 20px', mx = 0;
        if (feliz) { mw = 38; mh = 15; }
        if (m === 'thinking') { mw = 16; mh = 4; mr = '2px'; mx = 8; }
        if (habla && m !== 'thinking') {
            mh = 6 + 11 * Math.abs(Math.sin(t * 13));
            mw = 26 + 6 * Math.abs(Math.sin(t * 9));
            mr = '10px 10px 20px 20px';
        }
        if (brinco) { mw = 18; mh = 18; mr = '50%'; }
        boca.style.width = mw + 'px';
        boca.style.height = mh + 'px';
        boca.style.marginLeft = (-mw / 2 + mx + lx * 0.6) + 'px';
        boca.style.borderRadius = mr;

        // Mejillas
        const rubor = feliz || brinco ? 0.95 : m === 'listening' ? 0.45 : 0.22;
        mejillas.forEach((c) => {
            const act = parseFloat(c.style.opacity || '0.2');
            c.style.opacity = String(act + (rubor - act) * 0.12);
            c.style.transform = `translateX(${lx * 0.6}px)`;
        });

        // Antena
        const at = m === 'thinking' ? Math.sin(t * 6) * 12 : -giro * 0.5 + Math.sin(t * 2.2) * 5;
        antena.style.transform = `rotate(${at}deg)`;

        // Brazos
        let aI = 10 + Math.sin(t * 1.6) * 3, aD = -10 - Math.sin(t * 1.6) * 3;
        if (m === 'listening') { aI = 16; aD = -16; }
        if (m === 'thinking') aD = -128 + Math.sin(t * 2) * 4;
        if (feliz && m === 'happy') { aI = 48 + Math.sin(t * 7) * 10; aD = -48 - Math.sin(t * 7) * 10; }
        if (saluda) aD = -150 + Math.sin(t * 12) * 24;
        if (brinco) { aI = 60; aD = -60; }
        robot.brazoI = (robot.brazoI ?? aI) + (aI - (robot.brazoI ?? aI)) * 0.14;
        robot.brazoD = (robot.brazoD ?? aD) + (aD - (robot.brazoD ?? aD)) * 0.14;
        brazoIzq.style.transform = `rotate(${robot.brazoI}deg)`;
        brazoDer.style.transform = `rotate(${robot.brazoD}deg)`;

        // Puntos de "pensando"
        pensandoEl.style.opacity = m === 'thinking' ? '1' : '0';
        Array.from(pensandoEl.children).forEach((d, i) => {
            const s = Math.max(0, Math.sin(t * 6 - i * 0.9));
            d.style.transform = `translateY(${-s * 8}px)`;
            d.style.opacity = String(0.35 + 0.65 * s);
        });

        // Luces
        const pulso = m === 'thinking' ? 0.5 + 0.5 * Math.sin(t * 9) : 0.75 + 0.25 * Math.sin(t * 2);
        punto.style.opacity = String(0.55 + 0.45 * pulso);
        punto.style.transform = `scale(${0.92 + 0.12 * pulso})`;
        pecho.style.width = (m === 'thinking' ? 16 + 44 * pulso : habla ? 24 + 30 * Math.abs(Math.sin(t * 13)) : 40) + 'px';
        resplandor.style.opacity = String((0.7 + 0.3 * pulso) * robot.enSitio);
    }

    window.addEventListener('mousemove', (e) => {
        const rc = cuerpo.getBoundingClientRect();
        const cx = rc.left + rc.width / 2, cy = rc.top + rc.height * 0.4;
        robot.mirar = {
            x: Math.max(-9, Math.min(9, (e.clientX - cx) / 40)),
            y: Math.max(-6, Math.min(6, (e.clientY - cy) / 50)),
        };
    }, { passive: true });

    cuerpo.addEventListener('mouseenter', () => { robot.encima = true; });
    cuerpo.addEventListener('mouseleave', () => { robot.encima = false; });

    // Lleva al chat con el mismo viaje suave de los enlaces del menú
    function irAlChat() {
        const movil = window.innerWidth < 768;
        const ancla = movil ? $('.asistente-panel') : escena;
        const y = window.scrollY + ancla.getBoundingClientRect().top - window.innerHeight * (movil ? 0.06 : 0.18);
        if (window.viajeSuaveA) window.viajeSuaveA(y);
        else window.scrollTo({ top: y, behavior: 'smooth' });
    }

    cuerpo.addEventListener('click', () => {
        brincar();
        if (robot.enSitio < 0.5) irAlChat();
    });

    // ======================================================================
    // Burbuja "¿Te ayudo con tu proyecto?"
    // ======================================================================
    const llamado = $('[data-llamado]');
    const llamadoListoEn = performance.now() + 3000;
    // Se ve unos segundos y se esconde sola: en celular taparía el contenido.
    // El robot sigue en la esquina y se puede tocar.
    const LLAMADO_DURA = 9000;
    let llamadoCerrado = false, llamadoVisible = false, llamadoDesde = 0;

    function actualizarLlamado(ahora) {
        const menuAbierto = document.documentElement.classList.contains('menu-abierto');
        // Mientras está el aviso de cookies, la burbuja espera (se taparían)
        const avisoCookies = document.querySelector('[data-aviso-cookies]:not([hidden])');
        let ver = ahora > llamadoListoEn && !llamadoCerrado && robot.enSitio < 0.3 && !menuAbierto && !avisoCookies;
        if (ver && !llamadoDesde) llamadoDesde = ahora;
        if (llamadoDesde && ahora - llamadoDesde > LLAMADO_DURA) { llamadoCerrado = true; ver = false; }
        if (ver !== llamadoVisible) {
            llamadoVisible = ver;
            llamado.classList.toggle('esta-visible', ver);
        }
    }

    $('[data-llamado-ir]').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();  // que el scroll suave de los enlaces no lo maneje dos veces
        brincar();
        llamadoCerrado = true;
        irAlChat();
    });
    $('[data-llamado-cerrar]').addEventListener('click', () => { llamadoCerrado = true; });

    // ======================================================================
    // Llegada: cuando el robot vuelve de la esquina a su sitio, que se note
    // que es el mismo y que el chat está al lado (brinco + saludo + globo +
    // brillo del chat).
    // ======================================================================
    const aviso = $('[data-robot-aviso]');
    const panel = $('.asistente-panel');
    let estuvoEnEsquina = false, ultimaLlegada = -Infinity, temporizadorAviso;

    function detectarLlegada(ahora) {
        if (robot.enSitio < 0.3) estuvoEnEsquina = true;
        if (!estuvoEnEsquina || robot.enSitio < 0.97) return;
        estuvoEnEsquina = false;
        if (ahora - ultimaLlegada < 20000) return;  // no cansar si sube y baja
        ultimaLlegada = ahora;
        brincar();
        robot.saludoHasta = ahora + 2200;
        aviso.classList.add('esta-visible');
        panel.classList.remove('asistente-panel--llamando');
        void panel.offsetWidth;  // reinicia la animación si ya la tenía
        panel.classList.add('asistente-panel--llamando');
        clearTimeout(temporizadorAviso);
        temporizadorAviso = setTimeout(() => {
            aviso.classList.remove('esta-visible');
            panel.classList.remove('asistente-panel--llamando');
        }, 5000);
    }

    // ======================================================================
    // Bucle de animación
    // ======================================================================
    if (sinMovimiento.matches) {
        // Sin animaciones: el robot se queda quieto en su sitio y la burbuja
        // no aparece (no hay robot en la esquina sobre el que hablar).
        robot.enSitio = 1;
    } else {
        const cuadro = (ahora) => {
            acoplar();
            animarRobot(ahora);
            actualizarLlamado(ahora);
            detectarLlegada(ahora);
            requestAnimationFrame(cuadro);
        };
        requestAnimationFrame(cuadro);
    }

    // ======================================================================
    // Chat
    // ======================================================================
    const chat = $('[data-chat]');
    const entrada = $('[data-entrada]');
    if (!entrada) return;  // asistente no disponible (sin clave de OpenAI)

    const texto = entrada.querySelector('input');
    const botonEnviar = entrada.querySelector('button');
    const error = $('[data-error]');
    const cerrado = $('[data-cerrado]');
    const formReiniciar = $('[data-reiniciar]');
    const csrf = formReiniciar.querySelector('[name=csrfmiddlewaretoken]').value;
    const plantillaDatos = $('[data-plantilla-datos]');
    const plantillaSugerencias = $('[data-plantilla-sugerencias]');
    const saludo = $('[data-plantilla-saludo]').content.textContent;
    let ocupado = false;

    function bajar() {
        chat.scrollTo({ top: chat.scrollHeight, behavior: sinMovimiento.matches ? 'auto' : 'smooth' });
    }

    function mensaje(rol, contenido) {
        const div = document.createElement('div');
        div.className = 'asistente-msg asistente-msg--' + rol;
        div.textContent = contenido;
        chat.appendChild(div);
        bajar();
        return div;
    }

    function mostrarError(el, msg) {
        el.textContent = msg || '';
        el.hidden = !msg;
    }

    // Respuestas que no son JSON (p. ej. una página de error) no rompen el chat
    async function leer(respuesta) {
        try {
            return await respuesta.json();
        } catch (e) {
            return { error: 'Algo salió mal. Recarga la página e intenta de nuevo.' };
        }
    }

    function quitarSugerencias() {
        const s = $('[data-sugerencias]', chat);
        if (s) s.remove();
    }

    function pedirDatos() {
        entrada.hidden = true;
        const burbuja = document.createElement('div');
        burbuja.className = 'asistente-msg asistente-msg--bot';
        burbuja.setAttribute('data-burbuja-datos', '');
        burbuja.appendChild(plantillaDatos.content.cloneNode(true));
        chat.appendChild(burbuja);
        conectarDatos(burbuja);
        bajar();
    }

    async function enviar(contenido) {
        contenido = (contenido || '').trim();
        if (!contenido || ocupado) return;
        ocupado = true;
        mostrarError(error, '');
        quitarSugerencias();
        const mio = mensaje('persona', contenido);
        texto.value = '';
        texto.disabled = botonEnviar.disabled = true;
        const pensando = mensaje('bot', 'Analizando tu necesidad…');
        pensando.classList.add('asistente-msg--pensando');
        robot.modo = 'thinking';
        try {
            const r = await fetch(seccion.dataset.urlMensaje, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf },
                body: JSON.stringify({ texto: contenido }),
            });
            const datos = await leer(r);
            pensando.remove();
            if (!r.ok) {
                // No se guardó: el texto vuelve a la caja para reintentar
                mio.remove();
                texto.value = contenido;
                mostrarError(error, datos.error);
                robot.modo = 'idle';
                return;
            }
            mensaje('bot', datos.respuesta);
            // Primera respuesta de la persona: empezó a usar el asistente
            if (window.hadmindEvento && chat.querySelectorAll('.asistente-msg--persona').length === 1) {
                window.hadmindEvento('asistente_iniciado');
            }
            alegrar();
            if (datos.listo) pedirDatos();
        } catch (e) {
            pensando.remove();
            mio.remove();
            texto.value = contenido;
            mostrarError(error, 'No hay conexión. Revisa tu internet e intenta de nuevo.');
            robot.modo = 'idle';
        } finally {
            ocupado = false;
            texto.disabled = botonEnviar.disabled = false;
            if (!entrada.hidden && window.innerWidth >= 768) texto.focus({ preventScroll: true });
        }
    }

    function conectarDatos(burbuja) {
        const form = $('[data-datos]', burbuja);
        const errorDatos = $('[data-error-datos]', burbuja);
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (ocupado) return;
            ocupado = true;
            mostrarError(errorDatos, '');
            form.querySelectorAll('.con-error').forEach((i) => i.classList.remove('con-error'));
            const boton = form.querySelector('button[type=submit]');
            const textoBoton = boton.textContent;
            boton.disabled = true;
            boton.textContent = 'PREPARANDO TU DIAGNÓSTICO…';
            robot.modo = 'thinking';
            try {
                const r = await fetch(seccion.dataset.urlDatos, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrf },
                    body: new FormData(form),
                });
                const datos = await leer(r);
                if (r.ok) {
                    burbuja.insertAdjacentHTML('afterend', datos.html);
                    if (window.hadmindEvento) window.hadmindEvento('generate_lead', { metodo: 'asistente' });
                    burbuja.remove();
                    cerrado.hidden = false;
                    alegrar();
                    bajar();
                    return;
                }
                robot.modo = 'idle';
                if (datos.errores) {
                    Object.keys(datos.errores).forEach((campo) => {
                        const input = form.querySelector('[name=' + campo + ']');
                        if (input) input.classList.add('con-error');
                    });
                    mostrarError(errorDatos, Object.values(datos.errores).join(' '));
                } else {
                    mostrarError(errorDatos, datos.error);
                }
            } catch (err) {
                robot.modo = 'idle';
                mostrarError(errorDatos, 'No hay conexión. Revisa tu internet e intenta de nuevo.');
            } finally {
                ocupado = false;
                boton.disabled = false;
                boton.textContent = textoBoton;
            }
        });
    }

    async function reiniciar() {
        if (ocupado) return;
        try {
            await fetch(seccion.dataset.urlReiniciar, {
                method: 'POST',
                headers: { 'X-CSRFToken': csrf, 'X-Requested-With': 'fetch' },
            });
        } catch (e) {
            // Sin conexión: igual se limpia la pantalla; el servidor olvidará
            // la charla en el siguiente reinicio.
        }
        chat.replaceChildren();
        mensaje('bot', saludo);
        chat.appendChild(plantillaSugerencias.content.cloneNode(true));
        mostrarError(error, '');
        entrada.hidden = false;
        cerrado.hidden = true;
        texto.value = '';
        robot.modo = 'idle';
        alegrar();
    }

    entrada.addEventListener('submit', (e) => {
        e.preventDefault();
        enviar(texto.value);
    });
    texto.addEventListener('focus', () => { if (robot.modo === 'idle') robot.modo = 'listening'; });
    texto.addEventListener('blur', () => { if (robot.modo === 'listening') robot.modo = 'idle'; });
    chat.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-sugerencia]');
        if (boton) enviar(boton.textContent);
    });
    formReiniciar.addEventListener('submit', (e) => {
        e.preventDefault();
        reiniciar();
    });
    $('[data-nueva]').addEventListener('click', reiniciar);

    // Si al cargar ya estaba pidiendo datos, conectar ese formulario
    const datosAlCargar = $('[data-burbuja-datos]', chat);
    if (datosAlCargar) conectarDatos(datosAlCargar);
    chat.scrollTop = chat.scrollHeight;
})();
