/** Runtime endpoints. Empty values mean "same origin" (dev proxy or single-service deployment). */
export const API_URL = import.meta.env.VITE_API_URL || '/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;
