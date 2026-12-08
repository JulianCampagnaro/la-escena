import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { decodeMedia, mediaPattern } from './editorial.mjs';

const maxBytes = 2_000_000;
const raster = { limitInputPixels: 24_000_000, failOn: 'error' };
const defaultMark = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" rx="23" fill="#651cde"/><path fill="white" d="M90 31c7 35 24 52 59 59-35 7-52 24-59 59-7-35-24-52-59-59 35-7 52-24 59-59z"/></svg>');

export function iconVersion(logo) {
  return logo ? createHash('sha256').update(logo).digest('hex').slice(0, 20) : 'default';
}

export async function validateRaster(bytes) {
  try {
    const { width, height, pageHeight } = await sharp(bytes, raster).metadata();
    if (!width || !height || width * (pageHeight || height) > raster.limitInputPixels) throw new Error();
  } catch {
    throw new Error('No pudimos leer la imagen o supera los 24 megapíxeles.');
  }
}

async function fetchBlob(redirect) {
  const url = new URL(redirect);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(url.hostname)) {
    throw new Error('URL de Blob no válida.');
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4000) });
  if (!response.ok || !response.body) throw new Error('No se pudo leer el logo de Blob.');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('El logo supera el tamaño permitido.');
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function logoBytes(logo, media) {
  if (logo.startsWith('data:')) return decodeMedia(logo).bytes;
  const match = logo.match(mediaPattern);
  if (match) {
    const file = await media.read(match[1] + '.' + match[2]);
    if (file?.redirect) return fetchBlob(file.redirect);
    if (file?.body) return file.body;
  }
  if (/^\/img\/(portada|tv|pareja|musica)\.webp$/.test(logo)) {
    return readFile(new URL('./public' + logo, import.meta.url));
  }
  throw new Error('No se encontró el logo.');
}

export async function siteIcon(logo, size, media) {
  if (logo) {
    try {
      const padding = size === 180 ? 14 : 2;
      const background = size === 180 ? '#ffffff' : '#ffffff00';
      const source = await logoBytes(logo, media);
      const image = await sharp(source, raster).rotate()
        .resize(size - padding * 2, size - padding * 2, { fit: 'contain', background })
        .extend({ top: padding, bottom: padding, left: padding, right: padding, background })
        .png().toBuffer();
      return { image, fallback: false };
    } catch (error) {
      console.warn('La Escena: se usó el ícono predeterminado.', error.name);
    }
  }
  return { image: await sharp(defaultMark).resize(size, size).png().toBuffer(), fallback: !!logo };
}
