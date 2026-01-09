// src/types/types.ts
export interface User {
  id: number;
  username: string;
  email: string;
}
export interface Message {
  id: number;
  from: number;
  username: string;        
  content: string;
  createdAt: string;       
}