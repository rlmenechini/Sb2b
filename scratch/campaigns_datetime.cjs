const fs = require('fs');
const path = require('path');

// 1. Update AdminCampaigns.tsx
const campaignPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let campaignContent = fs.readFileSync(campaignPath, 'utf-8');

const hasCrlf = campaignContent.includes('\r\n');
if (hasCrlf) {
  campaignContent = campaignContent.replace(/\r\n/g, '\n');
}

// Add format helper function inside AdminCampaigns
const old_state_init = `  const [editingId, setEditingId] = useState<string | null>(null);`;
const new_state_init = `  const [editingId, setEditingId] = useState<string | null>(null);
  
  const formatDateTimeForInput = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return \`\${year}-\${month}-\${day}T\${hours}:\${minutes}\`;
  };`;

campaignContent = campaignContent.replace(old_state_init, new_state_init);

// Update openModal to use helper
const old_open_modal = `      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: campaign.startDate,
        endDate: campaign.endDate,`;

const new_open_modal = `      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: formatDateTimeForInput(campaign.startDate),
        endDate: formatDateTimeForInput(campaign.endDate),`;

campaignContent = campaignContent.replace(old_open_modal, new_open_modal);

// Update input elements type to datetime-local
campaignContent = campaignContent.replace(
  `<div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Inicial *</label>
                    <input required value={formData.startDate} onChange={e=>setFormData({...formData, startDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`,
  `<div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data/Hora Inicial *</label>
                    <input required value={formData.startDate} onChange={e=>setFormData({...formData, startDate: e.target.value})} type="datetime-local" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`
);

campaignContent = campaignContent.replace(
  `<div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`,
  `<div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data/Hora Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="datetime-local" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`
);

if (hasCrlf) {
  campaignContent = campaignContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(campaignPath, campaignContent, 'utf-8');
console.log("Successfully updated AdminCampaigns with datetime-local fields.");

// 2. Update App.tsx logic to compare actual Dates instead of date-only strings
const appPath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\App.tsx");
let appContent = fs.readFileSync(appPath, 'utf-8');

const appHasCrlf = appContent.includes('\r\n');
if (appHasCrlf) {
  appContent = appContent.replace(/\r\n/g, '\n');
}

const old_memo_app = `    // Buscar campanhas ativas para aplicar desconto
    const todayStr = new Date().toISOString().split('T')[0];
    const activeCampaigns = campaigns.filter(c => 
      c.status === 'ACTIVE' && 
      c.startDate <= todayStr && 
      c.endDate >= todayStr &&
      c.discountPercentage !== undefined && 
      c.discountPercentage > 0
    );`;

const new_memo_app = `    // Buscar campanhas ativas para aplicar desconto
    const now = new Date();
    const activeCampaigns = campaigns.filter(c => {
      if (c.status !== 'ACTIVE') return false;
      const start = new Date(c.startDate);
      const end = new Date(c.endDate);
      return now >= start && now <= end && c.discountPercentage !== undefined && c.discountPercentage > 0;
    });`;

appContent = appContent.replace(old_memo_app, new_memo_app);

if (appHasCrlf) {
  appContent = appContent.replace(/\n/g, '\r\n');
}
fs.writeFileSync(appPath, appContent, 'utf-8');
console.log("Successfully updated App.tsx date comparison logic.");
