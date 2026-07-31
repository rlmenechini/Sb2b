const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Logistics header
const old_logistics = `                            <div className="bg-gradient-to-r from-teal-700 to-teal-600 px-4 py-2.5 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                  <Truck size={12} className="text-white" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Logística & Envio — Super Frete</p>
                              </div>`;

const new_logistics = `                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Truck size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Logística & Envio — Super Frete</p>
                              </div>`;

content = content.replace(old_logistics, new_logistics);

// Also replace the button links inside logistics header
content = content.replace(
  /className="flex items-center gap-1.5 bg-white\/15 hover:bg-white\/25 text-white text-\[8px\] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"/g,
  'className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"'
);

// 2. Items header
const old_items = `                              <div className="bg-gradient-to-r from-slate-700 to-slate-600 px-4 py-2.5 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                  <BoxIcon size={12} className="text-white" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Itens Comprados</p>
                              </div>`;

const new_items = `                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <BoxIcon size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Itens Comprados</p>
                              </div>`;

content = content.replace(old_items, new_items);

// 3. Resumo header
const old_resumo = `                              <div className="bg-gradient-to-r from-[#002b5c] to-blue-700 px-4 py-2.5 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                  <Wallet size={12} className="text-white" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Resumo de Valores</p>
                              </div>`;

const new_resumo = `                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                  <Wallet size={12} className="text-[#002b5c]" />
                                </div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Resumo de Valores</p>
                              </div>`;

content = content.replace(old_resumo, new_resumo);

// 4. Payment header
const old_payment = `                            <div className="bg-gradient-to-r from-[#002b5c] to-blue-700 px-4 py-2.5 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                <CreditCard size={12} className="text-white" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Dados do Pagamento</p>
                            </div>`;

const new_payment = `                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <CreditCard size={12} className="text-[#002b5c]" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados do Pagamento</p>
                            </div>`;

content = content.replace(old_payment, new_payment);

// 5. Actions header
const old_actions = `                            <div className="bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-2.5 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                <Settings size={12} className="text-white" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Ações Administrativas</p>
                            </div>`;

const new_actions = `                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                <Settings size={12} className="text-[#002b5c]" />
                              </div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Ações Administrativas</p>
                            </div>`;

content = content.replace(old_actions, new_actions);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully removed colors from all order detail tabs headers.");
