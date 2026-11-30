"""Tests del asistente. La IA se simula: los tests no llaman a OpenAI."""
import json
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from apps.crm.models import Contacto

from . import ia, services
from .models import Conversacion

DIAGNOSTICO = {
    'resumen': 'Panadería con 8 personas que toma pedidos por WhatsApp.',
    'procesos': [{'proceso': 'Pedidos por WhatsApp', 'como_ayuda': 'Menos errores.', 'prioridad': 'alta'}],
    'sistemas': [{'sistema': 'Bot de WhatsApp con IA', 'por_que': 'Toma pedidos solo.'}],
    'primer_paso': 'Ordenar el catálogo.',
    'rubro': 'Panadería',
    'ciudad': 'Medellín',
    'nota_equipo': 'Urgente: pierden pedidos los fines de semana.',
}

DATOS = {
    'nombre': 'Ana Pérez', 'empresa': 'Pan de Ana', 'telefono': '300 123 4567',
    'correo': 'ana@pan.co', 'acepta': 'on',
}


def turno(respuesta='¿Y cuántas personas son?', listo=False):
    return {'respuesta': respuesta, 'listo': listo}


@override_settings(OPENAI_API_KEY='clave-de-prueba')
class AsistenteTests(TestCase):
    def enviar(self, texto='Somos una panadería'):
        return self.client.post(reverse('bots:mensaje'), json.dumps({'texto': texto}),
                                content_type='application/json')

    def test_seccion_en_la_landing_con_saludo(self):
        r = self.client.get(reverse('landing:home'))
        self.assertContains(r, 'id="asistente"')
        self.assertContains(r, 'Cuéntame qué necesita tu empresa')
        self.assertContains(r, 'Un bot para WhatsApp')  # sugerencias
        # Abrir la página no crea nada ni gasta OpenAI
        self.assertFalse(Conversacion.objects.exists())

    def test_direccion_asistente_lleva_a_la_seccion(self):
        r = self.client.get(reverse('bots:asistente'))
        self.assertRedirects(r, reverse('landing:home') + '#asistente', fetch_redirect_response=False)

    @mock.patch.object(ia, 'pedir_json', return_value=turno())
    def test_mensaje_crea_conversacion_y_responde(self, pedir):
        r = self.enviar()
        self.assertEqual(r.json(), {'respuesta': '¿Y cuántas personas son?', 'listo': False})
        conversacion = Conversacion.objects.get()
        self.assertEqual([m['rol'] for m in conversacion.mensajes], ['bot', 'persona', 'bot'])
        # La IA recibe las instrucciones primero y luego la charla
        enviados = pedir.call_args.args[0]
        self.assertEqual(enviados[0]['role'], 'developer')
        self.assertEqual(enviados[-1], {'role': 'user', 'content': 'Somos una panadería'})

    @mock.patch.object(ia, 'pedir_json', return_value=turno(listo=True))
    def test_listo_pasa_a_pedir_datos(self, _):
        # Al terminar siempre dice la misma frase corta (no lo que escriba la IA)
        self.assertEqual(self.enviar().json(), {'respuesta': services.CIERRE, 'listo': True})
        self.assertEqual(Conversacion.objects.get().estado, Conversacion.Estado.DATOS)
        # Ya no acepta más charla: debe dejar los datos
        self.assertEqual(self.enviar().status_code, 429)

    @mock.patch.object(ia, 'pedir_json', side_effect=ia.ErrorIA('caído'))
    def test_falla_de_openai_no_guarda_el_mensaje(self, _):
        r = self.enviar()
        self.assertEqual(r.status_code, 502)
        self.assertEqual(len(Conversacion.objects.get().mensajes), 1)  # solo el saludo

    def test_mensaje_muy_largo(self):
        r = self.enviar('a' * (services.MAX_CARACTERES + 1))
        self.assertEqual(r.status_code, 429)

    @mock.patch.object(ia, 'pedir_json', return_value=turno())
    def test_al_llegar_al_maximo_termina_solo(self, pedir):
        conversacion = Conversacion.objects.create(
            huella_ip='x', mensajes=[{'rol': 'persona', 'texto': 'hola'}] * (services.MAX_MENSAJES - 1))
        session = self.client.session
        session['bot_conversacion'] = str(conversacion.pk)
        session.save()
        r = self.enviar().json()
        self.assertEqual(r, {'respuesta': services.CIERRE, 'listo': True})
        pedir.assert_not_called()  # al tope no se gasta OpenAI

    @mock.patch.object(ia, 'pedir_json', return_value=turno())
    def test_limite_de_conversaciones_por_hora(self, _):
        for _ in range(services.CONVERSACIONES_POR_HORA):
            self.client.post(reverse('bots:reiniciar'))
            self.assertEqual(self.enviar().status_code, 200)
        self.client.post(reverse('bots:reiniciar'))
        r = self.enviar()
        self.assertEqual(r.status_code, 429)
        self.assertIn('última hora', r.json()['error'])

    @override_settings(OPENAI_API_KEY='')
    def test_sin_clave_no_disponible(self):
        self.assertContains(self.client.get(reverse('landing:home')), 'no está disponible')
        self.assertEqual(self.enviar().status_code, 503)


