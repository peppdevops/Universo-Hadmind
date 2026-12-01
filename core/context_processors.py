from django.conf import settings
from django.urls import reverse

from . import contenido


def hay_bitacora():
    from apps.blog.models import Articulo
    return Articulo.objects.publicados().exists()


def sitio(request):
    """Expone el contenido compartido como {{ sitio.* }} en todas las plantillas."""
    home = reverse('landing:home')
    menu = []
    for i, (id_, etiqueta, *url) in enumerate(contenido.MENU, start=1):
        if url:
            href = reverse(url[0])
        elif id_ == 'bitacora' and not hay_bitacora():
            # Sin artículos la sección no se muestra: mejor su página que un ancla vacía
            href = reverse('blog:lista')
        else:
            href = home if id_ == 'inicio' else f'{home}#{id_}'
        menu.append({'num': f'{i:02d}', 'etiqueta': etiqueta, 'href': href})
    return {
        'sitio': {
            'contacto': contenido.CONTACTO,
            'menu': menu,
            'servicios': contenido.SERVICIOS,
            # Para la franja que avisa al equipo que el sitio está oculto
            'en_remodelacion': settings.SITIO_EN_REMODELACION,
            # Dirección pública sin "/" final, para enlaces completos (vista
            # previa al compartir). Sin SITIO_URL, la de la petición.
            'url_base': settings.SITIO_URL or request.build_absolute_uri('/').rstrip('/'),
            # Google Analytics: no se cuenta al equipo (sus visitas inflarían los números)
            # (getattr: algunas páginas de error se dibujan sin pasar por la sesión)
            'analitica_id': '' if getattr(getattr(request, 'user', None), 'is_staff', False) else settings.GOOGLE_ANALYTICS_ID,
        },
    }


def unfold_en_cuenta(request):
    """Las pantallas de login y de verificación en 2 pasos (/cuenta/) usan la
    plantilla de login de unfold, que necesita los datos del admin (colores,
    título, estilos). Fuera de /cuenta/ no añade nada."""
    if not request.path.startswith('/cuenta/'):
        return {}
    from django.contrib import admin
    return admin.site.each_context(request)
