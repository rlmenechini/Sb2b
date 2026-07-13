
const fs = require('fs');
const lines = fs.readFileSync('views/AdminView.tsx', 'utf8').split('\n');

const cardsBlock = lines.slice(3274, 3327);
const filtersBlock = lines.slice(3327, 3424);

const swapped = [...filtersBlock, ...cardsBlock];

lines.splice(3274, 150, ...swapped);

fs.writeFileSync('views/AdminView.tsx', lines.join('\n'));
console.log('Swapped using exact indices!');

