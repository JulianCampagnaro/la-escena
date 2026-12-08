export const sections = { farandula: 'Farándula', tv: 'TV', musica: 'Música', moda: 'Moda', redes: 'Redes' };
export const demo = [
  { id: 'noche-premios', category: 'Farándula', label: 'EN PORTADA', title: 'La noche que dio que hablar: todo lo que pasó detrás del telón', summary: 'Encuentros inesperados, miradas cómplices y los looks que se robaron todas las fotos.', body: 'La alfombra roja reunió a las figuras del momento en una noche llena de sorpresas. Entre flashes y saludos, las invitadas se tomaron unos minutos para mostrar sus looks y conversar con la prensa.\n\nEl cierre llegó con un encuentro inesperado detrás del escenario, donde varias figuras volvieron a cruzarse después de meses sin compartir un evento.', image: '/img/portada.webp', time: 'Hace 24 min' },
  { id: 'vuelta-tv', category: 'TV', label: 'ÚLTIMO MOMENTO', title: 'El regreso a la tele que nadie tenía en el radar', summary: 'Una cara conocida vuelve al prime time con un formato en vivo.', body: 'La noticia se confirmó durante una entrevista. El nuevo ciclo tendrá invitados, música y un espacio para conversar sobre lo que pasó durante la semana.', image: '/img/tv.webp', time: 'Hace 1 h' },
  { id: 'pareja-estreno', category: 'Farándula', title: '¿Nuevo romance? Las fotos que encendieron los rumores', summary: 'Coincidieron en un estreno porteño y las redes hicieron el resto.', body: 'Los dos llegaron por separado al estreno. Al terminar la función, posaron juntos y se quedaron conversando con el elenco. Las imágenes del encuentro circularon durante toda la noche.', image: '/img/pareja.webp', time: 'Hace 2 h' },
  { id: 'show-anuncio', category: 'Música', title: 'El anuncio que hizo vibrar a todo el estadio', summary: 'La cantante adelantó una sorpresa en medio de su show.', body: 'Antes de la última canción, la artista adelantó que ya prepara nueva música. El público le respondió con una ovación y las primeras grabaciones se compartieron minutos después.', image: '/img/musica.webp', time: 'Hace 3 h' },
  { id: 'looks-evento', category: 'Moda', title: 'Brillo y siluetas clásicas: los looks de la alfombra roja', summary: 'Los detalles de vestuario que se destacaron entre los flashes.', body: 'Las lentejuelas, los vestidos de líneas simples y los accesorios metálicos marcaron la noche. El negro fue el color más elegido, con rojo y azul eléctrico en el maquillaje.', image: '/img/portada.webp', time: 'Hace 4 h' },
  { id: 'video-viral', category: 'Redes', title: 'El video del camarín que se volvió viral', summary: 'Un momento espontáneo copó las redes después del show.', body: 'El equipo compartió un video del ensayo que mostró cómo se preparó la última canción. Los seguidores revivieron el momento y dejaron sus versiones en los comentarios.', image: '/img/tv.webp', time: 'Hace 5 h' }
];
export function published(articles, now = Date.now()) {
  return articles.filter(article =>
    (!article.status || article.status === 'published') ||
    (article.status === 'scheduled' && Date.parse(article.publishedAt) <= now)
  );
}

export const campaignPlacements = ['popup', 'top', 'left', 'right', 'below', 'sticky'];

export function adPlacements(ad) {
  return Array.isArray(ad.placements) ? ad.placements : [ad.placement || 'popup'];
}
