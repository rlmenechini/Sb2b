import bcrypt from 'bcryptjs';

/**
 * Hashes a plain text password using bcrypt.
 * @param password The plain text password to hash.
 * @returns The hashed password.
 */
export const hashPassword = (password: string): string => {
    const salt = bcrypt.genSaltSync(10);
    return bcrypt.hashSync(password, salt);
};

/**
 * Verifies a plain text password against a hashed password.
 * Supports legacy plain text passwords by falling back to direct comparison.
 * @param password The plain text password to check.
 * @param hash The hashed password from the database.
 * @returns True if the password matches.
 */
export const verifyPassword = (password: string, hash: string): boolean => {
    try {
        // Attempt to verify using bcrypt
        if (hash.startsWith('$2a$') || hash.startsWith('$2b$')) {
            const result = bcrypt.compareSync(password, hash);
            if (!result) {
                console.log('[Auth] Bcrypt verification failed');
            }
            return result;
        }
    } catch (err) {
        console.error('[Auth] Error verifying password with bcrypt:', err);
    }

    // Fallback for legacy plain text passwords
    const isPlainMatch = password === hash;
    if (!isPlainMatch) {
        console.log('[Auth] Plain text verification failed');
    }
    return isPlainMatch;
};
