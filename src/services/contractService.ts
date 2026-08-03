import { supabase, supabaseDirect } from '../lib/supabase';

export interface Contract {
  id: string;
  version: string;
  content: string;
  content_hash: string;
  is_active: boolean;
  target_role?: string | null;
  created_at: string;
}

export interface ContractStatus {
  hasAccepted: boolean;
  contract: Contract;
  userId: string;
  acceptance?: any;
  error?: string;
}

export const contractService = {
  /**
   * Checks if a user has accepted the latest active contract
   */
  async getStatus(userId?: string, token?: string): Promise<ContractStatus> {
    const { data, error } = await supabase.rpc('check_contract_status', {
      p_user_id: userId
    });

    if (error) {
      console.error('[ContractService] Error checking status:', error);
      throw error;
    }
    return data;
  },

  /**
   * Records acceptance of a contract version
   */
  async acceptContract(userId: string, contractId: string, version: string, hash: string): Promise<{ success: boolean }> {
    // Get client info for recording
    const userAgent = navigator.userAgent;
    let ipAddress = 'unknown';

    try {
      // Fetch real public IP
      const ipRes = await fetch('https://api64.ipify.org?format=json');
      const ipData = await ipRes.json();
      ipAddress = ipData.ip;
    } catch (e) {
      console.warn('[ContractService] Could not fetch public IP, falling back to local detection');
    }
    
    const { data, error } = await supabase.rpc('accept_contract_v2', {
      p_user_id: userId,
      p_contract_id: contractId,
      p_version: version,
      p_ip_address: ipAddress,
      p_user_agent: userAgent,
      p_content_hash: hash 
    });

    if (error) {
      console.error('[ContractService] Error accepting contract:', error);
      throw error;
    }
    
    if (data && !data.success) throw new Error(data.error || 'Falha ao gravar aceite');
    return { success: true };
  },

  /**
   * Generates a temporary token for contract signing (Admin only)
   * Note: This still uses the function if needed, but we can migrate to RPC later if required.
   */
  async generateToken(userId: string, days: number = 7): Promise<{ token: string; expiresAt: string }> {
    const { data, error } = await supabaseDirect.functions.invoke('contract-service', {
      body: { action: 'generate-token', userId, days }
    });

    if (error) throw error;
    return data;
  }
};
