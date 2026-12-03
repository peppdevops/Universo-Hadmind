"""Llamadas a OpenAI. Sin librería extra: una petición HTTPS con JSON.

Se usa "Structured Outputs" (json_schema estricto): OpenAI garantiza que la
respuesta trae exactamente los campos pedidos, así el código no tiene que
adivinar qué escribió la IA.
"""
import json
import logging
import time
import urllib.error
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)

URL = 'https://api.openai.com/v1/chat/completions'

# Segundos que puede durar, en total, una respuesta en vivo (menos que los 90
# de gunicorn). BOT_TIEMPO_MAXIMO, en cambio, es la espera entre pedazo y pedazo.
TIEMPO_TOTAL_EN_VIVO = 80


class ErrorIA(Exception):
    """OpenAI no respondió o respondió algo inutilizable."""


def disponible():
    return bool(settings.OPENAI_API_KEY)


def _peticion(mensajes, nombre, esquema, max_tokens, en_vivo=False):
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
    if en_vivo:
        cuerpo['stream'] = True
    return urllib.request.Request(
        URL, data=json.dumps(cuerpo).encode(), method='POST',
        headers={'Authorization': f'Bearer {settings.OPENAI_API_KEY}', 'Content-Type': 'application/json'},
    )


def _abrir(peticion):
    try:
        return urllib.request.urlopen(peticion, timeout=settings.BOT_TIEMPO_MAXIMO)
    except urllib.error.HTTPError as error:
        # El detalle va al log del servidor, nunca a la persona.
        logger.error('OpenAI respondió %s: %s', error.code, error.read()[:500])
        raise ErrorIA(f'HTTP {error.code}') from error
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        logger.error('No se pudo hablar con OpenAI: %s', error)
        raise ErrorIA(str(error)) from error


def pedir_json_por_partes(mensajes, nombre, esquema, max_tokens=2000):
    """Como pedir_json, pero entrega el texto (JSON) a pedazos mientras la IA
    lo escribe, para mostrarlo en pantalla en vivo. Quien lo use junta los
    pedazos y, al final, los lee con json.loads.

    Tiene un tope total de tiempo: gunicorn corta a los 90 s
    (docker-compose.prod.yml) y es mejor fallar antes con un mensaje claro.
    """
    limite = time.monotonic() + TIEMPO_TOTAL_EN_VIVO
    with _abrir(_peticion(mensajes, nombre, esquema, max_tokens, en_vivo=True)) as respuesta:
        try:
            # OpenAI manda "eventos": líneas "data: {...}" y al final "data: [DONE]"
            for linea in respuesta:
                if time.monotonic() > limite:
                    raise ErrorIA('La respuesta tardó demasiado.')
                linea = linea.decode().strip()
                if not linea.startswith('data:'):
                    continue
                dato = linea[5:].strip()
                if dato == '[DONE]':
                    return
                eleccion = (json.loads(dato).get('choices') or [{}])[0]
                delta = eleccion.get('delta') or {}
                if delta.get('refusal'):
                    raise ErrorIA('OpenAI se negó a responder.')
                if delta.get('content'):
                    yield delta['content']
                if eleccion.get('finish_reason') == 'length':
                    raise ErrorIA('La respuesta se cortó (max_tokens).')
        except (OSError, ValueError, AttributeError, IndexError) as error:
            logger.error('Se cortó la respuesta de OpenAI: %s', error)
            raise ErrorIA(str(error)) from error


def pedir_json(mensajes, nombre, esquema, max_tokens=2000):
    """Envía la conversación y devuelve el objeto JSON que cumple `esquema`."""
    with _abrir(_peticion(mensajes, nombre, esquema, max_tokens)) as respuesta:
        try:
            datos = json.load(respuesta)
        except (OSError, ValueError) as error:
            logger.error('No se pudo leer la respuesta de OpenAI: %s', error)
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
