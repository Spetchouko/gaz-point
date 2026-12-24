const { execSync } = require('child_process');
try {
  const result = execSync('cd /home/solomon/gaz-point && ./node_modules/.bin/tsc --noEmit', { maxBuffer: 1024 * 1024, timeout: 120000 });
  console.log('STDOUT:', result.stdout.toString());
  console.log('STDERR:', result.stderr.toString());
  console.log('SUCCESS');
} catch (e) {
  console.log('ERROR:', e.stderr?.toString() || e.message);
  process.exit(1);
}