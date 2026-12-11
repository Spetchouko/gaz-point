import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  try {
    // Check if table exists
    const result = await sql`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'manual_subscription_request'
      );
    `;
    console.log('Table exists:', result[0]?.exists);
    
    if (result[0]?.exists) {
      // Check columns
      const columns = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'manual_subscription_request'
        ORDER BY ordinal_position;
      `;
      console.log('Columns:', columns);
      
      // Try a test query
      const test = await sql`SELECT * FROM manual_subscription_request LIMIT 1`;
      console.log('Test query OK, row count:', test.length);
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

main();