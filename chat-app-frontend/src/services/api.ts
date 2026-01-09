// src/services/api.ts
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3333',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const register = async (data: { username: string; email: string; password: string }) => {
  const res = await api.post('/register', data);

  if (res.data.token?.value) {
    localStorage.setItem('access_token', res.data.token.value);
    localStorage.setItem('user', JSON.stringify(res.data.user));
  }

  return res.data;
};

export const login = async (data: { email: string; password: string }) => {
  const res = await api.post('/login', data);

  if (res.data.token?.value) {
    localStorage.setItem('access_token', res.data.token.value);
    localStorage.setItem('user', JSON.stringify(res.data.user));
  }

  return res.data;
};

export const logout = async () => {
  try {
    await api.post('/logout');
  } catch (error) {
    console.warn('Logout API failed, clearing local data anyway');
  } finally {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
  }
};

export default api;