"""sitemap.xml: las páginas públicas que Google debe conocer.

Nada interno (admin, CRM, login, revisión de la Bitácora, API) va aquí.
"""
from django.conf import settings
from django.contrib.sitemaps import Sitemap
from django.urls import reverse

from apps.blog.models import Articulo

# En el VPS el sitio va por https (Nginx). En desarrollo, http.
PROTOCOLO = 'http' if settings.DEBUG else 'https'


class PaginasSitemap(Sitemap):
    protocol = PROTOCOLO

    def items(self):
        return [('landing:home', 1.0, 'weekly'), ('blog:lista', 0.8, 'weekly'), ('landing:privacidad', 0.2, 'yearly')]

    def location(self, item):
        return reverse(item[0])

    def priority(self, item):
        return item[1]

    def changefreq(self, item):
        return item[2]


class BitacoraSitemap(Sitemap):
    protocol = PROTOCOLO
    changefreq = 'monthly'
    priority = 0.6

    def items(self):
        return Articulo.objects.publicados()

    def location(self, articulo):
        return reverse('blog:detalle', args=[articulo.slug])

    def lastmod(self, articulo):
        return articulo.actualizado


SITEMAPS = {'paginas': PaginasSitemap, 'bitacora': BitacoraSitemap}
