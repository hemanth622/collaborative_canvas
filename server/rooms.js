// rooms.js
import { v4 as uuidv4 } from 'uuid';

export class Rooms {
  constructor() {
    this.rooms = new Map(); // roomId -> { users: Map, log: [], undone: [] }
  }

  ensure(roomId) {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, { users: new Map(), log: [], undone: [] });
    }
    return this.rooms.get(roomId);
  }

  addUser(roomId, socket) {
    const room = this.ensure(roomId);
    const user = {
      id: socket.id,
      name: `User-${socket.id.slice(0,4)}`,
      color: this.colorFor(socket.id)
    };
    room.users.set(socket.id, user);
    return user;
  }

  removeUser(roomId, socketId) {
    const room = this.ensure(roomId);
    room.users.delete(socketId);
  }

  colorFor(id) {
    const hues = [10,40,90,140,190,240,290,330];
    const h = hues[id.split('').reduce((a,c)=>a+c.charCodeAt(0), 0) % hues.length];
    return `hsl(${h} 80% 45%)`;
  }

  // Operation log management (global undo/redo via tombstones)
  commitStroke(roomId, stroke) {
    const room = this.ensure(roomId);
    const op = {
      opId: uuidv4(),
      type: 'stroke',
      timestamp: Date.now(),
      stroke
    };
    room.log.push(op);
    room.undone = []; // new action clears redo stack
    return op;
  }

  undo(roomId) {
    const room = this.ensure(roomId);
    for (let i = room.log.length - 1; i >= 0; i--) {
      const op = room.log[i];
      if (op.type === 'stroke' && !op.stroke.tombstone) {
        op.stroke.tombstone = true;
        room.undone.push(op);
        break;
      }
    }
  }

  redo(roomId) {
    const room = this.ensure(roomId);
    const op = room.undone.pop();
    if (op) {
      op.stroke.tombstone = false;
    }
  }

  clear(roomId) {
    const room = this.ensure(roomId);
    for (const op of room.log) if (op.type === 'stroke') op.stroke.tombstone = true;
    room.undone = [];
  }

  history(roomId) {
    const room = this.ensure(roomId);
    const strokes = room.log.filter(op => op.type === 'stroke').map(op => op.stroke);
    return strokes;
  }
}
