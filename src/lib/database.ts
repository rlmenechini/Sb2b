import { supabase } from './supabase';
import { Product, Category, User, CommissionTier, Testimonial } from '../../types';

/**
 * Database service layer for Supabase operations
 */

// ============= CATEGORIES =============
export async function getCategories(): Promise<Category[]> {
    const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('name');

    if (error) throw error;

    return data.map(cat => ({
        id: cat.id,
        name: cat.name,
        iconName: cat.icon_name,
        description: cat.description,
        subCategories: cat.sub_categories
    }));
}

// ============= PRODUCTS =============
export async function getProducts(): Promise<Product[]> {
    const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('name');

    if (error) throw error;

    return data.map(p => ({
        id: p.id,
        sku: p.sku,
        ncm: p.ncm,
        cfop: p.cfop,
        cstCsosn: p.cst_csosn,
        name: p.name,
        description: p.description,
        price: parseFloat(p.price),
        images: p.images,
        categoryId: p.category_id,
        subCategoryId: p.sub_category_id,
        stock: p.stock,
        variations: p.variations,
        sizes: p.sizes,
        sizePrices: p.size_prices?.map((sp: string) => parseFloat(sp)),
        weight: p.weight ? parseFloat(p.weight) : undefined,
        width: p.width ? parseFloat(p.width) : undefined,
        height: p.height ? parseFloat(p.height) : undefined,
        length: p.length ? parseFloat(p.length) : undefined,
        variationDimensions: p.variation_dimensions,
        variationSkus: p.variation_skus,
        variationStock: p.variation_stock
    }));
}

export async function addProduct(product: Product): Promise<void> {
    const { error } = await supabase
        .from('products')
        .insert({
            id: product.id,
            sku: product.sku,
            ncm: product.ncm,
            cfop: product.cfop,
            cst_csosn: product.cstCsosn,
            name: product.name,
            description: product.description,
            price: product.price,
            images: product.images,
            category_id: product.categoryId,
            sub_category_id: product.subCategoryId,
            stock: product.stock,
            variations: product.variations,
            sizes: product.sizes,
            size_prices: product.sizePrices,
            weight: product.weight,
            width: product.width,
            height: product.height,
            length: product.length,
            variation_dimensions: product.variationDimensions,
            variation_skus: product.variationSkus,
            variation_stock: product.variationStock ?? {}
        });

    if (error) throw error;
}

// ============= USERS =============
export async function getUsers(): Promise<User[]> {
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('name');

    if (error) throw error;

    return data.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        password: u.password,
        mustResetPassword: u.must_reset_password,
        role: u.role,
        managerId: u.manager_id,
        affiliateCode: u.affiliate_code,
        joinedAt: u.joined_at,
        cpf: u.cpf,
        rg: u.rg,
        gender: u.gender,
        birthDate: u.birth_date,
        phone: u.phone,
        address: u.address,
        teamGoal: u.team_goal ? parseFloat(u.team_goal) : undefined,
        bankAccount: u.bank_account
    }));
}

export async function getUserByEmail(email: string): Promise<User | null> {
    const cleanEmail = (email || '').trim().toLowerCase();
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle();

    if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
    }

    return {
        id: data.id,
        name: data.name,
        email: data.email,
        password: data.password,
        mustResetPassword: data.must_reset_password,
        role: data.role,
        managerId: data.manager_id,
        affiliateCode: data.affiliate_code,
        joinedAt: data.joined_at,
        cpf: data.cpf,
        rg: data.rg,
        gender: data.gender,
        birthDate: data.birth_date,
        phone: data.phone,
        address: data.address,
        teamGoal: data.team_goal ? parseFloat(data.team_goal) : undefined,
        bankAccount: data.bank_account
    };
}

// ============= COMMISSION TIERS =============
export async function getCommissionTiers(): Promise<CommissionTier[]> {
    const { data, error } = await supabase
        .from('commission_tiers')
        .select('*')
        .order('min_sales');

    if (error) throw error;

    return data.map(t => ({
        id: t.id,
        name: t.name,
        minSales: parseFloat(t.min_sales),
        managerBonusPercentage: parseFloat(t.manager_bonus_percentage)
    }));
}

// ============= TESTIMONIALS =============
export async function getTestimonials(): Promise<Testimonial[]> {
    const { data, error } = await supabase
        .from('testimonials')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) throw error;

    return data.map(t => ({
        id: t.id,
        name: t.name,
        role: t.role,
        content: t.content,
        rating: t.rating,
        avatar: t.avatar
    }));
}

// ============= SITE CUSTOMIZATION =============
export async function getSiteCustomization() {
    const { data, error } = await supabase
        .from('site_customization')
        .select('*')
        .limit(1)
        .single();

    if (error) throw error;

    return {
        logo: data.logo,
        banners: data.banners,
        primaryColor: data.primary_color,
        secondaryColor: data.secondary_color
    };
}

