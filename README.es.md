<img align="right" src="docs/images/voxtacta.png" width="88" height="88" alt="">

# VoxTacta

<p>
  <a href="README.it.md" title="Italiano" aria-label="Italiano">🇮🇹</a> &nbsp;
  <a href="README.md" title="English" aria-label="English">🇺🇸</a> &nbsp;
  <a href="README.es.md" title="Español" aria-label="Español">🇪🇸</a> &nbsp;
  <a href="README.fr.md" title="Français" aria-label="Français">🇫🇷</a> &nbsp;
  <a href="README.de.md" title="Deutsch" aria-label="Deutsch">🇩🇪</a>
</p>

Cuando te cuesta hablar, puedes usar la voz de la tableta. Toca una tarjeta
para decir «Tengo sed» o escribe un mensaje para que la tableta lo lea en voz alta.

VoxTacta es una aplicación gratuita y de código abierto para la comunicación
aumentativa y alternativa (CAA). Funciona sin conexión, sin cuentas, sin
publicidad y sin funciones de pago.

<p>
  <img src="docs/images/es-grid.png" width="49%" alt="Las seis tarjetas del tablero inicial, entre ellas Sí, No y Tengo sed">
  <img src="docs/images/es-keyboard.png" width="49%" alt="Teclado alfabético con el mensaje HOLA listo para leer en voz alta y la voz de las letras desactivada">
</p>

## Qué puedes hacer

- **Crea tus propias tarjetas.** Guarda letras, palabras o frases que uses
  a menudo. Puedes añadir una foto para reconocer cada tarjeta.
- **Organiza tus tableros.** Elige menos filas y columnas para que las
  tarjetas sean más grandes. Al girar la tableta, cada tarjeta sigue en su sitio.
- **Escribe con teclas grandes.** Elige el teclado alfabético o QWERTY.
  Puedes escuchar cada letra al escribir o solo el mensaje completo al terminar.
- **Elige el idioma y la voz.** Selecciona español, italiano, inglés, francés
  o alemán y escucha las voces disponibles en la tableta para ese idioma.

## Cómo probar VoxTacta

**iPadOS 15.1 o posterior · Tabletas con Android 7.0 o posterior**

VoxTacta está en desarrollo. Todavía no hay una versión pública. Para
hablar sin conexión, necesitas una voz instalada para el idioma y la
región que hayas elegido.

La guía técnica en inglés explica cómo probar VoxTacta desde el código
fuente en una [tableta Android](docs/DEVELOPMENT.md#android-tablet) o en
el [simulador de iPad en un Mac](docs/DEVELOPMENT.md).

## Tu primer mensaje

Abre **Mis tableros** y elige el tablero inicial. En español se llama
**Comunicación diaria**. Toca **Tengo sed** para que la tableta diga la frase.

## Privacidad y datos

VoxTacta guarda en la tableta tus tableros, los ajustes y una copia de las
fotos que eliges. No envía estadísticas de uso ni sincroniza los datos
con la nube. La copia de seguridad del iPad puede incluir estos datos.
En Android, desinstalar la aplicación puede borrar tus tableros y su copia local.

Las **Sugerencias personalizadas** están activadas al principio. Mientras
lo están, el teclado aprende únicamente cuando tocas **Leer**. Entonces
cuenta las palabras, los pares y las secuencias de tres palabras solo en
la tableta. Los recuentos y este ajuste quedan fuera de las copias de
seguridad. Los recuentos no son una lista de tus mensajes, pero podrían
bastar para reconstruir palabra por palabra mensajes largos o partes de
ellos. Al desactivar la opción en Ajustes, el teclado deja de aprender y
conserva los recuentos. **Borrar palabras aprendidas** los elimina en todos
los idiomas.

En **Ajustes → Copia de seguridad y restauración**, toca **Crear copia**
para guardar un archivo `.voxtacta` en la tableta, en una unidad externa
o en uno de los servicios del selector de archivos. **El archivo no está
cifrado y puede contener textos y fotos privadas.** Guárdalo en un lugar
seguro. Con **Restaurar copia** puedes comparar los contenidos antes de
reemplazar todos los tableros, las tarjetas, las imágenes y los ajustes
en un iPad o una tableta Android.

## Guía de uso

La [guía de VoxTacta en inglés](docs/USER_GUIDE.md) explica cómo
[escribir un mensaje](docs/USER_GUIDE.md#type-a-message),
[crear un tablero](docs/USER_GUIDE.md#create-a-grid) y
[elegir una voz](docs/USER_GUIDE.md#choose-a-language-and-voice).

## Ayuda y contribuciones

Puedes [informar de un problema o sugerir una mejora en GitHub](https://github.com/marcocrupi/VoxTacta/issues).
Si algo falla, indica el modelo de la tableta, la versión del sistema operativo y qué ha
pasado. Usa ejemplos inventados y evita compartir mensajes y fotos personales.

Para contribuir al código, consulta la [guía de desarrollo en inglés](docs/DEVELOPMENT.md).

## Autor y licencia

[@marcocrupi](https://github.com/marcocrupi) creó VoxTacta y se encarga de su mantenimiento.

[Licencia Apache 2.0](LICENSE) · [Avisos de terceros](NOTICE)
