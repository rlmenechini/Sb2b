const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Remove formatDateTimeForInput helper that we added previously
content = content.replace(
  `  const formatDateTimeForInput = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return \`\${year}-\${month}-\${day}T\${hours}:\${minutes}\`;
  };`,
  ''
);

// 2. Redefine formData state
const old_state = `  const [formData, setFormData] = useState({
    name: '',
    objective: '',
    startDate: '',
    endDate: '',
    status: 'DRAFT' as CampaignStatus,
    productIds: [] as string[],
    couponId: '',
    prizeDescription: '',
    prizes: [] as CampaignPrize[],
    salesGoal: '',
    revenueGoal: '',
    discountPercentage: '',
    targetType: 'PRODUCT' as 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL',
    targetIds: [] as string[]
  });`;

const new_state = `  const [formData, setFormData] = useState({
    name: '',
    objective: '',
    startDate: '',
    startTime: '00:00',
    endDate: '',
    endTime: '23:59',
    status: 'DRAFT' as CampaignStatus,
    productIds: [] as string[],
    couponId: '',
    prizeDescription: '',
    prizes: [] as CampaignPrize[],
    salesGoal: '',
    revenueGoal: '',
    discountPercentage: '',
    targetType: 'PRODUCT' as 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL',
    targetIds: [] as string[]
  });`;

content = content.replace(old_state, new_state);

// 3. Update openModal mapping
const old_open = `  const openModal = (campaign?: Campaign) => {
    if (campaign) {
      setEditingId(campaign.id);
      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: formatDateTimeForInput(campaign.startDate),
        endDate: formatDateTimeForInput(campaign.endDate),
        status: campaign.status,
        productIds: campaign.productIds || [],
        couponId: campaign.couponId || '',
        prizeDescription: campaign.prizeDescription || '',
        prizes: campaign.prizes || [],
        salesGoal: campaign.salesGoal?.toString() || '',
        revenueGoal: campaign.revenueGoal?.toString() || '',
        discountPercentage: campaign.discountPercentage !== undefined ? (campaign.discountPercentage * 100).toString() : '',
        targetType: campaign.targetType || 'PRODUCT',
        targetIds: campaign.targetIds || campaign.productIds || []
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '', objective: '', startDate: '', endDate: '', status: 'DRAFT', productIds: [], couponId: '', prizeDescription: '', prizes: [], salesGoal: '', revenueGoal: '',
        discountPercentage: '', targetType: 'PRODUCT', targetIds: []
      });
    }
    setIsModalOpen(true);
  };`;

const new_open = `  const openModal = (campaign?: Campaign) => {
    if (campaign) {
      setEditingId(campaign.id);
      
      let startDatePart = '';
      let startTimePart = '00:00';
      if (campaign.startDate) {
        const d = new Date(campaign.startDate);
        if (!isNaN(d.getTime())) {
          startDatePart = \`\${d.getFullYear()}-\${String(d.getMonth() + 1).padStart(2, '0')}-\${String(d.getDate()).padStart(2, '0')}\`;
          startTimePart = \`\${String(d.getHours()).padStart(2, '0')}:\${String(d.getMinutes()).padStart(2, '0')}\`;
        }
      }
      
      let endDatePart = '';
      let endTimePart = '23:59';
      if (campaign.endDate) {
        const d = new Date(campaign.endDate);
        if (!isNaN(d.getTime())) {
          endDatePart = \`\${d.getFullYear()}-\${String(d.getMonth() + 1).padStart(2, '0')}-\${String(d.getDate()).padStart(2, '0')}\`;
          endTimePart = \`\${String(d.getHours()).padStart(2, '0')}:\${String(d.getMinutes()).padStart(2, '0')}\`;
        }
      }

      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: startDatePart,
        startTime: startTimePart,
        endDate: endDatePart,
        endTime: endTimePart,
        status: campaign.status,
        productIds: campaign.productIds || [],
        couponId: campaign.couponId || '',
        prizeDescription: campaign.prizeDescription || '',
        prizes: campaign.prizes || [],
        salesGoal: campaign.salesGoal?.toString() || '',
        revenueGoal: campaign.revenueGoal?.toString() || '',
        discountPercentage: campaign.discountPercentage !== undefined ? (campaign.discountPercentage * 100).toString() : '',
        targetType: campaign.targetType || 'PRODUCT',
        targetIds: campaign.targetIds || campaign.productIds || []
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '', objective: '', startDate: '', startTime: '00:00', endDate: '', endTime: '23:59', status: 'DRAFT', productIds: [], couponId: '', prizeDescription: '', prizes: [], salesGoal: '', revenueGoal: '',
        discountPercentage: '', targetType: 'PRODUCT', targetIds: []
      });
    }
    setIsModalOpen(true);
  };`;

content = content.replace(old_open, new_open);

// 4. Update handleSubmit date concatenation
const old_submit = `    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: formData.startDate,
      endDate: formData.endDate,`;

const new_submit = `    const startDateTime = formData.startDate ? \`\${formData.startDate}T\${formData.startTime || '00:00'}\` : '';
    const endDateTime = formData.endDate ? \`\${formData.endDate}T\${formData.endTime || '23:59'}\` : '';
    
    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: startDateTime,
      endDate: endDateTime,`;

content = content.replace(old_submit, new_submit);

// 5. Replace datetime-local input fields with separate date and time fields
const old_inputs = `                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data/Hora Inicial *</label>
                    <input required value={formData.startDate} onChange={e=>setFormData({...formData, startDate: e.target.value})} type="datetime-local" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data/Hora Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="datetime-local" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`;

const new_inputs = `                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Inicial *</label>
                    <input required value={formData.startDate} onChange={e=>setFormData({...formData, startDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Hora Inicial *</label>
                    <input required value={formData.startTime} onChange={e=>setFormData({...formData, startTime: e.target.value})} type="time" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Data Final *</label>
                    <input required value={formData.endDate} onChange={e=>setFormData({...formData, endDate: e.target.value})} type="date" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Hora Final *</label>
                    <input required value={formData.endTime} onChange={e=>setFormData({...formData, endTime: e.target.value})} type="time" className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" />
                  </div>`;

content = content.replace(old_inputs, new_inputs);

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully updated campaign form fields to split date and time.");
