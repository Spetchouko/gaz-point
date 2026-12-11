import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  try {
    const result = await sql`SELECT 1 as test`;
    console.log('DB connection OK:', result);
  } catch (error) {
    console.error('DB connection failed:', error);
  }
}

main();