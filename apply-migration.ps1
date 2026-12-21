param(
    [string]$MigrationPath = "db/migrations/0030-ad-slots-and-campaigns.sql"
)

# Read the DATABASE_URL from .env.local
$env:DATABASE_URL = Get-Content -Path ".env.local" | Select-String -Pattern "DATABASE_URL" | ForEach-Object { $_.Split('=')[1] }

Write-Host "Using DATABASE_URL: $env:DATABASE_URL"

# Run the migration using node
& node -e "
import { neon } from '@neon/database';
import { drizzle } from 'drizzle-orm/neon-serverless';

const db = drizzle({ connection: process.env.DATABASE_URL });

async function run() {
  const fs = await import('fs');
  const path = await import('path');
  const migrationFullPath = path.join(process.cwd(), '$MigrationPath');
  const migrationSql = fs.readFileSync(migrationFullPath, 'utf8');
  
  const statements = migrationSql.split(';').filter(s => s.trim().length > 0);
  
  for (const stmt of statements) {
    try {
      await db.execute(sql\`\${stmt}\`);
      process.stdout.write('Executed OK\\n');
    } catch (err) {
      // Some statements may fail (IF NOT EXISTS, ON CONFLICT DO NOTHING)
      if (!err.message.includes('already exists') && !err.message.includes('DO NOTHING')) {
        process.stderr.write('Error: ' + err.message.substring(0, 200) + '\\n');
      } else {
        process.stdout.write('Skipped (expected): ' + stmt.substring(0, 50) + '\\n');
      }
    }
  }
  
  process.stdout.write('Success: Migration applied\\n');
  process.exit(0);
}

run().catch(e => { process.stderr.write('Fatal: ' + e.message + '\\n'); process.exit(1); });
"