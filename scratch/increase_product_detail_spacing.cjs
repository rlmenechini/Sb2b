const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\ProductDetailView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Column wrapper space-y-4 to space-y-7
content = content.replace(
  `<div className="lg:col-span-6 flex flex-col space-y-4">`,
  `<div className="lg:col-span-6 flex flex-col space-y-7">`
);

// 2. Size selector border-t pt-3 space-y-2 to pt-5 space-y-3
content = content.replace(
  `id="size-selector" className={\`border-t pt-3 space-y-2`,
  `id="size-selector" className={\`border-t pt-5 space-y-3`
);

// 3. Price block padding p-3 to p-4.5
content = content.replace(
  `className="space-y-1 bg-white p-3 rounded-xl border border-slate-100"`,
  `className="space-y-2 bg-white p-4.5 rounded-xl border border-slate-100"`
);

// 4. Quantity/Cart row pt-1 gap-2.5 to pt-3 gap-4
content = content.replace(
  `className="flex flex-wrap gap-2.5 pt-1 items-center"`,
  `className="flex flex-wrap gap-4 pt-3 items-center"`
);

// 5. Accordions section pt-6 to pt-8
content = content.replace(
  `className="pt-6 border-t border-slate-100"`,
  `className="pt-8 border-t border-slate-100"`
);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully increased spacing in ProductDetailView.tsx");
