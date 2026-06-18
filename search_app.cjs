const fs = require('fs');
const content = fs.readFileSync('views/DashboardView.tsx', 'utf8');
const lines = content.split('\n');
lines.forEach((line, index) => {
  if (line.includes('invitationLinks') || line.includes('invitation_links')) {
    console.log(`${index + 1}: ${line.trim()}`);
  }
});
