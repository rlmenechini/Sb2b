const fs = require('fs');
let c = fs.readFileSync('views/AdminView.tsx', 'utf8');
const before = (c.match(/Estornado'\}\}/g) || []).length;
console.log('Double braces found:', before);
c = c.split("Estornado'}}").join("Estornado'}");
const after = (c.match(/Estornado'\}\}/g) || []).length;
console.log('Double braces remaining:', after);
fs.writeFileSync('views/AdminView.tsx', c, 'utf8');
console.log('Done.');
