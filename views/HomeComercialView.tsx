import React, { useState, useEffect } from 'react';
import { Product, Testimonial } from '../types';
import { 
  Play, Shield, Leaf, Activity, Sparkles, Star, ChevronRight, ChevronLeft, 
  ArrowRight, Clock, DollarSign, Heart, Award, CheckCircle2, MessageSquare, 
  Instagram, Facebook, Flame, Zap, CheckSquare, BookOpen, Headphones, Users, ChevronDown,
  Home, Bath, ChefHat, Shirt, Car, Trees, Pipette, ShieldCheck, GlassWater
} from 'lucide-react';

export interface HomeComercialConfig {
  hero: {
    banners: {
      id: string;
      title: string;
      subtitle: string;
      description: string;
      imageUrl: string;
      imageUrlMobile?: string;
      buttonText: string;
      buttonLink: string;
      isActive: boolean;
    }[];
    benefits: { id: string; icon: string; text: string }[];
  };
  about: {
    title: string;
    headline: string;
    description: string;
    imageUrl: string;
    imageUrlMobile?: string;
    linkText: string;
    linkUrl: string;
    items: { icon: string; title: string; description: string }[];
  };
  lines: {
    id: string;
    name: string;
    description: string;
    imageUrl: string;
    buttonLink: string;
    categoryId?: string;
    order: number;
  }[];
  videoSection: {
    title: string;
    headline: string;
    description: string;
    buttonText: string;
    youtubeUrl: string;
    mp4Url: string;
    thumbnailUrl: string;
    tabs: { name: string; videoUrl: string }[];
  };
  environments: {
    title: string;
    headline: string;
    items: { id: string; name: string; imageUrl: string; description: string }[];
  };
  benefits: {
    title: string;
    headline: string;
    items: { id: string; icon: string; title: string; description: string }[];
  };
  affiliate: {
    title: string;
    subtitle: string;
    imageUrl: string;
    buttonText: string;
    buttonLink: string;
    benefits: { icon: string; title: string; description: string }[];
  };
}

