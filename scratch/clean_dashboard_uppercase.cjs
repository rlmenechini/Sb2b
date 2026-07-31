const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\DashboardView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Remove uppercase from headings (h1, h2, h3, h4)
content = content.replace(/italic uppercase/g, 'italic');
content = content.replace(/uppercase italic/g, 'italic');
content = content.replace(/uppercase tracking-wide/g, 'tracking-wide');
content = content.replace(/uppercase tracking-widest/g, 'tracking-widest');
content = content.replace(/uppercase tracking-tight/g, 'tracking-tight');
content = content.replace(/font-black uppercase text-slate-900/g, 'font-black text-slate-900');
content = content.replace(/text-slate-900 uppercase/g, 'text-slate-900');

// 2. Remove uppercase from text/paragraph labels and descriptions acting as subtitles
content = content.replace(/font-black uppercase text-slate-400/g, 'font-black text-slate-400');
content = content.replace(/font-bold uppercase tracking-widest/g, 'font-bold tracking-widest');
content = content.replace(/font-black uppercase tracking-widest/g, 'font-black tracking-widest');
content = content.replace(/uppercase tracking-widest/g, 'tracking-widest');
content = content.replace(/uppercase tracking-wider/g, 'tracking-wider');
content = content.replace(/font-black uppercase text-\[10px\]/g, 'font-black text-[10px]');
content = content.replace(/font-black uppercase leading-none/g, 'font-black leading-none');
content = content.replace(/font-black text-slate-400 uppercase/g, 'font-black text-slate-400');
content = content.replace(/font-black text-red-500 uppercase/g, 'font-black text-red-500');
content = content.replace(/font-black text-amber-500 uppercase/g, 'font-black text-amber-500');

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Removed uppercase classes from headings, subtitles, and labels in DashboardView.tsx.");
