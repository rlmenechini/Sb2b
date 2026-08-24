import React, { useState } from 'react';
import { Star, Edit, Trash2, X, Upload } from 'lucide-react';
import { Testimonial, Product } from '../../types';
import { supabase } from '../../src/lib/supabase';
import { compressImage } from '../../src/utils/imageUtils';

interface AdminTestimonialsProps {
  testimonials: Testimonial[];
  products: Product[];
  onUpdateTestimonials: (testimonials: Testimonial[]) => void;
  onUpdateTestimonialStatus?: (id: string, status: 'APPROVED' | 'REJECTED' | 'PENDING') => void;
  setErrorMessage?: (msg: string | null) => void;
}

const AdminTestimonials: React.FC<AdminTestimonialsProps> = ({
  testimonials,
  products,
  onUpdateTestimonials,
  onUpdateTestimonialStatus,
  setErrorMessage
}) => {
  const [showTestimonialForm, setShowTestimonialForm] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null);
  const [testimonialForm, setTestimonialForm] = useState({
    name: '',
    role: '',
    content: '',
    rating: 5,
    avatar: ''
  });

  const handleTestimonialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Testimonial = {
      id: editingTestimonial ? editingTestimonial.id : `tst_${Date.now()}`,
      name: testimonialForm.name,
      role: testimonialForm.role,
      content: testimonialForm.content,
      rating: testimonialForm.rating,
      avatar: testimonialForm.avatar || undefined
    };

    if (editingTestimonial) {
      onUpdateTestimonials(testimonials.map(t => t.id === editingTestimonial.id ? data : t));
    } else {
      onUpdateTestimonials([...testimonials, data]);
    }
    setShowTestimonialForm(false);
    setEditingTestimonial(null);
    setTestimonialForm({ name: '', role: '', content: '', rating: 5, avatar: '' });
  };

  const handleTestimonialAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressedBlob = await compressImage(file, 400, 0.6) as Blob;
        const fileName = `avatar_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`testimonials/${fileName}`, compressedBlob, { contentType: 'image/webp' });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);

        setTestimonialForm(prev => ({ ...prev, avatar: publicUrl }));
      } catch (err) {
        console.error('Error uploading avatar:', err);
        if (setErrorMessage) {
          setErrorMessage('Erro ao carregar avatar.');
          setTimeout(() => setErrorMessage(null), 5000);
        } else {
          alert('Erro ao carregar avatar.');
        }
      }
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Depoimentos</h3>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de prova social da loja</p>
        </div>
        <button
          onClick={() => {
            setEditingTestimonial(null);
            setTestimonialForm({ name: '', role: '', content: '', rating: 5, avatar: '' });
            setShowTestimonialForm(true);
          }}
          className="bg-[#002b5c] text-white px-8 py-3 rounded-xl font-black text-xs uppercase shadow-lg"
        >
          Novo Depoimento
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {testimonials.map(t => {
          const product = products.find(p => p.id === t.productId);
          return (
            <div key={t.id} className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-col group relative overflow-hidden">
              {/* Status Badge */}
              <div className="absolute top-0 right-0">
                <span className={`px-4 py-1.5 rounded-bl-2xl text-[8px] font-black uppercase tracking-widest ${t.status?.toUpperCase() === 'APPROVED' ? 'bg-green-100 text-green-700' :
                  t.status?.toUpperCase() === 'REJECTED' ? 'bg-red-100 text-red-700' :
                    'bg-amber-100 text-amber-700'
                  }`}>
                  {t.status?.toUpperCase() === 'APPROVED' ? 'Aprovado' : t.status?.toUpperCase() === 'REJECTED' ? 'Rejeitado' : 'Pendente'}
                </span>
              </div>

              <div className="flex gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={14} className={i < t.rating ? 'text-amber-400' : 'text-slate-200'} fill={i < t.rating ? 'currentColor' : 'none'} />
                ))}
              </div>

              <p className="text-slate-600 font-medium italic mb-6 flex-1 leading-relaxed">"{t.content}"</p>

              {product && (
                <div className="mb-6 p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
                  <div className="w-8 h-8 bg-white rounded-lg border border-slate-100 flex items-center justify-center overflow-hidden">
                    <img src={product.images[0]} className="w-full h-full object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Produto Avaliado</p>
                    <p className="text-[10px] font-bold text-slate-700">{product.name}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-4">
                {t.avatar ? (
                  <img src={t.avatar} className="w-12 h-12 rounded-2xl object-cover" />
                ) : (
                  <div className="w-12 h-12 bg-blue-50 text-[#002b5c] flex items-center justify-center rounded-2xl font-black uppercase">{t.name.charAt(0)}</div>
                )}
                <div>
                  <h4 className="font-black text-slate-900 text-sm">{t.name}</h4>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">{t.role}</p>
                </div>
              </div>

              <div className="mt-8 flex gap-2">
                {(!t.status || t.status.toUpperCase() === 'PENDING') && (
                  <>
                    <button
                      onClick={() => onUpdateTestimonialStatus?.(t.id, 'APPROVED')}
                      className="flex-1 bg-green-50 text-green-600 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-green-600 hover:text-white transition-all"
                    >
                      Aprovar
                    </button>
                    <button
                      onClick={() => onUpdateTestimonialStatus?.(t.id, 'REJECTED')}
                      className="flex-1 bg-red-50 text-red-600 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-red-600 hover:text-white transition-all"
                    >
                      Rejeitar
                    </button>
                  </>
                )}
                {(t.status && (t.status.toUpperCase() === 'APPROVED' || t.status.toUpperCase() === 'REJECTED')) && (
                  <button
                    onClick={() => onUpdateTestimonialStatus?.(t.id, 'PENDING')}
                    className="flex-1 bg-slate-50 text-slate-400 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-slate-200 transition-all"
                  >
                    Mudar para Pendente
                  </button>
                )}
              </div>

              <div className="absolute bottom-6 right-6 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => {
                    setEditingTestimonial(t);
                    setTestimonialForm({ ...t, avatar: t.avatar || '' });
                    setShowTestimonialForm(true);
                  }}
                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                >
                  <Edit size={16} />
                </button>
                <button
                  onClick={() => {
                    if (confirm('Excluir?')) onUpdateTestimonials(testimonials.filter(x => x.id !== t.id));
                  }}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showTestimonialForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
            <div className="bg-[#002b5c] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                  <Star size={14} className="text-white" />
                </div>
                <h3 className="text-xs font-black uppercase text-white tracking-wider">
                  {editingTestimonial ? 'Editar Depoimento' : 'Novo Depoimento'}
                </h3>
              </div>
              <button onClick={() => setShowTestimonialForm(false)} className="p-1.5 text-white/60 hover:text-white rounded-lg hover:bg-white/10 transition-all">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleTestimonialSubmit} className="p-4 space-y-2.5">
              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Nome *</label>
                <input
                  required
                  placeholder="Ex: João Silva"
                  value={testimonialForm.name}
                  onChange={e => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Cargo / Subtítulo *</label>
                <input
                  required
                  placeholder="Ex: Cliente Satisfeito / Afiliado"
                  value={testimonialForm.role}
                  onChange={e => setTestimonialForm({ ...testimonialForm, role: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-450 block ml-1">Avatar / Imagem de Perfil (Opcional)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="URL da imagem de perfil..."
                    value={testimonialForm.avatar}
                    onChange={e => setTestimonialForm({ ...testimonialForm, avatar: e.target.value })}
                    className="flex-1 bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                  />
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleTestimonialAvatarUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <button type="button" className="px-4 py-2 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap h-full">
                      <Upload size={14} /> Upload
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Nota (1 a 5) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={5}
                  value={testimonialForm.rating}
                  onChange={e => setTestimonialForm({ ...testimonialForm, rating: parseInt(e.target.value) || 5 })}
                  className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Depoimento *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Escreva o texto do depoimento aqui..."
                  value={testimonialForm.content}
                  onChange={e => setTestimonialForm({ ...testimonialForm, content: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c] focus:bg-white transition-all resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTestimonialForm(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#002b5c] hover:brightness-110 text-white py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminTestimonials;
