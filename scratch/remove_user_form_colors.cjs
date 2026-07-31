const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Dados Pessoais header
const old_dados_pessoais = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-gradient-to-r from-slate-700 to-slate-600 px-4 py-2.5 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center"><UserIcon size={11} className="text-white" /></div>
                              <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Dados Pessoais</p>
                            </div>`;

const new_dados_pessoais = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><UserIcon size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados Pessoais</p>
                            </div>`;

content = content.replace(old_dados_pessoais, new_dados_pessoais);

// 2. Configuração de Rede header
const old_config_rede = `                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2.5 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center"><Layers size={11} className="text-white" /></div>
                                <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Configuração de Rede</p>
                              </div>`;

const new_config_rede = `                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Layers size={11} className="text-[#002b5c]" /></div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Configuração de Rede</p>
                              </div>`;

content = content.replace(old_config_rede, new_config_rede);

// 3. Endereço de Entrega header (user address)
const old_user_address = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2.5 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center"><MapPin size={11} className="text-white" /></div>
                              <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Endereço de Entrega</p>
                            </div>`;

const new_user_address = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><MapPin size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                            </div>`;

content = content.replace(old_user_address, new_user_address);

// 4. Dados de Repasse header
const old_repasse = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-gradient-to-r from-emerald-700 to-emerald-600 px-4 py-2.5 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center"><Landmark size={11} className="text-white" /></div>
                              <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Dados de Repasse</p>
                            </div>`;

const new_repasse = `                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Landmark size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados de Repasse</p>
                            </div>`;

content = content.replace(old_repasse, new_repasse);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully removed colors from user registration form subheaders.");