export const DEFAULT_HOME_COMERCIAL_CONFIG: HomeComercialConfig = {
  hero: {
    banners: [
      {
        id: "1",
        title: "Você merece uma casa limpa.",
        subtitle: "E uma vida mais leve.",
        description: "Do chão ao teto, limpeza eficiente para todos os ambientes da sua casa.",
        imageUrl: "",
        imageUrlMobile: "",
        buttonText: "COMPRAR AGORA",
        buttonLink: "#produtos",
        isActive: true
      }
    ],
    benefits: [
      { id: "1", icon: "Clock", text: "Limpa de verdade" },
      { id: "2", icon: "Droplet", text: "Perfuma seu ambiente" },
      { id: "3", icon: "Zap", text: "Rende até 200 litros" },
      { id: "4", icon: "Shield", text: "Bactericida" },
      { id: "5", icon: "Leaf", text: "Biodegradável" }
    ]
  },
  about: {
    title: "O QUE É ONBIO",
    headline: "Menos tempo limpando. Mais tempo vivendo.",
    description: "Um único produto para cuidar da casa inteira com praticidade, eficiência e um cheirinho que acolhe.",
    imageUrl: "",
    imageUrlMobile: "",
    linkText: "CONHEÇA MAIS SOBRE NÓS",
    linkUrl: "#sobre-nos",
    items: [
      { icon: "Clock", title: "Praticidade", description: "Tudo o que você precisa em um só produto." },
      { icon: "DollarSign", title: "Economia", description: "Rende mais e faz seu dinheiro render." },
      { icon: "Heart", title: "Bem-estar", description: "Ambientes limpos, perfumados e acolhedores." }
    ]
  },
  lines: [
    { id: "1", name: "Limpeza", description: "Um único produto, infinitas possibilidades.", imageUrl: "", buttonLink: "#produtos", order: 1 },
    { id: "2", name: "Aromas", description: "Fragrâncias que transformam ambientes e despertam sensações.", imageUrl: "", buttonLink: "#aromas", order: 2 },
    { id: "3", name: "Itens para Casa", description: "Acessórios que facilitam sua rotina de limpeza e organização.", imageUrl: "", buttonLink: "#itens-casa", order: 3 }
  ],
  videoSection: {
    title: "ONBIO EM AÇÃO",
    headline: "Veja tudo o que o Onbio pode fazer por você.",
    description: "Assista ao vídeo e descubra como um único produto pode transformar toda a sua rotina.",
    buttonText: "ASSISTA AGORA",
    youtubeUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
    mp4Url: "",
    thumbnailUrl: "",
    tabs: [
      { name: "Banheiro", videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ" },
      { name: "Roupas", videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ" },
      { name: "Cozinha", videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ" },
      { name: "Quintal", videoUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ" }
    ]
  },
  environments: {
    title: "ONDE USAR",
    headline: "Onbio é perfeito para todos os ambientes.",
    items: [
      { id: "1", name: "Casa inteira", imageUrl: "", description: "" },
      { id: "2", name: "Banheiro", imageUrl: "", description: "" },
      { id: "3", name: "Cozinha", imageUrl: "", description: "" },
      { id: "4", name: "Roupas", imageUrl: "", description: "" },
      { id: "5", name: "Carro", imageUrl: "", description: "" },
      { id: "6", name: "Quintal", imageUrl: "", description: "" }
    ]
  },
  benefits: {
    title: "POR QUE ESCOLHER ONBIO?",
    headline: "Muito mais que limpeza. É cuidado com o que importa para você.",
    items: [
      { id: "1", icon: "Shield", title: "Bactericida", description: "Elimina 99,9% das bactérias" },
      { id: "2", icon: "Leaf", title: "Biodegradável", description: "Fórmula que cuida do meio ambiente" },
      { id: "3", icon: "Zap", title: "Concentrado", description: "Alto rendimento e mais economia" },
      { id: "4", icon: "CheckSquare", title: "Registro Anvisa", description: "Segurança e qualidade comprovadas" }
    ]
  },
  affiliate: {
    title: "Seja um afiliado Onbio",
    subtitle: "Indique, venda e ganhe dinheiro com produtos que todo mundo ama e usa todos os dias.",
    imageUrl: "",
    buttonText: "QUERO SER AFILIADO",
    buttonLink: "#pre-cadastro",
    benefits: [
      { icon: "DollarSign", title: "Comissão atrativa", description: "Ganhe indicando" },
      { icon: "BookOpen", title: "Material de apoio", description: "Apoio completo" },
      { icon: "Headphones", title: "Suporte dedicado", description: "Tire suas dúvidas" },
      { icon: "Users", title: "Mais de 100", description: "Consultores ativos" }
    ]
  }
};

interface HomeComercialViewProps {
  products: Product[];
  categories?: { id: string; name: string }[];
  testimonials?: Testimonial[];
  onAddToCart: (p: Product) => void;
  onCheckout: () => void;
  onNavigate: (view: any, categoryId?: string) => void;
  config?: HomeComercialConfig;
}

const HomeComercialView: React.FC<HomeComercialViewProps> = ({
  products,
  categories = [],
  testimonials = [],
  onAddToCart,
  onCheckout,
  onNavigate,
  config = DEFAULT_HOME_COMERCIAL_CONFIG
}) => {
  const [currentBanner, setCurrentBanner] = useState(0);
  const [activeVideoTab, setActiveVideoTab] = useState(0);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);
  const [currentTestimonialIndex, setCurrentTestimonialIndex] = useState(0);

  const activeBanners = config.hero.banners.filter(b => b.isActive !== false);

  // Banner carrossel autoplay
  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentBanner(prev => (prev + 1) % activeBanners.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [activeBanners.length]);

  const nextBanner = () => {
    setCurrentBanner(prev => (prev + 1) % activeBanners.length);
  };

  const prevBanner = () => {
    setCurrentBanner(prev => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const DEFAULT_TESTIMONIALS = [
    {
      id: "t1",
      name: "Juliana S.",
      content: "Onbio facilitou minha vida! Limpa tudo, perfuma e ainda me sobra tempo pra minha família.",
      rating: 5,
      role: "São Paulo - SP",
      avatar: "",
      status: "APPROVED"
    },
    {
      id: "t2",
      name: "Carla M.",
      content: "O cheirinho de lavanda é o meu favorito! A casa fica sempre limpa e acolhedora.",
      rating: 5,
      role: "Curitiba - PR",
      avatar: "",
      status: "APPROVED"
    },
    {
      id: "t3",
      name: "Marcos A.",
      content: "Rende muito e realmente limpa de verdade. Uso em todos os ambientes!",
      rating: 5,
      role: "Belo Horizonte - MG",
      avatar: "",
      status: "APPROVED"
    }
  ];

  // Depoimentos filtrados
  const approvedTestimonials = Array.isArray(testimonials) 
    ? testimonials.filter(t => t.status?.toUpperCase() === 'APPROVED')
    : [];

  const displayTestimonials = approvedTestimonials.length > 0 
    ? approvedTestimonials 
    : DEFAULT_TESTIMONIALS;

  const nextTestimonial = () => {
    if (displayTestimonials.length === 0) return;
    setCurrentTestimonialIndex(prev => (prev + 1) % displayTestimonials.length);
  };

  const prevTestimonial = () => {
    if (displayTestimonials.length === 0) return;
    setCurrentTestimonialIndex(prev => (prev - 1 + displayTestimonials.length) % displayTestimonials.length);
  };

  // Utilitário de mapeamento de ícones
  const renderIcon = (name: string, className = "w-6 h-6") => {
    switch (name) {
      case 'Shield': return <ShieldCheck className={className} />;
      case 'Leaf': return <Leaf className={className} />;
      case 'Zap': return <Pipette className={className} />;
      case 'Clock': return <Clock className={className} />;
      case 'DollarSign': return <DollarSign className={className} />;
      case 'Heart': return <Heart className={className} />;
      case 'Award': return <Award className={className} />;
      case 'CheckSquare': return <ShieldCheck className={className} />;
      case 'BookOpen': return <BookOpen className={className} />;
      case 'Headphones': return <Headphones className={className} />;
      case 'Users': return <Users className={className} />;
      case 'Droplet': return <GlassWater className={className} />;
      default: return <Sparkles className={className} />;
    }
  };

  const renderEnvironmentIcon = (name: string, className = "w-5 h-5") => {
    const norm = name.toLowerCase();
    if (norm.includes('casa')) return <Home className={className} />;
    if (norm.includes('banheiro')) return <Bath className={className} />;
    if (norm.includes('cozinha')) return <ChefHat className={className} />;
    if (norm.includes('roupa')) return <Shirt className={className} />;
    if (norm.includes('carro')) return <Car className={className} />;
    if (norm.includes('quintal') || norm.includes('jardim')) return <Trees className={className} />;
    return <Sparkles className={className} />;
  };

  const getEmbedUrl = (url: string) => {
    if (!url) return '';
    let videoId = '';
    
    if (url.includes('/shorts/')) {
      const parts = url.split('/shorts/');
      if (parts[1]) {
        videoId = parts[1].split(/[?#&]/)[0];
      }
    } else {
      const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
      const match = url.match(regExp);
      if (match && match[2].length === 11) {
        videoId = match[2];
      }
    }
    
    return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
  };

  // Depoimentos visíveis para o carrossel de 3 colunas
  const visibleCount = Math.min(3, displayTestimonials.length);
  const visibleTestimonials = [];
  for (let i = 0; i < visibleCount; i++) {
    const idx = (currentTestimonialIndex + i) % displayTestimonials.length;
    visibleTestimonials.push(displayTestimonials[idx]);
  }

  return (
    <div className="space-y-6 pb-10 bg-white overflow-hidden text-slate-900 selection:bg-indigo-100">
      
      {/* 1. HERO SLIDER */}
      <section className="relative w-full bg-slate-900 overflow-hidden" aria-label="Destaques Onbio">
        {/* Título Principal Semântico H1 para o Google e Leitores de Tela */}
        <h1 className="sr-only">
          Onbio | Limpeza Ecológica Concentrada, Refis e Alto Rendimento do Chão ao Teto
        </h1>

        {activeBanners.length > 0 ? (
          activeBanners.map((banner, index) => (
            <div
              key={banner.id}
              className={`transition-opacity duration-1000 ease-in-out ${
                index === currentBanner ? 'relative z-10 opacity-100' : 'absolute inset-0 z-0 opacity-0 pointer-events-none'
              }`}
            >
              {banner.imageUrlMobile ? (
                <>
                  {/* Mobile: prioridade máxima no LCP */}
                  <img
                    src={banner.imageUrlMobile}
                    alt={banner.title && !banner.title.toLowerCase().includes('novo banner') ? banner.title : 'Onbio - Limpeza ecológica concentrada do chão ao teto'}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding={index === 0 ? 'sync' : 'async'}
                    fetchPriority={index === 0 ? 'high' : 'low'}
                    width={768}
                    height={768}
                    className="w-full h-auto block sm:hidden"
                  />
                  {/* Desktop: prioridade máxima no LCP */}
                  {banner.imageUrl && (
                    <img
                      src={banner.imageUrl}
                      alt={banner.title && !banner.title.toLowerCase().includes('novo banner') ? banner.title : 'Onbio - Limpeza ecológica concentrada do chão ao teto'}
                      loading={index === 0 ? 'eager' : 'lazy'}
                      decoding={index === 0 ? 'sync' : 'async'}
                      fetchPriority={index === 0 ? 'high' : 'low'}
                      width={1920}
                      height={800}
                      className="w-full h-auto hidden sm:block"
                    />
                  )}
                </>
              ) : banner.imageUrl ? (
                <img
                  src={banner.imageUrl}
                  alt={banner.title && !banner.title.toLowerCase().includes('novo banner') ? banner.title : 'Onbio - Limpeza ecológica concentrada do chão ao teto'}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decoding={index === 0 ? 'sync' : 'async'}
                  fetchPriority={index === 0 ? 'high' : 'low'}
                  width={1920}
                  height={800}
                  className="w-full h-auto block"
                />
              ) : (
                <div className="w-full h-64 sm:h-96 flex items-center justify-center text-slate-400 bg-slate-800">
                  <span className="text-lg font-medium">{banner.title}</span>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="flex items-center justify-center py-20 text-white">Nenhum banner cadastrado.</div>
        )}

        {/* Carousel controls */}
        {activeBanners.length > 1 && (
          <>
            <button
              onClick={prevBanner}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-white/40 text-white p-3 rounded-full backdrop-blur-sm transition-all"
              aria-label="Banner anterior"
            >
              <ChevronLeft size={24} />
            </button>
            <button
              onClick={nextBanner}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-white/40 text-white p-3 rounded-full backdrop-blur-sm transition-all"
              aria-label="Próximo banner"
            >
              <ChevronRight size={24} />
            </button>
            {/* Dot indicators */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex gap-2">
              {activeBanners.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentBanner(idx)}
                  className={`w-2 h-2 rounded-full transition-all duration-300 ${
                    idx === currentBanner ? 'bg-white w-5' : 'bg-white/40 hover:bg-white/70'
                  }`}
                  aria-label={`Ir para banner ${idx + 1}`}
                />
              ))}
            </div>
          </>
        )}
      </section>


      {/* 3. O QUE É ONBIO */}
      <section id="sobre-nos" className="w-full md:max-w-[92%] mx-auto px-0 md:px-2 py-0">
        <div className="w-full">
          {config.about.linkUrl ? (
            <a
              href={config.about.linkUrl}
              onClick={(e) => {
                const url = config.about.linkUrl;
                if (url.startsWith('#')) {
                  if (url === '#pre-cadastro') {
                    e.preventDefault();
                    onNavigate('pre-cadastro');
                  } else if (url === '#sobre-nos' || url === '#sobre') {
                    e.preventDefault();
                    onNavigate('about');
                  } else {
                    e.preventDefault();
                    const el = document.getElementById(url.substring(1));
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                    else onNavigate('store');
                  }
                }
              }}
              className="block cursor-pointer transition-transform hover:scale-[1.01]"
            >
              {config.about.imageUrlMobile ? (
                <>
                  <img
                    src={config.about.imageUrlMobile}
                    alt="O que é a Onbio: Produtos ecológicos concentrados de alta performance"
                    loading="lazy"
                    decoding="async"
                    width={768}
                    height={600}
                    className="w-full h-auto block sm:hidden rounded-none"
                  />
                  <img
                    src={config.about.imageUrl}
                    alt="O que é a Onbio: Linha completa de limpeza ecológica e sustentável"
                    loading="lazy"
                    decoding="async"
                    width={1440}
                    height={700}
                    className="w-full h-auto hidden sm:block md:rounded-2xl"
                  />
                </>
              ) : (
                <img
                  src={config.about.imageUrl}
                  alt="O que é Onbio"
                  loading="lazy"
                  decoding="async"
                  width={1440}
                  height={700}
                  className="w-full h-auto md:rounded-2xl rounded-none"
                />
              )}
            </a>
          ) : (
            config.about.imageUrlMobile ? (
              <>
                <img
                  src={config.about.imageUrlMobile}
                  alt="O que é Onbio Mobile"
                  loading="lazy"
                  decoding="async"
                  width={768}
                  height={600}
                  className="w-full h-auto block sm:hidden rounded-none"
                />
                <img
                  src={config.about.imageUrl}
                  alt="O que é Onbio Desktop"
                  loading="lazy"
                  decoding="async"
                  width={1440}
                  height={700}
                  className="w-full h-auto hidden sm:block md:rounded-2xl"
                />
              </>
            ) : (
              <img
                src={config.about.imageUrl}
                alt="O que é Onbio"
                loading="lazy"
                decoding="async"
                width={1440}
                height={700}
                className="w-full h-auto md:rounded-2xl rounded-none"
              />
            )
          )}
        </div>
      </section>

      {/* 4. LINHAS DE PRODUTOS */}
      <section className="bg-slate-50 pt-6 pb-2 border-y border-slate-100 w-full">
        <div className="w-full md:max-w-[92%] mx-auto px-4 md:px-6 space-y-4 sm:space-y-6">
          <div className="text-center space-y-2">
            <span className="text-xs sm:text-sm font-black uppercase text-[#9D53EB] tracking-widest block">
              Escolha o que sua casa precisa.
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#002b5c] tracking-tight leading-tight">
              Clique em uma categoria e descubra todos os produtos da linha.
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-8">
            {config.lines.sort((a,b) => a.order - b.order).map((line) => (
              <div
                key={line.id}
                onClick={() => {
                  if (line.categoryId) {
                    onNavigate('store', line.categoryId);
                  } else if (line.buttonLink) {
                    if (line.buttonLink.startsWith('#')) {
                      const el = document.getElementById(line.buttonLink.substring(1));
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                      else onNavigate('store');
                    } else if (line.buttonLink === '#pre-cadastro') {
                      onNavigate('pre-cadastro');
                    } else {
                      // MED-03 fix: Validate URL before redirecting to prevent open redirect attacks
                      const allowedDomains = ['onbio.eco.br', 'www.onbio.eco.br'];
                      try {
                        const url = new URL(line.buttonLink);
                        if (allowedDomains.includes(url.hostname)) {
                          window.location.href = line.buttonLink;
                        } else {
                          console.warn('[Security] Blocked redirect to untrusted domain:', url.hostname);
                        }
                      } catch {
                        // Relative path — safe to use
                        if (line.buttonLink.startsWith('/')) {
                          window.location.href = line.buttonLink;
                        }
                      }
                    }
                  } else {
                    onNavigate('store');
                  }
                }}
                className="flex flex-col items-stretch bg-white rounded-3xl overflow-hidden border border-slate-100 shadow-md hover:border-purple-300 transition-all duration-300 transform hover:scale-[1.02] cursor-pointer group"
              >
                <div className="w-full aspect-[4/3] overflow-hidden bg-slate-100">
                  <img
                    src={line.imageUrl}
                    alt={line.name}
                    loading="lazy"
                    decoding="async"
                    width={400}
                    height={300}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="flex items-center justify-center gap-1.5 py-2.5 sm:py-4 px-2">
                  <span className="text-xs sm:text-sm font-bold text-[#2E1A47]">
                    {line.name}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. ONBIO EM AÇÃO (VIDEO SECTION) */}
      {(config.videoSection.tabs.length > 0 || config.videoSection.youtubeUrl || config.videoSection.thumbnailUrl) && (() => {
        // Se não há tabs, cria um card único com o vídeo principal
        const videoItems = config.videoSection.tabs.length > 0
          ? config.videoSection.tabs
          : [{ name: config.videoSection.headline || 'Assista agora', videoUrl: config.videoSection.youtubeUrl }];

        return (
          <section className="w-full md:max-w-[92%] mx-auto px-4 md:px-6 pt-2 pb-6 md:pt-4 md:pb-10">
            <div className="space-y-5 sm:space-y-8">
              <div className="text-center space-y-1.5">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-[#8F47EB] block">{config.videoSection.title}</span>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#2E1A47] tracking-tight leading-tight">
                  {config.videoSection.headline}
                </h2>
                <p className="text-slate-500 text-xs sm:text-base font-medium leading-relaxed max-w-lg mx-auto">
                  {config.videoSection.description}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
                {videoItems.map((tab, idx) => {
                  const videoId = (() => {
                    const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
                    const match = (tab.videoUrl || '').match(regExp);
                    return (match && match[2].length === 11) ? match[2] : null;
                  })();
                  const thumbUrl = videoId
                    ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
                    : config.videoSection.thumbnailUrl;
                  return (
                    <div
                      key={idx}
                      onClick={() => { setActiveVideoTab(idx); setIsPlayingVideo(true); }}
                      className="w-full max-w-2xl group bg-white rounded-2xl sm:rounded-3xl border border-slate-100 overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-video bg-slate-100 overflow-hidden">
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={tab.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        ) : (
                          <div className="w-full h-full bg-slate-200 flex items-center justify-center">
                            <Play size={32} className="text-slate-400" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/40 transition-colors">
                          <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                            <Play size={14} fill="currentColor" className="ml-0.5 text-indigo-600 sm:hidden" />
                            <Play size={20} fill="currentColor" className="ml-1 text-indigo-600 hidden sm:block" />
                          </div>
                        </div>
                      </div>
                      <div className="p-2 sm:p-3">
                        <h4 className="font-bold text-slate-800 text-xs sm:text-sm leading-tight">{tab.name}</h4>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {isPlayingVideo && (() => {
              const videoUrl = config.videoSection.tabs[activeVideoTab]?.videoUrl || config.videoSection.youtubeUrl;
              const isYouTube = videoUrl && (videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be'));
              const embedUrl = videoUrl ? getEmbedUrl(videoUrl) : '';
              const finalUrl = embedUrl.includes('?') ? `${embedUrl}&autoplay=1&controls=1` : `${embedUrl}?autoplay=1&controls=1`;
              return (
                <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setIsPlayingVideo(false)}>
                  <div className="w-full max-w-6xl aspect-video bg-black rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-300" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => setIsPlayingVideo(false)} className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                    {isYouTube ? (
                      <iframe className="w-full h-full" src={finalUrl} title="YouTube video player" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowFullScreen />
                    ) : videoUrl ? (
                      <video className="w-full h-full bg-black" src={videoUrl} controls autoPlay playsInline />
                    ) : null}
                  </div>
                </div>
              );
            })()}
          </section>
        );
      })()}

      {/* 6. ONDE USAR */}
      <section id="onde-usar" className="bg-[#FAF9FC] pt-10 pb-4 border-y border-slate-100">
        <div className="max-w-[92%] mx-auto px-6 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-1.5">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-[#8F47EB] block">{config.environments.title}</span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#2E1A47] tracking-tight leading-tight">{config.environments.headline}</h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-6 gap-6 justify-center">
            {config.environments.items.map((env) => (
              <div key={env.id} className="flex flex-col items-stretch bg-white rounded-3xl overflow-hidden border border-slate-100 shadow-md hover:border-purple-300 transition-all duration-300 transform hover:scale-[1.02] cursor-pointer group">
                <div className="w-full aspect-[4/3] overflow-hidden">
                  <img
                    src={env.imageUrl}
                    alt={env.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="flex items-center justify-center gap-1.5 py-2.5 sm:py-4 px-2">
                  <span className="text-[#8F47EB]">
                    {renderEnvironmentIcon(env.name, "w-4 h-4")}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#2E1A47]">
                    {env.name}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. POR QUE ESCOLHER ONBIO (BENEFÍCIOS) */}
      <section className="max-w-[92%] mx-auto px-6 pt-4 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Esquerda: Titulo e Chamada */}
          <div className="lg:col-span-5 space-y-4 text-left">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-[#8F47EB] block">{config.benefits.title}</span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#2E1A47] tracking-tight leading-tight">
              {config.benefits.headline}
            </h2>
          </div>

          {/* Direita: Grid horizontal de Benefícios */}
          <div className="lg:col-span-7 grid grid-cols-2 md:grid-cols-5 gap-6">
            {config.benefits.items.map((benefit) => (
              <div
                key={benefit.id}
                className="flex flex-col items-center text-center space-y-3 p-2 group"
              >
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full border border-purple-300 flex items-center justify-center text-[#8F47EB] transition-colors duration-300 group-hover:border-purple-500 group-hover:bg-purple-50/50">
                  {renderIcon(benefit.icon, "w-5 h-5")}
                </div>
                <div>
                  <h3 className="text-[11px] sm:text-xs font-bold text-[#2E1A47]">{benefit.title}</h3>
                  <p className="text-[9px] sm:text-[10px] text-slate-500 font-medium leading-normal mt-1">{benefit.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>


      {/* 8. DEPOIMENTOS */}
      {displayTestimonials.length > 0 && (
        <section className="bg-[#FAF9FC] py-10 border-y border-slate-100">
          <div className="max-w-[92%] mx-auto px-6 space-y-10">
            <div className="text-center max-w-xl mx-auto space-y-2">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-[#8F47EB] block">Quem usa, recomenda</span>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#2E1A47] tracking-tight leading-tight">Histórias reais de quem já transformou a rotina.</h2>
            </div>

            <div className="flex items-center gap-4">
              {/* Botão Anterior */}
              {displayTestimonials.length > 1 && (
                <button
                  onClick={prevTestimonial}
                  className="bg-[#8F47EB] hover:bg-[#7a3bca] text-white p-3 rounded-full transition-all shadow-md flex-shrink-0"
                >
                  <ChevronLeft size={20} />
                </button>
              )}

              {/* Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1">
                {visibleTestimonials.map((testimonial, idx) => (
                  <div
                    key={testimonial.id}
                    className={`bg-white p-6 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-300 flex-col gap-4 ${idx > 0 ? 'hidden md:flex' : 'flex'}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-full overflow-hidden border border-slate-100 bg-blue-50 flex items-center justify-center text-[#002b5c] font-black uppercase text-lg">
                        {testimonial.avatar ? (
                          <img src={testimonial.avatar} alt={testimonial.name} className="w-full h-full object-cover" />
                        ) : (
                          testimonial.name.charAt(0)
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[#2E1A47]">{testimonial.name}</h4>
                        <div className="flex gap-0.5 text-[#8F47EB]">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star key={i} size={12} fill={i < (testimonial.rating || 5) ? "currentColor" : "none"} className="stroke-[#8F47EB]" />
                          ))}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed flex-1">"{testimonial.content}"</p>
                  </div>
                ))}
              </div>

              {/* Botão Próximo */}
              {displayTestimonials.length > 1 && (
                <button
                  onClick={nextTestimonial}
                  className="bg-[#8F47EB] hover:bg-[#7a3bca] text-white p-3 rounded-full transition-all shadow-md flex-shrink-0"
                >
                  <ChevronRight size={20} />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 9. SEJA UM AFILIADO */}
      <section id="seja-afiliado" className="max-w-[92%] mx-auto px-6 mb-0">
        <div className="relative w-full overflow-hidden bg-gradient-to-r from-[#8F47EB] to-[#2E1A47] rounded-[2rem] flex flex-col lg:flex-row items-stretch min-h-[220px] shadow-lg">
          {/* Luzes do background */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-white/5 rounded-full blur-[80px] pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-white/5 rounded-full blur-[80px] pointer-events-none" />

          {/* Esquerda: Foto da Parceira (cortada na base) */}
          <div className="hidden lg:flex items-end w-1/4 pl-8 pt-4 pointer-events-none">
            <img
              src={config.affiliate.imageUrl}
              alt="Seja um Afiliado"
              className="h-[220px] w-full object-contain object-bottom scale-110 origin-bottom"
            />
          </div>

          {/* Centro: Informações (Título, descrição e botão) */}
          <div className="flex-1 px-6 md:px-8 py-8 flex flex-col justify-center text-left space-y-4 relative z-10 lg:w-5/12">
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white tracking-tight leading-tight">
                {config.affiliate.title}
              </h2>
              <p className="text-purple-100/80 text-xs font-normal max-w-md leading-relaxed">
                {config.affiliate.subtitle}
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={() => onNavigate('contact')}
                className="inline-flex items-center gap-3 bg-[#1E0B36] text-white hover:bg-[#1a0830] font-bold text-xs uppercase tracking-widest px-6 py-3.5 rounded-xl shadow-md transition-colors border border-purple-500/20"
              >
                {config.affiliate.buttonText}
                <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Direita: Grid horizontal de Benefícios */}
          <div className="lg:w-5/12 px-6 md:px-10 py-8 lg:py-0 flex items-center justify-center border-t lg:border-t-0 lg:border-l border-white/10 relative z-10">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 w-full">
              {config.affiliate.benefits.map((benefit, idx) => (
                <div key={idx} className="flex flex-col items-center text-center space-y-2 group">
                  <div className="w-9 h-9 rounded-full border border-white/20 flex items-center justify-center text-white/95 bg-white/5 transition-all group-hover:bg-white/10 group-hover:scale-105">
                    {renderIcon(benefit.icon, "w-4 h-4")}
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-[10px] font-bold text-white tracking-wide leading-tight">{benefit.title}</h4>
                    <span className="text-[9px] text-purple-200/60 font-semibold block">{benefit.description}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};

export default HomeComercialView;


