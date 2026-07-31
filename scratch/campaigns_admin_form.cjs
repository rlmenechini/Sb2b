const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminCampaigns.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Update AdminCampaignsProps interface
const old_interface = `interface AdminCampaignsProps {
  products: Product[];
  coupons: Coupon[];
}`;

const new_interface = `interface AdminCampaignsProps {
  products: Product[];
  coupons: Coupon[];
  categories: any[];
}`;

content = content.replace(old_interface, new_interface);

// 2. Update React component declaration
const old_decl = `export const AdminCampaigns: React.FC<AdminCampaignsProps> = ({ products, coupons }) => {`;
const new_decl = `export const AdminCampaigns: React.FC<AdminCampaignsProps> = ({ products, coupons, categories = [] }) => {`;

content = content.replace(old_decl, new_decl);

// 3. Update formData initial state
const old_form_state = `  const [formData, setFormData] = useState({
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
    revenueGoal: ''
  });`;

const new_form_state = `  const [formData, setFormData] = useState({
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

content = content.replace(old_form_state, new_form_state);

// 4. Update openModal mapping
const old_open_modal = `  const openModal = (campaign?: Campaign) => {
    if (campaign) {
      setEditingId(campaign.id);
      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        status: campaign.status,
        productIds: campaign.productIds,
        couponId: campaign.couponId || '',
        prizeDescription: campaign.prizeDescription || '',
        prizes: campaign.prizes || [],
        salesGoal: campaign.salesGoal?.toString() || '',
        revenueGoal: campaign.revenueGoal?.toString() || ''
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '', objective: '', startDate: '', endDate: '', status: 'DRAFT', productIds: [], couponId: '', prizeDescription: '', prizes: [], salesGoal: '', revenueGoal: ''
      });
    }
    setIsModalOpen(true);
  };`;

const new_open_modal = `  const openModal = (campaign?: Campaign) => {
    if (campaign) {
      setEditingId(campaign.id);
      setFormData({
        name: campaign.name,
        objective: campaign.objective,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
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

content = content.replace(old_open_modal, new_open_modal);

// 5. Update handleSubmit logic
const old_submit = `    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: formData.startDate,
      endDate: formData.endDate,
      status: formData.status,
      productIds: formData.productIds,
      couponId: formData.couponId || undefined,
      prizeDescription: formData.prizeDescription || undefined,
      prizes: formData.prizes,
      salesGoal: formData.salesGoal ? Number(formData.salesGoal) : undefined,
      revenueGoal: formData.revenueGoal ? Number(formData.revenueGoal) : undefined
    };`;

const new_submit = `    const payload = {
      name: formData.name,
      objective: formData.objective,
      startDate: formData.startDate,
      endDate: formData.endDate,
      status: formData.status,
      productIds: formData.targetType === 'PRODUCT' ? formData.targetIds : [],
      couponId: formData.couponId || undefined,
      prizeDescription: formData.prizeDescription || undefined,
      prizes: formData.prizes,
      salesGoal: formData.salesGoal ? Number(formData.salesGoal) : undefined,
      revenueGoal: formData.revenueGoal ? Number(formData.revenueGoal) : undefined,
      discountPercentage: formData.discountPercentage ? parseFloat(formData.discountPercentage) / 100 : undefined,
      targetType: formData.targetType,
      targetIds: formData.targetIds
    };`;

content = content.replace(old_submit, new_submit);

// 6. Replace target list block inside modal (Produtos Participantes block)
const old_participants_block = `                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">Produtos Participantes</label>
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                      {products.map(p => (
                        <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={formData.productIds.includes(p.id)}
                            onChange={(e) => {
                              if (e.target.checked) setFormData({...formData, productIds: [...formData.productIds, p.id]});
                              else setFormData({...formData, productIds: formData.productIds.filter(id => id !== p.id)});
                            }}
                            className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          <span className="text-sm font-medium text-slate-700">{p.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>`;

const new_participants_block = `                  {/* DESCONTO E ALVO DA CAMPANHA */}
                  <div className="col-span-2 border-t border-slate-100 pt-5 mt-2 grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Desconto de Afiliado na Campanha (%)</label>
                      <input 
                        value={formData.discountPercentage} 
                        onChange={e=>setFormData({...formData, discountPercentage: e.target.value})} 
                        type="number" 
                        placeholder="Ex: 15 para 15% de desconto" 
                        className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500" 
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Aplicar Desconto da Campanha em:</label>
                      <select 
                        value={formData.targetType} 
                        onChange={e=>{
                          const type = e.target.value as any;
                          setFormData({...formData, targetType: type, targetIds: []});
                        }} 
                        className="w-full border border-slate-200 rounded-xl p-3 font-medium text-sm focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="PRODUCT">Produtos Específicos</option>
                        <option value="CATEGORY">Categorias Específicas</option>
                        <option value="SUBCATEGORY">Subcategorias Específicas</option>
                        <option value="ALL">Todos os Produtos da Loja</option>
                      </select>
                    </div>
                  </div>

                  {formData.targetType !== 'ALL' && (
                    <div className="col-span-2 border-t border-slate-100 pt-5 mt-2">
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">
                        {formData.targetType === 'PRODUCT' && 'Produtos Participantes'}
                        {formData.targetType === 'CATEGORY' && 'Categorias Participantes'}
                        {formData.targetType === 'SUBCATEGORY' && 'Subcategorias Participantes'}
                      </label>
                      <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                        {formData.targetType === 'PRODUCT' && products.map(p => (
                          <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={formData.targetIds.includes(p.id)}
                              onChange={(e) => {
                                if (e.target.checked) setFormData({...formData, targetIds: [...formData.targetIds, p.id]});
                                else setFormData({...formData, targetIds: formData.targetIds.filter(id => id !== p.id)});
                              }}
                              className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                            />
                            <span className="text-sm font-medium text-slate-700">{p.name}</span>
                          </label>
                        ))}
                        {formData.targetType === 'CATEGORY' && categories.map(c => (
                          <label key={c.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={formData.targetIds.includes(c.id)}
                              onChange={(e) => {
                                if (e.target.checked) setFormData({...formData, targetIds: [...formData.targetIds, c.id]});
                                else setFormData({...formData, targetIds: formData.targetIds.filter(id => id !== c.id)});
                              }}
                              className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                            />
                            <span className="text-sm font-medium text-slate-700">{c.name}</span>
                          </label>
                        ))}
                        {formData.targetType === 'SUBCATEGORY' && categories.map(c => 
                          (c.subCategories || []).map((sc) => (
                            <label key={sc.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={formData.targetIds.includes(sc.id)}
                                onChange={(e) => {
                                  if (e.target.checked) setFormData({...formData, targetIds: [...formData.targetIds, sc.id]});
                                  else setFormData({...formData, targetIds: formData.targetIds.filter(id => id !== sc.id)});
                                }}
                                className="rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                              />
                              <span className="text-sm font-medium text-slate-700">{c.name} &rarr; {sc.name}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  )}`;

content = content.replace(old_participants_block, new_participants_block);

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully updated AdminCampaigns form.");
