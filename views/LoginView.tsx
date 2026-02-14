import React, { useState } from 'react';
import { User, UserRole } from '../types';
import { Mail, Lock, User as UserIcon, ArrowRight, Fingerprint, MapPin, Building2, Landmark, Wallet, Map as MapIcon, AlertCircle, Phone, Calendar, UserCheck, ShieldAlert, CheckCircle } from 'lucide-react';
import { verifyPassword, hashPassword } from '../src/lib/auth';

interface LoginViewProps {
  onLogin: (user: User) => void;
  onRegister: (user: User) => void;
  onLookupUser: (email: string) => Promise<User | null>;
}

const LoginView: React.FC<LoginViewProps> = ({ onLogin, onRegister, onLookupUser }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState({
    street: '',
    number: '',
    zipCode: '',
    neighborhood: '',
    city: '',
    state: ''
  });
  const [bankAccount, setBankAccount] = useState({
    bankName: '',
    agency: '',
    account: '',
    pixKey: ''
  });
  const [affiliateCode, setAffiliateCode] = useState('');

  const generateAffiliateCode = () => {
    const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  React.useEffect(() => {
    if (isRegistering && !affiliateCode) {
      setAffiliateCode(generateAffiliateCode());
    }
  }, [isRegistering, affiliateCode]);

  const [errors, setErrors] = useState<{ email?: string, cpf?: string, reset?: string }>({});

  const validateComplexity = (pwd: string) => {
    // 8 caracteres, letras, números e caracteres especiais
    const regex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}\[\]:;"'<>,.?/\\|]).{8,}$/;
    return regex.test(pwd);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[Auth] Tentando login para:', email);

    // Busca de usuário via RPC/Backend (não mais na lista global exposta)
    const user = await onLookupUser(email);

    if (user) {
      console.log('[Auth] Usuário encontrado:', { id: user.id, email: user.email, role: user.role, hasPassword: !!user.password });

      // Validação de senha segura usando bcrypt (com fallback para texto puro)
      if (user.password && !verifyPassword(password, user.password)) {
        console.warn('[Auth] Falha na verificação de senha para:', email);
        alert('Senha incorreta.');
        return;
      }

      console.log('[Auth] Senha verificada com sucesso para:', email);

      if (user.mustResetPassword && (user.role === UserRole.AFFILIATE || user.role === UserRole.MANAGER)) {
        console.log('[Auth] Reset de senha obrigatório detectado para:', email);
        setPendingUser(user);
        setIsResetting(true);
      } else {
        onLogin(user);
      }
    } else {
      console.warn('[Auth] Usuário não encontrado:', email);
      alert('Usuário não encontrado. Verifique os dados ou realize seu cadastro.');
    }
  };

  const handlePasswordReset = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    if (newPassword !== confirmPassword) {
      setErrors({ reset: 'As senhas não coincidem.' });
      return;
    }

    if (!validateComplexity(newPassword)) {
      setErrors({ reset: 'A senha deve ter 8+ caracteres, incluir letras, números e caracteres especiais.' });
      return;
    }

    if (pendingUser) {
      const updatedUser: User = {
        ...pendingUser,
        password: hashPassword(newPassword),
        mustResetPassword: false
      };
      onLogin(updatedUser);
      alert('Senha atualizada com sucesso!');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanitize = (s: string) => s.replace(/\D/g, '');
    const userExists = await onLookupUser(email);

    if (userExists) {
      setErrors({
        email: 'Este e-mail já está cadastrado!'
      });
      return;
    }

    const newUser: User = {
      id: 'u_' + Date.now(),
      name,
      email,
      role: UserRole.CUSTOMER,
      joinedAt: new Date().toISOString(),
      cpf,
      rg,
      gender,
      birthDate,
      phone,
      address,
      affiliateCode,
      bankAccount: bankAccount.bankName ? bankAccount : undefined,
      password,
      mustResetPassword: false
    };
    onRegister(newUser);
  };

  const Tooltip = ({ message }: { message: string }) => (
    <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-50 animate-in fade-in zoom-in-95 duration-200">
      <div className="bg-red-600 text-white text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 whitespace-nowrap">
        <AlertCircle size={14} /> {message}
      </div>
      <div className="w-3 h-3 bg-red-600 rotate-45 mx-auto -mt-1.5 shadow-xl"></div>
    </div>
  );

  if (isResetting) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 animate-in zoom-in-95 duration-300">
        <div className="bg-white rounded-[2.5rem] border-2 border-slate-100 p-8 md:p-12 shadow-2xl">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-blue-50 text-[#002b5c] rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-inner">
              <ShieldAlert size={32} />
            </div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">Primeiro Acesso</h2>
            <p className="text-slate-500 font-medium text-sm">Por questões de segurança, você deve definir uma nova senha pessoal.</p>
          </div>

          <form onSubmit={handlePasswordReset} className="space-y-6">
            <div className="space-y-4">
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  required
                  type="password"
                  placeholder="Nova Senha"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-[#002b5c] focus:bg-white outline-none transition-all"
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  required
                  type="password"
                  placeholder="Confirme a Nova Senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-[#002b5c] focus:bg-white outline-none transition-all"
                />
              </div>
            </div>

            {errors.reset && (
              <div className="bg-red-50 text-red-600 p-4 rounded-xl text-xs font-black uppercase tracking-tight flex items-center gap-3">
                <AlertCircle size={16} /> {errors.reset}
              </div>
            )}

            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-3">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Requisitos Mínimos:</p>
              <ul className="text-[10px] font-bold text-slate-500 space-y-2">
                <li className="flex items-center gap-2">
                  {newPassword.length >= 8 ? <CheckCircle size={12} className="text-emerald-500" /> : <div className="w-3 h-3 rounded-full bg-slate-200" />}
                  MÍNIMO 8 CARACTERES
                </li>
                <li className="flex items-center gap-2">
                  {/[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword) ? <CheckCircle size={12} className="text-emerald-500" /> : <div className="w-3 h-3 rounded-full bg-slate-200" />}
                  LETRAS E NÚMEROS
                </li>
                <li className="flex items-center gap-2">
                  {/[!@#$%^&*()_+={}\[\]:;"'<>,.?/\\|]/.test(newPassword) ? <CheckCircle size={12} className="text-emerald-500" /> : <div className="w-3 h-3 rounded-full bg-slate-200" />}
                  CARACTERES ESPECIAIS (@, #, $, etc)
                </li>
              </ul>
            </div>

            <button type="submit" className="w-full bg-[#002b5c] text-white py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl hover:brightness-110 transition-all flex items-center justify-center gap-3">
              Atualizar e Entrar <ArrowRight size={20} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-12 px-4">
      <div className="bg-white rounded-[2.5rem] border-2 border-slate-100 p-8 md:p-12 shadow-2xl shadow-slate-200/50">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2">
            {isRegistering ? 'Criar Conta' : 'Acesse seu Portal'}
          </h2>
          <p className="text-slate-500 font-medium italic">Nexus Commerce: A inteligência que move seu negócio.</p>
        </div>

        <form onSubmit={isRegistering ? handleRegister : handleLogin} className="space-y-6">
          {isRegistering && (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="space-y-4">
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2 flex items-center gap-2"><Fingerprint size={14} /> Identificação Pessoal</p>
                <div className="relative">
                  <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    required
                    type="text"
                    placeholder="Seu nome completo"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>

                <div className="relative">
                  <Fingerprint className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    readOnly
                    type="text"
                    placeholder="Seu Código de Afiliado"
                    value={affiliateCode}
                    className="w-full bg-slate-100 border-2 border-slate-100 rounded-2xl pl-12 pr-4 py-4 font-black tracking-widest text-[#002b5c] cursor-default outline-none"
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">Seu Código</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    {errors.cpf && <Tooltip message={errors.cpf} />}
                    <Fingerprint className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.cpf ? 'text-red-500' : 'text-slate-400'}`} size={18} />
                    <input
                      required
                      type="text"
                      placeholder="CPF"
                      value={cpf}
                      onChange={(e) => {
                        setCpf(e.target.value);
                        if (errors.cpf) setErrors({ ...errors, cpf: undefined });
                      }}
                      className={`w-full border-2 rounded-2xl pl-12 pr-4 py-4 font-bold outline-none transition-all ${errors.cpf ? 'bg-red-50 border-red-500 text-red-900' : 'bg-slate-50 border-slate-50 focus:ring-2 focus:ring-blue-500 focus:bg-white'}`}
                    />
                  </div>
                  <div className="relative">
                    <UserCheck className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      required
                      type="text"
                      placeholder="RG"
                      value={rg}
                      onChange={(e) => setRg(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      required
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                    />
                  </div>
                  <div className="relative">
                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <select
                      required
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all appearance-none"
                    >
                      <option value="">Gênero</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Feminino">Feminino</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                </div>

                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    required
                    type="tel"
                    placeholder="Telefone / WhatsApp"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2 flex items-center gap-2"><MapIcon size={14} /> Endereço Residencial</p>
                <div className="grid grid-cols-12 gap-3">
                  <input
                    required
                    placeholder="Rua / Logradouro"
                    value={address.street}
                    onChange={(e) => setAddress({ ...address, street: e.target.value })}
                    className="col-span-12 md:col-span-9 w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                  <input
                    required
                    placeholder="Nº"
                    value={address.number}
                    onChange={(e) => setAddress({ ...address, number: e.target.value })}
                    className="col-span-12 md:col-span-3 w-full bg-slate-50 border-2 border-slate-50 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2">Acesso e Segurança</p>
            <div className="relative">
              {errors.email && <Tooltip message={errors.email} />}
              <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.email ? 'text-red-500' : 'text-slate-400'}`} size={18} />
              <input
                required
                type="email"
                placeholder="E-mail principal"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors({ ...errors, email: undefined });
                }}
                className={`w-full border-2 rounded-2xl pl-12 pr-10 py-4 font-bold outline-none transition-all ${errors.email ? 'bg-red-50 border-red-500 text-red-900' : 'bg-slate-50 border-slate-50 focus:ring-2 focus:ring-blue-500 focus:bg-white'}`}
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                required
                type="password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
              />
            </div>
          </div>

          <button type="submit" className="w-full py-5 rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 bg-[#1a2b6d] text-white shadow-blue-900/20 hover:brightness-110">
            {isRegistering ? 'Finalizar Cadastro' : 'Entrar na Conta'} <ArrowRight size={20} />
          </button>
        </form>

        <div className="mt-8 pt-8 border-t border-slate-100 text-center">
          <p className="text-slate-500 font-bold mb-4">
            {isRegistering ? 'Já possui conta?' : 'Ainda não é cliente?'}
          </p>
          <button
            onClick={() => {
              setIsRegistering(!isRegistering);
              setErrors({});
            }}
            className="text-blue-600 font-black uppercase tracking-widest text-xs hover:underline"
          >
            {isRegistering ? 'Voltar para Login' : 'Criar minha conta grátis'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LoginView;
