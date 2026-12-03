/*
 * Asistente HADMIND en la landing (section#asistente), como en el boceto.
 *
 * Robot:
 * - Flota, parpadea, mira el ratón, saluda al aparecer y se ríe al pasarle
 *   el ratón. Al tocarlo da un brinco.
 * - Mientras la IA piensa, "piensa" (mira arriba, puntos sobre la cabeza);
 *   cuando responde, se alegra y "habla".
 * - Mientras la sección está más abajo, espera quieto en la esquina inferior
 *   derecha. No se mueve con el scroll:
 *   cuando la persona llega a la sección, viaja a su sitio en un solo
 *   movimiento (y vuelve a la esquina si la persona sube otra vez).
 *
 * Chat: habla con /asistente/mensaje/ (OpenAI). Cuando el bot tiene lo
 * necesario pide los datos dentro del chat y muestra el diagnóstico.
 * Las preguntas del bot aparecen letra por letra, y el diagnóstico se ve en
 * vivo mientras la IA lo escribe (llega a pedazos); al terminar se cambia por
 * la versión final, que es HTML armado por Django.
 * Todo lo que escribe la IA o la persona se pone con textContent: nunca se
 * interpreta como HTML.
 */
(function () {
    const seccion = document.querySelector('[data-asistente]');
    if (!seccion) return;

    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const $ = (sel, raiz) => (raiz || seccion).querySelector(sel);

    // ======================================================================
    // Robot
    // ======================================================================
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

    const escena = $('[data-robot-escena]');
    const muelle = $('[data-robot-muelle]');

    const robot = {
        modo: 'idle',          // idle | listening | thinking | happy
        encima: false,
        saludado: false,
        brincoHasta: 0, saludoHasta: 0, hablaHasta: 0,
        mirar: { x: 0, y: 0 }, mirarAct: { x: 0, y: 0 },
        proxParpadeo: 0, doble: false,
        brazoI: null, brazoD: null,
        enSitio: 1,          // 1 = en la sección; 0 = en la esquina (con suavizado)
        destino: null,       // 1 o 0: a dónde va
        viajeDesde: 0, viajeInicio: 0,
    };

    const VIAJE_MS = 900;

    // ¿La persona ya llegó a la sección? Con un margen distinto para ir y
    // para volver, así no titubea si se queda justo en el borde.
    function llego(ny, vh) {
        if (robot.destino === 1) return ny < vh * 1.0;
        return ny < vh * 0.8;
    }

    // Con el robot fijo a la pantalla, la escena ya no lo contiene: se le da
    // a mano el alto que tendría con él (el del CSS o el del robot).
    function guardarAltoEscena() {
        escena.style.minHeight = '';
        const delCss = parseFloat(getComputedStyle(escena).minHeight) || 0;
        escena.style.minHeight = Math.max(delCss, muelle.offsetHeight) + 'px';
    }
    window.addEventListener('resize', () => {
        if (muelle.style.position === 'fixed') guardarAltoEscena();
    });

    // Pone el robot en la esquina o en su sitio. No sigue el scroll: solo
    // cuando cambia el destino hace el viaje, que dura VIAJE_MS.
    function acoplar(ahora) {
        const r = escena.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight, movil = vw < 768;
        const nx = r.left + r.width / 2, ny = r.top + r.height / 2;

        const destino = llego(ny, vh) ? 1 : 0;
        if (robot.destino === null) {
            robot.destino = destino;  // al cargar la página, sin viaje
            robot.enSitio = destino;
        } else if (destino !== robot.destino) {
            robot.destino = destino;
            robot.viajeDesde = robot.enSitio;
            robot.viajeInicio = ahora;
            if (destino === 1) {  // llegó: saluda al aterrizar
                robot.brincoHasta = ahora + VIAJE_MS + 700;
                robot.saludoHasta = ahora + VIAJE_MS + 2000;
            }
        }
        const avance = Math.min(1, (ahora - robot.viajeInicio) / VIAJE_MS);
        const suave = avance * avance * (3 - 2 * avance);
        const p = robot.viajeDesde + (robot.destino - robot.viajeDesde) * (robot.viajeInicio ? suave : 1);
        robot.enSitio = p;

        // En celular, en su sitio, el robot va al 62 %: si no, ocupa media pantalla antes del chat
        const s0 = movil ? 0.22 : 0.3, tamano = movil ? 0.62 : 1, escala = s0 + (tamano - s0) * p, m = movil ? 8 : 14;
        // Centro del robot en la esquina, en coordenadas de la pantalla
        const tx = vw - m - (movil ? 14 : 24) - 160 * s0, ty = vh - m - (movil ? 12 : 20) - 200 * s0;

        if (p >= 1) {
            // En su sitio: dentro de la sección, como cualquier contenido
            muelle.style.position = '';
            muelle.style.left = muelle.style.top = '';
            muelle.style.transform = `scale(${escala})`;
        } else {
            // En la esquina o viajando: fijo a la pantalla (position: fixed).
            // Así el navegador no lo arrastra con el scroll y no hay que
            // corregirlo en cada cuadro (eso era lo que lo hacía titilar).
            // La escena guarda su alto para que la página no salte.
            if (muelle.style.position !== 'fixed') {
                guardarAltoEscena();
                muelle.style.position = 'fixed';
                muelle.style.left = muelle.style.top = '0';
            }
            const cx = tx + (nx - tx) * p, cy = ty + (ny - ty) * p;
            const x = cx - muelle.offsetWidth / 2, y = cy - muelle.offsetHeight / 2;
            muelle.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${escala})`;
        }
        // Pequeño, el borde se dibuja más grueso y oscuro para que se distinga
        cuerpo.style.setProperty('--rb', (1.5 + (2.2 / escala - 1.5) * (1 - p)).toFixed(2) + 'px');
        cuerpo.style.setProperty('--ra', (0.32 + 0.45 * (1 - p)).toFixed(3));
    }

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

    // En la esquina, tocar el robot lleva al chat (mismo viaje suave del menú)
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
    // Bucle de animación
    // ======================================================================
    // Sin animaciones (preferencia del sistema), el robot se queda quieto en su sección
    if (!sinMovimiento.matches) {
        const cuadro = (ahora) => {
            acoplar(ahora);
            animarRobot(ahora);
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

    const texto = entrada.querySelector('textarea');
    const botonEnviar = entrada.querySelector('button');
    const error = $('[data-error]');
    const cerrado = $('[data-cerrado]');
    const formReiniciar = $('[data-reiniciar]');
    const csrf = formReiniciar.querySelector('[name=csrfmiddlewaretoken]').value;
    const plantillaDatos = $('[data-plantilla-datos]');
    const plantillaSugerencias = $('[data-plantilla-sugerencias]');
    const saludo = $('[data-plantilla-saludo]').content.textContent;
    let ocupado = false;

    // La caja crece con lo que se escribe (hasta su max-height del CSS), para
    // que la persona vea todo su mensaje en vez de que se corra de lado.
    function ajustarCaja() {
        texto.style.height = 'auto';
        const alto = texto.scrollHeight + 2;  // + el borde
        const maximo = parseFloat(getComputedStyle(texto).maxHeight) || Infinity;
        texto.style.height = Math.min(alto, maximo) + 'px';
        texto.style.overflowY = alto > maximo ? 'auto' : 'hidden';
    }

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

    // ¿La persona está mirando el final del chat? Si subió a leer algo, no
    // se la arrastra hacia abajo mientras el bot escribe.
    function alFinal() {
        return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 80;
    }

    // Mensaje del bot que aparece letra por letra, como si lo escribiera
    function escribir(contenido) {
        const div = mensaje('bot', '');
        if (sinMovimiento.matches) {
            div.textContent = contenido;
            return Promise.resolve(div);
        }
        return new Promise((listo) => {
            let n = 0;
            const paso = () => {
                const seguir = alFinal();
                n = Math.min(contenido.length, n + 2);
                div.textContent = contenido.slice(0, n);
                robot.hablaHasta = performance.now() + 200;
                if (seguir) chat.scrollTop = chat.scrollHeight;
                if (n < contenido.length) requestAnimationFrame(paso);
                else listo(div);
            };
            requestAnimationFrame(paso);
        });
    }

    // ----------------------------------------------------------------------
    // Diagnóstico en vivo. El servidor manda el JSON del diagnóstico a
    // pedazos, según la IA lo escribe; aquí se lee aunque esté a medias y se
    // dibuja igual que bots/_diagnostico.html (si cambias uno, cambia el otro).
    // ----------------------------------------------------------------------

    // Lee un JSON incompleto: devuelve lo que ya se alcanza a leer. Un texto a
    // medias sale tal cual va; una clave a medias todavía no aparece.
    function leerJSONParcial(s) {
        let i = 0;
        const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
        const espacios = () => { while (i < s.length && /\s/.test(s[i])) i++; };
        function cadena() {
            i++;  // comilla de apertura
            let t = '';
            while (i < s.length) {
                const c = s[i];
                if (c === '"') { i++; return { t, completa: true }; }
                if (c === '\\') {
                    const n = s[i + 1];
                    if (n === undefined) break;
                    if (n === 'u') {
                        if (i + 6 > s.length) break;
                        t += String.fromCharCode(parseInt(s.substr(i + 2, 4), 16));
                        i += 6;
                    } else {
                        t += ESCAPES[n] || n;
                        i += 2;
                    }
                    continue;
                }
                t += c;
                i++;
            }
            i = s.length;
            return { t, completa: false };
        }
        function valor() {
            espacios();
            if (i >= s.length) return undefined;
            const c = s[i];
            if (c === '"') return cadena().t;
            if (c === '{' || c === '[') {
                const lista = c === '[', cierre = lista ? ']' : '}', v = lista ? [] : {};
                i++;
                for (;;) {
                    espacios();
                    if (i >= s.length) return v;
                    if (s[i] === cierre) { i++; return v; }
                    if (s[i] === ',') { i++; continue; }
                    if (lista) {
                        const x = valor();
                        if (x !== undefined) v.push(x);
                        continue;
                    }
                    if (s[i] !== '"') { i = s.length; return v; }
                    const clave = cadena();
                    espacios();
                    if (!clave.completa || s[i] !== ':') { i = s.length; return v; }
                    i++;
                    const x = valor();
                    if (x !== undefined) v[clave.t] = x;
                }
            }
            const m = /^(true|false|null|-?\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(s.slice(i));
            if (m && i + m[0].length < s.length) { i += m[0].length; return JSON.parse(m[0]); }
            i = s.length;
            return undefined;
        }
        const v = valor();
        return v && typeof v === 'object' ? v : {};
    }

    function dibujarDiagnostico(cont, d) {
        cont.replaceChildren();
        let ultimo = null;  // donde va el cursor: lo último que se escribió
        const el = (padre, etiqueta, clase, texto) => {
            const x = document.createElement(etiqueta);
            if (clase) x.className = clase;
            if (texto !== undefined) { x.textContent = texto; ultimo = x; }
            padre.appendChild(x);
            return x;
        };
        // "<b>Por qué pasa:</b> texto"
        const parrafo = (padre, rotulo, texto) => {
            if (texto === undefined) return;
            const p = el(padre, 'p');
            if (rotulo) el(p, 'b', '', rotulo + ' ');
            p.appendChild(document.createTextNode(texto));
            ultimo = p;
        };
        const tarjetas = (lista, titulo, llenar) => {
            if (!Array.isArray(lista)) return;
            el(cont, 'span', 'diagnostico__titulo', titulo);
            lista.forEach((x) => { if (x && typeof x === 'object') llenar(el(cont, 'div', 'diagnostico__tarjeta'), x); });
        };

        el(cont, 'span', 'diagnostico__etiqueta', 'TU DIAGNÓSTICO');
        if (d.resumen !== undefined) el(cont, 'p', 'diagnostico__resumen', d.resumen);
        tarjetas(d.problemas, 'Lo que está pasando en tu empresa', (t, p) => {
            if (p.problema !== undefined) el(t, 'strong', '', p.problema);
            parrafo(t, 'Por qué pasa:', p.por_que_pasa);
            parrafo(t, 'Qué te cuesta:', p.que_te_cuesta);
        });
        tarjetas(d.procesos, 'Lo que te conviene automatizar', (t, p) => {
            const cabeza = el(t, 'div', 'diagnostico__tarjeta-cabeza');
            if (p.proceso !== undefined) el(cabeza, 'strong', '', p.proceso);
            if (['alta', 'media', 'baja'].includes(p.prioridad)) {
                el(cabeza, 'span', 'diagnostico__prioridad diagnostico__prioridad--' + p.prioridad, 'Prioridad ' + p.prioridad);
            }
            parrafo(t, '', p.como_funcionaria);
            parrafo(t, 'Qué ganas:', p.que_ganas);
        });
        tarjetas(d.sistemas, 'Lo que necesita tu empresa', (t, s) => {
            if (s.sistema !== undefined) el(t, 'strong', '', s.sistema);
            parrafo(t, 'Qué es:', s.que_es);
            parrafo(t, 'Por qué te sirve:', s.por_que);
        });
        if (d.primer_paso !== undefined) {
            el(cont, 'span', 'diagnostico__titulo', 'Tu primer paso');
            el(cont, 'p', 'diagnostico__resumen', d.primer_paso);
        }
        el(ultimo || cont, 'span', 'diagnostico__cursor').setAttribute('aria-hidden', 'true');
    }

    // Lee la respuesta del servidor línea por línea, según va llegando
    async function* eventos(respuesta) {
        const lector = respuesta.body.getReader();
        const decodificador = new TextDecoder();
        let resto = '';
        for (;;) {
            const { value, done } = await lector.read();
            resto += decodificador.decode(value || new Uint8Array(), { stream: !done });
            let corte;
            while ((corte = resto.indexOf('\n')) >= 0) {
                const linea = resto.slice(0, corte).trim();
                resto = resto.slice(corte + 1);
                if (linea) yield JSON.parse(linea);
            }
            if (done) {
                if (resto.trim()) yield JSON.parse(resto);
                return;
            }
        }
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
        ajustarCaja();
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
                ajustarCaja();
                mostrarError(error, datos.error);
                robot.modo = 'idle';
                return;
            }
            // Primera respuesta de la persona: empezó a usar el asistente
            if (window.hadmindEvento && chat.querySelectorAll('.asistente-msg--persona').length === 1) {
                window.hadmindEvento('asistente_iniciado');
            }
            alegrar();
            await escribir(datos.respuesta);
            if (datos.listo) pedirDatos();
        } catch (e) {
            pensando.remove();
            mio.remove();
            texto.value = contenido;
            ajustarCaja();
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
            // Mientras la IA piensa (antes de escribir) se ve este aviso; en
            // cuanto empieza a escribir, el diagnóstico aparece en su lugar.
            const pensando = document.createElement('div');
            pensando.className = 'asistente-msg asistente-msg--bot asistente-msg--pensando';
            pensando.textContent = 'Analizando tu caso. En unos segundos empiezo a escribir tu diagnóstico…';
            let vivo = null;
            try {
                const r = await fetch(seccion.dataset.urlDatos, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrf },
                    body: new FormData(form),
                });
                if (r.ok) {
                    burbuja.after(pensando);
                    bajar();
                    let json = '', final = null, fallo = null, dibujoPendiente = false;
                    for await (const ev of eventos(r)) {
                        if (ev.trozo) {
                            json += ev.trozo;
                            if (!vivo) {
                                vivo = document.createElement('div');
                                vivo.className = 'asistente-msg asistente-msg--bot asistente-msg--diagnostico';
                                pensando.replaceWith(vivo);
                                burbuja.hidden = true;  // el formulario ya cumplió
                                robot.modo = 'idle';
                            }
                            robot.hablaHasta = performance.now() + 400;
                            // Un dibujo por cuadro, aunque lleguen muchos pedazos juntos
                            if (!dibujoPendiente) {
                                dibujoPendiente = true;
                                requestAnimationFrame(() => {
                                    dibujoPendiente = false;
                                    if (final || fallo || !vivo.isConnected) return;
                                    const seguir = alFinal();
                                    dibujarDiagnostico(vivo, leerJSONParcial(json));
                                    if (seguir) chat.scrollTop = chat.scrollHeight;
                                });
                            }
                        } else if (ev.html) {
                            final = ev.html;
                        } else if (ev.error) {
                            fallo = ev.error;
                        }
                    }
                    if (!final) {
                        const e = new Error('Sin diagnóstico');
                        e.paraMostrar = fallo;  // mensaje del servidor, si lo hubo
                        throw e;
                    }
                    // Versión final (la misma, ya guardada) con el botón de WhatsApp
                    const seguir = alFinal();
                    const plantilla = document.createElement('template');
                    plantilla.innerHTML = final;
                    (vivo || pensando).replaceWith(plantilla.content);
                    burbuja.remove();
                    if (window.hadmindEvento) window.hadmindEvento('generate_lead', { metodo: 'asistente' });
                    cerrado.hidden = false;
                    alegrar();
                    if (seguir) bajar();
                    return;
                }
                const datos = await leer(r);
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
                // No se guardó nada: vuelve el formulario para reintentar
                robot.modo = 'idle';
                pensando.remove();
                if (vivo) vivo.remove();
                burbuja.hidden = false;
                mostrarError(errorDatos, err.paraMostrar || 'Se cortó la conexión. Revisa tu internet e intenta de nuevo.');
                bajar();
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
        ajustarCaja();
        robot.modo = 'idle';
        alegrar();
    }

    entrada.addEventListener('submit', (e) => {
        e.preventDefault();
        enviar(texto.value);
    });
    texto.addEventListener('input', ajustarCaja);
    // Enter envía (como en WhatsApp); Shift+Enter hace un salto de línea.
    // En celular Enter es salto de línea: allá se envía con el botón.
    texto.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth >= 768) {
            e.preventDefault();
            enviar(texto.value);
        }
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
