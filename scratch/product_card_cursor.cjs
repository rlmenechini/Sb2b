const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\StoreView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_card_class = `        className={\`group rounded-[1.5rem] sm:rounded-[2rem] border overflow-hidden hover:shadow-2xl transition-all duration-300 flex flex-col h-full p-2 sm:p-3 space-y-1 sm:space-y-2 \${cardStyle.bg} \${cardStyle.border}\`}`;

const new_card_class = `        className={\`group rounded-[1.5rem] sm:rounded-[2rem] border overflow-hidden hover:shadow-2xl transition-all duration-300 flex flex-col h-full p-2 sm:p-3 space-y-1 sm:space-y-2 cursor-pointer \${cardStyle.bg} \${cardStyle.border}\`}`;

if (content.includes(old_card_class)) {
  content = content.replace(old_card_class, new_card_class);
  console.log("Successfully replaced ProductCard class in StoreView.tsx.");
} else {
  // Try simple replacement in case of spacing/braces difference
  content = content.replace(
    'space-y-1 sm:space-y-2 ${cardStyle.bg}',
    'space-y-1 sm:space-y-2 cursor-pointer ${cardStyle.bg}'
  );
  console.log("Alternative replacement applied.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("ProductCard cursor update script finished.");
