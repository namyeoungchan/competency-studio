import { api } from '../../shared/http';

export type Me = { email: string };

export const me = () => api<Me>('GET', '/api/auth/me');
export const login = (email: string, password: string) => api<Me>('POST', '/api/auth/login', { email, password });
export const logout = () => api<undefined>('POST', '/api/auth/logout');
