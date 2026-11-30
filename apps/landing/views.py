from datetime import date

from django.core.cache import cache
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_POST

from apps.blog.services import articulos_para_inicio
from apps.bots.views import contexto_seccion
from apps.crm.models import Contacto
from apps.crm.services import registrar_lead
from core.utils import huella_ip

from . import contenido
from .forms import ContactoForm

# Envíos del formulario de contacto por persona (huella de la IP) por hora
CONTACTOS_POR_HORA = 5


def home(request):
    return render(request, 'landing/home.html', {
        'metricas': contenido.METRICAS,
        'nosotros': contenido.NOSOTROS,
        'clientes': contenido.CLIENTES,
        'testimonio': contenido.TESTIMONIO,
        'motivos_consulta': contenido.MOTIVOS_CONSULTA,
        'origenes': contenido.ORIGENES,
        # Vacío si no hay nada publicado: la sección no se muestra.
        'articulos_bitacora': articulos_para_inicio(),
        'asistente': contexto_seccion(request),
    })


# Fecha desde la que rige la política de datos. Cambiarla al publicar una versión nueva.
VIGENCIA_PRIVACIDAD = date(2026, 12, 1)


def privacidad(request):
    return render(request, 'landing/privacidad.html', {'vigencia': VIGENCIA_PRIVACIDAD})


@require_POST
def contacto(request):
    """Recibe el formulario de contacto (fetch) y deja el lead en el CRM."""
    clave = f'contacto:{huella_ip(request)}'
    if cache.get(clave, 0) >= CONTACTOS_POR_HORA:
        return JsonResponse({'error': 'Ya recibimos varias consultas tuyas. Escríbenos por WhatsApp si es urgente.'},
                            status=429)

    form = ContactoForm(request.POST)
    if not form.is_valid():
        return JsonResponse({'errores': {campo: lista[0] for campo, lista in form.errors.items()}}, status=400)

    # A un robot se le responde "listo" para que no insista, pero no se guarda.
    if not form.es_robot():
        d = form.cleaned_data
        registrar_lead(
            empresa=d['empresa'], nombre=f"{d['nombre']} {d['apellido']}",
            telefono=d['telefono'], correo=d['correo'],
            ciudad=d['ciudad'] or d['ubicacion'],
            fuente=Contacto.Fuente.COTIZACION, notas=form.notas(),
        )
    # Cuenta por hora (en memoria de cada proceso: aproximado, suficiente aquí)
    cache.set(clave, cache.get(clave, 0) + 1, 60 * 60)
    return JsonResponse({'ok': True, 'nombre': form.cleaned_data['nombre']})
