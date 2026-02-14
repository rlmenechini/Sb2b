
import { supabase } from '../lib/supabase';
import { UserCard } from '../../types';

/**
 * Service to handle direct payments (Pix and Cards)
 */

interface PixData {
    payload: string;
    qrCodeUrl: string;
}

/**
 * Generates a Pix "Copia e Cola" payload and QR Code URL.
 * Note: This is a client-side implementation for demonstration.
 * For production, consider using a dedicated Pix API.
 */
export function generatePixData(pixKey: string, amount: number, description: string = 'ONBIO'): PixData {
    // Simplistic Pix Static QR Implementation (BRCode)
    const format = (id: string, value: string) => id + value.length.toString().padStart(2, '0') + value;

    const payload = [
        format('00', '01'), // Payload Format Indicator
        format('26', format('00', 'br.gov.bcb.pix') + format('01', pixKey)), // Merchant Account Information
        format('52', '0000'), // Merchant Category Code
        format('53', '986'), // Transaction Currency (BRL)
        format('54', amount.toFixed(2)), // Transaction Amount
        format('58', 'BR'), // Country Code
        format('59', 'ONBIO'), // Merchant Name
        format('60', 'BRAZIL'), // Merchant City
        format('62', format('05', description.substring(0, 25).replace(/\s/g, ''))), // Additional Data Field
    ].join('');

    // CRC16 Calculation (Simple version)
    const crcPayload = payload + '6304';
    let crc = 0xFFFF;
    for (let i = 0; i < crcPayload.length; i++) {
        crc ^= crcPayload.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            if ((crc & 0x8000) !== 0) crc = (crc << 1) ^ 0x1021;
            else crc <<= 1;
        }
    }
    const finalPayload = crcPayload + (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');

    return {
        payload: finalPayload,
        qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(finalPayload)}`
    };
}

/**
 * Fetch saved cards for the current user
 */
export async function getSavedCards(userId: string): Promise<UserCard[]> {
    const { data, error } = await supabase
        .from('user_cards')
        .select('*')
        .eq('user_id', userId);

    if (error) {
        console.error('Error fetching cards:', error);
        return [];
    }

    return data.map(c => ({
        id: c.id,
        userId: c.user_id,
        lastFour: c.last_four,
        brand: c.brand,
        expiry: c.expiry || '',
        holderName: c.holder_name,
        cardNumber: c.card_number,
        createdAt: c.created_at
    }));
}

/**
 * Save a new card for the user
 */
export async function saveCard(card: Omit<UserCard, 'id' | 'createdAt'>): Promise<UserCard | null> {
    const { data, error } = await supabase
        .from('user_cards')
        .insert([{
            user_id: card.userId,
            last_four: card.lastFour,
            brand: card.brand,
            holder_name: card.holderName,
            card_number: card.cardNumber
        }])
        .select()
        .single();

    if (error) {
        console.error('Error saving card:', error);
        return null;
    }

    return {
        id: data.id,
        userId: data.user_id,
        lastFour: data.last_four,
        brand: data.brand,
        expiry: data.expiry || '',
        holderName: data.holder_name,
        cardNumber: data.card_number,
        createdAt: data.created_at
    };
}
