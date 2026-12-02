import React, { useState } from 'react';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  width?: number;
  quality?: number;
  priority?: boolean;
  className?: string;
  objectFit?: 'cover' | 'contain' | 'fill' | 'none';
  /** Gera srcSet responsivo automático (só para imagens Supabase) */
  responsive?: boolean;
}

const SUPABASE_HOST = (import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://ppnjfawmeayynawqodkv.supabase.co').replace(/^https?:\/\//, '').replace(/\/$/, '');
const SUPABASE_STORAGE_URL = `${SUPABASE_HOST}/storage/v1/object/public`;

// Qualidades por camada:
// priority=true  → acima da dobra (banner, hero): alta fidelidade + eager
// priority=false → abaixo da dobra (grid, cards): boa qualidade + lazy
const QUALITY_PRIORITY = 88;
const QUALITY_LAZY     = 82;

function buildOptimizedSrc(src: string, width?: number, quality = QUALITY_LAZY): string {
  if (!src) return src;

  if (src.includes(SUPABASE_STORAGE_URL)) {
    const renderSrc = src.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/');
    const url = new URL(renderSrc);
    url.searchParams.delete('width');
    url.searchParams.delete('quality');
    url.searchParams.delete('format');
    if (width) url.searchParams.set('width', String(width));
    url.searchParams.set('quality', String(quality));
    url.searchParams.set('format', 'webp');
    return url.toString();
  }

  if (src.includes('images.unsplash.com')) {
    const url = new URL(src);
    url.searchParams.set('auto', 'format');
    url.searchParams.set('fit', url.searchParams.get('fit') || 'crop');
    url.searchParams.set('q', String(quality));
    if (width) url.searchParams.set('w', String(width));
    url.searchParams.set('fm', 'webp');
    return url.toString();
  }

  return src;
}

function buildSrcSet(src: string, quality: number): string | undefined {
  if (!src.includes(SUPABASE_STORAGE_URL)) return undefined;
  return [400, 800, 1200]
    .map(w => `${buildOptimizedSrc(src, w, quality)} ${w}w`)
    .join(', ');
}

const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  quality,
  priority = false,
  className = '',
  objectFit = 'cover',
  responsive = false,
  style,
  ...props
}) => {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  const resolvedQuality = quality ?? (priority ? QUALITY_PRIORITY : QUALITY_LAZY);
  const optimizedSrc = buildOptimizedSrc(src, width, resolvedQuality);
  const srcSet = responsive ? buildSrcSet(src, resolvedQuality) : undefined;

  if (errored) {
    return (
      <div
        className={`bg-slate-100 ${className}`}
        style={{ ...style }}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={optimizedSrc}
      srcSet={srcSet}
      sizes={srcSet ? '(max-width: 640px) 400px, (max-width: 1024px) 800px, 1200px' : undefined}
      alt={alt}
      width={width}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      onLoad={() => setLoaded(true)}
      onError={() => setErrored(true)}
      className={`transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      style={{ objectFit, ...style }}
      {...props}
    />
  );
};

export default OptimizedImage;

