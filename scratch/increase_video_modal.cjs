const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\HomeComercialView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Replace max-w-3xl with max-w-6xl in the video modal section
const old_modal = `<div className="w-full max-w-3xl aspect-video bg-black rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl relative" onClick={(e) => e.stopPropagation()}>`;
const new_modal = `<div className="w-full max-w-6xl aspect-video bg-black rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-300" onClick={(e) => e.stopPropagation()}>`;

if (content.includes(old_modal)) {
  content = content.replace(old_modal, new_modal);
  console.log("Successfully increased video modal size.");
} else {
  console.log("Could not find the exact video modal tag in HomeComercialView.tsx.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Video modal script finished.");
