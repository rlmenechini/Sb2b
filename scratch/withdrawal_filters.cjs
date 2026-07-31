const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Add state variables
const old_states = `  const [showCommissionFilters, setShowCommissionFilters] = useState(false);
  const [showCouponFilters, setShowCouponFilters] = useState(false);`;

const new_states = `  const [showCommissionFilters, setShowCommissionFilters] = useState(false);
  const [showCouponFilters, setShowCouponFilters] = useState(false);
  const [showWithdrawalFilters, setShowWithdrawalFilters] = useState(false);
  const [withdrawalRequesterFilter, setWithdrawalRequesterFilter] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');`;

// 2. Locate activeTab === 'withdrawals' section and update the header
const old_withdrawals_header = `          {
            activeTab === 'withdrawals' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                  <div>
                    <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Solicitações de Saque</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de pagamentos aos parceiros</p>
                  </div>
                  <div className="flex bg-emerald-50 p-2 rounded-2xl gap-2">
                    <button
                      onClick={() => setWithdrawalCycleFilter('ALL')}
                      className={\`px-4 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === 'ALL' ? 'bg-[#002b5c] text-white shadow-md' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                    >
                      Todos
                    </button>
                    <button
                      onClick={() => setWithdrawalCycleFilter('30')}
                      className={\`px-4 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === '30' ? 'bg-[#002b5c] text-white shadow-md' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                    >
                      Pgt. Dia 30
                    </button>
                    <button
                      onClick={() => setWithdrawalCycleFilter('15')}
                      className={\`px-4 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === '15' ? 'bg-[#002b5c] text-white shadow-md' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                    >
                      Pgt. Dia 15
                    </button>
                  </div>
                </div>`;

const new_withdrawals_header = `          {
            activeTab === 'withdrawals' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                  <div>
                    <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Solicitações de Saque</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de pagamentos aos parceiros</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex bg-emerald-50 p-1.5 rounded-xl gap-1">
                      <button
                        onClick={() => setWithdrawalCycleFilter('ALL')}
                        className={\`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === 'ALL' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                      >
                        Todos
                      </button>
                      <button
                        onClick={() => setWithdrawalCycleFilter('30')}
                        className={\`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === '30' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                      >
                        Pgt. Dia 30
                      </button>
                      <button
                        onClick={() => setWithdrawalCycleFilter('15')}
                        className={\`px-3 py-1.5 rounded-lg font-black text-[9px] uppercase tracking-widest transition-all \${withdrawalCycleFilter === '15' ? 'bg-[#002b5c] text-white shadow-sm' : 'text-emerald-600 hover:bg-emerald-100'}\`}
                      >
                        Pgt. Dia 15
                      </button>
                    </div>
                    <button
                      onClick={() => setShowWithdrawalFilters(!showWithdrawalFilters)}
                      className={\`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all \${showWithdrawalFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}\`}
                    >
                      <Filter size={14} /> Filtrar
                    </button>
                  </div>
                </div>

                {/* Filtros */}
                {showWithdrawalFilters && (
                  <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Buscar Solicitante</label>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
                          <input
                            type="text"
                            placeholder="Buscar por nome ou e-mail..."
                            value={withdrawalRequesterFilter}
                            onChange={e => setWithdrawalRequesterFilter(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 pl-10 pr-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-1">Status da Solicitação</label>
                        <div className="relative">
                          <select
                            value={withdrawalStatusFilter}
                            onChange={e => setWithdrawalStatusFilter(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 px-4 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] appearance-none cursor-pointer"
                          >
                            <option value="ALL">Todos os Status</option>
                            <option value="PENDING">⏳ Pendente</option>
                            <option value="APPROVED">✅ Pago / Aprovado</option>
                            <option value="REJECTED">❌ Rejeitado</option>
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                        </div>
                      </div>
                    </div>

                    {(withdrawalRequesterFilter || withdrawalStatusFilter !== 'ALL') && (
                      <div className="flex justify-start items-center pt-3 border-t border-slate-50">
                        <button
                          onClick={() => {
                            setWithdrawalRequesterFilter('');
                            setWithdrawalStatusFilter('ALL');
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl font-black text-[10px] uppercase hover:bg-red-600 hover:text-white transition-all shadow-sm"
                        >
                          <X size={14} /> Limpar Filtros
                        </button>
                      </div>
                    )}
                  </div>
                )}`;

