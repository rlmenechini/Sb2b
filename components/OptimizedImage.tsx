import React, { useState } from 'react';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  width?: number;
  quality?: number;
  priority?: boolean;
  className?: string;
  objectFit?: 'cover' | 'contain' | 'fill' | 'none';
}

const SUPABASE_STORAGE_URL = 'kvidtdqphevzxbpbkadq.supabase.co/storage/v1/object/public';

/**
 * Aplica Supabase Image Transformation para imagens do Storage.
 * Unsplash já aceita parâmetros de qualidade na URL.
 * Outras URLs são retornadas sem alteração.
 */
function buildOptimizedSrc(src: string, width?: number, quality = 80): string {
  if (!src) return src;

  // Supabase Storage: usa a API de transformação nativa
  if (src.includes(SUPABASE_STORAGE_URL)) {
    // Altera a rota de "object/public" para "render/image/public"
    const renderSrc = src.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/');
    const url = new URL(renderSrc);
    // Remove parâmetros de transformação antigos
    url.searchParams.delete('width');
    url.searchParams.delete('quality');
    url.searchParams.delete('format');
    if (width) url.searchParams.set('width', String(width));
    url.searchParams.set('quality', String(quality));
    url.searchParams.set('format', 'webp');
    return url.toString();
  }

  // Unsplash: garante parâmetros de qualidade e formato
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

const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  quality = 80,
  priority = false,
  className = '',
  objectFit = 'cover',
  style,
  ...props
}) => {
  const [loaded, setLoaded] = useState(false);
  const optimizedSrc = buildOptimizedSrc(src, width, quality);

  return (
    <img
      src={optimizedSrc}
      alt={alt}
      width={width}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'low'}
      onLoad={() => setLoaded(true)}
      className={`transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      style={{ objectFit, ...style }}
      {...props}
    />
  );
};

export default OptimizedImage;
