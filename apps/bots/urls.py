from django.urls import path

from . import views

app_name = 'bots'

urlpatterns = [
    path('asistente/', views.asistente, name='asistente'),
    path('asistente/mensaje/', views.mensaje, name='mensaje'),
    path('asistente/datos/', views.datos, name='datos'),
    path('asistente/reiniciar/', views.reiniciar, name='reiniciar'),
]
