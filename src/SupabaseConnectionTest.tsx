import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import { getProducts, getCategories, getUsers } from './lib/database';

/**
 * Simple test component to verify Supabase connection
 */
const SupabaseConnectionTest: React.FC = () => {
    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
    const [data, setData] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        async function testConnection() {
            try {
                setStatus('loading');

                // Test database connection by fetching data
                const [products, categories, users] = await Promise.all([
                    getProducts(),
                    getCategories(),
                    getUsers()
                ]);

                setData({
                    products: products.length,
                    categories: categories.length,
                    users: users.length,
                    sampleProduct: products[0]?.name || 'N/A',
                    sampleCategory: categories[0]?.name || 'N/A'
                });

                setStatus('success');
            } catch (err: any) {
                console.error('Supabase connection error:', err);
                setError(err.message);
                setStatus('error');
            }
        }

        testConnection();
    }, []);

    return (
        <div style={{
            padding: '20px',
            margin: '20px',
            border: '2px solid #ccc',
            borderRadius: '8px',
            backgroundColor: status === 'success' ? '#d4edda' : status === 'error' ? '#f8d7da' : '#fff3cd'
        }}>
            <h2>🔌 Teste de Conexão Supabase</h2>

            {status === 'loading' && <p>⏳ Conectando ao banco de dados...</p>}

            {status === 'success' && (
                <div>
                    <p style={{ color: 'green', fontWeight: 'bold' }}>✅ Conexão estabelecida com sucesso!</p>
                    <ul>
                        <li><strong>Produtos:</strong> {data.products} encontrados</li>
                        <li><strong>Categorias:</strong> {data.categories} encontradas</li>
                        <li><strong>Usuários:</strong> {data.users} encontrados</li>
                        <li><strong>Exemplo de Produto:</strong> {data.sampleProduct}</li>
                        <li><strong>Exemplo de Categoria:</strong> {data.sampleCategory}</li>
                    </ul>
                </div>
            )}

            {status === 'error' && (
                <div>
                    <p style={{ color: 'red', fontWeight: 'bold' }}>❌ Erro na conexão</p>
                    <p><code>{error}</code></p>
                </div>
            )}
        </div>
    );
};

export default SupabaseConnectionTest;
