import React, { useState } from 'react';
import { User, UserRole } from '../types';
import { Mail, Lock, User as UserIcon, ArrowRight, Fingerprint, MapPin, Building2, Landmark, Wallet, Map as MapIcon, AlertCircle, Phone, Calendar, UserCheck, ShieldAlert, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { supabase } from '../src/lib/supabase';
import { ConsentCheckbox } from '../components/LGPDConsent';

import { Alert } from '../components/Alert';
import { sendWelcomeEmail } from '../src/services/email';

interface LoginViewProps {
  forceReset?: boolean;
  onResetStart?: () => void;
  onResetComplete?: () => void;
  onLogin: (user: User) => void;
  onRegister: (user: User) => Promise<void>;
  onLookupUser: (email: string) => Promise<User | null>;
}

const LoginView: React.FC<LoginViewProps> = ({ forceReset = false, onResetStart, onResetComplete, onLogin, onRegister, onLookupUser }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isResetting, setIsResetting] = useState(forceReset);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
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
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [marketingAccepted, setMarketingAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cepError, setCepError] = useState(false);

  // --- RESTORE PENDING USER ON REFRESH ---
  React.useEffect(() => {
    const restoreSession = async () => {
      if (forceReset) {
        setIsResetting(true);
        if (!pendingUser) {
          console.log('[LoginView] Restaurando contexto de reset após refresh...');
          const { data: { user: authUser } } = await supabase.auth.getUser();
          if (authUser?.email) {
            const profile = await onLookupUser(authUser.email);
            if (profile) {
              console.log('[LoginView] Perfil restaurado:', profile.email);
              setPendingUser(profile);
            }
          }
        }
      } else {
        setIsResetting(false);
      }
    };
    restoreSession();
  }, [forceReset, pendingUser, onLookupUser]);

  // --- MÁSCARAS ---
  const maskCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      // CPF
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
      return v.slice(0, 14);
    } else {
      // CNPJ
      v = v.replace(/^(\d{2})(\d)/, "$1.$2");
      v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
      v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
      v = v.replace(/(\d{4})(\d)/, "$1-$2");
      return v.slice(0, 18);
    }
  };
  const maskPhone = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2').slice(0, 15);
  const maskCEP = (v: string) => v.replace(/\D/g, '').replace(/(\d{5})(\d)/, '$1-$2').slice(0, 9);

  const handleCEPChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = maskCEP(e.target.value);
    setAddress(prev => ({ ...prev, zipCode: val }));

    const cleanCEP = val.replace(/\D/g, '');
    if (cleanCEP.length === 8) {
      setIsLoading(true);
      setCepError(false);
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cleanCEP}/json/`);
        const data = await response.json();
        if (!data.erro) {
          setAddress(prev => ({
            ...prev,
            street: data.logradouro,
            neighborhood: data.bairro,
            city: data.localidade,
            state: data.uf
          }));
        } else {
          setCepError(true);
          setErrors(prev => ({ ...prev, cep: 'CEP não encontrado. Verifique os números.' }));
        }
      } catch (err) {
        console.warn('Erro ao buscar CEP:', err);
        setCepError(true);
        setErrors(prev => ({ ...prev, cep: 'Erro ao validar CEP. Verifique sua conexão.' }));
      } finally {
        setIsLoading(false);
      }
    }
  };

  const validateComplexity = (pwd: string) => {
    // 8 caracteres, letras, números e caracteres especiais
    const regex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}\[\]:;"'<>,.?/\\|]).{8,}$/;
    return regex.test(pwd);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[Auth] Iniciando processo de login Supabase para:', email);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        console.error('[Auth] Erro retornado pelo Supabase:', error.message);
        throw error;
      }

      if (data.user) {
        console.log('[Auth] Login Supabase bem-sucedido. Buscando perfil público...');
        // Buscar perfil público
        const userProfile = await onLookupUser(email);

        if (userProfile) {
          console.log('[Auth] Perfil encontrado:', userProfile.role);
          // CORRIGIDO: Verificar must_reset_password para TODOS os roles
          if (userProfile.mustResetPassword) {
            console.log('[Auth] Usuário deve resetar senha.');
            setPendingUser(userProfile);
            setIsResetting(true);
          } else {
            console.log('[Auth] Chamando callback onLogin...');
            onLogin(userProfile);
          }
        } else {
          console.error('[Auth] PERFIL NÃO ENCONTRADO na tabela pública para este email!');
          setErrors({ login: 'Erro Crítico: Dados de perfil não encontrados. Entre em contato com o suporte.' });
          await supabase.auth.signOut();
        }
      }
    } catch (error: any) {
      console.error('[Auth] Falha no try-catch do Login:', error);
      let msg = 'Erro ao entrar. Tente novamente.';
      if (error.message.includes('Invalid login credentials')) {
        msg = 'Senha ou e-mail incorretos. Verifique suas credenciais.';
      } else if (error.message.includes('Email not confirmed')) {
        msg = 'E-mail não confirmado. Verifique sua caixa de entrada.';
      }
      setErrors({ login: msg });
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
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

    // Sinaliza ao App.tsx que o reset está em progresso (bloqueia guard de segurança e onAuthStateChange)
    if (onResetStart) onResetStart();

    try {
      // Verificação de segurança: aguarda sessão ativa com retry progressivo
      // Necessário pois verifyOtp() é assíncrono e conexões 4G lentas podem demorar mais
      let session = null;
      const maxAttempts = 5;
      const delays = [0, 500, 1000, 2000, 3000]; // Total máx: ~6.5s de espera

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (delays[attempt] > 0) {
          console.log(`[Auth] Sessão não encontrada. Aguardando ${delays[attempt]}ms (tentativa ${attempt + 1}/${maxAttempts})...`);
          await new Promise(resolve => setTimeout(resolve, delays[attempt]));
        }
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          session = data.session;
          console.log(`[Auth] Sessão encontrada na tentativa ${attempt + 1}.`);
          break;
        }
      }

      if (!session) {
        throw new Error('Sessão de segurança não encontrada. Por favor, clique novamente no link do seu e-mail de recuperação.');
      }

      // 1. Atualizar no Banco de Dados Primeiro (para evitar race condition com must_reset_password)
      if (pendingUser?.id) {
        // Fluxo de primeiro acesso: pendingUser tem o ID customizado da tabela pública (u_xxx)
        console.log('[Auth] Persistindo must_reset_password: false para usuário:', pendingUser.id);
        const { error: dbError } = await supabase
          .from('users')
          .update({ must_reset_password: false })
          .eq('id', pendingUser.id);
        if (dbError) {
          console.warn('[Auth] Aviso: Falha ao persistir status (não-crítico):', dbError.message);
        }
      } else if (session.user?.email) {
        // Fluxo de recuperação via e-mail: usa email para encontrar o registro em public.users
        console.log('[Auth] Fluxo externo. Atualizando por email:', session.user.email);
        const { error: dbError } = await supabase
          .from('users')
          .update({ must_reset_password: false })
          .eq('email', session.user.email);
        if (dbError) {
          console.warn('[Auth] Aviso: Falha ao persistir status (não-crítico):', dbError.message);
        }
      }

      // 2. Atualizar no Auth do Supabase
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      if (pendingUser) {
        const updatedUser = { ...pendingUser, mustResetPassword: false };
        setSuccessMessage('Senha atualizada com sucesso!');
        setIsResetting(false);
        if (onResetComplete) onResetComplete();
        onLogin(updatedUser);
      } else {
        setSuccessMessage('Senha atualizada com sucesso! Você já pode fazer login agora.');
        setIsResetting(false);
        if (onResetComplete) onResetComplete();
      }
    } catch (error: any) {
      console.error('[Auth] Erro no reset de senha:', error);
      setErrors({ reset: 'Erro ao atualizar senha: ' + (error.message || 'Erro desconhecido') });
      // Se houver erro, garantimos que isResetting continue true para o usuário poder tentar novamente
      setIsResetting(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});

    try {
      const emailToReset = email.trim().toLowerCase();
      // Sanitização do redirectTo: usa a origem atual sem sub-rotas para evitar 404 em SPA
      const redirectTo = window.location.origin;

      console.log('[Auth] Solicitando reset para:', emailToReset, 'Redirecionando para:', redirectTo);

      const { data, error } = await supabase.functions.invoke('resend-auth', {
        body: { email: emailToReset, redirectTo }
      });

      if (error || (data && data.error)) {
        throw new Error(error?.message || data?.error || 'Erro ao processar solicitação de e-mail');
      }

      setSuccessMessage('Se o e-mail estiver cadastrado, um link de recuperação foi enviado.');
      setIsForgotPassword(false);
    } catch (err: any) {
      setErrors({ reset: 'Erro ao solicitar redefinição: ' + err.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    if (password !== confirmPassword) {
      setErrors({ password: 'As senhas não coincidem.' });
      return;
    }

    if (!validateComplexity(password)) {
      setErrors({ password: 'A senha deve ter 8+ caracteres, incluir letras, números e caracteres especiais.' });
      return;
    }

    if (name.trim().split(/\s+/).length < 2) {
      setErrors({ name: 'Por favor, insira seu nome completo (nome e sobrenome).' });
      return;
    }

    const cleanCpfCheck = cpf.replace(/\D/g, '');
    if (!cleanCpfCheck || cleanCpfCheck.length < 11) {
      setErrors({ cpf: 'CPF é obrigatório. Por favor, informe seu CPF.' });
      return;
    }

    if (!address.zipCode || address.zipCode.replace(/\D/g, '').length < 8) {
      setErrors({ cep: 'CEP é obrigatório. Por favor, informe seu CEP.' });
      return;
    }

    if (!address.street || !address.city || !address.state) {
      setErrors({ cep: 'Endereço incompleto. Por favor, verifique o CEP informado.' });
      return;
    }

    setIsLoading(true);
    try {
      console.log('[Auth] Verificando se e-mail ou CPF já existem...');
      // Verificar se e-mail ou CPF já existem na tabela pública
      const cleanCpf = cpf.replace(/\D/g, '');
      const { data: existingUser, error: checkError } = await supabase
        .from('users')
        .select('email, cpf')
        .or(`email.eq.${email},cpf.eq.${cleanCpf}`)
        .maybeSingle();

      if (checkError) {
        console.error('[Auth] Erro ao verificar duplicidade:', checkError);
      }

      if (existingUser) {
        if (existingUser.email === email) {
          setErrors({ email: 'Este e-mail já está cadastrado.' });
        } else if (existingUser.cpf === cleanCpf) {
          setErrors({ cpf: 'Este CPF já está cadastrado.' });
        }
        setIsLoading(false);
        return;
      }

      console.log('[Auth] Iniciando registro Supabase...');
      // 1. Criar Auth User
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            cpf: cpf.replace(/\D/g, ''),
            gender,
            birth_date: birthDate,
            phone: phone.replace(/\D/g, ''),
            address: {
              ...address,
              zipCode: address.zipCode.replace(/\D/g, '')
            },
            marketing_opt_in: marketingAccepted
          }
        }
      });

      if (error) {
        console.error('[Auth] Erro no signUp:', error.message);
        throw error;
      }

      if (data.user) {
        console.log('[Auth] Registro Supabase OK. ID:', data.user.id);
        const newUser: User = {
          id: 'u_' + Date.now(),
          auth_id: data.user.id,
          name,
          email,
          role: UserRole.CUSTOMER,
          joinedAt: new Date().toISOString(),
          cpf: cpf.replace(/\D/g, ''),
          gender,
          birthDate,
          phone: phone.replace(/\D/g, ''),
          address: {
            ...address,
            zipCode: address.zipCode.replace(/\D/g, '')
          },
          marketing_opt_in: marketingAccepted,
          mustResetPassword: false
        };

        console.log('[Auth] Objeto newUser pronto. Chamando onRegister do App...');
        // Chamar o onRegister do App com timeout de segurança
        await Promise.race([
          onRegister(newUser),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Tempo esgotado ao salvar perfil.')), 15000))
        ]);
        
        // Enviar e-mail de boas-vindas
        try {
          await sendWelcomeEmail(newUser);
        } catch (emailErr) {
          console.error('[Auth] Erro ao enviar e-mail (não bloqueante):', emailErr);
        }

        console.log('[Auth] onRegister finalizado com sucesso.');
      }
    } catch (error: any) {
      console.error('[Auth] Falha crítica no cadastro:', error);
      setErrors({ submit: 'Erro ao cadastrar: ' + (error.message || 'Erro desconhecido') });
    } finally {
      console.log('[Auth] Finalizando estado de carregamento.');
      setIsLoading(false);
    }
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
            <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">
              {pendingUser ? 'Primeiro Acesso' : 'Criar Nova Senha'}
            </h2>
            <p className="text-slate-500 font-medium text-sm">
              {pendingUser ? 'Por questões de segurança, você deve definir uma nova senha pessoal.' : 'Digite sua nova senha abaixo.'}
            </p>
          </div>

          <form onSubmit={handlePasswordReset} className="space-y-6">
            {successMessage && <div className="animate-in fade-in slide-in-from-top-2 duration-300"><Alert type="success" message={successMessage} /></div>}
            
            <div className="space-y-4">
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  required
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder="Nova Senha"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-12 py-4 font-bold focus:ring-2 focus:ring-[#002b5c] focus:bg-white outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  required
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Confirme a Nova Senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-12 py-4 font-bold focus:ring-2 focus:ring-[#002b5c] focus:bg-white outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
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
              Atualizar Senha <ArrowRight size={20} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (isForgotPassword) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 animate-in zoom-in-95 duration-300">
        <div className="bg-white rounded-[2.5rem] border-2 border-slate-100 p-8 md:p-12 shadow-2xl">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2">Recuperar Senha</h2>
            <p className="text-slate-500 font-medium italic">Enviaremos um link para você redefinir sua senha.</p>
          </div>

          <form onSubmit={handleSendResetEmail} className="space-y-6">
            <div className="space-y-4">
              <div className="relative">
                <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.email ? 'text-red-500' : 'text-slate-400'}`} size={18} />
                <input
                  required
                  type="email"
                  placeholder="E-mail cadastrado"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`w-full border-2 rounded-2xl pl-12 pr-10 py-4 font-bold outline-none transition-all focus:ring-2 focus:ring-blue-500 focus:bg-white bg-slate-50 border-slate-50`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-5 rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 bg-[#1a2b6d] text-white shadow-blue-900/20 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>Enviar Link <ArrowRight size={20} /></>
              )}
            </button>
          </form>

          <div className="mt-8 pt-8 border-t border-slate-100 text-center">
            <button
              onClick={() => {
                setIsForgotPassword(false);
                setEmail('');
                setErrors({});
              }}
              className="text-slate-400 font-black uppercase tracking-widest text-xs hover:underline"
            >
              Voltar para Login
            </button>
          </div>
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
          <p className="text-slate-500 font-medium italic">Onbio: A inteligência que move seu negócio.</p>
        </div>

        <form onSubmit={isRegistering ? handleRegister : handleLogin} className="space-y-6">
          {errors.login && <Alert type="error" message={errors.login} />}
          {successMessage && <Alert type="success" message={successMessage} />}

          {isRegistering && (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="space-y-4">
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2 flex items-center gap-2"><Fingerprint size={14} /> Identificação Pessoal</p>
                <div className="relative">
                  {errors.name && <AlertCircle className="absolute right-4 top-1/2 -translate-y-1/2 text-red-500" size={18} />}
                  <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    required
                    type="text"
                    placeholder="Seu nome completo"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={`w-full bg-slate-50 border-2 rounded-2xl pl-12 pr-10 py-4 font-bold outline-none transition-all focus:ring-2 focus:ring-blue-500 focus:bg-white ${errors.name ? 'border-red-500 text-red-600' : 'border-slate-50'}`}
                  />
                  {errors.name && <p className="text-red-500 text-xs mt-1 font-bold">{errors.name}</p>}
                </div>


                <div className="grid grid-cols-1 gap-3">
                  <div className="relative">
                    {errors.cpf && <Tooltip message={errors.cpf} />}
                    <Fingerprint className={`absolute left-4 top-1/2 -translate-y-1/2 ${errors.cpf ? 'text-red-500' : 'text-slate-400'}`} size={18} />
                    <input
                      required
                      type="text"
                      placeholder="CPF ou CNPJ"
                      value={cpf}
                      onChange={(e) => setCpf(maskCPF(e.target.value))}
                      className={`w-full border-2 rounded-2xl pl-12 pr-4 py-4 font-bold outline-none transition-all focus:ring-2 focus:ring-blue-500 focus:bg-white bg-slate-50 border-slate-50`}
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
                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                    className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2 flex items-center gap-2">
                  <MapIcon size={14} /> Endereço Residencial
                </p>

                <div className="grid grid-cols-12 gap-3">
                  {/* CEP */}
                  <div className="col-span-12 relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      required
                      placeholder="CEP"
                      value={address.zipCode}
                      onChange={handleCEPChange}
                      className={`w-full bg-white border-2 rounded-2xl pl-12 pr-4 py-4 font-black text-blue-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 ${cepError ? 'border-red-500 bg-red-50' : 'border-blue-500/10'}`}
                    />
                    {errors.cep && (
                      <div className="absolute -bottom-6 left-1 text-[8px] font-black text-red-500 uppercase tracking-widest animate-in fade-in duration-300">
                        {errors.cep}
                      </div>
                    )}
                  </div>

                  {/* Cidade e UF */}
                  <div className="col-span-12 md:col-span-9">
                    <input
                      required
                      placeholder="Cidade"
                      value={address.city}
                      onChange={(e) => setAddress({ ...address, city: e.target.value })}
                      className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>
                  <div className="col-span-12 md:col-span-3">
                    <input
                      required
                      placeholder="UF"
                      value={address.state}
                      maxLength={2}
                      onChange={(e) => setAddress({ ...address, state: e.target.value.toUpperCase() })}
                      className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-4 font-bold text-center focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* Rua / Logradouro */}
                  <div className="col-span-12 md:col-span-9">
                    <input
                      required
                      placeholder="Rua / Logradouro"
                      value={address.street}
                      onChange={(e) => setAddress({ ...address, street: e.target.value })}
                      className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* Número */}
                  <div className="col-span-12 md:col-span-3">
                    <input
                      required
                      placeholder="Nº"
                      value={address.number}
                      onChange={(e) => setAddress({ ...address, number: e.target.value.replace(/\D/g, '') })}
                      className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* Bairro */}
                  <div className="col-span-12">
                    <input
                      required
                      placeholder="Bairro"
                      value={address.neighborhood}
                      onChange={(e) => setAddress({ ...address, neighborhood: e.target.value })}
                      className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-4 font-bold focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                  </div>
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
                autoComplete="new-email"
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
                type={showPassword ? 'text' : 'password'}
                placeholder={isRegistering ? "Crie uma senha" : "Sua senha"}
                autoComplete={isRegistering ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-12 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {isRegistering && (
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  required
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Confirme sua senha"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-12 pr-12 py-4 font-bold focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            )}

            {errors.password && (
              <div className="bg-red-50 text-red-600 p-4 rounded-xl text-[10px] font-black uppercase tracking-tight flex items-center gap-3">
                <AlertCircle size={14} /> {errors.password}
              </div>
            )}

            {!isRegistering && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => setIsForgotPassword(true)}
                  className="text-slate-400 font-bold text-xs hover:text-blue-600 transition-colors"
                >
                  Esqueci minha senha
                </button>
              </div>
            )}
          </div>

          {isRegistering && (
            <div className="py-2 bg-slate-50 p-4 rounded-xl border border-slate-100 mb-6">
              <ConsentCheckbox
                id="register-lgpd"
                checked={lgpdAccepted}
                onChange={setLgpdAccepted}
                required
                label={
                  <span className="text-slate-600">
                    Li e concordo com os <button type="button" className="text-blue-600 hover:underline">Termos de Uso</button> e a <button type="button" className="text-blue-600 hover:underline">Política de Privacidade</button> da Onbio.
                  </span>
                }
              />
              <div className="mt-4">
                <ConsentCheckbox
                  id="register-marketing"
                  checked={marketingAccepted}
                  onChange={setMarketingAccepted}
                  label={
                    <span className="text-slate-600">
                      Desejo receber novidades e ofertas exclusivas via e-mail.
                    </span>
                  }
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || (isRegistering && !lgpdAccepted)}
            className="w-full py-5 rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 bg-[#1a2b6d] text-white shadow-blue-900/20 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>{isRegistering ? 'Finalizar Cadastro' : 'Entrar na Conta'} <ArrowRight size={20} /></>
            )}
          </button>
        </form>

        <div className="mt-8 pt-8 border-t border-slate-100 text-center">
          <p className="text-slate-500 font-bold mb-4">
            {isRegistering ? 'Já possui conta?' : 'Ainda não é cliente?'}
          </p>
          <button
            onClick={() => {
              setIsRegistering(!isRegistering);
              setEmail('');
              setPassword('');
              setConfirmPassword('');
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
