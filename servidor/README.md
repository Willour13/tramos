# Buzón de tRamos

Servidor mínimo para enviar rutas entre contactos de tRamos. Funciona en Cloudflare Workers con una base de datos D1, dentro del plan gratuito.

[![Instalar en Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Willour13/tramos/tree/main/servidor)

## Qué guarda

- Un identificador aleatorio por buzón y la huella de la clave que permite leerlo.
- Los mensajes pendientes, cifrados en el dispositivo de quien los envía. El servidor no puede leer nombres, rutas ni notas.
- Una tarjeta de contacto por buzón, cifrada con el código que su dueño da a sus contactos. El servidor no recibe ese código.

Un mensaje se borra al recogerlo o a los 30 días. Un buzón se borra cuando lo pide su dueño o tras 400 días sin usarse. No se guardan direcciones IP ni registros de actividad.
