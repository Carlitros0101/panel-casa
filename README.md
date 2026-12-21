# Panel de la casa

Pantalla para un Meta Portal con reloj, clima, feriados de Chile, pendientes, cumpleaños y fotos.

- `index.html`: el panel.
- `lista.html`: página para el celular, donde se agregan pendientes, cumpleaños y fotos.
- `comun.js`: cifrado y acceso a GitHub.
- `datos.json`: datos públicos de ejemplo. Se usan solo si el panel se abre sin llave.

## Privacidad

La lista y las fotos se guardan en la rama `datos`, cifradas con AES-256-GCM. La llave se crea en el celular y no se sube: va en la dirección después de `#`. Quien tenga esa dirección puede ver el contenido. Lo que se borra queda cifrado en el historial.

El celular necesita un permiso de GitHub limitado a este repositorio, con *Contents: Read and write*.

Clima: [Open-Meteo](https://open-meteo.com/). Feriados: [Nager.Date](https://date.nager.at/).
