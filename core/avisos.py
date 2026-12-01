"""Avisos por correo cuando algo falla en producción (error 500 del sitio, el
asistente sin poder hablar con OpenAI, etc.). Se configuran en LOGGING
(config/settings.py) y llegan a ADMINS.

Para no llenar el correo cuando un problema se repite (por ejemplo, OpenAI
caído durante una hora), el mismo aviso se manda máximo una vez cada
ESPERA_SEGUNDOS. La cuenta vive en la caché de cada proceso: con varios
procesos de gunicorn puede llegar uno por proceso, lo cual está bien.
"""
import hashlib

from django.core.cache import cache
from django.utils.log import AdminEmailHandler

ESPERA_SEGUNDOS = 30 * 60


class AvisoPorCorreo(AdminEmailHandler):
    def emit(self, record):
        # Mismo origen + mismo mensaje = mismo problema
        huella = hashlib.sha1(f'{record.name}:{record.getMessage()[:200]}'.encode()).hexdigest()
        if not cache.add(f'aviso-correo:{huella}', 1, ESPERA_SEGUNDOS):
            return  # ya se avisó hace poco
        super().emit(record)
