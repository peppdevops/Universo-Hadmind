"""Llamadas a OpenAI. Sin librería extra: una petición HTTPS con JSON.

Se usa "Structured Outputs" (json_schema estricto): OpenAI garantiza que la
respuesta trae exactamente los campos pedidos, así el código no tiene que
adivinar qué escribió la IA.
"""
import json
import logging
import urllib.error
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)

URL = 'https://api.openai.com/v1/chat/completions'


class ErrorIA(Exception):
    """OpenAI no respondió o respondió algo inutilizable."""


def disponible():
    return bool(settings.OPENAI_API_KEY)


def pedir_json(mensajes, nombre, esquema, max_tokens=2000):
    """Envía la conversación y devuelve el objeto JSON que cumple `esquema`."""
    if not disponible():
        raise ErrorIA('Falta OPENAI_API_KEY.')
    cuerpo = {
        'model': settings.BOT_MODELO,
        'messages': mensajes,
        'response_format': {
            'type': 'json_schema',
            'json_schema': {'name': nombre, 'strict': True, 'schema': esquema},
        },
        # El razonamiento cuenta dentro de este límite: se deja margen.
        'max_completion_tokens': max_tokens,
        # Poco razonamiento = respuesta más rápida y más barata. Para hacer
        # preguntas y un diagnóstico corto alcanza.
        'reasoning_effort': 'low',
    }
    peticion = urllib.request.Request(
        URL, data=json.dumps(cuerpo).encode(), method='POST',
        headers={'Authorization': f'Bearer {settings.OPENAI_API_KEY}', 'Content-Type': 'application/json'},
    )
    try:
        with urllib.request.urlopen(peticion, timeout=settings.BOT_TIEMPO_MAXIMO) as respuesta:
            datos = json.load(respuesta)
    except urllib.error.HTTPError as error:
        # El detalle va al log del servidor, nunca a la persona.
        logger.error('OpenAI respondió %s: %s', error.code, error.read()[:500])
        raise ErrorIA(f'HTTP {error.code}') from error
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        logger.error('No se pudo hablar con OpenAI: %s', error)
        raise ErrorIA(str(error)) from error

    try:
        eleccion = datos['choices'][0]
        if eleccion.get('finish_reason') == 'length':
            raise ErrorIA('La respuesta se cortó (max_tokens).')
        if eleccion['message'].get('refusal'):
            raise ErrorIA('OpenAI se negó a responder.')
        return json.loads(eleccion['message']['content'])
    except (KeyError, IndexError, TypeError, ValueError) as error:
        logger.error('Respuesta de OpenAI inesperada: %s', str(datos)[:500])
        raise ErrorIA('Respuesta inesperada.') from error
