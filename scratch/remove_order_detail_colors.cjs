const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Rede de Indicação header
const old_header1 = `                                  <div className="bg-[#2d3748] px-4 py-3 flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                                      <Layers size={14} className="text-white" />
                                    </div>
                                    <p className="text-xs font-black uppercase text-white tracking-wider">Rede de Indicação</p>
                                  </div>`;

const new_header1 = `                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <Layers size={14} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-xs font-black uppercase text-slate-800 tracking-wider">Rede de Indicação</p>
                                  </div>`;

content = content.replace(old_header1, new_header1);

// 2. Dados do Comprador header
const old_header2 = `                                  <div className="bg-gradient-to-r from-[#002b5c] to-blue-700 px-4 py-2.5 flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                      <UserIcon size={12} className="text-white" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Dados do Comprador</p>
                                  </div>`;

const new_header2 = `                                  <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <UserIcon size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados do Comprador</p>
                                  </div>`;

content = content.replace(old_header2, new_header2);

// 3. Endereço de Entrega header
const old_header3 = `                                <div className="bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2.5 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                                      <MapPin size={12} className="text-white" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-white/80 tracking-widest">Endereço de Entrega</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      const text = \`\${addr.street}, \${addr.number}\${addr.complement ? ' - ' + addr.complement : ''}\\n\${addr.neighborhood}\\n\${addr.city} - \${addr.state}\\nCEP: \${addr.zipCode}\`;
                                      navigator.clipboard.writeText(text);
                                      setSuccessMessage('Endereço copiado!');
                                      setTimeout(() => setSuccessMessage(null), 3000);
                                    }}
                                    className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                  >
                                    <Copy size={9} /> Copiar
                                  </button>
                                </div>`;

const new_header3 = `                                <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
                                      <MapPin size={12} className="text-[#002b5c]" />
                                    </div>
                                    <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      const text = \`\${addr.street}, \${addr.number}\${addr.complement ? ' - ' + addr.complement : ''}\\n\${addr.neighborhood}\\n\${addr.city} - \${addr.state}\\nCEP: \${addr.zipCode}\`;
                                      navigator.clipboard.writeText(text);
                                      setSuccessMessage('Endereço copiado!');
                                      setTimeout(() => setSuccessMessage(null), 3000);
                                    }}
                                    className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 text-[8px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all"
                                  >
                                    <Copy size={9} /> Copiar
                                  </button>
                                </div>`;

content = content.replace(old_header3, new_header3);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully removed colors from order details card headers.");
