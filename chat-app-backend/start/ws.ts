// start/ws.ts
import app from '@adonisjs/core/services/app'
import server from '@adonisjs/core/services/server'
import { Server as IOServer, Socket } from 'socket.io'
import { Secret } from '@adonisjs/core/helpers'
import User from '#models/user'
import Message from '#models/message'

app.ready(() => {
  const onlineUsers = new Map<number, string>()

  const io = new IOServer(server.getNodeServer()!, {
    cors: {
      origin: ['http://localhost:5173'], 
      methods: ['GET', 'POST'],
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000, 
    },
  })

  console.log('🚀 Socket.IO server attached and running!')

  // === AUTHENTICATION MIDDLEWARE ===
  io.use(async (socket: Socket, next) => {
    const rawToken = socket.handshake.auth.token as string | undefined

    if (!rawToken || typeof rawToken !== 'string') {
      console.warn('Socket auth failed: No valid token provided')
      return next(new Error('Authentication required'))
    }

    try {
      const secret = new Secret<string>(rawToken)
      const accessToken = await User.accessTokens.verify(secret)

      if (!accessToken || accessToken.isExpired()) {
        console.warn('Socket auth failed: Token invalid or expired')
        return next(new Error('Invalid or expired token'))
      }

      const user = await User.find(accessToken.tokenableId)
      if (!user) {
        return next(new Error('User not found'))
      }

      socket.data.user = user
      next()
    } catch (error) {
      console.error('Socket authentication error:', error)
      return next(new Error('Authentication failed'))
    }
  })

  // === CONNECTION HANDLER ===
  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as User
    console.log(`✅ ${user.username} connected (ID: ${user.id}, Socket: ${socket.id})`)

    onlineUsers.set(user.id, socket.id)
    socket.join('global')

    const broadcastOnlineUsers = async () => {
      try {
        const userIds = Array.from(onlineUsers.keys())
        if (userIds.length === 0) return

        const users = await User.query()
          .whereIn('id', userIds)
          .select('id', 'username')
          .orderBy('username', 'asc')

        io.emit('online:users', users)
      } catch (error) {
        console.error('Error broadcasting online users:', error)
      }
    }

    broadcastOnlineUsers()

    // === GROUP MESSAGE ===
    socket.on('message:group', async ({ content }) => {
      const trimmedContent = content?.trim()
      if (!trimmedContent) return

      try {
        const msg = await Message.create({
          senderId: user.id,
          content: trimmedContent,
          isGroup: true,
          receiverId: null,
        })

        await msg.load('sender', (q) => q.select('id', 'username'))

        const payload = {
          id: msg.id,
          from: user.id,
          username: msg.sender.username,
          content: msg.content,
          createdAt: msg.createdAt?.toISO() || new Date().toISOString(),
        }

        io.to('global').emit('message:group', payload)
        console.log(`🌐 Group: ${user.username} → "${trimmedContent.substring(0, 50)}..."`)
      } catch (error) {
        console.error('Group message save error:', error)
        socket.emit('message:error', { error: 'Failed to send message' })
      }
    })

    // === PRIVATE MESSAGE ===
    socket.on('message:private', async ({ toUserId, content }) => {
      const trimmedContent = content?.trim()
      if (!trimmedContent || !toUserId) return

      const receiverSocketId = onlineUsers.get(toUserId)
      if (!receiverSocketId) {
        socket.emit('message:error', { error: 'User is offline' })
        return
      }

      try {
        const msg = await Message.create({
          senderId: user.id,
          receiverId: toUserId,
          content: trimmedContent,
          isGroup: false,
        })

        await msg.load('sender', (q) => q.select('id', 'username'))

        const payload = {
          id: msg.id,
          from: user.id,
          username: msg.sender.username,
          content: msg.content,
          createdAt: msg.createdAt?.toISO() || new Date().toISOString(),
        }

        // Send to receiver
        io.to(receiverSocketId).emit('message:private', payload)
        // Send confirmation to sender
        socket.emit('message:private:sent', { ...payload, to: toUserId })

        console.log(`💬 Private: ${user.username} → User ${toUserId}`)
      } catch (error) {
        console.error('Private message error:', error)
        socket.emit('message:error', { error: 'Failed to send message' })
      }
    })

    // === FETCH GROUP HISTORY ===
    socket.on('fetch:messages:group', async () => {
      try {
        const messages = await Message.query()
          .where('isGroup', true)
          .preload('sender', (q) => q.select('id', 'username'))
          .orderBy('createdAt', 'asc')
          .limit(100)

        socket.emit('messages:group', messages.map(m => ({
          id: m.id,
          from: m.senderId,
          username: m.sender.username,
          content: m.content,
          createdAt: m.createdAt?.toISO() || '',
        })))
      } catch (error) {
        console.error('Fetch group history error:', error)
      }
    })

    // === FETCH PRIVATE HISTORY ===
    socket.on('fetch:messages:private', async ({ withUserId }) => {
      if (!withUserId) return

      try {
        const messages = await Message.query()
          .where((q) => q.where('senderId', user.id).where('receiverId', withUserId))
          .orWhere((q) => q.where('senderId', withUserId).where('receiverId', user.id))
          .preload('sender', (q) => q.select('id', 'username'))
          .orderBy('createdAt', 'asc')
          .limit(100)

        socket.emit('messages:private', messages.map(m => ({
          id: m.id,
          from: m.senderId,
          username: m.sender.username,
          content: m.content,
          createdAt: m.createdAt?.toISO() || '',
        })))
      } catch (error) {
        console.error('Fetch private history error:', error)
      }
    })

    // === DISCONNECT ===
    socket.on('disconnect', async (reason) => {
      onlineUsers.delete(user.id)
      await broadcastOnlineUsers()
      console.log(`❌ ${user.username} disconnected (Reason: ${reason})`)
    })
  })
})