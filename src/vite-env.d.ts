/// &lt;reference types="vite/client" /&gt;

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL: string
    readonly VITE_SUPABASE_ANON_KEY: string
    readonly GEMINI_API_KEY: string
    readonly PROD: boolean
    readonly DEV: boolean
    readonly MODE: string
    readonly SSR: boolean
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}
