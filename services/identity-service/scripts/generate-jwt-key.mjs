// Generates a new RS256 private key (PKCS#8) for signing access tokens.
//
//   npm run keys:generate -w @fakestore/identity-service
//     prints JWT_PRIVATE_KEY="..." on one line, ready for a .env file.
//
//   npm run keys:generate -w @fakestore/identity-service -- --out secrets/jwt-private-key.pem
//     writes a PEM file (e.g. for a Docker secret). Relative paths start where npm was run.
//     An existing file is never overwritten: rotating keys invalidates every issued token.
import { chownSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { exportPKCS8, generateKeyPair } from 'jose';

/** uid/gid of the "node" user that runs the services inside the official Node.js images. */
const CONTAINER_USER_ID = 1000;

const { values } = parseArgs({ options: { out: { type: 'string' } } });

const { privateKey } = await generateKeyPair('RS256', { modulusLength: 2048, extractable: true });
const pem = await exportPKCS8(privateKey);

if (values.out) {
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), values.out);
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, pem, { flag: 'wx', mode: 0o600 });
    // Docker Compose mounts file secrets as they are (owner and mode included) outside
    // Swarm. If root created the key (e.g. a server setup script), hand it to the container
    // user so the service can read it while it stays private to everyone else.
    if (process.getuid?.() === 0) {
      chownSync(path, CONTAINER_USER_ID, CONTAINER_USER_ID);
    }
    process.stdout.write(`Private key written to ${path}\n`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    process.stdout.write(`${path} already exists; keeping it.\n`);
  }
} else {
  process.stdout.write(`JWT_PRIVATE_KEY="${pem.trim().replaceAll('\n', '\\n')}"\n`);
}
