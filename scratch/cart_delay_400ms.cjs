const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Update useEffect logic for 400ms delay and 400ms transition
const old_effect = `  React.useEffect(() => {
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

const new_effect = `  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      // Retardo de 400ms antes de iniciar a transição de abertura
      const timer = setTimeout(() => {
        setIsAnimating(true);
      }, 400);
      return () => clearTimeout(timer);
    } else {
      // Retardo de 400ms antes de iniciar a transição de fechamento
      const timerAnim = setTimeout(() => {
        setIsAnimating(false);
      }, 400);
      
      const timerRender = setTimeout(() => {
        setShouldRender(false);
      }, 800); // 400ms retardo + 400ms duração da animação
      
      return () => {
        clearTimeout(timerAnim);
        clearTimeout(timerRender);
      };
    }
  }, [isOpen]);`;

content = content.replace(old_effect, new_effect);

// 2. Update styles in transition to 400ms
content = content.replace(
  /600ms/g,
  '400ms'
);
content = content.replace(
  /duration-600/g,
  'duration-400'
);

// 3. Update index.html custom style durations from 0.6s to 0.4s
const htmlPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\index.html");
let htmlContent = fs.readFileSync(htmlPath, 'utf-8');

htmlContent = htmlContent.replace(
  /fadeInBackdropCustom 0\.6s/g,
  'fadeInBackdropCustom 0.4s'
);
htmlContent = htmlContent.replace(
  /slideInRightCustom 0\.6s/g,
  'slideInRightCustom 0.4s'
);

fs.writeFileSync(htmlPath, htmlContent, 'utf-8');
console.log("Updated index.html to 0.4s.");

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Updated CartDrawer.tsx to 400ms delay & transitions.");
