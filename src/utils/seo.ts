/**
 * Utilitário de SEO Dinâmico para Onbio
 * Atualiza metatags, OpenGraph, Twitter Cards e Schema.org JSON-LD em tempo de execução
 */

export interface SEOConfig {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'product';
  noIndex?: boolean;
  product?: {
    name: string;
    description?: string;
    image?: string;
    price: number;
    sku?: string;
    inStock?: boolean;
    category?: string;
  };
}

const DEFAULT_TITLE = 'Onbio | Limpeza Ecológica Concentrada e Refis do Chão ao Teto';
const DEFAULT_DESC = 'Limpeza ecológica do chão ao teto. Linha concentrada onde 1 frasco rende até 20L. Menos plástico, máxima economia e sustentabilidade. Conheça a Onbio.';
const DEFAULT_IMAGE = 'https://onbio.eco.br/banner-og-onbio.jpg';
const BASE_URL = 'https://onbio.eco.br';

function setMetaTag(attributeName: 'name' | 'property', attributeValue: string, content: string) {
  let element = document.querySelector(`meta[${attributeName}="${attributeValue}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attributeName, attributeValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function updatePageSEO(config: SEOConfig) {
  if (typeof document === 'undefined') return;

  const title = config.title ? `${config.title}` : DEFAULT_TITLE;
  const description = config.description || DEFAULT_DESC;
  const image = config.image 
    ? (config.image.startsWith('http') ? config.image : `${BASE_URL}${config.image.startsWith('/') ? '' : '/'}${config.image}`) 
    : DEFAULT_IMAGE;
  const pageUrl = config.url ? (config.url.startsWith('http') ? config.url : `${BASE_URL}${config.url}`) : window.location.href;
  const type = config.type || 'website';
  const robots = config.noIndex ? 'noindex, nofollow' : 'index, follow';

  // 1. Título do Documento
  document.title = title;

  // 2. Metatags Padrão
  setMetaTag('name', 'title', title);
  setMetaTag('name', 'description', description);
  setMetaTag('name', 'robots', robots);
  setCanonical(pageUrl);

  // 3. Open Graph (Facebook, WhatsApp, LinkedIn)
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:image', image);
  setMetaTag('property', 'og:url', pageUrl);
  setMetaTag('property', 'og:type', type);
  setMetaTag('property', 'og:site_name', 'Onbio');
  setMetaTag('property', 'og:locale', 'pt_BR');

  // 4. Twitter / X Card
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', image);

  // 5. Schema.org JSON-LD Dinâmico (Rich Snippets)
  const existingSchemaScript = document.getElementById('dynamic-seo-schema');
  if (existingSchemaScript) {
    existingSchemaScript.remove();
  }

  if (config.product) {
    const productSchema = {
      "@context": "https://schema.org/",
      "@type": "Product",
      "name": config.product.name,
      "image": image,
      "description": config.product.description || description,
      "sku": config.product.sku || config.product.name.toLowerCase().replace(/\s+/g, '-'),
      "brand": {
        "@type": "Brand",
        "name": "Onbio"
      },
      "category": config.product.category || "Produtos de Limpeza Ecológica",
      "offers": {
        "@type": "Offer",
        "url": pageUrl,
        "priceCurrency": "BRL",
        "price": config.product.price.toFixed(2),
        "availability": config.product.inStock !== false ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        "itemCondition": "https://schema.org/NewCondition"
      }
    };

    const script = document.createElement('script');
    script.id = 'dynamic-seo-schema';
    script.type = 'application/ld+json';
    script.text = JSON.stringify(productSchema);
    document.head.appendChild(script);
  }
}
