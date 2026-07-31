const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\ProductDetailView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Remove uppercase class from product title h1
content = content.replace(
  /className="text-lg font-black text-slate-900 tracking-tight leading-tight uppercase italic"/g,
  'className="text-lg font-black text-slate-900 tracking-tight leading-tight italic"'
);

// 2. Remove uppercase class from accordion headers
content = content.replace(
  /className="w-full flex items-center justify-between py-3.5 text-left text-xs font-black uppercase text-slate-800 tracking-wider hover:text-\[#002b5c\] transition-colors"/g,
  'className="w-full flex items-center justify-between py-2.5 text-left text-xs font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"'
);

// 3. Let's also check for other accordion buttons (since we replaced py-3.5 with py-2.5 in previous regex, let's catch it)
content = content.replace(
  /py-2.5 text-left text-\[11px\] font-black uppercase/g,
  'py-2.5 text-left text-[11px] font-black'
);

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Uppercase classes removed from title and accordions in ProductDetailView.tsx.");
