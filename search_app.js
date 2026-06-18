const fs = require('fs');
const content = fs.readFileSync('App.tsx', 'utf8');

const lines = content.split('\n');
lines.forEach((line, index) => {
  if (line.toLowerCase().includes('token') || line.toLowerCase().includes('urlsearchparams')) {
    console.log(`${index + 1}: ${line.trim()}`);
  }
});
