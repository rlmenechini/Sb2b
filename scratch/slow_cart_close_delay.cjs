const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\components\\CartDrawer.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_effect = `  React.useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      const frame = requestAnimationFrame(() => {
        setIsAnimating(true);
      });
      return () => cancelAnimationFrame(frame);
    } else {
      setIsAnimating(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);`;

const new_effect = `  React.useEffect(() => {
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

if (content.includes(old_effect)) {
  content = content.replace(old_effect, new_effect);
  console.log("Successfully replaced effect with delay timers.");
} else {
  console.log("Could not find the exact useEffect block in CartDrawer.tsx.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("CartDrawer delay script finished.");
