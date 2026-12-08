# La Escena

Portal responsive de espectáculos y cultura pop con panel editorial. La instalación trae una edición ficticia para recorrer la portada y probar el flujo de publicación.

## Ejecutar en tu computadora

Necesitás Node.js 24. Desde la carpeta del proyecto:

```bash
npm ci
cp .env.example .env
npm start
```

Entrá a [la portada](http://localhost:3000) o al [panel editorial](http://localhost:3000/admin). Definí `ADMIN_PASSWORD` en `.env`. Si lo dejás vacío, el servidor genera una contraseña temporal y la muestra en la terminal al iniciar. La zona horaria del selector de publicación es la de tu dispositivo. Las fechas públicas se muestran en hora argentina.

## Funciones

| Área | Qué incluye |
| --- | --- |
| Portada | Destacadas ordenables, novedades, secciones de Farándula, TV, Música, Moda y Redes y buscador |
| Notas | Autoría, etiquetas, bajada, cuerpo, foto, texto alternativo, crédito, enlaces para compartir y notas relacionadas |
| Edición | Borradores, vista previa, publicación inmediata o en fecha programada, reordenamiento y eliminación |
| Identidad | Nombre del medio, logo, descripción, correo de contacto y enlaces sociales. El logo también aparece en el acceso privado, durante la navegación y en los íconos del sitio |
| Publicidad | Popups consecutivos, banners de portada, laterales, espacios debajo del contenido y barra plegable |
| Medios | Carga y reutilización de PNG, JPG, WebP y GIF de hasta 2 MB |
| Archivo | Filtro por sección, búsqueda por palabra y páginas de resultados |
| Boletín | Alta, exportación CSV y enlaces individuales de baja |
| Visibilidad | HTML inicial de las notas, Open Graph, datos estructurados, RSS, sitemap y robots.txt |

Los borradores y las notas con fecha futura quedan en el panel. Cuando llega la fecha programada, la nota aparece en la siguiente consulta. El primer artículo público de la lista editorial es la nota principal. El boletín registra suscripciones y permite exportarlas con sus enlaces de baja. Para enviar campañas, importá el CSV en tu plataforma de envío e incluí el enlace de baja individual. Definí `SITE_URL` antes de exportar para obtener enlaces absolutos.

## Navegar el panel editorial

El panel abre en **Resumen**, con accesos a las tareas según tu rol. **Notas** tiene búsqueda por título y, para editores y administradores, filtro por estado. **Medios** permite subir imágenes y abrir la biblioteca. El administrador también puede entrar directamente a **Publicidad**, **Identidad y redes**, **Usuarios y roles** y **Boletín** desde el menú.

Podés cambiar de pantalla mientras estás editando. **Guardar cambios** guarda juntos los cambios pendientes de notas, publicidad e identidad. Las cuentas se guardan desde su propio formulario y las imágenes se suben en el momento.

## Apariencia del sitio

En **Panel editorial → Apariencia**, un administrador puede elegir fuente, tamaño relativo y grosor para titulares principales, secciones, tarjetas, texto y navegación. También puede editar siete colores: acento, fondo, tarjetas, texto principal, texto secundario, encabezado y pie.

La vista previa muestra los cambios al instante y avisa si alguna combinación de texto y fondo tiene poco contraste. Usá **Guardar cambios** para aplicar los ajustes al sitio público. **Restablecer apariencia** devuelve los valores originales y también requiere guardar. Las familias disponibles usan fuentes del sistema del lector con alternativas. Su aspecto puede variar según el dispositivo.

## Estadísticas

Desde el acceso de administrador, abrí **Estadísticas** para consultar los últimos 7, 30 o 90 días. Tocá una métrica para cambiar el gráfico y recorré las fechas para consultar sus valores. El detalle separa notas, páginas, acciones y publicidad, con búsqueda y orden. **Descargar CSV** exporta el total, la actividad diaria y todo el detalle del período. El archivo usa UTF-8 y separador de punto y coma para abrirlo en Excel. Las visitas y los clics son recuentos de eventos, no de personas únicas. La publicidad se agrupa por campaña y ubicación, y muestra impresiones, clics y CTR (clics divididos por impresiones).

Los eventos se agregan por día en hora argentina y se guardan en Postgres o en el directorio local de datos. Se cuentan desde el despliegue de la función, sin reconstruir períodos anteriores. Los recuentos no guardan consultas, correos ni identificadores de visitante. El navegador puede bloquear el envío o indicar que prefiere no participar.

## Cuentas y roles editoriales

Entrá a `/admin` con la contraseña `ADMIN_PASSWORD` y dejá vacío el campo **Usuario** para usar el acceso principal. En **Usuarios y roles → Nueva cuenta**, elegí un usuario, nombre visible, rol y contraseña inicial de 12 caracteres como mínimo. Cada integrante entra en `/admin` con sus propios datos.

| Rol | Acceso |
| --- | --- |
| Administrador | Cuentas y roles, identidad del medio, publicidad, boletín, medios y todas las notas |
| Editor | Biblioteca de medios y todas las notas, con publicación, programación y orden de portada |
| Autor | Biblioteca de medios y creación, edición, vista previa y eliminación de sus propios borradores |

El administrador puede cambiar roles o restablecer contraseñas. Desactivar una cuenta revoca su acceso y conserva sus borradores para el equipo. Un cambio de rol o contraseña invalida la sesión anterior. La biblioteca usa el mismo almacén público de imágenes del sitio.

## Identidad del navegador y de Apple

En **Panel editorial → Identidad y redes**, guardá el **Logo del portal** y el **Nombre del medio**. El mismo logo genera automáticamente un favicon PNG de 32 × 32 px y un ícono de Apple de 180 × 180 px. El nombre del medio se publica como etiqueta sugerida al agregar el portal a la pantalla de inicio de iPhone o iPad. iOS puede conservar el ícono o el nombre de un acceso directo que ya se había creado. En ese caso, volvé a agregar el acceso para ver el cambio.

## Configurar publicidad por sección

En `/admin`, abrí **Publicidad → Campañas por ubicación → Nueva campaña**. Marcá una o más ubicaciones y elegí las páginas de destino. Podés seleccionar portada y todas las secciones de una vez. Marcar una sección incluye sus notas. Cargá la pieza, previsualizá cada ubicación, activá la campaña y guardá.

- **Popup de entrada.** Se recomienda una pieza vertical de **600 × 900 px**. Si el popup general está activo y corresponde mostrarlo, va primero. Después aparecen los popups de campaña en el orden del panel, de a uno, al cerrar el anterior. Usá **Subir en la lista** para cambiar el orden.
- **Banner superior.** Imagen de **970 × 90 px** recomendada. Aparece encima de las noticias de la portada, sección o nota seleccionada.
- **Laterales izquierdo y derecho.** Se recomienda una pieza de **300 × 600 px**. En escritorio acompañan el desplazamiento hasta llegar al final del contenido. En pantallas angostas pasan debajo.
- **Debajo del contenido.** Se recomienda una pieza horizontal de **970 × 250 px**. Pueden aparecer varias campañas.
- **Barra inferior fija y plegable.** Se recomienda **728 × 90 px**, o **640 × 160 px** para una pieza móvil. Permanece en pantalla durante el desplazamiento. Si el lector la cierra, esa campaña queda oculta durante la sesión. Se muestra la primera campaña elegible para la barra.

Podés cargar PNG, JPG, WebP o GIF de hasta 2 MB, o MP4 y WebM de hasta 2,5 MB. Los videos publicitarios se reproducen silenciados y en bucle. Con movimiento reducido, se muestran controles para iniciarlos manualmente. La demora y la frecuencia aplican a los popups y a la barra plegable. Los espacios de la página muestran los anuncios al cargar.

## Subir a GitHub

Creá un repositorio vacío en GitHub. Si descargaste el ZIP, descomprimilo. Desde la carpeta `la-escena`:

```bash
git init -b main
git add .
git commit -m "Publicar La Escena"
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

Si usás el archivo `.bundle`, clonalo primero con `git clone la-escena.bundle la-escena` y cambiá el remoto con `git remote set-url origin URL_DEL_REPOSITORIO`. El flujo de GitHub Actions corre las comprobaciones al abrir un pull request o hacer push.

## Desplegar en Vercel

1. En Vercel, elegí **Add New → Project** e importá el repositorio. Usá **Other** como framework y la raíz del repositorio como **Root Directory**. El archivo `vercel.json` configura la salida estática y las rutas dinámicas. Dejá las opciones de compilación en sus valores predeterminados.
2. Conectá una base **Postgres** (por ejemplo, Neon desde el Marketplace) y creá un almacén **Vercel Blob público** para las imágenes que se muestran en la web. El usuario de Postgres necesita permiso para crear tablas en el esquema predeterminado. La aplicación las crea en la primera solicitud.
3. En **Settings → Environment Variables**, configurá las siguientes variables y desplegá. Elegí recursos distintos para Preview y Production si vas a probar cambios editoriales en un despliegue de vista previa.
4. Probá el acceso en `/admin`, subí una imagen y guardá una nota. Hacé un nuevo despliegue y verificá que la nota y la imagen sigan disponibles.

| Variable | Uso en Vercel |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión de Postgres. Usá la URL agrupada del proveedor si está disponible. También se detectan `DATABASE_DATABASE_URL`, `DATABASE_POSTGRES_URL` y `POSTGRES_URL` cuando las crea la integración. |
| `BLOB_STORE_ID` | Identificador que Vercel agrega al conectar Blob con autenticación OIDC. Si la integración entrega un token clásico, también se admite `BLOB_READ_WRITE_TOKEN`. |
| `ADMIN_PASSWORD` | Contraseña propia del panel editorial. |
| `SITE_URL` | URL pública del sitio con HTTPS. Se usa para RSS, sitemap y enlaces de baja. Si se omite, se usa el dominio de producción que informa Vercel. |

Postgres guarda la configuración editorial, notas, campañas, suscripciones, sesiones de panel y límites de solicitudes. Vercel Blob almacena los archivos que se suben desde el panel. El almacenamiento local se usa al ejecutar sin `DATABASE_URL` ni `BLOB_READ_WRITE_TOKEN`.

### Importar datos de una instalación local

Si ya tenés notas o archivos cargados en una instalación anterior, guardá una copia de su directorio de datos. Con el servidor anterior detenido y una base remota vacía, configurá en tu `.env` local `DATA_DIR`, `DATABASE_URL` y `BLOB_READ_WRITE_TOKEN`, y ejecutá `npm run import:local`. La importación copia las notas, campañas, suscripciones y archivos de la biblioteca. Las sesiones del panel se crean al volver a iniciar sesión.

## Desplegar en un servidor Node.js

Usá un hosting que ejecute Node.js 24 con almacenamiento persistente. Configurá `npm ci` para instalar y `npm start` para iniciar. GitHub Pages sirve sitios estáticos y el panel necesita el servidor Node.js.

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto HTTP. Predeterminado 3000 |
| `ADMIN_PASSWORD` | Contraseña del panel. Configurá un valor propio y largo |
| `SITE_URL` | URL pública con HTTPS, por ejemplo `https://revista.example`. Habilita canonical, RSS, sitemap y enlaces completos de baja |
| `DATA_DIR` | Ruta del volumen persistente. Predeterminado `./data` |

Con Docker:

```bash
docker build -t la-escena .
docker volume create la-escena-data
docker run --rm -p 3000:3000 --env-file .env -e DATA_DIR=/app/data \
  -v la-escena-data:/app/data la-escena
```

El almacenamiento local está pensado para **una instancia**. El directorio de datos contiene configuración editorial, suscripciones y archivos subidos. Hacé copias de seguridad de todo el directorio con el servicio detenido y restauralo con el servidor apagado. En modo local, las sesiones del panel duran ocho horas y se reinician al reiniciar el proceso. El acceso principal se configura con `ADMIN_PASSWORD`; las cuentas editoriales se gestionan desde el panel.

## Verificar

```bash
npm run check
npm test
npm audit --omit=dev
```

Antes de salir al público, reemplazá el contenido ficticio, cargá tu identidad y configurá los perfiles sociales y el correo de contacto. Revisá el texto de privacidad según el uso que hagas de los datos de suscripción.
