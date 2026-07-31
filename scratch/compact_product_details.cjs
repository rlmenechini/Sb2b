const fs = require('fs');
const path = require('path');

// 1. Update ProductDetailView.tsx
const detailPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\ProductDetailView.tsx");
let detailContent = fs.readFileSync(detailPath, 'utf-8');

const hasCrlf = detailContent.includes('\r\n');
if (hasCrlf) {
  detailContent = detailContent.replace(/\r\n/g, '\n');
}

// Breadcrumb text-[9px] to text-xs
detailContent = detailContent.replace(
  `nav className="flex items-center gap-2 text-[9px] text-slate-400 font-black uppercase tracking-wider mb-6 pb-4 border-b border-slate-50"`,
  `nav className="flex items-center gap-2 text-xs text-slate-400 font-black uppercase tracking-wider mb-6 pb-4 border-b border-slate-50"`
);

// Title text-lg to text-2xl
detailContent = detailContent.replace(
  `h1 className="text-lg font-black text-slate-900 tracking-tight leading-tight italic">{product.name}</h1>`,
  `h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight italic">{product.name}</h1>`
);

// SKU text-[10px] to text-xs
detailContent = detailContent.replace(
  `className="flex items-center gap-3 text-[10px] font-bold text-slate-450 uppercase tracking-wider"`,
  `className="flex items-center gap-3 text-xs font-bold text-slate-450 uppercase tracking-wider"`
);

// Rating reviews count button text-[10px] to text-xs
detailContent = detailContent.replace(
  `className="text-[#002b5c] text-[10px] font-black uppercase tracking-wider hover:underline"`,
  `className="text-[#002b5c] text-xs font-black uppercase tracking-wider hover:underline"`
);

// Size selector label text-[9px] to text-xs
detailContent = detailContent.replace(
  `className={\`text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 \${`,
  `className={\`text-xs font-black uppercase tracking-widest flex items-center gap-1.5 \${`
);

// Size selector buttons text-[9px] px-3 py-1.5 to text-xs px-4 py-2.5
detailContent = detailContent.replace(
  `className={\`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all border shadow-sm \${`,
  `className={\`px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all border shadow-sm \${`
);

// Price Unitário label text-[8px] or Por apenas text-[9px] to text-xs
detailContent = detailContent.replace(
  `<span className="text-[8px] font-black text-slate-450 uppercase tracking-widest">Valor Unitário</span>`,
  `<span className="text-xs font-black text-slate-450 uppercase tracking-widest">Valor Unitário</span>`
);
detailContent = detailContent.replace(
  `<span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Por apenas:</span>`,
  `<span className="text-xs font-black text-emerald-600 uppercase tracking-widest">Por apenas:</span>`
);
detailContent = detailContent.replace(
  `<span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">De:</span>`,
  `<span className="text-xs font-black text-slate-400 uppercase tracking-widest">De:</span>`
);

// Price Unitário text-2xl to text-4xl
detailContent = detailContent.replace(
  `<p className="text-2xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>`,
  `<p className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tighter">R$ {formatCurrency(currentPrice)}</p>`
);
detailContent = detailContent.replace(
  `<p className="text-2xl font-black text-[#002b5c] tracking-tighter">R$ {formatCurrency(currentPrice)}</p>`,
  `<p className="text-3xl sm:text-4xl font-black text-[#002b5c] tracking-tighter">R$ {formatCurrency(currentPrice)}</p>`
);

// Quantity selector wrapper and input height h-9 to h-12
detailContent = detailContent.replace(
  `className={\`flex items-center border rounded-lg overflow-hidden bg-white h-9 shadow-sm \${product.stock <= 0 ? 'opacity-50 border-slate-100' : 'border-slate-200 focus-within:border-slate-450'}\`}`,
  `className={\`flex items-center border rounded-xl overflow-hidden bg-white h-12 shadow-sm \${product.stock <= 0 ? 'opacity-50 border-slate-100' : 'border-slate-200 focus-within:border-slate-450'}\`}`
);
// Quantity input font-size to text-base
detailContent = detailContent.replace(
  `className="w-10 text-center font-black text-slate-950 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed text-sm"`,
  `className="w-12 text-center font-black text-slate-950 outline-none h-full bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed text-base"`
);

// Add to Cart Button height h-9 to h-12, and font size text-[10px] to text-xs sm:text-sm
detailContent = detailContent.replace(
  `className={\`flex-1 h-9 rounded-lg font-black text-[10px] uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 \${`,
  `className={\`flex-1 h-12 rounded-xl font-black text-xs sm:text-sm uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 \${`
);

// Acordeões py-2.5 text-[11px] to py-4 text-xs sm:text-sm
detailContent = detailContent.replace(
  `className="w-full flex items-center justify-between py-2.5 text-left text-[11px] font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"`,
  `className="w-full flex items-center justify-between py-4 text-left text-xs sm:text-sm font-black text-slate-800 tracking-wider hover:text-[#002b5c] transition-colors"`
);
// Acordeões description text-xs to text-sm
detailContent = detailContent.replace(
  `className="text-xs text-slate-500 font-medium leading-relaxed whitespace-pre-wrap"`,
  `className="text-sm text-slate-500 font-medium leading-relaxed whitespace-pre-wrap"`
);

if (hasCrlf) {
  detailContent = detailContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(detailPath, detailContent, 'utf-8');
console.log("Successfully updated ProductDetailView font sizes and dimensions.");

// 2. Update AdminView.tsx
const adminPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\[MODIFY] c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");
// Wait, path is normalize. Let's fix path.
const correctAdminPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");
let adminContent = fs.readFileSync(correctAdminPath, 'utf-8');

const adminHasCrlf = adminContent.includes('\r\n');
if (adminHasCrlf) {
  adminContent = adminContent.replace(/\r\n/g, '\n');
}

// Replace images upload limit from 4 to 3
adminContent = adminContent.replace(
  `if (productForm.images.length >= 4) {`,
  `if (productForm.images.length >= 3) {`
);
adminContent = adminContent.replace(
  `alert('Limite máximo de 4 imagens atingido.');`,
  `alert('Limite máximo de 3 imagens atingido.');`
);
adminContent = adminContent.replace(
  `Galeria (Até 4)`,
  `Galeria (Até 3)`
);
adminContent = adminContent.replace(
  `productForm.images.length < 4`,
  `productForm.images.length < 3`
);

if (adminHasCrlf) {
  adminContent = adminContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(correctAdminPath, adminContent, 'utf-8');
console.log("Successfully updated AdminView product image limit to 3.");
