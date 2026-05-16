const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

let io;

const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // JWT Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id} (user: ${socket.userId})`);

    // Join election room for live results
    socket.on('join_election', (electionId) => {
      socket.join(`election_${electionId}`);
      logger.info(`User ${socket.userId} joined election room: ${electionId}`);
      socket.emit('joined', { election_id: electionId, message: 'Connected to live results' });
    });

    // Leave election room
    socket.on('leave_election', (electionId) => {
      socket.leave(`election_${electionId}`);
    });

    // Join admin monitoring room
    socket.on('join_admin', () => {
      socket.join('admin_room');
    });

    // Ping/pong heartbeat
    socket.on('ping', () => socket.emit('pong', { timestamp: Date.now() }));

    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (reason: ${reason})`);
    });

    socket.on('error', (err) => {
      logger.error(`Socket error for ${socket.id}: ${err.message}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
};

// Broadcast election update to all connected clients
const broadcastVoteUpdate = (electionId, data) => {
  if (io) io.to(`election_${electionId}`).emit('vote_update', data);
};

// Broadcast system announcement
const broadcastAnnouncement = (message) => {
  if (io) io.emit('announcement', { message, timestamp: new Date().toISOString() });
};

module.exports = { initializeSocket, getIO, broadcastVoteUpdate, broadcastAnnouncement };
