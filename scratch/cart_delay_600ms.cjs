const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Update useEffect logic for 600ms delay and 600ms transition
const old_effect = `  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      // Retardo de 800ms antes de iniciar a transição de abertura
      const timer = setTimeout(() => {
        setIsAnimating(true);
      }, 800);
      return () => clearTimeout(timer);
    } else {
      // Retardo de 800ms antes de iniciar a transição de fechamento
      const timerAnim = setTimeout(() => {
        setIsAnimating(false);
      }, 800);
      
      const timerRender = setTimeout(() => {
        setShouldRender(false);
      }, 1800); // 800ms retardo + 1000ms duração da animação
      
      return () => {
        clearTimeout(timerAnim);
        clearTimeout(timerRender);
      };
    }
  }, [isOpen]);`;

const new_effect = `  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      // Retardo de 600ms antes de iniciar a transição de abertura
      const timer = setTimeout(() => {
        setIsAnimating(true);
      }, 600);
      return () => clearTimeout(timer);
    } else {
      // Retardo de 600ms antes de iniciar a transição de fechamento
      const timerAnim = setTimeout(() => {
        setIsAnimating(false);
      }, 600);
      
      const timerRender = setTimeout(() => {
        setShouldRender(false);
      }, 1200); // 600ms retardo + 600ms duração da animação
      
      return () => {
        clearTimeout(timerAnim);
        clearTimeout(timerRender);
      };
    }
  }, [isOpen]);`;

content = content.replace(old_effect, new_effect);

// 2. Update styles in transition to 600ms
content = content.replace(
  /1000ms/g,
  '600ms'
);
content = content.replace(
  /duration-1000/g,
  'duration-600'
);

// 3. Update index.html custom style durations from 1.0s to 0.6s
const htmlPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\index.html");
let htmlContent = fs.readFileSync(htmlPath, 'utf-8');

htmlContent = htmlContent.replace(
  /fadeInBackdropCustom 1\.0s/g,
  'fadeInBackdropCustom 0.6s'
);
htmlContent = htmlContent.replace(
  /slideInRightCustom 1\.0s/g,
  'slideInRightCustom 0.6s'
);

fs.writeFileSync(htmlPath, htmlContent, 'utf-8');
console.log("Updated index.html to 0.6s.");

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Updated CartDrawer.tsx to 600ms delay & transitions.");
