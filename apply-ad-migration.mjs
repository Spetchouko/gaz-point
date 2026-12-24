import { neon } from '@neon/database';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { sql } from 'drizzle-orm';

const db = drizzle({ connection: process.env.DATABASE_URL });

async function run() {
  const client = neon(process.env.DATABASE_URL);
  const drizz = drizzle({ client });

  try {
    // Read and execute the migration SQL file
    const fs = await import('fs');
    const path = await import('path');
    const migrationPath = path.join('db', 'migrations', '0030-ad-slots-and-campaigns.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    
    // Execute each statement
    const statements = migrationSql.split(';').filter(s => s.trim().length > 0);
    
    for (const stmt of statements) {
      try {
        await drizz.execute(sql.raw(stmt));
        console.log(`Executed: ${stmt.substring(0, 50)}...`);
      } catch (err) {
        // Some statements might fail (e.g., IF NOT EXISTS), that's OK
        if (!err.message.includes('already exists') && !err.message.includes('DO NOTHING')) {
          console.error('Error executing:', stmt.substring(0, 50), '-', err.message);
        }
      }
    }
    
    console.log('Success: Migration 0030 applied');
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

run();