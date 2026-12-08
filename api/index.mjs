import { handleRequest } from '../app-server.mjs';

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  return handleRequest(req, res, url.searchParams.get('__escena_path') || url.pathname);
}
