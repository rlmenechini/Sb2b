import fs from 'fs';

async function main() {
  const content = fs.readFileSync('c:/Users/rlmenechini/Downloads/Projeto_onbio/Onbio/views/AdminView.tsx', 'utf8');
  const lines = content.split('\n');
  
  console.log('Searching for "bling" in AdminView.tsx:');
  lines.forEach((line, idx) => {
    if (line.toLowerCase().includes('bling')) {
      console.log(`Line ${idx + 1}: ${line.trim()}`);
    }
  });
}

main().catch(console.error);
