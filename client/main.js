// main.js
import { WSClient } from './websocket.js';
import { CanvasStage, PointerInput } from './canvas.js';
import { rdp, uid, parseRoomFromURL } from './util.js';

const base = document.getElementById('base');
const overlay = document.getElementById('overlay');
const stage = new CanvasStage(base, overlay);

const toolEl = document.getElementById('tool');
const colorEl = document.getElementById('color');
const widthEl = document.getElementById('width');
const undoBtn = document.getElementById('undo');
const redoBtn = document.getElementById('redo');
const clearBtn = document.getElementById('clear');
const userList = document.getElementById('userList');
const latencyEl = document.getElementById('latency');
const fpsEl = document.getElementById('fps');

const roomId = parseRoomFromURL();

const state = {
  me: null,
  users: new Map(), // id -> {name,color}
  cursors: new Map(), // id -> {x,y,color}
  strokes: [], // committed log from server
  transients: new Map(), // id -> in-progress stroke
  lastFrame: performance.now(),
  frames: 0,
};

function renderUsers() {
  userList.innerHTML = '';
  for (const u of state.users.values()) {
    const li = document.createElement('li');
    li.className = 'user-pill';
    const dot = document.createElement('span');
    dot.className = 'user-dot';
    dot.style.background = u.color;
    li.appendChild(dot);
    li.appendChild(document.createTextNode(u.name));
    userList.appendChild(li);
  }
}

function setLatency(ms) {
  latencyEl.textContent = `⏱️ ${ms} ms`;
}

function animate() {
  const now = performance.now();
  state.frames++;
  if (now - state.lastFrame >= 1000) {
    fpsEl.textContent = `🎞️ ${state.frames} fps`;
    state.frames = 0;
    state.lastFrame = now;
  }
  stage.drawCommitted(state.strokes);
  stage.drawOverlay(state.transients, state.cursors);
  requestAnimationFrame(animate);
}

const ws = new WSClient({
  roomId,
  onMessage: (msg) => {
    const { type, payload } = msg;
    switch (type) {
      case 'hello':
        state.me = payload.me;
        state.users = new Map(payload.users.map(u => [u.id, u]));
        state.strokes = payload.strokes;
        renderUsers();
        break;
      case 'user:join':
      case 'user:update':
        state.users.set(payload.id, payload);
        renderUsers();
        break;
      case 'user:leave':
        state.users.delete(payload.id);
        state.cursors.delete(payload.id);
        renderUsers();
        break;
      case 'cursor':
        state.cursors.set(payload.userId, { x: payload.x, y: payload.y, color: payload.color });
        break;
      case 'stroke:start':
        state.transients.set(payload.userId, {
          id: payload.id, userId: payload.userId, tool: payload.tool, color: payload.color, width: payload.width, points: [payload.point]
        });
        break;
      case 'stroke:points':
        {
          const st = state.transients.get(payload.userId);
          if (st) {
            st.points.push(...payload.points);
          }
        }
        break;
      case 'stroke:end':
        state.transients.delete(payload.userId);
        // Server will broadcast finalized stroke via 'stroke:commit'
        break;
      case 'stroke:commit':
        // authoritative commit from server log
        state.strokes.push(payload.stroke);
        break;
      case 'history:sync':
        state.strokes = payload.strokes;
        break;
      case 'history:undo':
      case 'history:redo':
      case 'history:clear':
        // server already updated strokes and rebroadcasted history:sync
        state.strokes = payload.strokes;
        break;
    }
  },
  onLatency: setLatency
});

// Input handling & client-side prediction:
let current = null;

function sendCursor(pt) {
  ws.send('cursor', { x: pt.x, y: pt.y });
}

const input = new PointerInput(base, {
  onStart: (pt) => {
    const strokeId = uid();
    current = {
      id: strokeId,
      userId: state.me.id,
      tool: toolEl.value,
      color: toolEl.value === 'eraser' ? '#000000' : colorEl.value,
      width: parseInt(widthEl.value, 10),
      points: [pt]
    };
    // prediction
    state.transients.set(state.me.id, JSON.parse(JSON.stringify(current)));
    ws.send('stroke:start', { id: strokeId, tool: current.tool, color: current.color, width: current.width, point: pt });
  },
  onMove: (pt) => {
    if (!current) return;
    current.points.push(pt);
    // update prediction view
    const pred = state.transients.get(state.me.id);
    if (pred) pred.points.push(pt);
    sendCursor(pt);
    ws.send('stroke:points', { id: current.id, points: [pt] });
  },
  onEnd: (pt) => {
    if (!current) return;
    current.points.push(pt);
    const simplified = rdp(current.points, 1.2);
    ws.send('stroke:end', { id: current.id, points: simplified });
    state.transients.delete(state.me.id);
    current = null;
  },
  clientPrediction: true
});

// Buttons
undoBtn.addEventListener('click', ()=> ws.send('history:undo', {}));
redoBtn.addEventListener('click', ()=> ws.send('history:redo', {}));
clearBtn.addEventListener('click', ()=> ws.send('history:clear', {}));

// Keyboard shortcuts
window.addEventListener('keydown', (e)=>{
  const z = e.key.toLowerCase() === 'z';
  const y = e.key.toLowerCase() === 'y';
  if (e.ctrlKey && z && !e.shiftKey) { e.preventDefault(); ws.send('history:undo', {}); }
  if (e.ctrlKey && (y || (z && e.shiftKey))) { e.preventDefault(); ws.send('history:redo', {}); }
});

// start render loop
requestAnimationFrame(animate);
