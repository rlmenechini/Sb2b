const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\LoginView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Update overall card styling and title text size/weight
content = content.replace(
  /className="bg-white rounded-xl border border-slate-200\/60 p-6 md:p-8 shadow-xl shadow-slate-200\/30"/g,
  'className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-10 shadow-xl shadow-slate-100/50"'
);

content = content.replace(
  /className="text-xl font-black text-slate-900 tracking-tight mb-1"/g,
  'className="text-2xl font-black text-slate-900 tracking-tight mb-1 uppercase italic text-[#002b5c]"'
);

// 2. Modernize Input Fields in login form (Mail & Password)
// Find input field for email
const old_email_input = `              <input
                required
                type="email"
                placeholder="E-mail principal"
                autoComplete="new-email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                className={\`w-full border rounded-xl pl-9 pr-9 py-2.5 font-bold text-sm outline-none transition-all \${errors.email ? 'bg-red-50 border-red-500 text-red-900' : 'bg-slate-50 border-slate-200/50 focus:ring-2 focus:ring-[#002b5c] focus:bg-white'}\`}
              />`;

const new_email_input = `              <input
                required
                type="email"
                placeholder="E-mail principal"
                autoComplete="new-email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                className={\`w-full border rounded-xl pl-10 pr-4 py-3 font-semibold text-sm outline-none transition-all duration-300 \${errors.email ? 'bg-red-50/50 border-red-500 text-red-950' : 'bg-slate-50/50 border-slate-200/80 focus:border-[#002b5c] focus:bg-white'}\`}
              />`;

content = content.replace(old_email_input, new_email_input);

// Find input field for password
const old_password_input = `              <input
                required
                type={showPassword ? 'text' : 'password'}
                placeholder={isRegistering ? "Crie uma senha" : "Sua senha"}
                autoComplete={isRegistering ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200/50 rounded-xl pl-9 pr-9 py-2.5 font-bold text-sm focus:ring-2 focus:ring-[#002b5c] focus:bg-white outline-none transition-all"
              />`;

const new_password_input = `              <input
                required
                type={showPassword ? 'text' : 'password'}
                placeholder={isRegistering ? "Crie uma senha" : "Sua senha"}
                autoComplete={isRegistering ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50/50 border border-slate-200/80 rounded-xl pl-10 pr-10 py-3 font-semibold text-sm focus:border-[#002b5c] focus:bg-white outline-none transition-all duration-300"
              />`;

content = content.replace(old_password_input, new_password_input);

// Match Mail/Lock icons offsets (from left-3.5 to left-4)
content = content.replace(
  /Mail className={`absolute left-3.5 top-1\/2 -translate-y-1\/2/g,
  'Mail className={`absolute left-4 top-1/2 -translate-y-1/2'
);
content = content.replace(
  /Lock className="absolute left-3.5 top-1\/2 -translate-y-1\/2 text-slate-400"/g,
  'Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"'
);

// 3. Modernize Esqueci minha senha button
content = content.replace(
  /className="text-slate-400 font-bold text-\[10px\] uppercase tracking-wider hover:text-blue-600 transition-colors"/g,
  'className="text-slate-450 font-black text-[9px] uppercase tracking-widest hover:text-[#002b5c] transition-colors"'
);

// 4. Modernize Submit Button
content = content.replace(
  /className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 bg-\[#002b5c\] text-white shadow-blue-900\/10 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-sm"/g,
  'className="w-full h-11 rounded-xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 bg-[#002b5c] text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"'
);

// 5. Modernize Footer Links
content = content.replace(
  /className="text-slate-500 font-bold mb-4"/g,
  'className="text-slate-400 font-bold text-xs mb-2"'
);
content = content.replace(
  /className="text-blue-600 font-bold text-xs hover:underline"/g,
  'className="text-[#002b5c] font-black text-xs uppercase tracking-wider hover:underline"'
);

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("LoginView layout successfully modernized.");
