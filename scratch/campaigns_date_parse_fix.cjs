const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Replace the invalid date concatenation logic inside loadCampaigns
const old_lte = `.lte('created_at', new Date(camp.endDate + 'T23:59:59.999Z').toISOString());`;
const new_lte = `.lte('created_at', new Date(camp.endDate).toISOString());`;

if (content.includes(old_lte)) {
  content = content.replace(old_lte, new_lte);
  console.log("Successfully fixed campaign end date parsing logic in AdminCampaigns.tsx.");
} else {
  console.log("Could not find the lte date parsing line in AdminCampaigns.tsx.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
