// Generates a new RS256 private key (PKCS#8) for signing access tokens.
//
//   npm run keys:generate -w @fakestore/identity-service
//     prints JWT_PRIVATE_KEY="..." on one line, ready for a .env file.
//
//   npm run secrets:generate   (= the same script with --docker-secret)
//     writes secrets/jwt-private-key.pem at the repository root, the Docker secret that
//     docker-compose.yml mounts. An existing key is never overwritten: rotating keys
//     invalidates every issued token.
//
// The output path is fixed on purpose. Taking it from the command line would let whoever
// runs the script (a person, a CI job or an AI agent) write anywhere (path traversal).
import { chownSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { exportPKCS8, generateKeyPair } from 'jose';

/** uid/gid of the "node" user that runs the services inside the official Node.js images. */
const CONTAINER_USER_ID = 1000;
const SECRETS_DIRECTORY = fileURLToPath(new URL('../../../secrets/', import.meta.url));
const DOCKER_SECRET_PATH = fileURLToPath(
  new URL('../../../secrets/jwt-private-key.pem', import.meta.url),
);

const { values } = parseArgs({ options: { 'docker-secret': { type: 'boolean' } } });

const { privateKey } = await generateKeyPair('RS256', { modulusLength: 2048, extractable: true });
const pem = await exportPKCS8(privateKey);

if (values['docker-secret']) {
  mkdirSync(SECRETS_DIRECTORY, { recursive: true });
  try {
    writeFileSync(DOCKER_SECRET_PATH, pem, { flag: 'wx', mode: 0o600 });
    // Docker Compose mounts file secrets as they are (owner and mode included) outside
    // Swarm. If root created the key (e.g. a server setup script), hand it to the container
    // user so the service can read it while it stays private to everyone else.
    if (process.getuid?.() === 0) {
      chownSync(DOCKER_SECRET_PATH, CONTAINER_USER_ID, CONTAINER_USER_ID);
    }
    process.stdout.write(`Private key written to ${DOCKER_SECRET_PATH}\n`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    process.stdout.write(`${DOCKER_SECRET_PATH} already exists; keeping it.\n`);
  }
} else {
  process.stdout.write(`JWT_PRIVATE_KEY="${pem.trim().replaceAll('\n', '\\n')}"\n`);
}
