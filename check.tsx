// Simple verification script
const fs = require('fs');
const content = fs.readFileSync('/home/solomon/gaz-point/app/(auth)/connexion/page.tsx', 'utf8');

// Count various patterns
const opens = (content.match(/<[A-Z]/g) || []).length;
const closes = (content.match(/<\/[A-Z]>/g) || []).length;
console.log(`Capitalized component opens: ${opens}, closes: ${closes}`);

const anyCount = (content.match(/: any/g) || []).length;
console.log(`Occurrences of ": any": ${anyCount}`);

const consoleCount = (content.match(/console\.log/g) || []).length;
console.log(`Occurrences of console.log: ${consoleCount}`);

// Check for unmatched div situations
const divOpens = (content.match(/<div /g) || []).length;
const divCloses = (content.match(/<\/div>/g) || []).length;
console.log(`Div opens: ${divOpens}, close: ${divCloses}`);

console.log('\nAll basic checks complete');