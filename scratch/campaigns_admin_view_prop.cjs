const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_render = `              <AdminCampaigns products={products} coupons={coupons} />`;
const new_render = `              <AdminCampaigns products={products} coupons={coupons} categories={categories} />`;

if (content.includes(old_render)) {
  content = content.replace(old_render, new_render);
  console.log("Successfully added categories prop to AdminCampaigns tag in AdminView.tsx.");
} else {
  console.log("Could not find the AdminCampaigns tag in AdminView.tsx.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
