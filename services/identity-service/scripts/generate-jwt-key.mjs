// Prints a new RS256 private key (PKCS#8) on one line, ready for JWT_PRIVATE_KEY.
// Usage: npm run keys:generate -w @fakestore/identity-service
import { exportPKCS8, generateKeyPair } from 'jose';

const { privateKey } = await generateKeyPair('RS256', { modulusLength: 2048, extractable: true });
const pem = await exportPKCS8(privateKey);
process.stdout.write(`JWT_PRIVATE_KEY="${pem.trim().replaceAll('\n', '\\n')}"\n`);
