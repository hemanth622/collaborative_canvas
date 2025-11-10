// server.js
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { Rooms } from './rooms.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(helmet());
app.use(compression());
app.use(cors());
app.use(morgan('dev'));

// Serve client
app.use(express.static(path.join(__dirname, '..', 'client')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*'},
});

const rooms = new Rooms();

io.on('connection', (socket) => {
  let roomId = 'lobby';
  let user = null;

  const send = (type, payload) => socket.emit('message', { type, payload });
  const broadcastRoom = (type, payload) => io.to(roomId).emit('message', { type, payload });

  socket.on('room:join', ({ roomId: rid }) => {
    if (!rid) rid = 'lobby';
    roomId = rid;
    socket.join(roomId);
    user = rooms.addUser(roomId, socket);

    // hello with current users & strokes
    const room = rooms.ensure(roomId);
    send('hello', {
      me: user,
      users: Array.from(room.users.values()),
      strokes: rooms.history(roomId),
    });
    io.to(roomId).emit('message', { type: 'user:join', payload: user });
  });

  socket.on('message', ({ type, payload }) => {
    if (!user) return;
    switch (type) {
      case 'cursor':
        broadcastRoom('cursor', { userId: user.id, x: payload.x, y: payload.y, color: user.color });
        break;

      case 'stroke:start':
        // just fan out start
        broadcastRoom('stroke:start', { id: payload.id, userId: user.id, tool: payload.tool, color: payload.color, width: payload.width, point: payload.point });
        break;

      case 'stroke:points':
        // fan out in-progress points in batches
        broadcastRoom('stroke:points', { id: payload.id, userId: user.id, points: payload.points });
        break;

      case 'stroke:end':
        // Create authoritative stroke operation and broadcast
        const stroke = { id: payload.id, userId: user.id, tool: 'brush', color: '#222', width: 4, points: [] , ...payload, tombstone: false };
        const op = rooms.commitStroke(roomId, stroke);
        // notify commit
        broadcastRoom('stroke:commit', { stroke });
        break;

      case 'history:undo':
        rooms.undo(roomId);
        broadcastRoom('history:sync', { strokes: rooms.history(roomId) });
        break;

      case 'history:redo':
        rooms.redo(roomId);
        broadcastRoom('history:sync', { strokes: rooms.history(roomId) });
        break;

      case 'history:clear':
        rooms.clear(roomId);
        broadcastRoom('history:sync', { strokes: rooms.history(roomId) });
        break;
    }
  });

  socket.on('ping', ()=> socket.emit('pong'));

  socket.on('disconnect', () => {
    const existed = user;
    if (existed) {
      rooms.removeUser(roomId, socket.id);
      io.to(roomId).emit('message', { type: 'user:leave', payload: { id: existed.id } });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server listening on http://localhost:' + PORT);
});
