const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\HomeComercialView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Target section 4: LINHAS DE PRODUTOS
const old_section_4 = `<section className="bg-slate-50 py-6 border-y border-slate-100 w-full">`;
const new_section_4 = `<section className="bg-slate-50 pt-6 pb-2 border-y border-slate-100 w-full">`;

// 2. Target section 5: ONBIO EM AÇÃO (VIDEO SECTION)
const old_section_5 = `<section className="w-full md:max-w-[92%] mx-auto px-4 md:px-6 py-6 md:py-10">`;
const new_section_5 = `<section className="w-full md:max-w-[92%] mx-auto px-4 md:px-6 pt-2 pb-6 md:pt-4 md:pb-10">`;

let modified = 0;

if (content.includes(old_section_4)) {
  content = content.replace(old_section_4, new_section_4);
  console.log("Section 4 padding updated.");
  modified++;
} else {
  console.log("Could not find section 4 block.");
}

if (content.includes(old_section_5)) {
  content = content.replace(old_section_5, new_section_5);
  console.log("Section 5 padding updated.");
  modified++;
} else {
  console.log("Could not find section 5 block.");
}

if (modified === 2) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated HomeComercialView.tsx spacing!");
} else {
  console.log("Failed to apply all replacements.");
}
