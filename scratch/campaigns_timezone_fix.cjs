const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Update the startDateTime and endDateTime concatenation logic in handleSubmit
const old_submit = `    const startDateTime = formData.startDate ? \`\${formData.startDate}T\${formData.startTime || '00:00'}\` : '';
    const endDateTime = formData.endDate ? \`\${formData.endDate}T\${formData.endTime || '23:59'}\` : '';`;

const new_submit = `    let startDateTime = '';
    if (formData.startDate) {
      const [year, month, day] = formData.startDate.split('-').map(Number);
      const [hours, minutes] = (formData.startTime || '00:00').split(':').map(Number);
      const localDate = new Date(year, month - 1, day, hours, minutes);
      startDateTime = localDate.toISOString();
    }
    
    let endDateTime = '';
    if (formData.endDate) {
      const [year, month, day] = formData.endDate.split('-').map(Number);
      const [hours, minutes] = (formData.endTime || '23:59').split(':').map(Number);
      const localDate = new Date(year, month - 1, day, hours, minutes);
      endDateTime = localDate.toISOString();
    }`;

if (content.includes(old_submit)) {
  content = content.replace(old_submit, new_submit);
  console.log("Successfully updated campaigns timezone calculation in AdminCampaigns.tsx.");
} else {
  console.log("Could not find the submit datetime concatenation lines in AdminCampaigns.tsx.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
