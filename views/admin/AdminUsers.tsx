import React, { useState, useMemo } from 'react';
import { supabase } from '../../src/lib/supabase';
import { formatPersonName } from '../../src/utils/formatName';
import { User, UserRole, Order, Commission, WithdrawalRequest, getRoleDisplayName } from '../../types';
import { Search, Edit2, Trash2, ArrowLeft, ArrowRight, UserPlus, Filter, X, Save, ShieldCheck, Mail, Phone, MapPin, Building2, User as UserIcon, Link2, PlusCircle, CheckCircle, Clock, ChevronDown, Check, Users, Star, Crown, Award, AlertCircle, Landmark, EyeOff, Eye, Layers, Edit, Package, AlertTriangle, Wallet, Banknote, KeyRound, Copy } from 'lucide-react';
import { formatCurrency, formatCPF, formatPhone, formatZipCode, maskCPF, maskCEP, maskPhone } from '../../src/utils/formatters';

interface AdminUsersProps {
  users: User[];
  orders: Order[];
  commissions: Commission[];
  withdrawalRequests?: WithdrawalRequest[];
  onAddUser: (user: Partial<User>) => void;
  onUpdateUser: (id: string, updates: Partial<User>) => void;
  onDeleteUser: (id: string, skipConfirm?: boolean) => void | Promise<void>;
  onLoadUsers?: () => void;
  setErrorMessage: (msg: string | null) => void;
  setSuccessMessage: (msg: string | null) => void;
}

