import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { readFileSync } from 'fs';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle({ client: sql });

async function main() {
  const migrationSql = readFileSync('./drizzle/0028_manual_subscription_request.sql', 'utf-8');
  
  // Split by statement-breakpoint
  const statements = migrationSql
    .split('--> statement-breakpoint')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const statement of statements) {
    try {
      await sql.unsafe(statement);
      console.log('✓ Executed:', statement.substring(0, 80).replace(/\n/g, ' ') + '...');
    } catch (error) {
      console.error('✗ Failed:', statement.substring(0, 80).replace(/\n/g, ' ') + '...');
      console.error(error);
      throw error;
    }
  }
  
  console.log('\n✅ Migration applied successfully!');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});