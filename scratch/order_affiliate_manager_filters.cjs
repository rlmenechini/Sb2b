const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Add states for orders affiliate and manager filters
const old_states = `  const [showWithdrawalFilters, setShowWithdrawalFilters] = useState(false);
  const [withdrawalRequesterFilter, setWithdrawalRequesterFilter] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');`;

const new_states = `  const [showWithdrawalFilters, setShowWithdrawalFilters] = useState(false);
  const [withdrawalRequesterFilter, setWithdrawalRequesterFilter] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');
  const [orderAffiliateFilter, setOrderAffiliateFilter] = useState('ALL');
  const [orderManagerFilter, setOrderManagerFilter] = useState('ALL');`;

// 2. Update filteredOrders calculation
const old_memo = `      // Filtro por Mês (YYYY-MM)
      let matchesMonth = true;
      if (orderMonthFilter) {
        const orderMonthStr = o.createdAt.substring(0, 7); // YYYY-MM
        matchesMonth = orderMonthStr === orderMonthFilter;
      }

      return matchesSearch && matchesStatus && matchesStart && matchesEnd && matchesMonth;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, users, orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter]);`;

const new_memo = `      // Filtro por Mês (YYYY-MM)
      let matchesMonth = true;
      if (orderMonthFilter) {
        const orderMonthStr = o.createdAt.substring(0, 7); // YYYY-MM
        matchesMonth = orderMonthStr === orderMonthFilter;
      }

      const matchesAffiliate = orderAffiliateFilter === 'ALL' || o.affiliateId === orderAffiliateFilter;
      const matchesManager = orderManagerFilter === 'ALL' || o.managerId === orderManagerFilter;

      return matchesSearch && matchesStatus && matchesStart && matchesEnd && matchesMonth && matchesAffiliate && matchesManager;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, users, orderSearchTerm, orderStatusFilter, orderDateStart, orderDateEnd, orderMonthFilter, orderAffiliateFilter, orderManagerFilter]);`;

// 3. Add filters to order filters card
const old_filters_inputs = `                <div className="flex flex-col md:flex-row gap-3 items-end pt-3 border-t border-slate-50">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Início</label>
                      <input type="date" value={orderDateStart} onChange={e => setOrderDateStart(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Fim</label>
                      <input type="date" value={orderDateEnd} onChange={e => setOrderDateEnd(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                  </div>

                  {(orderSearchTerm || orderStatusFilter !== 'ALL' || orderDateStart || orderDateEnd || orderMonthFilter) && (
                    <button
                      onClick={() => {
                        setOrderSearchTerm('');
                        setOrderStatusFilter('ALL');
                        setOrderDateStart('');
                        setOrderDateEnd('');
                        setOrderMonthFilter('');
                      }}`;

const new_filters_inputs = `                <div className="flex flex-col md:flex-row gap-3 items-end pt-3 border-t border-slate-50">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Início</label>
                      <input type="date" value={orderDateStart} onChange={e => setOrderDateStart(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Data Fim</label>
                      <input type="date" value={orderDateEnd} onChange={e => setOrderDateEnd(e.target.value)} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Afiliado</label>
                      <div className="relative">
                        <select
                          value={orderAffiliateFilter}
                          onChange={e => setOrderAffiliateFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Afiliados</option>
                          {users.filter(u => u.role === UserRole.AFFILIATE).map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Filtrar por Gestor</label>
                      <div className="relative">
                        <select
                          value={orderManagerFilter}
                          onChange={e => setOrderManagerFilter(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                        >
                          <option value="ALL">Todos os Gestores</option>
                          {users.filter(u => u.role === UserRole.MANAGER).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                      </div>
                    </div>
                  </div>

                  {(orderSearchTerm || orderStatusFilter !== 'ALL' || orderDateStart || orderDateEnd || orderMonthFilter || orderAffiliateFilter !== 'ALL' || orderManagerFilter !== 'ALL') && (
                    <button
                      onClick={() => {
                        setOrderSearchTerm('');
                        setOrderStatusFilter('ALL');
                        setOrderDateStart('');
                        setOrderDateEnd('');
                        setOrderMonthFilter('');
                        setOrderAffiliateFilter('ALL');
                        setOrderManagerFilter('ALL');
                      }}`;

let modified = 0;

if (content.includes(old_states)) {
  content = content.replace(old_states, new_states);
  console.log("State variables added.");
  modified++;
} else {
  console.log("Could not find states block.");
}

if (content.includes(old_memo)) {
  content = content.replace(old_memo, new_memo);
  console.log("filteredOrders memo updated.");
  modified++;
} else {
  console.log("Could not find filteredOrders memo block.");
}

if (content.includes(old_filters_inputs)) {
  content = content.replace(old_filters_inputs, new_filters_inputs);
  console.log("Inputs and Clear button updated inside orders filter card.");
  modified++;
} else {
  console.log("Could not find filter inputs block.");
}

if (modified === 3) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated AdminView.tsx with affiliate and manager order filters!");
} else {
  console.log("Failed to apply all replacements.");
}
