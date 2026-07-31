const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\HomeComercialView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Target section 6: ONDE USAR
const old_section_6 = `<section id="onde-usar" className="bg-[#FAF9FC] py-10 border-y border-slate-100">`;
const new_section_6 = `<section id="onde-usar" className="bg-[#FAF9FC] pt-10 pb-4 border-y border-slate-100">`;

// 2. Target section 7: POR QUE ESCOLHER ONBIO (BENEFÍCIOS)
const old_section_7 = `<section className="max-w-[92%] mx-auto px-6 py-10">`;
const new_section_7 = `<section className="max-w-[92%] mx-auto px-6 pt-4 pb-10">`;

let modified = 0;

if (content.includes(old_section_6)) {
  content = content.replace(old_section_6, new_section_6);
  console.log("Section 6 padding updated.");
  modified++;
} else {
  console.log("Could not find section 6 block.");
}

if (content.includes(old_section_7)) {
  content = content.replace(old_section_7, new_section_7);
  console.log("Section 7 padding updated.");
  modified++;
} else {
  console.log("Could not find section 7 block.");
}

if (modified === 2) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated HomeComercialView.tsx spacing for benefits!");
} else {
  console.log("Failed to apply all replacements.");
}
