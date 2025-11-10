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
  console.log('socket connected:', socket.id);
  let roomId = 'lobby';
  let user = null;

    const send = (type, payload) => socket.emit('message', { type, payload });
    // broadcast to everyone in room (including sender)
    const broadcastRoomAll = (type, payload) => io.to(roomId).emit('message', { type, payload });
    // broadcast to others in room (exclude sender)
    const broadcastRoomOthers = (type, payload) => socket.to(roomId).emit('message', { type, payload });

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
    console.log(`user joined room=${roomId} id=${user.id} name=${user.name}`);
    io.to(roomId).emit('message', { type: 'user:join', payload: user });
  });

  socket.on('message', ({ type, payload }) => {
    if (!user) return;
    console.log(`msg from ${user.id} type=${type}`);
    switch (type) {
      case 'cursor':
  // cursors are transient — only broadcast to other clients
  broadcastRoomOthers('cursor', { userId: user.id, x: payload.x, y: payload.y, color: user.color });
        break;

      case 'stroke:start':
  // fan out start to other clients (sender will render predicted stroke locally)
  broadcastRoomOthers('stroke:start', { id: payload.id, userId: user.id, tool: payload.tool, color: payload.color, width: payload.width, point: payload.point });
        break;

      case 'stroke:points':
  // fan out in-progress points in batches to other clients
  broadcastRoomOthers('stroke:points', { id: payload.id, userId: user.id, points: payload.points });
        break;

      case 'stroke:end':
        // Create authoritative stroke operation and broadcast
        const stroke = { id: payload.id, userId: user.id, tool: 'brush', color: '#222', width: 4, points: [] , ...payload, tombstone: false };
        const op = rooms.commitStroke(roomId, stroke);
        // notify commit
        console.log(`commit stroke ${stroke.id} room=${roomId} by=${user.id}`);
  // notify commit to all (authoritative)
  broadcastRoomAll('stroke:commit', { stroke });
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
      console.log(`user left room=${roomId} id=${existed.id}`);
      io.to(roomId).emit('message', { type: 'user:leave', payload: { id: existed.id } });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server listening on http://localhost:' + PORT);
});

// Simple HTTP API to fetch room history (strokes)
app.get('/api/rooms/:roomId/history', (req, res) => {
  const rid = req.params.roomId || 'lobby';
  try {
    const strokes = rooms.history(rid);
    res.json({ roomId: rid, strokes });
  } catch (err) {
    res.status(500).json({ error: 'failed to read room history' });
  }
});
