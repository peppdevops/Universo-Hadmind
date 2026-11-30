from django import forms

from core.utils import TelefonoInvalido, normalizar_correo, normalizar_telefono

from . import contenido


class ContactoForm(forms.Form):
    """Formulario de contacto de la landing. Lo que llega entra al CRM."""

    motivo = forms.ChoiceField(choices=[(m, m) for m in contenido.MOTIVOS_CONSULTA])
    nombre = forms.CharField(max_length=75)
    apellido = forms.CharField(max_length=75)
    correo = forms.EmailField()
    telefono = forms.CharField(max_length=30)
    empresa = forms.CharField(max_length=200)
    cargo = forms.CharField(max_length=100, required=False)
    ubicacion = forms.CharField(max_length=100)
    ciudad = forms.CharField(max_length=100, required=False)
    consulta = forms.CharField(max_length=3000)
    origen = forms.ChoiceField(choices=[(o, o) for o in contenido.ORIGENES])
    acepta = forms.BooleanField(error_messages={
        'required': 'Debes autorizar el tratamiento de tus datos para enviar la consulta.',
    })
    # Trampa para robots: el campo está oculto, una persona nunca lo llena.
    sitio_web = forms.CharField(required=False)

    def clean_telefono(self):
        try:
            return normalizar_telefono(self.cleaned_data['telefono'])
        except TelefonoInvalido:
            raise forms.ValidationError('Escribe un teléfono válido, por ejemplo 300 123 4567 (o con +código de país).')

    def clean_correo(self):
        return normalizar_correo(self.cleaned_data['correo'])

    def es_robot(self):
        return bool(self.cleaned_data.get('sitio_web'))

    def notas(self):
        d = self.cleaned_data
        lineas = [
            f'--- Formulario de contacto · {d["motivo"]} ---',
            f'Cargo: {d["cargo"]}' if d['cargo'] else '',
            f'Ubicación: {d["ubicacion"]}' + (f', {d["ciudad"]}' if d['ciudad'] else ''),
            f'Nos conoció por: {d["origen"]}',
            '',
            'Consulta:',
            d['consulta'],
        ]
        return '\n'.join(linea for i, linea in enumerate(lineas) if linea or i >= 4)
