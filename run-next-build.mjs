import { execSync } from 'child_process';

process.chdir('/home/solomon/gaz-point');

try {
  const result = execSync('node_modules/.bin/next build', { 
    encoding: 'utf-8',
    maxBuffer: 1024 * 1024 * 10,
    timeout: 180000,
    stdio: 'pipe'
  });
  console.log('BUILD SUCCESS');
  console.log(result);
} catch (error) {
  console.error('BUILD FAILED');
  console.error('stdout:', error.stdout);
  console.error('stderr:', error.stderr);
  process.exit(1);
}