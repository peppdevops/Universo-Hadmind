from django import forms

from core.utils import TelefonoInvalido, normalizar_correo, normalizar_telefono


class DatosForm(forms.Form):
    """Datos que la persona deja para ver su diagnóstico."""

    nombre = forms.CharField(label='Tu nombre', max_length=150)
    empresa = forms.CharField(label='Empresa', max_length=200)
    telefono = forms.CharField(label='WhatsApp', max_length=30, required=False)
    correo = forms.EmailField(label='Correo', required=False)
    acepta = forms.BooleanField(
        label='Autorizo a HADMIND a tratar mis datos para contactarme sobre este diagnóstico (Ley 1581 de 2012).',
        error_messages={'required': 'Debes autorizar el tratamiento de tus datos para continuar.'},
    )

    def clean_telefono(self):
        try:
            return normalizar_telefono(self.cleaned_data['telefono'])
        except TelefonoInvalido:
            raise forms.ValidationError('Escribe un número válido, por ejemplo 300 123 4567.')

    def clean_correo(self):
        return normalizar_correo(self.cleaned_data['correo'])

    def clean(self):
        datos = super().clean()
        if not datos.get('telefono') and not datos.get('correo') and not self.errors.get('telefono'):
            raise forms.ValidationError('Déjanos tu WhatsApp o tu correo para poder contactarte.')
        return datos
