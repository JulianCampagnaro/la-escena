import { createServer } from 'node:http';
import { handleRequest, password } from './app-server.mjs';

const port = Number(process.env.PORT || 3000);
createServer(handleRequest).listen(port, '0.0.0.0', () => {
  console.log('La Escena en el puerto ' + port);
  if (!process.env.ADMIN_PASSWORD) console.log('Contraseña temporal del panel: ' + password);
});
