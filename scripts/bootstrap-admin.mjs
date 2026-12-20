import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createDatabase } from '../server/db.mjs';
import { hashPassword } from '../server/auth.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dbPath =
    process.env.THREADS_DB_PATH ||
    process.env.OFFSCRIPT_DB_PATH ||
    './data/threads.sqlite';
  const db = createDatabase(dbPath);

  let email = args.email || process.env.THREADS_ADMIN_EMAIL || process.env.OFFSCRIPT_ADMIN_EMAIL || '';
  let password =
    args.password || process.env.THREADS_ADMIN_PASSWORD || process.env.OFFSCRIPT_ADMIN_PASSWORD || '';
  let displayName =
    args.name || process.env.THREADS_ADMIN_NAME || process.env.OFFSCRIPT_ADMIN_NAME || 'Editorial Director';

  if (!email || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!email) email = await rl.question('Admin email: ');
      if (!password) password = await rl.question('Admin password (min 10 chars): ');
      if (!args.name && !process.env.THREADS_ADMIN_NAME && !process.env.OFFSCRIPT_ADMIN_NAME) {
        const entered = await rl.question('Display name [Editorial Director]: ');
        if (entered.trim()) displayName = entered.trim();
      }
    } finally {
      rl.close();
    }
  }

  email = email.trim().toLowerCase();
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    console.error('Error: Valid email address is required.');
    process.exit(1);
  }
  if (password.length < 10) {
    console.error('Error: Admin password must be at least 10 characters.');
    process.exit(1);
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  const hashed = hashPassword(password);

  if (existing) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashed, existing.id);
    db.prepare("UPDATE profiles SET role = 'admin', display_name = ?, updated_at = datetime('now') WHERE id = ?").run(
      displayName,
      existing.id
    );
    console.log(`Updated existing admin user: ${email}`);
  } else {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, email, hashed);
    db.prepare("INSERT INTO profiles (id, display_name, role) VALUES (?, ?, 'admin')").run(id, displayName);
    console.log(`Created administrator account: ${email}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
