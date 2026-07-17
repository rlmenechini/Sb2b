const fs = require('fs');
const file = 'views/AdminView.tsx';
let content = fs.readFileSync(file, 'utf8');
const idx = content.indexOf("supabase.auth.admin.updateUserById(editingUser.auth_id!");
if (idx === -1) { console.log("NOT FOUND"); process.exit(1); }
const oldLine = "const { error } = await supabase.auth.admin.updateUserById(editingUser.auth_id!, { password: 'Onbio123', user_metadata: { must_reset_password: true } });\r\n                                        if (error) throw error;";
const newLine = "const { data: { session } } = await supabase.auth.getSession();\r\n                                        const res = await fetch(\r\n                                          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-reset-password`,\r\n                                          {\r\n                                            method: 'POST',\r\n                                            headers: {\r\n                                              'Content-Type': 'application/json',\r\n                                              'Authorization': `Bearer ${session?.access_token}`,\r\n                                              'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,\r\n                                            },\r\n                                            body: JSON.stringify({ auth_id: editingUser.auth_id, new_password: 'Onbio123', must_reset: true }),\r\n                                          }\r\n                                        );\r\n                                        const result = await res.json();\r\n                                        if (!res.ok) throw new Error(result.error || 'Erro ao resetar senha');";
if (!content.includes(oldLine)) { console.log("OLD LINE NOT FOUND"); process.exit(1); }
content = content.replace(oldLine, newLine);
fs.writeFileSync(file, content, 'utf8');
console.log("SUCCESS");
