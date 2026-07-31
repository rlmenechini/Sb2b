const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\DashboardView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_block = `          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <TrendingUp className="text-blue-600 mb-2" size={18} />
              <p className="text-slate-400 text-[9px] font-black tracking-widest">Seu Volume Direto ({months[filterMonth].slice(0, 3)})</p>
              <h3 className="text-xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.totalSalesVolume)}</h3>
            </div>
            <div className="bg-[#002b5c] p-4 rounded-2xl text-white shadow-xl relative group overflow-hidden">
              <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/5 rounded-full blur-2xl"></div>
              <Wallet className="text-emerald-400 mb-2 relative z-10" size={18} />
              <p className="text-white/60 text-[9px] font-black tracking-widest relative z-10">Disponível para Saque</p>
              <h3 className="text-xl font-black tracking-tighter italic relative z-10">R$ {formatCurrency(stats.availableBalance)}</h3>
              <button onClick={() => setShowWithdrawalModal(true)} className="absolute top-4 right-4 bg-emerald-500 text-white p-1.5 rounded-xl hover:scale-110 transition-transform shadow-lg z-20"><Plus size={14} strokeWidth={4} /></button>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <Clock className="text-orange-600 mb-2" size={18} />
              <p className="text-slate-400 text-[9px] font-black tracking-widest">Comissões Pendentes</p>
              <h3 className="text-xl font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.pending)}</h3>
            </div>

            {/* Link de Indicação / Vendas */}
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-4 rounded-2xl text-white shadow-xl flex flex-col justify-between group overflow-hidden relative">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-700"></div>
              <div className="relative z-10 space-y-2 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Link2 size={16} className="text-indigo-200" />
                    <p className="text-indigo-100 text-[9px] font-black tracking-widest">Link de Vendas</p>
                  </div>
                  <button
                    onClick={handleCopyLink}
                    disabled={!user.affiliateCode}
                    className="text-[9px] font-black text-[#002b5c] hover:brightness-110 transition-all tracking-widest flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-white/5 shadow-md"
                  >
                    <Copy size={10} /> Copiar
                  </button>
                </div>
                <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                  <p className="text-[9px] font-mono truncate">{referralLink}</p>
                </div>
              </div>
            </div>
          </div>`;

const new_block = `          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
              <TrendingUp className="text-blue-600 mb-0.5" size={14} />
              <p className="text-slate-400 text-[8px] font-black tracking-widest">Seu Volume Direto ({months[filterMonth].slice(0, 3)})</p>
              <h3 className="text-base font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.totalSalesVolume)}</h3>
            </div>
            <div className="bg-[#002b5c] p-2.5 rounded-xl text-white shadow-md relative group overflow-hidden">
              <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-white/5 rounded-full blur-2xl"></div>
              <Wallet className="text-emerald-400 mb-0.5 relative z-10" size={14} />
              <p className="text-white/60 text-[8px] font-black tracking-widest relative z-10">Disponível para Saque</p>
              <h3 className="text-base font-black tracking-tighter italic relative z-10">R$ {formatCurrency(stats.availableBalance)}</h3>
              <button onClick={() => setShowWithdrawalModal(true)} className="absolute top-2.5 right-2.5 bg-emerald-500 text-white p-1 rounded-lg hover:scale-105 transition-transform shadow z-20"><Plus size={11} strokeWidth={4} /></button>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
              <Clock className="text-orange-600 mb-0.5" size={14} />
              <p className="text-slate-400 text-[8px] font-black tracking-widest">Comissões Pendentes</p>
              <h3 className="text-base font-black text-slate-900 tracking-tighter italic">R$ {formatCurrency(stats.pending)}</h3>
            </div>

            {/* Link de Indicação / Vendas */}
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-2.5 rounded-xl text-white shadow-md flex flex-col justify-between group overflow-hidden relative">
              <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full blur-2xl -mr-12 -mt-12 group-hover:scale-125 transition-transform duration-700"></div>
              <div className="relative z-10 space-y-1.5 flex-1 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <Link2 size={12} className="text-indigo-200" />
                    <p className="text-indigo-100 text-[8px] font-black tracking-widest">Link de Vendas</p>
                  </div>
                  <button
                    onClick={handleCopyLink}
                    disabled={!user.affiliateCode}
                    className="text-[8px] font-black text-[#002b5c] hover:brightness-110 transition-all tracking-widest flex items-center gap-0.5 bg-white px-2 py-1 rounded-lg border border-white/5 shadow"
                  >
                    <Copy size={8} /> Copiar
                  </button>
                </div>
                <div className="bg-white/10 p-1.5 rounded-lg border border-white/10">
                  <p className="text-[8px] font-mono truncate">{referralLink}</p>
                </div>
              </div>
            </div>
          </div>`;

if (content.includes(old_block)) {
  content = content.replace(old_block, new_block);
  console.log("Replaced overview cards block.");
} else {
  console.log("Could not find the exact old_block in DashboardView.tsx. Using fallback string replacements.");
  // Fallback replacements
  content = content.replace(/bg-white p-4 rounded-2xl border border-slate-200 shadow-sm/g, 'bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm');
  content = content.replace(/bg-\[\#002b5c\] p-4 rounded-2xl text-white shadow-xl/g, 'bg-[#002b5c] p-2.5 rounded-xl text-white shadow-md');
  content = content.replace(/bg-gradient-to-br from-indigo-600 to-blue-700 p-4 rounded-2xl/g, 'bg-gradient-to-br from-indigo-600 to-blue-700 p-2.5 rounded-xl');
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Overview metrics cards compacted successfully.");
