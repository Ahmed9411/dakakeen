/**
 * Dakakeen — Database Setup
 * Usage:  DB_PASSWORD=xxx node scripts/setup-db.mjs
 *
 * Get your password from:
 *   Supabase Dashboard → Settings → Database → "Database password"
 */
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Load pg from the pre-installed temp location
let Client;
try {
  ({ Client } = require('/c/Users/Utilisateur/tmp-pg/node_modules/pg'));
} catch {
  try { ({ Client } = require('pg')); } catch {
    console.error('❌  pg package not found. Run: cd /c/Users/Utilisateur/tmp-pg && npm install pg');
    process.exit(1);
  }
}

const DB_PASSWORD = process.env.DB_PASSWORD;
if (!DB_PASSWORD) {
  console.error('\n❌  Missing DB_PASSWORD\n');
  console.error('Usage:  DB_PASSWORD=your_password node scripts/setup-db.mjs\n');
  console.error('Find your password:  Supabase Dashboard → Settings → Database → Database password\n');
  process.exit(1);
}

// Split SQL into individual statements, skipping comments and blanks
function splitSQL(sql) {
  // Remove single-line comments for safer splitting
  const noLineComments = sql.replace(/--[^\n]*/g, '');
  // Split on semicolons followed by whitespace/newline
  return noLineComments
    .split(/;\s*[\r\n]+/)
    .map(s => s.trim())
    .filter(s => s.length > 3);
}

async function main() {
  console.log('\n🏪  Dakakeen — Database Setup');
  console.log('─'.repeat(40));

  const client = new Client({
    host: 'aws-0-eu-west-1.pooler.supabase.com',
    port: 5432,   // session mode (allows DDL + multi-statement)
    user: 'postgres.ecoyuvblplmtbdidbagi',
    password: DB_PASSWORD,
    database: 'postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  try {
    process.stdout.write('Connecting... ');
    await client.connect();
    console.log('✅\n');
  } catch (e) {
    console.error('❌  ' + e.message);
    if (e.message.includes('password')) {
      console.error('\nWrong password. Reset it at:\n  Supabase Dashboard → Settings → Database → "Reset database password"\n');
    }
    process.exit(1);
  }

  const files = [
    { label: 'Schema (tables + RLS)', path: '../supabase/schema.sql' },
    { label: 'Seed data (categories)', path: '../supabase/seed.sql' },
  ];

  for (const file of files) {
    const sql = readFileSync(resolve(__dirname, file.path), 'utf8');
    const stmts = splitSQL(sql);
    let ok = 0, skipped = 0, errors = 0;

    process.stdout.write(`Running ${file.label}...\n  `);
    for (const stmt of stmts) {
      try {
        await client.query(stmt);
        process.stdout.write('▪');
        ok++;
      } catch (e) {
        const m = e.message;
        if (m.includes('already exists') || m.includes('duplicate key') || m.includes('does not exist')) {
          process.stdout.write('○'); // already there
          skipped++;
        } else {
          process.stdout.write('\n  ⚠ ' + m.slice(0, 110) + '\n  ');
          errors++;
        }
      }
    }
    console.log(`\n  → ${ok} executed, ${skipped} skipped, ${errors} errors\n`);
  }

  await client.end();
  console.log('─'.repeat(40));
  console.log('🎉  Done! Your database is ready.\n');
  console.log('Next steps:');
  console.log('  1. npm start');
  console.log('  2. Sign up as a Business Owner to list a shop');
  console.log('  3. The demo mode banner will disappear when auth works\n');
}

main().catch(e => { console.error(e); process.exit(1); });
