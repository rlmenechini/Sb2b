const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AboutView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Root container spacing
content = content.replace(
  /space-y-20 pb-20 pt-8/g,
  'space-y-10 pb-10 pt-4'
);

// 2. Hero Section pt/spacing
content = content.replace(
  /className="text-center space-y-6 pt-10"/g,
  'className="text-center space-y-3 pt-4"'
);

// 3. Grid Institucional gap
content = content.replace(
  /className="grid grid-cols-1 md:grid-cols-2 gap-12"/g,
  'className="grid grid-cols-1 md:grid-cols-2 gap-8"'
);
content = content.replace(
  /className="space-y-8"/g,
  'className="space-y-5"'
);

// 4. Values section spacing (Nossos Valores)
content = content.replace(
  /className="bg-white rounded-\[4rem\] p-12 md:p-20 shadow-sm border border-slate-100"/g,
  'className="bg-white rounded-3xl p-8 md:p-12 shadow-sm border border-slate-100"'
);
content = content.replace(
  /className="text-center mb-16"/g,
  'className="text-center mb-8"'
);
content = content.replace(
  /className="grid grid-cols-1 md:grid-cols-3 gap-12"/g,
  'className="grid grid-cols-1 md:grid-cols-3 gap-6"'
);
content = content.replace(
  /className="space-y-4 text-center group"/g,
  'className="space-y-2 text-center group"'
);

// 5. CTA Final spacing
content = content.replace(
  /className="bg-slate-900 rounded-\[4rem\] p-12 text-center text-white space-y-8 overflow-hidden relative"/g,
  'className="bg-slate-900 rounded-3xl p-8 text-center text-white space-y-5 overflow-hidden relative"'
);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully compacted AboutView layouts.");
