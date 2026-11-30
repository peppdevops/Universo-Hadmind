import uuid

from django.db import models


class Conversacion(models.Model):
    """Una charla de diagnóstico con el asistente de /asistente/.

    Se guarda toda la conversación para poder leerla en el admin y mejorar
    las preguntas del bot. Los datos de la persona NO van aquí: quedan en el
    contacto del CRM que se crea al final.
    """

    class Estado(models.TextChoices):
        CHARLA = 'charla', 'Conversando'
        DATOS = 'datos', 'Esperando datos'
        TERMINADA = 'terminada', 'Diagnóstico entregado'

    # UUID: el id va en la sesión del navegador; que no se pueda adivinar.
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    estado = models.CharField('estado', max_length=10, choices=Estado.choices, default=Estado.CHARLA)
    # [{"rol": "bot" | "persona", "texto": "..."}]
    mensajes = models.JSONField('mensajes', default=list)
    diagnostico = models.JSONField('diagnóstico', null=True, blank=True)
    # Huella de la IP (no la IP): sirve para el límite de conversaciones por
    # hora sin guardar un dato personal más.
    huella_ip = models.CharField('huella de la IP', max_length=64, db_index=True)
    contacto = models.ForeignKey(
        'crm.Contacto', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='conversaciones_bot', verbose_name='contacto en el CRM',
    )
    creada = models.DateTimeField('creada', auto_now_add=True, db_index=True)
    actualizada = models.DateTimeField('actualizada', auto_now=True)

    class Meta:
        verbose_name = 'conversación'
        verbose_name_plural = 'conversaciones'
        ordering = ['-creada']

    def __str__(self):
        if self.contacto_id:
            return f'{self.contacto} · {self.creada:%Y-%m-%d %H:%M}'
        return f'Conversación {self.creada:%Y-%m-%d %H:%M}'

    def mensajes_de_la_persona(self):
        return sum(1 for m in self.mensajes if m['rol'] == 'persona')
