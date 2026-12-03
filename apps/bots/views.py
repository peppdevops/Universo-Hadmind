import json
from urllib.parse import quote

from django.http import HttpResponse, JsonResponse, StreamingHttpResponse
from django.shortcuts import redirect
from django.template.loader import render_to_string
from django.urls import reverse
from django.views.decorators.http import require_POST

from core import contenido

from . import ia, services
from .forms import DatosForm
from .models import Conversacion

ERROR_IA = 'El asistente no pudo responder en este momento. Intenta de nuevo en un minuto.'


def _whatsapp(conversacion=None):
    empresa = conversacion.contacto.empresa if conversacion and conversacion.contacto_id else ''
    if conversacion and conversacion.estado == Conversacion.Estado.TERMINADA:
        texto = f'Hola, hice el diagnóstico en la web{f" ({empresa})" if empresa else ""} y quiero hablar con ustedes.'
    else:
        texto = 'Hola HADMIND, quiero hablar sobre un proyecto.'
    return f"{contenido.CONTACTO['whatsapp_url']}?text={quote(texto)}"


def contexto_seccion(request):
    """Lo que necesita la sección del asistente en la landing. Si la persona
    ya conversaba (misma sesión), se le muestra la charla donde la dejó."""
    conversacion = services.conversacion_de_sesion(request)
    terminada = conversacion and conversacion.estado == Conversacion.Estado.TERMINADA
    return {
        'disponible': ia.disponible(),
        'estado': conversacion.estado if conversacion else '',
        'mensajes': conversacion.mensajes if conversacion else [{'rol': 'bot', 'texto': services.SALUDO}],
        'diagnostico': conversacion.diagnostico if terminada else None,
        'whatsapp': _whatsapp(conversacion),
        'saludo': services.SALUDO,
        'sugerencias': services.SUGERENCIAS,
        'max_caracteres': services.MAX_CARACTERES,
    }


def asistente(request):
    """/asistente/ lleva a la sección del asistente en la landing."""
    return redirect(reverse('landing:home') + '#asistente')


@require_POST
def mensaje(request):
    if not ia.disponible():
        return JsonResponse({'error': ERROR_IA}, status=503)
    try:
        texto = json.loads(request.body).get('texto', '')
    except (ValueError, AttributeError):
        return JsonResponse({'error': 'Mensaje no válido.'}, status=400)

    try:
        conversacion = services.conversacion_de_sesion(request)
        if conversacion is None or conversacion.estado == Conversacion.Estado.TERMINADA:
            conversacion = services.nueva_conversacion(request)
        respuesta, listo = services.responder(conversacion, texto)
    except services.Limite as limite:
        return JsonResponse({'error': str(limite)}, status=429)
    except ia.ErrorIA:
        return JsonResponse({'error': ERROR_IA}, status=502)
    return JsonResponse({'respuesta': respuesta, 'listo': listo})


@require_POST
def datos(request):
    conversacion = services.conversacion_de_sesion(request)
    if conversacion is None or conversacion.estado != Conversacion.Estado.DATOS:
        return JsonResponse({'error': 'Primero conversa con el asistente.'}, status=400)

    form = DatosForm(request.POST)
    if not form.is_valid():
        return JsonResponse({'errores': {campo: lista[0] for campo, lista in form.errors.items()}}, status=400)

    def linea(dato):
        return json.dumps(dato, ensure_ascii=False) + '\n'

    def en_vivo():
        """Una línea JSON por evento: {"trozo"} mientras la IA escribe (la
        página lo dibuja en vivo), y al final {"html"} con el diagnóstico ya
        guardado, o {"error"} si falló (no se guarda nada: puede reintentar)."""
        texto, enviado = '', 0
        try:
            for trozo in services.diagnosticar_por_partes(conversacion):
                texto += trozo
                # La nota interna para el equipo no sale del servidor
                visible = services.parte_visible(texto)
                if len(visible) > enviado:
                    yield linea({'trozo': visible[enviado:]})
                    enviado = len(visible)
            diagnostico = services.leer_diagnostico(texto)
        except ia.ErrorIA:
            yield linea({'error': ERROR_IA})
            return
        services.guardar_lead(conversacion, form.cleaned_data, diagnostico)
        yield linea({'html': render_to_string('bots/_diagnostico.html', {
            'diagnostico': diagnostico, 'whatsapp': _whatsapp(conversacion),
        }, request=request)})

    respuesta = StreamingHttpResponse(en_vivo(), content_type='application/x-ndjson; charset=utf-8')
    # Que Nginx no junte la respuesta antes de pasarla: se vería toda de golpe
    respuesta['X-Accel-Buffering'] = 'no'
    respuesta['Cache-Control'] = 'no-cache'
    return respuesta


@require_POST
def reiniciar(request):
    services.olvidar_conversacion(request)
    # Desde el chat (fetch) basta con "listo"; sin JavaScript, vuelve a la sección.
    if request.headers.get('X-Requested-With') == 'fetch':
        return HttpResponse(status=204)
    return redirect(reverse('landing:home') + '#asistente')
