from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from apps.crm.models import Contacto

from .views import CONTACTOS_POR_HORA


class HomeTests(TestCase):
    def test_home_responde(self):
        response = self.client.get(reverse('landing:home'))
        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, 'landing/home.html')

    def test_home_incluye_header_y_menu(self):
        response = self.client.get(reverse('landing:home'))
        self.assertTemplateUsed(response, 'partials/_header.html')
        self.assertTemplateUsed(response, 'partials/_menu.html')
        self.assertContains(response, 'href="/#servicios"')

    def test_home_muestra_metricas_con_valor_final(self):
        response = self.client.get(reverse('landing:home'))
        self.assertContains(response, 'data-metrica-valor="24/7">24/7</div>', html=False)

    def test_home_sin_ejemplos_del_boceto(self):
        response = self.client.get(reverse('landing:home'))
        for ejemplo in ('70%', 'Cliente 1', 'NOMBRE DE LA EMPRESA', 'class="testimonio"', 'data-clientes'):
            self.assertNotContains(response, ejemplo)

    def test_home_incluye_todas_las_secciones(self):
        response = self.client.get(reverse('landing:home'))
        for seccion in ('inicio', 'nosotros', 'servicios', 'contacto', 'ubicaciones'):
            self.assertContains(response, f'id="{seccion}"')

    def test_formulario_de_contacto_tiene_campos_obligatorios(self):
        response = self.client.get(reverse('landing:home'))
        for campo in ('motivo', 'nombre', 'apellido', 'correo', 'telefono', 'empresa', 'ubicacion', 'consulta', 'origen'):
            self.assertContains(response, f'name="{campo}"')
        self.assertContains(response, 'action="/contacto/"')

    def test_home_incluye_footer(self):
        response = self.client.get(reverse('landing:home'))
        self.assertTemplateUsed(response, 'partials/_footer.html')
        self.assertContains(response, 'Landing pages')
        self.assertContains(response, 'href="https://wa.me/')


FORMULARIO = {
    'motivo': 'Cotización', 'nombre': 'Ana', 'apellido': 'Pérez', 'correo': 'Ana@Pan.co',
    'telefono': '300 123 4567', 'empresa': 'Pan de Ana', 'cargo': 'Gerente', 'ubicacion': 'Colombia',
    'ciudad': 'Medellín', 'consulta': 'Quiero un sistema de inventario.', 'origen': 'Google', 'acepta': 'on',
}


class FormularioContactoTests(TestCase):
    def setUp(self):
        cache.clear()

    def enviar(self, **cambios):
        return self.client.post(reverse('landing:contacto'), {**FORMULARIO, **cambios})

    def test_crea_el_lead_en_el_crm(self):
        r = self.enviar()
        self.assertEqual(r.json(), {'ok': True, 'nombre': 'Ana'})
        c = Contacto.objects.get()
        self.assertEqual(c.fuente, Contacto.Fuente.COTIZACION)
        self.assertEqual((c.empresa, c.nombre_contacto, c.telefono, c.correo, c.ciudad),
                         ('Pan de Ana', 'Ana Pérez', '+573001234567', 'ana@pan.co', 'Medellín'))
        self.assertIsNotNone(c.proxima_llamada)  # sale en la agenda de hoy
        self.assertIn('Quiero un sistema de inventario.', c.notas)
        self.assertIn('Cotización', c.notas)

    def test_contacto_existente_no_se_duplica(self):
        Contacto.objects.create(empresa='Pan SAS', correo='ana@pan.co', notas='Nota vieja')
        self.enviar(telefono='311 000 0000')
        self.assertEqual(Contacto.objects.count(), 1)
        c = Contacto.objects.get()
        self.assertEqual(c.empresa, 'Pan SAS')
        self.assertIn('Nota vieja', c.notas)
        self.assertIn('Formulario de contacto', c.notas)

    def test_sin_autorizacion_no_guarda(self):
        r = self.enviar(acepta='')
        self.assertEqual(r.status_code, 400)
        self.assertIn('acepta', r.json()['errores'])
        self.assertFalse(Contacto.objects.exists())

    def test_telefono_invalido(self):
        r = self.enviar(telefono='123')
        self.assertIn('telefono', r.json()['errores'])

    def test_robot_que_llena_la_trampa_no_se_guarda(self):
        r = self.enviar(sitio_web='http://spam.example')
        self.assertEqual(r.status_code, 200)  # se le dice "listo" para que no insista
        self.assertFalse(Contacto.objects.exists())

    def test_limite_por_hora(self):
        for i in range(CONTACTOS_POR_HORA):
            self.assertEqual(self.enviar(telefono=f'30012345{i:02d}', correo=f'a{i}@x.co').status_code, 200)
        self.assertEqual(self.enviar(telefono='3009999999', correo='z@x.co').status_code, 429)


class SeoTests(TestCase):
    def test_robots_no_menciona_el_admin_y_apunta_al_sitemap(self):
        texto = self.client.get('/robots.txt').content.decode()
        self.assertIn('Disallow: /cuenta/', texto)
        self.assertIn('Sitemap: http://testserver/sitemap.xml', texto)
        self.assertNotIn('admin', texto)

    def test_sitemap_lista_paginas_publicas(self):
        r = self.client.get('/sitemap.xml')
        self.assertContains(r, '://testserver/</loc>')
        self.assertContains(r, '/bitacora/</loc>')

    def test_vista_previa_al_compartir(self):
        r = self.client.get(reverse('landing:home'))
        self.assertContains(r, 'og:image" content="http://')
        self.assertContains(r, 'compartir')

    def test_index_html_del_sitio_viejo_redirige(self):
        r = self.client.get('/index.html')
        self.assertRedirects(r, reverse('landing:home'), status_code=301)

    @override_settings(DEBUG=False)
    def test_pagina_404_con_diseno(self):
        r = self.client.get('/no-existe/')
        self.assertEqual(r.status_code, 404)
        self.assertContains(r, 'No encontramos esta página', status_code=404)


class PrivacidadTests(TestCase):
    def test_pagina_de_politica_de_datos(self):
        r = self.client.get(reverse('landing:privacidad'))
        self.assertContains(r, 'Política de tratamiento de datos personales')
        self.assertContains(r, 'OpenAI')       # se informa el envío al asistente
        self.assertContains(r, '10 días hábiles')
        self.assertContains(r, '1 de diciembre de 2026')

    def test_enlazada_desde_el_pie_el_formulario_y_el_asistente(self):
        html = self.client.get(reverse('landing:home')).content.decode()
        # pie + formulario de contacto + formulario de datos del bot (en <template>)
        self.assertGreaterEqual(html.count('href="/privacidad/"'), 3)
