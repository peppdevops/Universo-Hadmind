from django.db import connection
from django.http import HttpResponse
from django.shortcuts import redirect
from django.templatetags.static import static
from django.urls import reverse


def salud(request):
    """/salud/ para el chequeo de Docker: responde "ok" si la app y la base de
    datos funcionan. No usa la página de inicio porque con el aviso de
    remodelación esa responde 503 y Docker creería que la app está caída."""
    try:
        connection.ensure_connection()
    except Exception:
        return HttpResponse('sin base de datos', status=503, content_type='text/plain')
    return HttpResponse('ok', content_type='text/plain')


def favicon(request):
    """/favicon.ico: los navegadores lo piden solos, sin mirar el HTML. La
    dirección se calcula en cada visita (no al arrancar) porque en producción
    el archivo lleva un código de versión en el nombre."""
    return redirect(static('favicon/favicon.ico'), permanent=True)


# Lo que no debe aparecer en Google. El admin NO se nombra: su dirección es
# secreta (ADMIN_URL) y ponerla aquí la publicaría. Sus páginas ya piden login.
# Las imágenes (/media/) NO se bloquean: WhatsApp, LinkedIn y X las necesitan
# para la vista previa al compartir un artículo.
NO_INDEXAR = ['/cuenta/', '/api/', '/asistente/', '/contacto/', '/bitacora/revisar/']


def robots(request):
    """/robots.txt: deja pasar a los buscadores y les indica el sitemap."""
    lineas = ['User-agent: *', *(f'Disallow: {ruta}' for ruta in NO_INDEXAR), '',
              f"Sitemap: {request.build_absolute_uri(reverse('sitemap'))}"]
    return HttpResponse('\n'.join(lineas) + '\n', content_type='text/plain')
