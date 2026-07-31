const fs = require('fs');
const path = require('path');

// 1. Update AdminCampaigns.tsx loadCampaigns function
const campaignPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let campaignContent = fs.readFileSync(campaignPath, 'utf-8');

const hasCrlf = campaignContent.includes('\r\n');
if (hasCrlf) {
  campaignContent = campaignContent.replace(/\r\n/g, '\n');
}

const old_load_block = `  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const data = await getCampaigns();
      
      // Apuração automática
      const updatedCampaigns = await Promise.all(data.map(async (camp) => {`;

const new_load_block = `  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const data = await getCampaigns();
      
      // Apuração automática
      const updatedCampaigns = await Promise.all(data.map(async (camp) => {
        // Auto-desativar se passou o período
        if (camp.status === 'ACTIVE' && new Date() > new Date(camp.endDate)) {
          try {
            await updateCampaign(camp.id, { status: 'ENDED' });
            camp.status = 'ENDED';
          } catch (e) {
            console.error("Failed to auto-deactivate campaign:", e);
          }
        }
`;

campaignContent = campaignContent.replace(old_load_block, new_load_block);

if (hasCrlf) {
  campaignContent = campaignContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(campaignPath, campaignContent, 'utf-8');
console.log("Successfully updated AdminCampaigns loadCampaigns with auto-deactivation.");

// 2. Update App.tsx startup fetching logic
const appPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\App.tsx");
let appContent = fs.readFileSync(appPath, 'utf-8');

const appHasCrlf = appContent.includes('\r\n');
if (appHasCrlf) {
  appContent = appContent.replace(/\r\n/g, '\n');
}

const old_fetch_block = `      // Carregar Campanhas para desconto
      getCampaigns().then((data) => {
        if (isMountedRef.current) {
          setCampaigns(data);
        }
      }).catch(err => console.error("Error loading campaigns in App:", err));`;

const new_fetch_block = `      // Carregar Campanhas para desconto
      getCampaigns().then(async (data) => {
        if (isMountedRef.current) {
          const now = new Date();
          const processed = await Promise.all(data.map(async (camp) => {
            if (camp.status === 'ACTIVE' && now > new Date(camp.endDate)) {
              try {
                const { updateCampaign } = await import('./src/services/analytics');
                await updateCampaign(camp.id, { status: 'ENDED' });
                return { ...camp, status: 'ENDED' as const };
              } catch (e) {
                console.error("Failed to auto-expire campaign in App:", e);
              }
            }
            return camp;
          }));
          setCampaigns(processed);
        }
      }).catch(err => console.error("Error loading campaigns in App:", err));`;

appContent = appContent.replace(old_fetch_block, new_fetch_block);

if (appHasCrlf) {
  appContent = appContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(appPath, appContent, 'utf-8');
console.log("Successfully updated App.tsx startup check with auto-deactivation.");
