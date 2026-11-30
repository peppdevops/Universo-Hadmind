from django.contrib import admin
from django.urls import reverse
from django.utils.html import format_html, format_html_join
from unfold.admin import ModelAdmin
from unfold.decorators import display

from .models import Conversacion


@admin.register(Conversacion)
class ConversacionAdmin(ModelAdmin):
    """Solo lectura: sirve para leer las charlas y mejorar las preguntas del bot."""

    list_display = ['creada', 'col_estado', 'col_contacto', 'col_mensajes']
    list_filter = ['estado']
    list_per_page = 25
    fields = ['creada', 'estado', 'enlace_contacto', 'charla']
    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    @display(description='Estado', ordering='estado', label={
        Conversacion.Estado.CHARLA.label: 'info',
        Conversacion.Estado.DATOS.label: 'warning',
        Conversacion.Estado.TERMINADA.label: 'success',
    })
    def col_estado(self, obj):
        return obj.get_estado_display()

    @display(description='Contacto')
    def col_contacto(self, obj):
        return obj.contacto or '—'

    @display(description='Mensajes')
    def col_mensajes(self, obj):
        return obj.mensajes_de_la_persona()

    @display(description='Contacto en el CRM')
    def enlace_contacto(self, obj):
        if not obj.contacto_id:
            return '—'
        url = reverse('admin:crm_contacto_change', args=[obj.contacto_id])
        return format_html('<a class="text-primary-600 underline" href="{}">{}</a>', url, obj.contacto)

    @display(description='Conversación')
    def charla(self, obj):
        return format_html(
            '<div style="max-width:720px">{}</div>',
            format_html_join(
                '', '<p style="margin:0 0 10px"><strong>{}:</strong> {}</p>',
                (('Bot' if m['rol'] == 'bot' else 'Persona', m['texto']) for m in obj.mensajes),
            ),
        )
