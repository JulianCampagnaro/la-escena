import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
export const roles = { admin: 'Administrador', editor: 'Editor', author: 'Autor' };
export const username = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const accountView = ({ username, name, role, active }) => ({ username, name, role, active });

export async function passwordMatches(secret, account) {
  if (typeof secret !== 'string' || secret.length > 256) return false;
  const [salt, expected] = account?.passwordHash?.split(':') || ['0'.repeat(32), '0'.repeat(128)];
  const actual = await derive(secret, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex')) && !!account?.active;
}

export async function accountChanges(input) {
  const user = username(input?.username);
  const name = typeof input?.name === 'string' ? input.name.trim().slice(0, 100) : '';
  if (!usernamePattern.test(user)) throw new Error('El usuario debe tener entre 3 y 40 caracteres: letras, números, puntos, guiones o guiones bajos.');
  if (!name || !Object.hasOwn(roles, input.role)) throw new Error('Ingresá un nombre y elegí un rol válido.');
  const changes = { username: user, name, role: input.role, active: input.active !== false };
  if (input.password !== undefined && input.password !== '') {
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 256) throw new Error('La contraseña tiene que tener entre 12 y 256 caracteres.');
    const salt = randomBytes(16).toString('hex');
    changes.passwordHash = salt + ':' + (await derive(input.password, salt, 64)).toString('hex');
  }
  return changes;
}
