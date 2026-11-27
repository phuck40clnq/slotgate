import { hashPassword } from './password.ts';

// Prints the hash of a password for the seeded accounts, so that only hashes are committed.
const password = process.argv[2];
if (password === undefined || password === '') {
  process.stderr.write('Usage: pnpm --filter demo-school-server run hash-password <password>\n');
  process.exitCode = 1;
} else {
  process.stdout.write(`${await hashPassword(password)}\n`);
}
