import { execSync } from 'child_process';
try {
  const result = execSync('node ./node_modules/tsx/dist/cli.mjs __tests__/vendor-depot-tests.ts', { encoding: 'utf-8', maxBuffer: 1024 * 1024 * 10 });
  console.log(result);
  process.exit(0);
} catch (error) {
  console.error('STDERR:', error.stderr || '');
  console.error('STDOUT:', error.stdout || '');
  process.exit(1);
}