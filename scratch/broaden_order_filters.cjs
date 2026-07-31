const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Locate the affiliate and manager select options mapping in orders filter card and replace with the broader logic
const old_dropdowns = `                          <option value="ALL">Todos os Afiliados</option>
                          {users.filter(u => u.role === UserRole.AFFILIATE).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => (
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
                          {users.filter(u => u.role === UserRole.MANAGER).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}`;

const new_dropdowns = `                          <option value="ALL">Todos os Afiliados / Parceiros</option>
                          {users.filter(u => 
                            [UserRole.AFFILIATE, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role) ||
                            orders.some(o => o.affiliateId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => (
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
                          {users.filter(u => 
                            [UserRole.MANAGER, UserRole.SUPERVISORA, UserRole.EMBAIXADORA, UserRole.DIRETORA_EXECUTIVA].includes(u.role) ||
                            orders.some(o => o.managerId === u.id)
                          ).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}`;

if (content.includes(old_dropdowns)) {
  content = content.replace(old_dropdowns, new_dropdowns);
  console.log("Dropdown filter logic broadened successfully!");
  
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
} else {
  console.log("Could not find the dropdowns block.");
}