@override_settings(OPENAI_API_KEY='clave-de-prueba')
class DiagnosticoTests(TestCase):
    def setUp(self):
        self.conversacion = Conversacion.objects.create(
            huella_ip='x', estado=Conversacion.Estado.DATOS,
            mensajes=[{'rol': 'bot', 'texto': services.SALUDO}, {'rol': 'persona', 'texto': 'Panadería'}],
        )
        session = self.client.session
        session['bot_conversacion'] = str(self.conversacion.pk)
        session.save()

    @mock.patch.object(ia, 'pedir_json', return_value=DIAGNOSTICO)
    def test_datos_crean_lead_y_muestran_diagnostico(self, _):
        r = self.client.post(reverse('bots:datos'), DATOS)
        self.assertEqual(r.status_code, 200)
        self.assertIn('Bot de WhatsApp con IA', r.json()['html'])
        self.assertIn('wa.me', r.json()['html'])

        contacto = Contacto.objects.get()
        self.assertEqual(contacto.fuente, Contacto.Fuente.BOT)
        self.assertEqual(contacto.telefono, '+573001234567')
        self.assertEqual(contacto.rubro, 'Panadería')
        self.assertIsNotNone(contacto.proxima_llamada)
        self.assertIn('pierden pedidos', contacto.notas)   # nota para el equipo
        self.assertIn('Cliente: Panadería', contacto.notas)  # la charla

        self.conversacion.refresh_from_db()
        self.assertEqual(self.conversacion.estado, Conversacion.Estado.TERMINADA)
        self.assertEqual(self.conversacion.contacto, contacto)
        # Al volver a la página se sigue viendo el diagnóstico
        self.assertContains(self.client.get(reverse('landing:home')), 'Tu primer paso')

    @mock.patch.object(ia, 'pedir_json', return_value=DIAGNOSTICO)
    def test_contacto_existente_no_se_duplica(self, _):
        existente = Contacto.objects.create(empresa='Pan de Ana SAS', telefono='3001234567', notas='Nota vieja')
        self.client.post(reverse('bots:datos'), {**DATOS, 'correo': ''})
        self.assertEqual(Contacto.objects.count(), 1)
        existente.refresh_from_db()
        self.assertEqual(existente.empresa, 'Pan de Ana SAS')  # no se pisa
        self.assertIn('Nota vieja', existente.notas)
        self.assertIn('Asistente IA', existente.notas)

    @mock.patch.object(ia, 'pedir_json')
    def test_sin_autorizacion_no_sigue(self, pedir):
        r = self.client.post(reverse('bots:datos'), {**DATOS, 'acepta': ''})
        self.assertEqual(r.status_code, 400)
        self.assertIn('acepta', r.json()['errores'])
        pedir.assert_not_called()
        self.assertFalse(Contacto.objects.exists())

    @mock.patch.object(ia, 'pedir_json')
    def test_necesita_telefono_o_correo(self, pedir):
        r = self.client.post(reverse('bots:datos'), {**DATOS, 'telefono': '', 'correo': ''})
        self.assertEqual(r.status_code, 400)
        pedir.assert_not_called()

    @mock.patch.object(ia, 'pedir_json', side_effect=ia.ErrorIA('caído'))
    def test_falla_del_diagnostico_permite_reintentar(self, _):
        r = self.client.post(reverse('bots:datos'), DATOS)
        self.assertEqual(r.status_code, 502)
        self.conversacion.refresh_from_db()
        self.assertEqual(self.conversacion.estado, Conversacion.Estado.DATOS)

    def test_datos_sin_haber_conversado(self):
        r = self.client.post(reverse('bots:reiniciar'), HTTP_X_REQUESTED_WITH='fetch')
        self.assertEqual(r.status_code, 204)
        self.assertEqual(self.client.post(reverse('bots:datos'), DATOS).status_code, 400)

    @mock.patch.object(ia, 'pedir_json')
    def test_pidiendo_datos_al_recargar_sigue_el_formulario(self, _):
        self.assertContains(self.client.get(reverse('landing:home')), 'data-burbuja-datos')


class SitioTests(TestCase):
    @override_settings(SITIO_EN_REMODELACION=True)
    def test_con_aviso_de_remodelacion_solo_el_equipo(self):
        self.assertEqual(self.client.get(reverse('landing:home')).status_code, 503)
        self.assertEqual(self.client.post(reverse('bots:mensaje'), '{}', content_type='application/json').status_code, 503)
        staff = get_user_model().objects.create_user('equipo', password='x', is_staff=True)
        self.client.force_login(staff)
        self.assertContains(self.client.get(reverse('landing:home')), 'id="asistente"')

    def test_menu_lleva_a_la_seccion(self):
        self.assertContains(self.client.get(reverse('blog:lista')), '/#asistente')


class IaTests(TestCase):
    @override_settings(OPENAI_API_KEY='k', BOT_MODELO='gpt-5-mini')
    def test_lee_la_respuesta_json(self):
        respuesta = mock.MagicMock()
        respuesta.__enter__.return_value = respuesta
        cuerpo = {'choices': [{'finish_reason': 'stop', 'message': {'content': '{"respuesta": "Hola", "listo": false}'}}]}
        with mock.patch('urllib.request.urlopen', return_value=respuesta), \
                mock.patch('json.load', return_value=cuerpo):
            self.assertEqual(ia.pedir_json([], 'turno', services.ESQUEMA_CHARLA), {'respuesta': 'Hola', 'listo': False})

    @override_settings(OPENAI_API_KEY='')
    def test_sin_clave_error(self):
        with self.assertRaises(ia.ErrorIA):
            ia.pedir_json([], 'x', {})
