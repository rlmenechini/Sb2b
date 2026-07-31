const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Replace backdrop element classes
const old_backdrop = `    <div \n      className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm transition-all"\n      onClick={onClose}\n    >`;

const new_backdrop = `    <div \n      className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-750 transition-all"\n      onClick={onClose}\n    >`;

// If exact match fails, let's do simple line search
content = content.replace(
  `className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm transition-all"`,
  `className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-700 transition-all"`
);

// Replace slide in duration of the sidebar panel
content = content.replace(
  `className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-300"`,
  `className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-700"`
);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully slowed down the CartDrawer animation.");
