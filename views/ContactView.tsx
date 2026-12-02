
import React, { useState } from 'react';
import { Mail, Phone, MapPin, Send, MessageSquare, User, CheckCircle2, Clock } from 'lucide-react';
import { sendContactEmail } from '../src/services/email';
import { Alert } from '../components/Alert';

interface ContactViewProps {
    onBack: () => void;
}

const ContactView: React.FC<ContactViewProps> = ({ onBack }) => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        message: ''
    });
    const [isSending, setIsSending] = useState(false);
    const [isSent, setIsSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSending(true);
        setError(null);

        try {
            await sendContactEmail(formData);
            setIsSent(true);
            setFormData({ name: '', email: '', phone: '', message: '' });
        } catch (err: any) {
            setError('Houve um erro ao enviar sua mensagem. Por favor, tente novamente mais tarde.');
            console.error(err);
        } finally {
            setIsSending(false);
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    if (isSent) {
        return (
            <div className="max-w-2xl mx-auto py-20 px-6 text-center space-y-8 animate-in fade-in zoom-in duration-500">
                <div className="w-24 h-24 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 size={48} />
                </div>
                <div className="space-y-4">
                    <h2 className="text-4xl font-black text-slate-900 italic tracking-tight">Mensagem Enviada!</h2>
                    <p className="text-slate-500 font-medium leading-relaxed">
                        Agradecemos seu contato. Nossa equipe analisará sua dúvida e responderá o mais breve possível para o e-mail informado.
                    </p>
                </div>
                <button
                    onClick={onBack}
                    className="bg-slate-900 text-white px-10 py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-800 transition-all shadow-xl active:scale-95"
                >
                    Voltar para a Loja
                </button>
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto py-12 px-6 space-y-16 animate-in fade-in duration-700">
            <section className="text-center space-y-6">
                <h1 className="text-5xl md:text-6xl font-black text-slate-900 tracking-tighter italic">Fale Conosco</h1>
                <p className="text-xl text-slate-500 font-medium max-w-2xl mx-auto leading-relaxed">
                    Tem alguma dúvida, sugestão ou feedback? Estamos prontos para te ouvir e ajudar no que for preciso.
                </p>
                <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full"></div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
                {/* Informações de Contato */}
                <div className="space-y-12">
                    <div className="space-y-4">
                        <h2 className="text-3xl font-black text-slate-900 tracking-tight">Canais de Atendimento</h2>
                        <p className="text-slate-600 font-medium leading-relaxed">
                            Você também pode nos encontrar através de nossos canais diretos de comunicação e redes sociais.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-6 group hover:border-blue-100 transition-all">
                            <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Mail size={24} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">E-mail</p>
                                <p className="text-lg font-black text-slate-900">Atendimento via formulário</p>
                            </div>
                        </div>

                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-6 group hover:border-emerald-100 transition-all">
                            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                                <MessageSquare size={24} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">WhatsApp</p>
                                <p className="text-lg font-black text-slate-900">(11) 95680-4080</p>
                            </div>
                        </div>

                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-6 group hover:border-blue-100 transition-all">
                            <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Clock size={24} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Horário de Atendimento</p>
                                <p className="text-lg font-black text-slate-900">Segunda a Sexta das 09:00 às 17:00</p>
                            </div>
                        </div>

                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-6 group hover:border-amber-100 transition-all">
                            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                                <MapPin size={24} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Localização</p>
                                <p className="text-lg font-black text-slate-900">São Paulo, Brasil</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Formulário */}
                <div className="bg-white rounded-[3rem] p-8 md:p-12 shadow-2xl shadow-slate-200/50 border border-slate-100 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50/50 rounded-bl-full -mr-10 -mt-10"></div>

                    <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nome Completo</label>
                                <div className="relative group">
                                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={18} />
                                    <input
                                        required
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        placeholder="Seu nome"
                                        className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-slate-900 placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20 transition-all font-medium"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">E-mail</label>
                                <div className="relative group">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={18} />
                                    <input
                                        required
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder="ex@email.com"
                                        className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-slate-900 placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20 transition-all font-medium"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Telefone / WhatsApp</label>
                            <div className="relative group">
                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={18} />
                                <input
                                    required
                                    type="tel"
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    placeholder="(00) 00000-0000"
                                    className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-slate-900 placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20 transition-all font-medium"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Sua Mensagem</label>
                            <textarea
                                required
                                name="message"
                                value={formData.message}
                                onChange={handleChange}
                                rows={5}
                                placeholder="Como podemos te ajudar?"
                                className="w-full bg-slate-50 border-none rounded-[2rem] p-6 text-slate-900 placeholder:text-slate-300 focus:ring-2 focus:ring-blue-500/20 transition-all font-medium resize-none"
                            ></textarea>
                        </div>

                        {error && <Alert type="error" message={error} />}

                        <button
                            disabled={isSending}
                            type="submit"
                            className="w-full bg-blue-600 text-white py-5 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                        >
                            {isSending ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    Enviando...
                                </>
                            ) : (
                                <>
                                    <Send size={16} />
                                    Enviar Mensagem
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ContactView;
