/**
 * Backup cifrado local con WebCrypto.
 * El archivo resultante es JSON seguro para guardar/transportar; la contraseña
 * nunca se almacena. El cifrado es AES-GCM de 256 bits con clave derivada PBKDF2.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function asBufferSource(bytes: Uint8Array): BufferSource {
  return bytes as unknown as BufferSource;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: asBufferSource(salt), iterations: 210_000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedBackupEnvelope {
  app: 'orbita';
  kind: 'encrypted-backup';
  version: 1;
  createdAt: string;
  salt: string;
  iv: string;
  ciphertext: string;
}

export async function encryptJsonBackup(data: unknown, password: string): Promise<EncryptedBackupEnvelope> {
  if (password.length < 8) throw new Error('La contraseña del backup debe tener al menos 8 caracteres.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plaintext = enc.encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: asBufferSource(iv) },
    key,
    plaintext
  );
  return {
    app: 'orbita',
    kind: 'encrypted-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptJsonBackup<T = unknown>(
  envelope: EncryptedBackupEnvelope,
  password: string
): Promise<T> {
  if (envelope.kind !== 'encrypted-backup' || envelope.app !== 'orbita') {
    throw new Error('El archivo no es un backup cifrado válido de Órbita.');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const key = await deriveKey(password, salt);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: asBufferSource(iv) },
    key,
    asBufferSource(base64ToBytes(envelope.ciphertext))
  );
  return JSON.parse(dec.decode(plain)) as T;
}

export function isEncryptedBackup(value: unknown): value is EncryptedBackupEnvelope {
  return Boolean(
    value &&
      typeof value === 'object' &&
      (value as { kind?: unknown }).kind === 'encrypted-backup' &&
      (value as { app?: unknown }).app === 'orbita'
  );
}
