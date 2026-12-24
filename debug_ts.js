const { execSync } = require('child_process');
try {
  const result = execSync('cd /home/solomon/gaz-point && ./node_modules/.bin/tsc --noEmit', { maxBuffer: 1024 * 1024, timeout: 120000 });
  console.log('SUCCESS - No TypeScript errors');
  process.exit(0);
} catch (e) {
  console.log('TYPE ERRORS:');
  console.log(e.stderr.toString() || e.message);
  process.exit(1);
}