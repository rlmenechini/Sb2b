import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import { compression } from 'vite-plugin-compression2';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');

  // Try to load SSL certificates if they exist
  let httpsConfig = undefined;
  try {
    if (fs.existsSync('./.cert/key.pem') && fs.existsSync('./.cert/cert.pem')) {
      httpsConfig = {
        key: fs.readFileSync('./.cert/key.pem'),
        cert: fs.readFileSync('./.cert/cert.pem'),
      };
    }
  } catch (e) {
    // Certificates not found, will use HTTP
  }

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      https: httpsConfig,
      allowedHosts: [
        'localhost',
        '.ngrok-free.dev',
        '.ngrok-free.app',
        '.ngrok.io',
      ],
    },
    plugins: [
      react(),
      // Gzip: compatibilidade máxima com todos os servidores
      compression({ algorithm: 'gzip', exclude: [/\.(br|gz)$/] }),
      // Brotli: melhor compressão, suportado por 96% dos navegadores modernos
      compression({ algorithm: 'brotliCompress', exclude: [/\.(br|gz)$/] }),
    ],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    },
    build: {
      // Reduz o tamanho do bundle final
      minify: 'esbuild',
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-icons': ['lucide-react'],
            'vendor-charts': ['recharts'],
          }
        }
      }
    }
  };
});
