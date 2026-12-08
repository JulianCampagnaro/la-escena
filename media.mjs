import { put } from '@vercel/blob';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decodeMedia, decodeVideo } from './editorial.mjs';
import { validateRaster } from './identity.mjs';

export const mediaTypes = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' };

export function localMedia(directory) {
  return {
    async save(input, video = false) {
      const file = video ? decodeVideo(input) : decodeMedia(input);
      if (!video) await validateRaster(file.bytes);
      await mkdir(directory, { recursive: true });
      try { await writeFile(join(directory, file.filename), file.bytes, { flag: 'wx' }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      return '/media/' + file.filename;
    },
    async list() {
      return readdir(directory).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
    },
    async read(filename) {
      return { body: await readFile(join(directory, filename)) };
    }
  };
}

export function blobMedia(registry, credentials, write = put) {
  return {
    async save(input, video = false) {
      const file = video ? decodeVideo(input) : decodeMedia(input);
      if (!video) await validateRaster(file.bytes);
      if (!await registry.find(file.filename)) {
        let result;
        try {
          result = await write('la-escena/media/' + file.filename, file.bytes, {
            ...credentials, access: 'public', addRandomSuffix: false, allowOverwrite: true,
            contentType: mediaTypes[file.filename.split('.').at(-1)]
          });
        } catch (error) {
          throw Object.assign(new Error('No se pudo guardar el archivo en Blob.'), { code: 'BLOB_UPLOAD', cause: error });
        }
        await registry.add(file.filename, result.url);
      }
      return '/media/' + file.filename;
    },
    list: () => registry.list(),
    async read(filename) {
      const redirect = await registry.find(filename);
      return redirect ? { redirect } : null;
    }
  };
}
