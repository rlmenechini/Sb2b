const fs = require('fs');
const path = require('path');

// 1. Update index.html style tag
const htmlPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\index.html");
let htmlContent = fs.readFileSync(htmlPath, 'utf-8');

const old_style = `  <style>
    body {
      font-family: 'Inter', sans-serif;
    }
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-8px); }
      40% { transform: translateX(8px); }
      60% { transform: translateX(-5px); }
      80% { transform: translateX(5px); }
    }
    .animate-shake {
      animation: shake 0.4s ease;
    }
  </style>`;

const new_style = `  <style>
    body {
      font-family: 'Inter', sans-serif;
    }
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-8px); }
      40% { transform: translateX(8px); }
      60% { transform: translateX(-5px); }
      80% { transform: translateX(5px); }
    }
    .animate-shake {
      animation: shake 0.4s ease;
    }
    @keyframes slideInRightCustom {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }
    @keyframes fadeInBackdropCustom {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .custom-cart-backdrop {
      animation: fadeInBackdropCustom 1.0s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    .custom-cart-panel {
      animation: slideInRightCustom 1.0s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
  </style>`;

if (htmlContent.includes(old_style)) {
  htmlContent = htmlContent.replace(old_style, new_style);
  fs.writeFileSync(htmlPath, htmlContent, 'utf-8');
  console.log("Added custom keyframe transitions to index.html.");
} else {
  console.log("Could not find style tag in index.html.");
}

// 2. Update CartDrawer.tsx elements to use these custom animation classes
const drawerPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");
let drawerContent = fs.readFileSync(drawerPath, 'utf-8');

// Replace backdrop
drawerContent = drawerContent.replace(
  `className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-700 transition-all"`,
  `className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm custom-cart-backdrop transition-all"`
);

// Replace content panel
drawerContent = drawerContent.replace(
  `className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-700"`,
  `className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl custom-cart-panel"`
);

fs.writeFileSync(drawerPath, drawerContent, 'utf-8');
console.log("Updated CartDrawer.tsx to use custom anim classes.");
