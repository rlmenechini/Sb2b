const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\StoreView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Decrease size of fragrance name
content = content.replace(
  /className={`text-sm sm:text-lg font-black tracking-tight \${fragrance.color}`}/g,
  'className={`text-xs sm:text-sm font-black tracking-tight ${fragrance.color}`}'
);

// 2. Decrease size buttons text size
content = content.replace(
  /text-\[9px\] sm:text-\[10px\] font-black uppercase tracking-wide whitespace-nowrap/g,
  'text-[8px] sm:text-[9px] font-black uppercase tracking-wide whitespace-nowrap'
);

// 3. Decrease prices text size
content = content.replace(
  /className="text-\[10px\] font-bold text-\\[#7a8a9e\\] uppercase tracking-wider leading-none"/g,
  'className="text-[9px] font-bold text-[#7a8a9e] uppercase tracking-wider leading-none"'
);
content = content.replace(
  /className="text-\[10px\] font-black text-\\[#0fa87f\\] uppercase tracking-wider mt-0.5 leading-none"/g,
  'className="text-[8px] font-black text-[#0fa87f] uppercase tracking-wider mt-0.5 leading-none"'
);
content = content.replace(
  /className="text-xl font-black text-\\[#0f8c6e\\] tracking-tight"/g,
  'className="text-lg font-black text-[#0f8c6e] tracking-tight"'
);
content = content.replace(
  /className="text-\[9px\] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1"/g,
  'className="text-[8px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1"'
);
content = content.replace(
  /className="text-lg font-black text-\\[#002b5c\\] tracking-tight"/g,
  'className="text-base font-black text-[#002b5c] tracking-tight"'
);

// 4. Decrease buy button font size
content = content.replace(
  /text-\[10px\] sm:text-xs uppercase tracking-widest/g,
  'text-[9px] sm:text-[10px] uppercase tracking-widest'
);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully compacted product card typography in StoreView.tsx.");
