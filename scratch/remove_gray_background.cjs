const fs = require('fs');
const path = require('path');

// 1. Update App.tsx main container classes
const appPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\App.tsx");
let appContent = fs.readFileSync(appPath, 'utf-8');

const old_main = `        <main className={\`\${(view === 'store' || view === 'admin' || view === 'home-comercial') ? 'w-full' : 'container mx-auto px-4'} \${view === 'admin' ? 'pt-1' : 'pt-8'} \${(view === 'store' || view === 'home-comercial') ? 'pb-0' : 'pb-8'} transition-all duration-300 flex-grow relative\`}>`;

const new_main = `        <main className={\`\${(view === 'store' || view === 'admin' || view === 'home-comercial' || view === 'about') ? 'w-full' : 'container mx-auto px-4'} \${view === 'admin' ? 'pt-1' : 'pt-8'} \${(view === 'store' || view === 'home-comercial') ? 'pb-0' : 'pb-8'} transition-all duration-300 flex-grow relative\`}>`;

if (appContent.includes(old_main)) {
  appContent = appContent.replace(old_main, new_main);
  fs.writeFileSync(appPath, appContent, 'utf-8');
  console.log("Updated App.tsx main wrapper class.");
} else {
  console.log("Could not find the exact main wrapper block in App.tsx.");
}

// 2. Update AboutView.tsx root elements to have white background and horizontal padding
const aboutPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AboutView.tsx");
let aboutContent = fs.readFileSync(aboutPath, 'utf-8');

const old_about_root = `  return (
    <div className="max-w-5xl mx-auto space-y-20 pb-20 animate-in fade-in duration-700">`;

const new_about_root = `  return (
    <div className="w-full bg-white min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-20 pb-20 pt-8 animate-in fade-in duration-700">`;

const old_about_end = `    </div>
  );
};

export default AboutView;`;

const new_about_end = `      </div>
    </div>
  );
};

export default AboutView;`;

if (aboutContent.includes(old_about_root)) {
  aboutContent = aboutContent.replace(old_about_root, new_about_root);
  aboutContent = aboutContent.replace(old_about_end, new_about_end);
  fs.writeFileSync(aboutPath, aboutContent, 'utf-8');
  console.log("Modernized AboutView.tsx background wrapper.");
} else {
  console.log("Could not find the root div in AboutView.tsx.");
}
