// src/components/ChatRoom.tsx
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { logout } from '../services/api';
import connectSocket, { disconnectSocket } from '../services/socket';
import type { Message, User } from '../types/types';

const ChatRoom = () => {
  const [socket, setSocket] = useState<any>(null);
  const [onlineUsers, setOnlineUsers] = useState<User[]>([]);
  const [selectedChat, setSelectedChat] = useState<{ type: 'group' | 'private'; id?: number }>({ type: 'group' });
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}') as User;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      navigate('/');
      return;
    }

    const s = connectSocket(token);
    setSocket(s);

    // Debug logs add kiye
    console.log('Socket connected, setting up listeners...');

    // Online users receive
    s.on('online:users', (users: User[]) => {
      console.log('📡 Received online users:', users);
      setOnlineUsers(users.filter(u => u.id !== currentUser.id));
    });

    // Group message real-time
    s.on('message:group', (msg: Message) => {
      console.log('🌐 New group message received:', msg);
      setMessages(prev => [...prev, msg]);
    });

    // Private message real-time
    s.on('message:private', (msg: Message) => {
      console.log('💬 New private message:', msg);
      setMessages(prev => [...prev, msg]);
    });

    // Past group messages load
    s.on('messages:group', (msgs: Message[]) => {
      console.log('📜 Loaded group messages:', msgs.length);
      setMessages(msgs);
    });

    // Past private messages load
    s.on('messages:private', (msgs: Message[]) => {
      console.log('📜 Loaded private messages:', msgs.length);
      setMessages(msgs);
    });

    // Initial load
    s.emit('fetch:messages:group');
    console.log('Requested initial group messages');

    return () => {
      console.log('Cleaning up socket...');
      disconnectSocket();
    };
  }, [navigate, currentUser.id]);

  const sendMessage = () => {
    if (!socket || !input.trim()) return;

    const content = input.trim();

    if (selectedChat.type === 'group') {
      console.log('Sending group message:', content);
      socket.emit('message:group', { content });
    } else if (selectedChat.id) {
      console.log(`Sending private message to user ${selectedChat.id}:`, content);
      socket.emit('message:private', { toUserId: selectedChat.id, content });
    }

    setInput('');
  };

  const switchChat = (type: 'group' | 'private', id?: number) => {
    setSelectedChat({ type, id });
    setMessages([]); 

    if (type === 'group') {
      console.log('Switched to Group Chat - fetching history');
      socket?.emit('fetch:messages:group');
    } else if (id) {
      console.log(`Switched to private chat with user ${id} - fetching history`);
      socket?.emit('fetch:messages:private', { withUserId: id });
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const chatTitle = selectedChat.type === 'group'
    ? 'Global Group Chat'
    : `Chat with ${onlineUsers.find(u => u.id === selectedChat.id)?.username || 'Loading...'}`;

  return (
    <div className="h-screen bg-gray-100 flex flex-col">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-600 to-blue-600 text-white p-4 shadow-lg">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold">Chat App</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm">Welcome, <strong>{currentUser.username || 'User'}</strong></span>
            <button onClick={handleLogout} className="bg-white/20 hover:bg-white/30 px-4 py-2 rounded-lg transition">
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className="w-80 bg-white shadow-xl border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-800">
              Online Users ({onlineUsers.length + 1})
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            <div
              onClick={() => switchChat('group')}
              className={`p-4 hover:bg-purple-50 cursor-pointer transition ${selectedChat.type === 'group' ? 'bg-purple-100 border-l-4 border-purple-600' : ''}`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-green-400 to-blue-500 rounded-full flex items-center justify-center text-white font-bold">
                  G
                </div>
                <div>
                  <p className="font-semibold">Global Group</p>
                  <p className="text-sm text-gray-500">Everyone can chat here</p>
                </div>
              </div>
            </div>

            {onlineUsers.map(user => (
              <div
                key={user.id}
                onClick={() => switchChat('private', user.id)}
                className={`p-4 hover:bg-purple-50 cursor-pointer transition ${selectedChat.type === 'private' && selectedChat.id === user.id ? 'bg-purple-100 border-l-4 border-purple-600' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-pink-400 to-red-500 rounded-full flex items-center justify-center text-white font-bold">
                    {user.username[0].toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold">{user.username}</p>
                    <p className="text-xs text-green-600">● Online</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-gray-50">
          <div className="bg-white shadow-sm p-4 border-b border-gray-200">
            <h2 className="text-xl font-bold text-gray-800">{chatTitle}</h2>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              <p className="text-center text-gray-500 mt-10">No messages yet. Start the conversation!</p>
            ) : (
              messages.map(msg => (
                <div
                  key={msg.id}
                  className={`flex ${msg.from === currentUser.id ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-md ${msg.from === currentUser.id ? 'bg-gradient-to-r from-purple-500 to-blue-500 text-white' : 'bg-white border border-gray-200'} rounded-2xl px-5 py-3 shadow-md`}>
                    {msg.from !== currentUser.id && (
                      <p className="text-xs font-semibold opacity-80 mb-1">{msg.username}</p>
                    )}
                    <p className="text-base">{msg.content}</p>
                    <p className={`text-xs mt-1 ${msg.from === currentUser.id ? 'text-white/70' : 'text-gray-500'}`}>
                      {typeof msg.createdAt === 'string'
                        ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Just now'}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="bg-white border-t border-gray-200 p-4">
            <div className="flex gap-3">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                placeholder="Type a message..."
                className="flex-1 px-5 py-3 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-purple-500 transition"
              />
              <button
                onClick={sendMessage}
                className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white px-8 py-3 rounded-full font-semibold transition transform hover:scale-105 disabled:opacity-50"
                disabled={!input.trim()}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatRoom;