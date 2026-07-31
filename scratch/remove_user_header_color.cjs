const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_user_header = `                    {/* Header */}
                    <div className="bg-gradient-to-r from-[#002b5c] to-blue-700 px-5 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-xl bg-white/10 flex items-center justify-center">
                          <UserIcon size={13} className="text-white" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-white italic tracking-tight">{editingUser ? 'Editar Perfil' : 'Cadastrar Usuário'}</h3>
                          <p className="text-[8px] text-blue-200 font-bold uppercase tracking-widest">Gerenciamento de acesso e dados do sistema</p>
                        </div>
                      </div>
                      <button onClick={() => { setShowUserForm(false); setShowCPF(false); }} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl hover:rotate-90 transition-all">
                        <X size={15} className="text-white" />
                      </button>
                    </div>`;

const new_user_header = `                    {/* Header */}
                    <div className="bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                          <UserIcon size={13} className="text-[#002b5c]" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-slate-800 italic tracking-tight">{editingUser ? 'Editar Perfil' : 'Cadastrar Usuário'}</h3>
                          <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">Gerenciamento de acesso e dados do sistema</p>
                        </div>
                      </div>
                      <button onClick={() => { setShowUserForm(false); setShowCPF(false); }} className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm hover:rotate-90 transition-all">
                        <X size={15} />
                      </button>
                    </div>`;

if (content.includes(old_user_header)) {
  content = content.replace(old_user_header, new_user_header);
  console.log("User modal header successfully modernized.");
} else {
  console.log("Could not find the exact user modal header layout in AdminView.tsx.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully removed colors from user form header.");
