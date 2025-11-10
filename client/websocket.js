// websocket.js
export class WSClient {
  constructor({ roomId, onMessage, onLatency }) {
    this.socket = io({ path: '/socket.io' });
    this.roomId = roomId || 'lobby';
    this.onMessage = onMessage;
    this.pingAt = 0;
    this.onLatency = onLatency || (()=>{});

    this.socket.on('connect', () => {
      this.socket.emit('room:join', { roomId: this.roomId });
      this.heartbeat();
    });

    this.socket.on('message', (msg) => this.onMessage(msg));

    this.socket.on('pong', () => {
      const latency = Date.now() - this.pingAt;
      this.onLatency(latency);
      setTimeout(() => this.heartbeat(), 1000);
    });
  }

  heartbeat() {
    this.pingAt = Date.now();
    this.socket.emit('ping');
  }

  send(type, payload) {
    this.socket.emit('message', { type, payload });
  }
}
