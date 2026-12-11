import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  try {
    const result = await sql`SELECT version()`;
    console.log('DB connection OK:', result[0]?.version?.substring(0, 50));
    
    // Check table
    const tables = await sql`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `;
    console.log('Tables count:', tables.length);
    console.log('Has manual_subscription_request:', tables.some(t => t.table_name === 'manual_subscription_request'));
    
  } catch (error) {
    console.error('Error:', error);
  }
}

main();