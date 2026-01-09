// src/services/socket.ts
import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const connectSocket = (token: string) => {
  if (!socket) {
    socket = io('http://localhost:3333', {
      auth: { token },
      autoConnect: true,
    });

    socket.on('connect', () => {
      console.log('Socket connected!');
    });

    socket.on('connect_error', (err) => {
      console.error('Socket error:', err.message);
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export default connectSocket;