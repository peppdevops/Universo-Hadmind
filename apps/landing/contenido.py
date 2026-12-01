"""Contenido que solo usa la home. Lo compartido con otras páginas está en core/contenido.py."""

# Solo cifras que se puedan sostener. Cuando haya resultados medidos con clientes
# (horas ahorradas, proyectos entregados...), se cambian aquí.
METRICAS = [
    {'valor': '100%', 'texto': 'a la medida: cada sistema se diseña para tu proceso'},
    {'valor': '3x', 'texto': 'más rápido desde la idea hasta el sistema en producción'},
    {'valor': '24/7', 'texto': 'operación continua de flujos e integraciones'},
]

# Sección Nosotros: textos editables
NOSOTROS = {
    'titulo': 'Convertimos procesos complejos en sistemas simples',
    'parrafos': [
        'Somos un equipo de ingeniería y diseño que convierte procesos complejos en sistemas simples, inteligentes y listos para crecer.',
        'Queremos ser el aliado tecnológico de referencia en Latinoamérica para las empresas que quieren crecer con tecnología.',
    ],
    'titulo_clientes': 'Algunos de nuestros clientes',
}

# EJEMPLO: sustituir por clientes reales (con su permiso). 'logo' es la ruta dentro de static/
# (p. ej. 'landing/img/clientes/empresa.png'); sin logo se muestra el nombre. 'url' es opcional.
# Vacío = la sección no se muestra. Ejemplo:
# {'nombre': 'Empresa', 'logo': 'landing/img/clientes/empresa.png', 'url': 'https://...'},
CLIENTES = [
    {'nombre': 'Colchones Chaplin', 'logo': 'landing/img/clientes/colchones-chaplin.webp', 'url': ''},
    {'nombre': 'Robótica Educativa Métodos Activos', 'logo': 'landing/img/clientes/robotica-educativa.png', 'url': ''},
    {'nombre': 'Los Pasteles de Robert S.A.S.', 'logo': '', 'url': ''},
]

# None = no se muestra. Con permiso del cliente:
# {'cita': '...', 'autor': 'CARGO · EMPRESA'}
TESTIMONIO = None

# Opciones de los desplegables del formulario de contacto
MOTIVOS_CONSULTA = [
    'Nuevo proyecto',
    'Automatización con IA',
    'Cotización',
    'Soporte a un proyecto existente',
    'Alianzas',
    'Otro',
]

ORIGENES = ['Google', 'Redes sociales', 'Recomendación', 'Evento', 'Otro']