const AdminUsers: React.FC<AdminUsersProps> = ({
  users = [], orders = [], commissions = [], withdrawalRequests = [], onAddUser, onUpdateUser, onDeleteUser, onLoadUsers, setErrorMessage, setSuccessMessage
}) => {
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [resettingUser, setResettingUser] = useState<User | null>(null);
    const [newResetPassword, setNewResetPassword] = useState('');
    const [showResetPwd, setShowResetPwd] = useState(true);
    const [requireResetNextLogin, setRequireResetNextLogin] = useState(true);
    const [isResettingPwd, setIsResettingPwd] = useState(false);
    const [resetResult, setResetResult] = useState<{ email: string; password: string; requireReset: boolean } | null>(null);

    const generateTempPassword = () => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
      let out = 'Sb2b@';
      for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out + '!';
    };

    const handleOpenResetPassword = (u: User) => {
      setResettingUser(u);
      setNewResetPassword(generateTempPassword());
      setShowResetPwd(true);
      setRequireResetNextLogin(true);
      setResetResult(null);
    };

    const handleConfirmUserPasswordReset = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!resettingUser) return;
      if (newResetPassword.length < 8) {
        setErrorMessage('A nova senha deve ter no mínimo 8 caracteres.');
        return;
      }
      setIsResettingPwd(true);
      setErrorMessage(null);
      try {
        const { data, error } = await supabase.rpc('admin_reset_user_password', {
          p_target_user_id: resettingUser.id,
          p_new_password: newResetPassword,
          p_require_reset: requireResetNextLogin,
        });
        if (error) throw error;

        setResetResult({
          email: data?.email || resettingUser.email,
          password: newResetPassword,
          requireReset: requireResetNextLogin,
        });
        setSuccessMessage(`Senha de ${resettingUser.name} redefinida com sucesso!`);
        if (onLoadUsers) onLoadUsers();
      } catch (err: any) {
        setErrorMessage(err?.message || 'Erro ao resetar senha do usuário.');
      } finally {
        setIsResettingPwd(false);
      }
    };

  React.useEffect(() => {
    if (onLoadUsers && (!users || users.length <= 1)) {
      onLoadUsers();
    }
  }, [onLoadUsers]);

  const editUserTeam = useMemo(() => {
    if (!editingUser) return [];
    return (users || []).filter(u => u && u.managerId === editingUser.id && !u.deletedAt);
  }, [editingUser, users]);
  const [transferTeamModal, setTransferTeamModal] = useState<{managerId: string, managerName: string} | null>(null);
  const [transferTeamNewManager, setTransferTeamNewManager] = useState<string>('');
  const [isTransferringTeam, setIsTransferringTeam] = useState(false);
  const [userFormTab, setUserFormTab] = useState<'ident' | 'address' | 'bank'>('ident');
  const [userForm, setUserForm] = useState<Partial<User>>({
    name: '', email: '', role: UserRole.CUSTOMER, cpf: '', gender: '', birthDate: '', phone: '',
    affiliateCode: '', managerId: '',
    address: { street: '', number: '', zipCode: '', neighborhood: '', city: '', state: '' },
    bankAccount: { bankName: '', agency: '', account: '', pixKey: '' }
  });
    const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'ALL'>('ALL');
    const [usersPage, setUsersPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [showUserForm, setShowUserForm] = useState(false);
  const [showUserFilters, setShowUserFilters] = useState(false);
  const [userManagerFilter, setUserManagerFilter] = useState('ALL');
  const [showDeletionRequests, setShowDeletionRequests] = useState(false);
  const [editTeamTransferManagerId, setEditTeamTransferManagerId] = useState<string | null>(null);
  const [showCPF, setShowCPF] = useState<{ [key: string]: boolean }>({});
  const [userCityFilter, setUserCityFilter] = useState('');
  const [userStateFilter, setUserStateFilter] = useState('');

    const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deletingUserTeamTransferManagerId, setDeletingUserTeamTransferManagerId] = useState('');
    const deletingUserTeam = useMemo(() => {
    if (!deletingUser) return [];
    return (users || []).filter(u => u && u.managerId === deletingUser.id && !u.deletedAt);
  }, [deletingUser, users]);

  const [isDeactivating, setIsDeactivating] = useState(false);

  const deletingUserBalance = useMemo(() => {
    if (!deletingUser) return { available: 0, pending: 0, rawAvailable: 0 };
    const today = new Date();
    const userComms = (commissions || []).filter(c => c.userId === deletingUser.id);
    const pendingComms = userComms.filter(c => c.status === 'PENDING');
    const availableComms = pendingComms.filter(c => new Date(c.releaseDate) <= today);
    const rawAvailable = availableComms.reduce((acc, c) => acc + c.amount, 0);

    const userWithdrawals = (withdrawalRequests || []).filter(w => w.userId === deletingUser.id);
    const totalPendingWithdrawals = userWithdrawals.filter(w => w.status === 'PENDING').reduce((acc, w) => acc + w.amount, 0);
    const totalDebited = userWithdrawals
      .filter(w => w.status === 'APPROVED' && w.bankName?.includes('Débito Interno'))
      .reduce((acc, w) => acc + w.amount, 0);

    const available = Math.max(0, rawAvailable - totalPendingWithdrawals - totalDebited);
    const pending = pendingComms.filter(c => new Date(c.releaseDate) > today).reduce((acc, c) => acc + c.amount, 0);

    return { available, pending, rawAvailable };
  }, [deletingUser, commissions, withdrawalRequests]);

  const ITEMS_PER_PAGE = 20;
  const ROLES_HIERARCHY: Record<string, number> = {
    [UserRole.SUPER_ADMIN]: 5,
    [UserRole.ADMIN]: 4,
    [UserRole.MANAGER]: 3,
    [UserRole.AFFILIATE]: 2,
    [UserRole.CUSTOMER]: 1
  };
  
  // Handlers
    const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Verificação de CPF Duplicado e Sanitização
    const sanitize = (s: string) => s.replace(/\D/g, '');
    const sanitizedCpf = sanitize(userForm.cpf || '');
    const sanitizedPhone = sanitize(userForm.phone || '');
    const sanitizedZip = sanitize(userForm.address?.zipCode || '');
    const sanitizedPix = userForm.bankAccount?.pixKey?.includes('@')
      ? userForm.bankAccount.pixKey // Se for email, não sanitiza removendo \D
      : sanitize(userForm.bankAccount?.pixKey || '');

    // Verificação de E-mail Duplicado (Case-Insensitive) e Normalização
    const cleanEmail = (userForm.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Por favor, informe um e-mail válido.');
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    const emailDuplicate = users.find(u => u.id !== editingUser?.id && (u.email || '').trim().toLowerCase() === cleanEmail);
    if (emailDuplicate) {
      setErrorMessage(`Este e-mail já está cadastrado para o usuário: ${emailDuplicate.name} (${emailDuplicate.email})`);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    const duplicate = users.find(u => u.id !== editingUser?.id && sanitize(u.cpf || '') === sanitizedCpf);

    if (sanitizedCpf && duplicate) {
      setErrorMessage(`Este CPF já está cadastrado para o usuário: ${duplicate.name} (${duplicate.email})`);
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    // Criar uma cópia sanitizada para salvar
    const { password: currentPasswordInForm, ...userFormData } = userForm;
    const userData: Partial<User> = {
      ...userFormData,
      email: cleanEmail,
      cpf: sanitizedCpf,
      phone: sanitizedPhone,
      address: userForm.address ? {
        ...userForm.address,
        zipCode: sanitizedZip
      } : undefined,
      bankAccount: userForm.bankAccount ? {
        ...userForm.bankAccount,
        pixKey: sanitizedPix
      } : undefined
    };

    if (userData.role === UserRole.ADMIN) {
      userData.managerId = '';
    }

    if (editingUser) {
      const isLosingTeamCapability = userData.role === UserRole.CUSTOMER || userData.role === UserRole.AFFILIATE || !!userData.deletedAt;
      
      if (editUserTeam.length > 0 && isLosingTeamCapability && !editTeamTransferManagerId) {
        alert('Este usuário perderá o cargo de gestão, mas possui uma equipe. Selecione quem assumirá a equipe (abaixo dos dados de rede).');
        return;
      }

      try {
        await onUpdateUser(editingUser.id, userData);

        if (editUserTeam.length > 0 && isLosingTeamCapability && editTeamTransferManagerId) {
          for (const member of editUserTeam) {
            await onUpdateUser(member.id, { managerId: editTeamTransferManagerId });
          }
        }

        setShowUserForm(false);
        setEditingUser(null);
        setEditTeamTransferManagerId('');
        setUserFormTab('ident');
      } catch (err) {
        // O erro já é alertado no App.tsx
        console.error('Falha ao atualizar:', err);
      }
    } else {
      const finalUser: User = {
        ...userData as User,
        id: `u_${Date.now()}`,
        joinedAt: new Date().toISOString(),
        password: userData.password || 'Mudar@123',
        mustResetPassword: true
      };

      try {
        await onAddUser(finalUser);
        setShowUserForm(false);
        setEditingUser(null);
        setUserFormTab('ident');
      } catch (err) {
        console.error('Falha ao adicionar:', err);
      }
    }
  };
  
    const handleTransferTeam = async () => {
    if (!transferTeamModal || !transferTeamNewManager) {
      alert('Selecione um novo gestor.');
      return;
    }
    setIsTransferringTeam(true);
    try {
      const teamMembers = users.filter(u => u.managerId === transferTeamModal.managerId);
      if (teamMembers.length === 0) {
        alert('Este usuário não possui afiliados sob sua gestão.');
        setIsTransferringTeam(false);
        return;
      }
      for (const member of teamMembers) {
        await onUpdateUser(member.id, { managerId: transferTeamNewManager });
      }
      alert(`${teamMembers.length} afiliados transferidos com sucesso!`);
      setTransferTeamModal(null);
      setTransferTeamNewManager('');
    } catch (err: any) {
      alert('Erro ao transferir equipe: ' + err.message);
    } finally {
      setIsTransferringTeam(false);
    }
  };
  
  const handleDeleteUserClick = (user: User) => {
    setDeletingUser(user);
    setDeletingUserTeamTransferManagerId('');
  };
  
  const confirmDeleteUser = async () => {
    if (!deletingUser) return;
    if (deletingUserTeam.length > 0 && !deletingUserTeamTransferManagerId) {
      alert('Selecione o gestor que assumirá a equipe.');
      return;
    }
    
    setIsDeactivating(true);
    try {
      if (deletingUserTeamTransferManagerId) {
        for (const member of deletingUserTeam) {
          await onUpdateUser(member.id, { managerId: deletingUserTeamTransferManagerId });
        }
      }
      
      await onDeleteUser(deletingUser.id, true);
      setDeletingUser(null);
    } catch (e: any) {
      console.error('Erro ao desativar usuário:', e);
      alert('Erro ao desativar usuário: ' + (e.message || 'Erro desconhecido'));
    } finally {
      setIsDeactivating(false);
    }
  };
  
    const handleCEPChange = async (cep: string) => {
    const masked = maskCEP(cep);
    const raw = cep.replace(/\D/g, "");

    // Atualiza o estado do formulário com o CEP mascarado
    setUserForm(prev => ({
      ...prev,
      address: { ...prev.address!, zipCode: masked }
    }));

    // Se tiver 8 dígitos, busca o endereço
    if (raw.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${raw}/json/`);
        const data = await response.json();

        if (!data.erro) {
          setUserForm(prev => ({
            ...prev,
            address: {
              ...prev.address!,
              street: data.logradouro || prev.address?.street || '',
              neighborhood: data.bairro || prev.address?.neighborhood || '',
              city: data.localidade || prev.address?.city || '',
              state: data.uf || prev.address?.state || ''
            }
          }));
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error);
      }
    }
  };
  
    const maskValue = (val?: any) => {
    if (!val) return '---';
    const clean = String(val).replace(/\D/g, '');
    if (clean.length < 4) return String(val);
    return clean.slice(0, 3) + '.***.***-' + clean.slice(-2);
  };
  
  const filteredUsers = useMemo(() => {
    return (users || []).filter(u => {
      if (!u) return false;
      const search = (searchTerm || '').toLowerCase().trim();
      const userName = (u.name || '').toLowerCase();
      const userEmail = (u.email || '').toLowerCase();
      const userCpf = String(u.cpf || '');
      const matchSearch = !search || userName.includes(search) || userEmail.includes(search) || userCpf.includes(search);
      const matchRole =
        userRoleFilter === 'ALL' ||
        u.role === userRoleFilter ||
        (userRoleFilter === UserRole.ADMIN && u.role === UserRole.SUPER_ADMIN);
      const matchManager = userManagerFilter === 'ALL' || u.managerId === userManagerFilter;
      const userCity = (u.address?.city || '').toLowerCase();
      const userState = (u.address?.state || '').toLowerCase();
      const matchCity = !userCityFilter || userCity === userCityFilter.toLowerCase();
      const matchState = !userStateFilter || userState === userStateFilter.toLowerCase();
      const matchDeleted = showDeletionRequests ? Boolean(u.deletedAt) : !u.deletedAt;
      return matchSearch && matchRole && matchManager && matchCity && matchState && matchDeleted;
    });
  }, [users, searchTerm, userRoleFilter, userManagerFilter, userCityFilter, userStateFilter, showDeletionRequests]);

  return (
    <>
    <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Usuários</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de acessos, funções e informações da rede</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => { setEditingUser(null); setUserForm({ name: '', email: '', role: UserRole.CUSTOMER, cpf: '', gender: '', birthDate: '', phone: '', affiliateCode: '', managerId: '', address: { street: '', number: '', complement: '', zipCode: '', neighborhood: '', city: '', state: '' }, bankAccount: { bankName: '', agency: '', account: '', pixKey: '' } }); setEditTeamTransferManagerId(''); setUserFormTab('ident'); setShowCPF(false); setShowUserForm(true); }}
                    className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-md hover:brightness-110 transition-all active:scale-95"
                  >
                    <PlusCircle size={16} /> Novo Usuário
                  </button>
                  <button
                    onClick={() => setShowUserFilters(!showUserFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showUserFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
              </div>

              {/* Filtros */}
              {showUserFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm space-y-3 animate-in slide-in-from-top-2 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="space-y-2 lg:col-span-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Buscar por nome, email ou CPF/CNPJ</label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                      <input
                        type="text"
                        placeholder="Nome, e-mail, documento..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Função</label>
                    <select
                      value={showDeletionRequests ? 'DEACTIVATED' : userRoleFilter}
                      onChange={e => {
                        if (e.target.value === 'DEACTIVATED') {
                          setShowDeletionRequests(true);
                          setUserRoleFilter('ALL');
                        } else {
                          setShowDeletionRequests(false);
                          setUserRoleFilter(e.target.value as any);
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl outline-none focus:border-[#002b5c] transition-all font-black uppercase text-[10px] tracking-widest appearance-none cursor-pointer"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '1rem', backgroundPosition: 'right 1rem center', backgroundRepeat: 'no-repeat' }}
                    >
                      <option value="ALL">TODAS AS FUNÇÕES</option>
                      <option value={UserRole.SUPER_ADMIN}>SUPER ADMIN</option>
                      <option value={UserRole.ADMIN}>ADMINISTRADOR</option>
                      <option value={UserRole.MANAGER}>GESTOR</option>
                      <option value={UserRole.AFFILIATE}>AFILIADO</option>
                      <option value={UserRole.CUSTOMER}>CLIENTE</option>
                      <option value="DEACTIVATED">DESATIVADOS</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Filtrar por Gestor</label>
                    <select
                      value={userManagerFilter}
                      onChange={e => setUserManagerFilter(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl outline-none focus:border-[#002b5c] font-black uppercase text-[10px] tracking-widest appearance-none cursor-pointer"
                      style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='currentColor'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`, backgroundSize: '1rem', backgroundPosition: 'right 1rem center', backgroundRepeat: 'no-repeat' }}
                    >
                      <option value="ALL">TODOS OS GESTORES</option>
                      {users.filter(u => [UserRole.MANAGER, UserRole.ADMIN].includes(u.role)
                      ).map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Cidade</label>
                      <input
                        placeholder="Ex: São Paulo"
                        value={userCityFilter}
                        onChange={e => setUserCityFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Estado</label>
                      <input
                        placeholder="UF"
                        maxLength={2}
                        value={userStateFilter}
                        onChange={e => setUserStateFilter(e.target.value.toUpperCase())}
                        className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-xs text-center uppercase outline-none focus:bg-white focus:border-[#002b5c]"
                      />
                    </div>
                  </div>
                </div>

                {(searchTerm || userRoleFilter !== 'ALL' || userManagerFilter !== 'ALL' || userCityFilter || userStateFilter || showDeletionRequests) && (
                  <div className="flex justify-start items-center pt-3 border-t border-slate-50">
                    <button
                      onClick={() => {
                        setSearchTerm('');
                        setUserRoleFilter('ALL');
                        setUserManagerFilter('ALL');
                        setUserCityFilter('');
                        setUserStateFilter('');
                        setShowDeletionRequests(false);
                      }}
                      className="flex items-center gap-2 px-4 py-2.5 bg-red-50 text-red-600 rounded-xl font-black text-[10px] uppercase hover:bg-red-600 hover:text-white transition-all shadow-sm"
                    >
                      <X size={14} /> Limpar Filtros
                    </button>
                  </div>
                )}
              </div>
              )}

              {!showUserForm && (
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
                  {[
                    { label: 'Total', count: (users || []).filter(u => u && !u.deletedAt).length, icon: <Users size={14} />, color: 'bg-blue-50 text-blue-600', role: 'ALL' },
                    { label: 'Admins', count: (users || []).filter(u => u && !u.deletedAt && (u.role === UserRole.ADMIN || u.role === UserRole.SUPER_ADMIN)).length, icon: <ShieldCheck size={14} />, color: 'bg-red-50 text-red-600', role: UserRole.ADMIN },
                    { label: 'Gestores', count: (users || []).filter(u => u && !u.deletedAt && u.role === UserRole.MANAGER).length, icon: <Building2 size={14} />, color: 'bg-emerald-50 text-emerald-600', role: UserRole.MANAGER },
                    { label: 'Afiliados', count: (users || []).filter(u => u && !u.deletedAt && u.role === UserRole.AFFILIATE).length, icon: <UserPlus size={14} />, color: 'bg-orange-50 text-orange-600', role: UserRole.AFFILIATE },
                    { label: 'Clientes', count: (users || []).filter(u => u && !u.deletedAt && u.role === UserRole.CUSTOMER).length, icon: <UserIcon size={14} />, color: 'bg-slate-50 text-slate-600', role: UserRole.CUSTOMER },
                  ].map((stat, i) => (
                    <button
                      key={i}
                      onClick={() => { setUserRoleFilter(stat.role as any); setShowDeletionRequests(false); }}
                      className={`p-2.5 rounded-xl border transition-all text-left flex flex-row items-center gap-2 group relative overflow-hidden ${userRoleFilter === stat.role && !showDeletionRequests ? 'bg-white border-[#002b5c] shadow-md ring-1 ring-blue-50' : 'bg-white border-slate-100 hover:border-slate-300 shadow-sm'}`}
                    >
                      <div className={`${stat.color} w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                        {stat.icon}
                      </div>
                      <div className="flex flex-col text-left overflow-hidden">
                        <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest leading-none truncate">{stat.label}</p>
                        <p className="text-base font-black text-slate-900 tracking-tighter italic leading-none mt-1">{stat.count}</p>
                      </div>
                      {userRoleFilter === stat.role && !showDeletionRequests && (
                        <div className="absolute top-2 right-2 text-[#002b5c]">
                          <CheckCircle size={10} />
                        </div>
                      )}
                    </button>
                  ))}

                  {/* Deactivated Users Card */}
                  <button
                    onClick={() => { setShowDeletionRequests(true); setUserRoleFilter('ALL'); }}
                    className={`p-2.5 rounded-xl border transition-all text-left flex flex-row items-center gap-2 group relative overflow-hidden ${showDeletionRequests ? 'bg-white border-red-500 shadow-md ring-1 ring-red-50' : 'bg-white border-slate-100 hover:border-slate-300 shadow-sm'}`}
                  >
                    <div className={`bg-red-50 text-red-600 w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                      <Trash2 size={14} />
                    </div>
                    <div className="flex flex-col text-left overflow-hidden">
                      <p className="text-[9px] font-black uppercase text-red-400 tracking-widest leading-none truncate">Desativados</p>
                      <p className="text-base font-black text-slate-900 tracking-tighter italic leading-none mt-1">{(users || []).filter(u => u && Boolean(u.deletedAt)).length}</p>
                    </div>
                    {showDeletionRequests && (
                      <div className="absolute top-2 right-2 text-red-500">
                        <AlertCircle size={10} />
                      </div>
                    )}
                  </button>
                </div>
              )}

              {transferTeamModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
                    <h3 className="text-xl font-bold text-slate-800 mb-4">Transferir Equipe</h3>
                    <p className="text-sm text-slate-600 mb-6">
                      Transferir todos os afiliados sob gestão de <span className="font-bold">{transferTeamModal.managerName}</span> para um novo gestor:
                    </p>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Novo Gestor</label>
                        <select
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          value={transferTeamNewManager}
                          onChange={(e) => setTransferTeamNewManager(e.target.value)}
                        >
                          <option value="">Selecione um gestor...</option>
                            {users
                              .filter(u => 
                                u.id !== transferTeamModal.managerId &&
                                [UserRole.MANAGER].includes(u.role as any)
                              )
                            .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                            .map(m => (
                              <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                            ))
                          }
                        </select>
                      </div>
                      <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <button
                          onClick={() => setTransferTeamModal(null)}
                          className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={handleTransferTeam}
                          disabled={isTransferringTeam || !transferTeamNewManager}
                          className="px-6 py-2 text-sm font-bold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          {isTransferringTeam ? 'Transferindo...' : 'Confirmar'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showUserForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

                    {/* Header */}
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
                    </div>

                    {/* Tabs */}
                    <div className="px-4 py-2 bg-white border-b border-slate-100 flex gap-1.5 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'ident', label: 'Identificação', icon: <UserIcon size={11} /> },
                        { id: 'address', label: 'Endereço', icon: <MapPin size={11} /> },
                        { id: 'bank', label: 'Financeiro', icon: <Landmark size={11} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setUserFormTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${userFormTab === tab.id ? 'bg-blue-50 text-[#002b5c] border border-blue-100 shadow-sm' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          {tab.icon} {tab.label}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleUserSubmit} className="flex-1 overflow-y-auto p-4 space-y-3">
                      {userFormTab === 'ident' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">

                          {/* Dados Pessoais */}
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><UserIcon size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados Pessoais</p>
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">NOME COMPLETO *</label>
                                <input required value={userForm.name} onChange={e => setUserForm({ ...userForm, name: formatPersonName(e.target.value) })} onBlur={e => setUserForm({ ...userForm, name: formatPersonName(e.target.value, true) })} autoComplete="off" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">E-MAIL *</label>
                                <input required type="email" value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} autoComplete="off" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CPF/CNPJ *</label>
                                <div className="relative">
                                  <input required type={showCPF ? "text" : "password"} value={userForm.cpf} onChange={e => setUserForm({ ...userForm, cpf: maskCPF(e.target.value) })} autoComplete="new-password" placeholder="000.000.000-00" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 pr-10 rounded-xl font-bold text-sm outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                                  <button type="button" onClick={() => setShowCPF(!showCPF)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#002b5c] transition-colors">{showCPF ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">FUNÇÃO *</label>
                                  <select 
                                    value={userForm.deletedAt ? 'DEACTIVATED' : userForm.role} 
                                    disabled={editingUser?.role === UserRole.SUPER_ADMIN}
                                    onChange={e => {
                                      if (editingUser?.role === UserRole.SUPER_ADMIN) return;
                                      if (e.target.value === 'DEACTIVATED') {
                                        setUserForm({ ...userForm, deletedAt: new Date().toISOString() });
                                      } else {
                                        setUserForm({ ...userForm, role: e.target.value as UserRole, deletedAt: null });
                                      }
                                    }} 
                                    className={`w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm appearance-none ${editingUser?.role === UserRole.SUPER_ADMIN ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                                  >
                                    {editingUser?.role === UserRole.SUPER_ADMIN && (
                                      <option value={UserRole.SUPER_ADMIN}>Super Admin</option>
                                    )}
                                    <option value={UserRole.ADMIN}>Administrador</option>
                                    <option value={UserRole.MANAGER}>Gestor</option>
                                    <option value={UserRole.AFFILIATE}>Afiliado</option>
                                    <option value={UserRole.CUSTOMER}>Cliente</option>
                                    <option value="DEACTIVATED">Desativado</option>
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">TEL / WHATSAPP</label>
                                  <input value={userForm.phone} onChange={e => setUserForm({ ...userForm, phone: maskPhone(e.target.value) })} placeholder="(00) 00000-0000" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                              </div>
                            </div>
                          </section>



                          {/* Rede */}
                          {(userForm.role !== UserRole.CUSTOMER && userForm.role !== UserRole.ADMIN && userForm.role !== UserRole.SUPER_ADMIN) && (
                            <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                              <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Layers size={11} className="text-[#002b5c]" /></div>
                                <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Configuração de Rede</p>
                              </div>
                              <div className="p-4 space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CÓDIGO DE AFILIADO</label>
                                  <input placeholder="Ex: BOB2024" value={userForm.affiliateCode} onChange={e => setUserForm({ ...userForm, affiliateCode: e.target.value.toUpperCase() })} readOnly={!!editingUser?.affiliateCode} disabled={!!editingUser?.affiliateCode} className={`w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm uppercase ${editingUser?.affiliateCode ? 'opacity-50 cursor-not-allowed' : ''}`} />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">LÍDER DIRETO</label>
                                  <div className="relative">
                                    <select value={userForm.managerId || ''} onChange={e => setUserForm({ ...userForm, managerId: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm appearance-none cursor-pointer focus:outline-none focus:border-[#002b5c] transition-all">
                                      <option value="">Sem líder vinculado</option>
                                      {users.filter(u => {
                                        const allowedLeaderRoles = {
                                          [UserRole.MANAGER]: [UserRole.MANAGER, UserRole.ADMIN],
                                          [UserRole.AFFILIATE]: [UserRole.MANAGER, UserRole.ADMIN],
                                        }[userForm.role as UserRole] || [UserRole.MANAGER, UserRole.ADMIN];
                                        return allowedLeaderRoles.includes(u.role) && u.id !== editingUser?.id && !u.deletedAt;
                                      }).sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => (<option key={m.id} value={m.id}>{m.name} ({getRoleDisplayName(m.role)})</option>))}
                                    </select>
                                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={13} />
                                  </div>
                                </div>

                                {/* Controle de Liberação do Kit Lançamento */}
                                <div className="pt-2 border-t border-slate-100">
                                  <div className="flex items-center justify-between p-3 bg-slate-50/80 rounded-xl border border-slate-100">
                                    <div className="space-y-0.5 pr-3">
                                      <div className="flex items-center gap-1.5">
                                        <Package size={13} className="text-[#002b5c]" />
                                        <span className="text-[10px] font-black uppercase text-slate-800 tracking-wider">Kit Lançamento Disponível</span>
                                      </div>
                                      <p className="text-[9px] text-slate-400 font-medium leading-tight">
                                        Se desativado, o Kit Lançamento não aparecerá no painel deste afiliado. Ao comprar, o sistema desativa automaticamente.
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setUserForm({
                                        ...userForm,
                                        can_buy_marketing_kit: userForm.can_buy_marketing_kit === false ? true : false
                                      })}
                                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                        userForm.can_buy_marketing_kit !== false ? 'bg-emerald-600' : 'bg-slate-300'
                                      }`}
                                    >
                                      <span
                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                          userForm.can_buy_marketing_kit !== false ? 'translate-x-5' : 'translate-x-0'
                                        }`}
                                      />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </section>
                          )}

                          {/* Seleção do Novo Gestor caso perca o cargo */}
                          {editingUser && editUserTeam.length > 0 && (userForm.role === UserRole.CUSTOMER || userForm.role === UserRole.AFFILIATE || !!userForm.deletedAt) && (
                            <section className="bg-amber-50 border border-amber-200 rounded-2xl shadow-sm overflow-hidden animate-in slide-in-from-top-2">
                              <div className="bg-amber-100 border-b border-amber-200 px-4 py-3 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center"><Users size={11} className="text-amber-700" /></div>
                                <p className="text-[9px] font-black uppercase text-amber-800 tracking-widest">Transferir Equipe ({editUserTeam.length} membros)</p>
                              </div>
                              <div className="p-4 space-y-3">
                                <p className="text-[10px] text-amber-700 font-bold">Este usuário perderá o cargo de gestão e não pode mais manter sua equipe. Selecione quem assumirá seus afiliados:</p>
                                <select
                                  value={editTeamTransferManagerId}
                                  onChange={e => setEditTeamTransferManagerId(e.target.value)}
                                  className="w-full bg-white border border-amber-200 px-3 py-2.5 rounded-xl font-bold text-sm text-slate-700 outline-none focus:border-amber-400"
                                >
                                  <option value="">Selecione o novo gestor da equipe...</option>
                                    {users
                                      .filter(u => [UserRole.MANAGER, UserRole.ADMIN].includes(u.role as UserRole) && u.id !== editingUser.id && !u.deletedAt)
                                    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                                    .map(m => (
                                      <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                                    ))
                                  }
                                </select>
                              </div>
                            </section>
                          )}
                        </div>
                      )}

                      {userFormTab === 'address' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><MapPin size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Endereço de Entrega</p>
                            </div>
                            <div className="p-4 space-y-3">
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CEP *</label>
                                <input value={userForm.address?.zipCode} onChange={e => handleCEPChange(e.target.value)} placeholder="00000-000" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-[#002b5c] outline-none transition-all focus:bg-white focus:border-[#002b5c]" />
                              </div>
                              <div className="grid grid-cols-12 gap-3">
                                <div className="col-span-9 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">RUA/AV *</label>
                                  <input value={userForm.address?.street} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, street: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                                <div className="col-span-3 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nº *</label>
                                  <input value={userForm.address?.number} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, number: e.target.value.replace(/\D/g, '') } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">COMPLEMENTO</label>
                                <input value={userForm.address?.complement} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, complement: e.target.value } })} placeholder="Apto, Bloco, etc." className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">BAIRRO</label>
                                <input value={userForm.address?.neighborhood} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, neighborhood: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                              </div>
                              <div className="grid grid-cols-12 gap-3">
                                <div className="col-span-9 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CIDADE *</label>
                                  <input value={userForm.address?.city} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, city: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-bold text-sm outline-none" />
                                </div>
                                <div className="col-span-3 space-y-1">
                                  <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">UF *</label>
                                  <input maxLength={2} value={userForm.address?.state} onChange={e => setUserForm({ ...userForm, address: { ...userForm.address!, state: e.target.value.toUpperCase() } })} placeholder="UF" className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-center outline-none" />
                                </div>
                              </div>
                            </div>
                          </section>
                        </div>
                      )}

                      {userFormTab === 'bank' && (
                        <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">
                          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center"><Landmark size={11} className="text-[#002b5c]" /></div>
                              <p className="text-[9px] font-black uppercase text-slate-800 tracking-widest">Dados de Repasse</p>
                            </div>
                            <div className="p-4 space-y-3">
                              <div className="flex items-center gap-3 bg-emerald-50 rounded-xl border border-emerald-100 px-3 py-2.5">
                                <Landmark size={16} className="text-emerald-600 flex-shrink-0" />
                                <p className="text-[9px] text-emerald-700 font-bold">Informações obrigatórias para liquidação de comissões via PIX.</p>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest block ml-1">CHAVE PIX PRINCIPAL *</label>
                                <input value={userForm.bankAccount?.pixKey} onChange={e => setUserForm({ ...userForm, bankAccount: { ...userForm.bankAccount!, pixKey: e.target.value } })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl font-black text-sm text-[#002b5c] outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                              </div>
                            </div>
                          </section>
                        </div>
                      )}
                    </form>

                    <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <button type="button" onClick={() => { setShowUserForm(false); setShowCPF(false); }} className="px-3 py-1.5 text-slate-400 font-black uppercase text-[9px] tracking-widest hover:text-slate-600 transition-colors">DESCARTAR</button>
                      <div className="flex gap-2">
                        {userFormTab !== 'ident' && (
                          <button type="button" onClick={() => setUserFormTab(userFormTab === 'bank' ? 'address' : 'ident')} className="px-4 py-2 bg-white border border-slate-200 rounded-lg font-black uppercase text-[9px] hover:bg-slate-50 transition-all">VOLTAR</button>
                        )}
                        {userFormTab !== 'bank' ? (
                          <button type="button" onClick={() => setUserFormTab(userFormTab === 'ident' ? 'address' : 'bank')} className="px-5 py-2 bg-[#002b5c] text-white rounded-lg font-black uppercase text-[9px] flex items-center gap-1.5 hover:brightness-110 transition-all">PRÓXIMO <ArrowRight size={11} /></button>
                        ) : (
                          <button type="button" onClick={handleUserSubmit} className="px-5 py-2 bg-[#002b5c] text-white rounded-lg font-black uppercase text-[9px] tracking-widest shadow-lg hover:brightness-125 transition-all flex items-center gap-1.5"><Save size={12} /> CONCLUIR</button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2.5">Usuário / Documento</th>
                      <th className="px-4 py-2.5">E-mail de Acesso</th>
                      <th className="px-4 py-2.5 text-center">Função</th>
                      <th className="px-4 py-2.5 text-center">Registro</th>
                      <th className="px-4 py-2.5">Gestor</th>
                      <th className="px-4 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
                      const paginated = filteredUsers.slice((usersPage - 1) * ITEMS_PER_PAGE, usersPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.map(u => {
                            const manager = users.find(m => m.id === u.managerId);
                            return (
                              <tr key={u.id} className="hover:bg-slate-50 transition-colors group">
                                <td className="px-4 py-2.5">
                                  <div className="flex items-center gap-2 mb-1">
                                    <p className="font-black text-slate-900 leading-none group-hover:text-[#002b5c] transition-colors">{u.name}</p>
                                    {u.deletedAt && (
                                      <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest border border-red-100 flex items-center gap-1 animate-pulse">
                                        <Trash2 size={10} /> Exclusão Solicitada
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Documento: {maskValue(u.cpf)}</p>
                                </td>
                                <td className="px-4 py-2.5 font-medium text-slate-600">{u.email}</td>
                                <td className="px-4 py-2.5 text-center">
                                  <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${u.deletedAt ? 'bg-slate-100 text-slate-400 border border-slate-200' :
                                    u.role === UserRole.SUPER_ADMIN ? 'bg-[#1d1d1f] text-white border border-slate-800' :
                                    u.role === UserRole.ADMIN ? 'bg-red-50 text-red-600 border border-red-100' :
                                    u.role === UserRole.MANAGER ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                    u.role === UserRole.AFFILIATE ? 'bg-blue-50 text-blue-600 border border-blue-100' :
                                      'bg-slate-50 text-slate-500 border border-slate-200'
                                    }`}>
                                    {u.deletedAt ? 'Desativado' :
                                      u.role === UserRole.SUPER_ADMIN ? 'Super Admin' :
                                      u.role === UserRole.ADMIN ? 'Administrador' :
                                      u.role === UserRole.MANAGER ? 'Gestor' :
                                      u.role === UserRole.AFFILIATE ? 'Afiliado' :
                                        'Cliente'}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-center">
                                  <p className="text-[10px] font-bold text-slate-700">{u.joinedAt ? new Date(u.joinedAt).toLocaleDateString('pt-BR') : '---'}</p>
                                </td>
                                <td className="px-4 py-2.5">
                                  {manager ? (
                                    <p className="text-[10px] font-black text-indigo-600 uppercase tracking-tighter truncate max-w-[120px]">{manager.name}</p>
                                  ) : (
                                    <p className="text-[10px] text-slate-300 italic uppercase">Sem gestor</p>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    {[UserRole.MANAGER].includes(u.role as any) && (
                                      <button
                                        onClick={() => setTransferTeamModal({ managerId: u.id, managerName: u.name })}
                                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                                        title="Transferir Equipe"
                                      >
                                        <Users size={16} />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleOpenResetPassword(u)}
                                      className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                                      title="Resetar Senha do Usuário"
                                    >
                                      <KeyRound size={16} />
                                    </button>
                                    <button
                                      onClick={() => { setEditingUser(u); setUserForm(u); setEditTeamTransferManagerId(''); setUserFormTab('ident'); setShowCPF(false); setShowUserForm(true); }}
                                      className="p-2 text-slate-400 hover:text-[#002b5c] hover:bg-white rounded-lg transition-all"
                                      title="Editar Usuário"
                                    >
                                      <Edit size={16} />
                                    </button>
                                    {onDeleteUser && (
                                      <button
                                        onClick={() => handleDeleteUserClick(u)}
                                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                        title="Desativar Usuário"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={6} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {usersPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={usersPage === 1} onClick={() => { setUsersPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={usersPage === totalPages} onClick={() => { setUsersPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
    
    {deletingUser && (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[200] flex items-center justify-center p-4" onClick={() => !isDeactivating && setDeletingUser(null)}>
        <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-100 flex items-center justify-center text-red-600">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-black text-slate-800 text-lg leading-tight">Desativar Usuário</h3>
                <p className="text-xs text-slate-400 font-bold">Confirmação de desativação e acerto de comissões</p>
              </div>
            </div>
            <button
              onClick={() => !isDeactivating && setDeletingUser(null)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Dados do Usuário */}
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="font-black text-slate-800 text-sm">{deletingUser.name}</p>
              <p className="text-xs text-slate-500 font-medium">{deletingUser.email}</p>
            </div>
            <span className="text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider bg-slate-200 text-slate-700">
              {getRoleDisplayName ? getRoleDisplayName(deletingUser.role) : deletingUser.role}
            </span>
          </div>

          {/* Tela / Card Referente ao Pagamento da Comissão Disponível */}
          {deletingUserBalance.available > 0 ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                    <Wallet size={16} />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider block">Comissão Disponível para Resgate</span>
                    <h4 className="text-2xl font-black text-emerald-900 tracking-tight">
                      R$ {formatCurrency(deletingUserBalance.available).replace('R$', '').trim()}
                    </h4>
                  </div>
                </div>
                <span className="bg-emerald-200/70 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                  Liberado
                </span>
              </div>

              <div className="pt-2 border-t border-emerald-200/60 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 mb-1">
                  <Banknote size={14} className="text-emerald-700" />
                  <span>Dados para Pagamento (PIX):</span>
                </div>
                {deletingUser.bankAccount?.pixKey ? (
                  <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200 text-xs">
                    <p className="font-black text-slate-800 font-mono select-all">{deletingUser.bankAccount.pixKey}</p>
                    {deletingUser.bankAccount?.bankName && (
                      <p className="text-[10px] text-slate-500 font-medium mt-0.5">{deletingUser.bankAccount.bankName}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-amber-800 bg-amber-100/70 p-2 rounded-xl text-[11px] font-medium">
                    ⚠️ Usuário não possui chave PIX cadastrada no perfil.
                  </p>
                )}
              </div>

              <div className="bg-white/80 p-3 rounded-xl border border-emerald-200 text-[11px] text-emerald-900 leading-relaxed font-medium">
                💡 <strong>Saque automático:</strong> Ao confirmar a desativação, uma solicitação de saque de todo o saldo disponível ({formatCurrency(deletingUserBalance.available)}) será criada automaticamente no painel administrativo para pagamento e liquidação do afiliado.
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-200 flex items-center justify-center text-slate-500">
                  <Wallet size={16} />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Saldo de Comissões Disponível</span>
                  <p className="text-base font-black text-slate-700">R$ 0,00</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-lg">
                Sem saldo a liquidar
              </span>
            </div>
          )}

          {deletingUserBalance.pending > 0 && (
            <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 px-1">
              <Clock size={13} className="text-orange-500 flex-shrink-0" />
              <span>O usuário ainda possui <strong>{formatCurrency(deletingUserBalance.pending)}</strong> em comissões futuras com prazo de carência pendente.</span>
            </p>
          )}

          {/* Transferência de Equipe se houver */}
          {deletingUserTeam.length > 0 && (
            <div className="space-y-1.5 bg-amber-50 p-3.5 rounded-2xl border border-amber-200">
              <label className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1.5">
                <Users size={14} className="text-amber-700" />
                Transferir Equipe ({deletingUserTeam.length} membros) *
              </label>
              <p className="text-[11px] text-amber-700 font-medium mb-2">
                Este usuário possui afiliados sob sua gestão. Selecione quem assumirá a equipe antes de desativar:
              </p>
              <select
                value={deletingUserTeamTransferManagerId}
                onChange={e => setDeletingUserTeamTransferManagerId(e.target.value)}
                className="w-full bg-white border border-amber-300 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-amber-500 shadow-sm"
              >
                <option value="">Selecione o novo gestor da equipe...</option>
                {users
                  .filter(u => [UserRole.MANAGER, UserRole.ADMIN].includes(u.role as UserRole) && u.id !== deletingUser.id && !u.deletedAt)
                  .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                  .map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({getRoleDisplayName ? getRoleDisplayName(m.role) : m.role})</option>
                  ))
                }
              </select>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => !isDeactivating && setDeletingUser(null)}
              disabled={isDeactivating}
              className="flex-1 px-4 py-3 bg-slate-100 text-slate-600 text-xs font-black uppercase tracking-wider rounded-xl hover:bg-slate-200 transition disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={confirmDeleteUser}
              disabled={isDeactivating || (deletingUserTeam.length > 0 && !deletingUserTeamTransferManagerId)}
              className="flex-1 px-4 py-3 bg-red-600 text-white text-xs font-black uppercase tracking-wider rounded-xl hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-50 shadow-md shadow-red-200"
            >
              {isDeactivating ? 'Processando...' : (
                deletingUserBalance.available > 0 ? 'Desativar e Gerar Saque' : 'Confirmar Desativação'
              )}
            </button>
          </div>
        </div>
      </div>
    )}
    {/* Modal de Reset de Senha do Usuário */}
    {resettingUser && (
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
          <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <KeyRound size={18} className="text-amber-400" />
              <div>
                <h3 className="text-sm font-black tracking-tight">Resetar Senha do Usuário</h3>
                <p className="text-[11px] text-slate-400">{resettingUser.name} • {resettingUser.email}</p>
              </div>
            </div>
            <button
              onClick={() => setResettingUser(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          {resetResult ? (
            <div className="p-6 space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 text-xs font-black uppercase">
                  <CheckCircle size={15} /> Senha redefinida com sucesso!
                </div>
                <p className="text-xs text-slate-700">
                  Login: <strong>{resetResult.email}</strong>
                </p>
                <p className="text-xs text-slate-700">
                  Nova senha: <code className="bg-white border border-emerald-200 px-2 py-0.5 rounded font-mono font-bold text-slate-900">{resetResult.password}</code>
                </p>
                {resetResult.requireReset && (
                  <p className="text-[11px] font-semibold text-amber-700">
                    O usuário precisará definir uma nova senha pessoal no próximo acesso.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`Login: ${resetResult.email}\nNova senha: ${resetResult.password}`);
                    setSuccessMessage('Credenciais copiadas!');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Copy size={14} /> Copiar Acesso
                </button>
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Fechar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmUserPasswordReset} className="p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black uppercase text-slate-500">Nova Senha *</label>
                  <button
                    type="button"
                    onClick={() => setNewResetPassword(generateTempPassword())}
                    className="text-[11px] font-bold text-[#002b5c] hover:underline"
                  >
                    Gerar senha forte
                  </button>
                </div>
                <div className="relative">
                  <input
                    required
                    minLength={8}
                    type={showResetPwd ? 'text' : 'password'}
                    value={newResetPassword}
                    onChange={(e) => setNewResetPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="w-full px-3 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold focus:bg-white focus:border-[#002b5c] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPwd(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showResetPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireResetNextLogin}
                  onChange={(e) => setRequireResetNextLogin(e.target.checked)}
                  className="mt-0.5 accent-amber-600"
                />
                <div>
                  <div className="text-xs font-black text-amber-900">Exigir troca de senha no próximo login</div>
                  <div className="text-[10px] text-amber-800/80">
                    Ao entrar, o sistema solicitará que o usuário escolha uma nova senha pessoal.
                  </div>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isResettingPwd}
                  className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white shadow-sm disabled:opacity-50"
                >
                  {isResettingPwd ? 'Redefinindo...' : 'Redefinir Senha'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    )}
    </>
  );
};

export default AdminUsers;
