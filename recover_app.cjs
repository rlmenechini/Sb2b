const fs = require('fs');
const path = require('path');

const folders = [
  path.join(process.env.APPDATA, 'Antigravity', 'User', 'History'),
  path.join(process.env.APPDATA, 'Antigravity IDE', 'User', 'History'),
  path.join(process.env.APPDATA, 'Code', 'User', 'History')
];

let foundCount = 0;

function searchDir(dir) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      searchDir(filePath);
    } else {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        if (content.toLowerCase().includes('precadastroview') || content.toLowerCase().includes('precadastroref')) {
          foundCount++;
          console.log(`[${foundCount}] Match in: ${filePath}`);
          console.log('Size:', content.length);
          fs.writeFileSync(`recovered_${foundCount}.txt`, content);
        }
      } catch (e) {
      }
    }
  }
}

folders.forEach(dir => {
  console.log('Scanning:', dir);
  searchDir(dir);
});

console.log('Done scanning history.');