// 3. Update the withdrawalRequests mapping and empty states
const old_withdrawals_tbody = `                    <tbody className="divide-y divide-slate-100">
                      {withdrawalRequests.filter(req => {
                        if (withdrawalCycleFilter === 'ALL') return true;
                        const date = new Date(req.createdAt);
                        const day = date.getDate();

                        if (withdrawalCycleFilter === '30') {
                          const start = rules.CYCLE_1_START || 1;
                          const end = rules.CYCLE_1_END || 15;
                          if (start > end) return (day >= start || day <= end);
                          return (day >= start && day <= end);
                        }
                        if (withdrawalCycleFilter === '15') {
                          const start = rules.CYCLE_2_START || 16;
                          const end = rules.CYCLE_2_END || 31;
                          if (start > end) return (day >= start || day <= end);
                          return (day >= start && day <= end);
                        }
                        return true;
                      }).map(req => {`;

const new_withdrawals_tbody = `                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const filtered = withdrawalRequests.filter(req => {
                          // Cycle filter
                          if (withdrawalCycleFilter !== 'ALL') {
                            const date = new Date(req.createdAt);
                            const day = date.getDate();

                            if (withdrawalCycleFilter === '30') {
                              const start = rules.CYCLE_1_START || 1;
                              const end = rules.CYCLE_1_END || 15;
                              const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                              if (!inCycle) return false;
                            }
                            if (withdrawalCycleFilter === '15') {
                              const start = rules.CYCLE_2_START || 16;
                              const end = rules.CYCLE_2_END || 31;
                              const inCycle = start > end ? (day >= start || day <= end) : (day >= start && day <= end);
                              if (!inCycle) return false;
                            }
                          }

                          // Requester filter
                          if (withdrawalRequesterFilter) {
                            const user = users.find(u => u.id === req.userId);
                            const term = withdrawalRequesterFilter.toLowerCase();
                            const matches = (user?.name || '').toLowerCase().includes(term) || (user?.email || '').toLowerCase().includes(term);
                            if (!matches) return false;
                          }

                          // Status filter
                          if (withdrawalStatusFilter !== 'ALL') {
                            if (req.status !== withdrawalStatusFilter) return false;
                          }

                          return true;
                        });

                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} className="px-8 py-10 text-center text-slate-400 italic">
                                Nenhuma solicitação de saque encontrada para os filtros aplicados.
                              </td>
                            </tr>
                          );
                        }

                        return filtered.map(req => {`;

// 4. Update the close bracket for the IIFE and the old empty state
const old_withdrawals_tbody_end = `                        );
                      })}
                      {withdrawalRequests.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-8 py-10 text-center text-slate-400 italic">Nenhuma solicitação de saque.</td>
                        </tr>
                      )}
                    </tbody>`;

const new_withdrawals_tbody_end = `                        );
                        });
                      })()}
                    </tbody>`;

let modified = 0;

if (content.includes(old_states)) {
  content = content.replace(old_states, new_states);
  console.log("State variables updated.");
  modified++;
} else {
  console.log("Could not find states block.");
}

if (content.includes(old_withdrawals_header)) {
  content = content.replace(old_withdrawals_header, new_withdrawals_header);
  console.log("Withdrawals header and filters updated.");
  modified++;
} else {
  console.log("Could not find withdrawals header block.");
}

if (content.includes(old_withdrawals_tbody)) {
  content = content.replace(old_withdrawals_tbody, new_withdrawals_tbody);
  console.log("Withdrawals tbody start updated.");
  modified++;
} else {
  console.log("Could not find withdrawals tbody start block.");
}

if (content.includes(old_withdrawals_tbody_end)) {
  content = content.replace(old_withdrawals_tbody_end, new_withdrawals_tbody_end);
  console.log("Withdrawals tbody end and empty state updated.");
  modified++;
} else {
  console.log("Could not find withdrawals tbody end block.");
}

if (modified === 4) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated AdminView.tsx with withdrawal filters!");
} else {
  console.log("Failed to apply all replacements.");
}
