/** Mintzy API gateway origin. Override with VITE_API_URL at build time (e.g. a local gateway). */
export const API_BASE = import.meta.env.VITE_API_URL || 'https://gateway.mintzy.in';
