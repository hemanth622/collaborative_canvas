# 🖌️ Real-Time Collaborative Canvas

Vanilla JS + HTML5 Canvas frontend with a Node.js + Socket.IO backend. Multiple users draw together in real time with global undo/redo.

## ✨ Features
- Brush / Eraser, color picker, stroke width
- Real-time drawing (live streaming, not post-commit)
- Per-user cursor indicators
- Global Undo/Redo with tombstones on the server
- Room support via `?room=ROOMID`
- Client-side prediction + server reconciliation
- Performance HUD: latency and FPS
- Mobile/touch support

## 🚀 Quick Start

```bash
npm install
npm start
# open http://localhost:3000 in two browser windows (or devices)
```
Change rooms by visiting: `http://localhost:3000?room=test`

## 🧪 How to Test with Multiple Users
- Open two browser tabs or windows to the same URL.
- Draw in one; you should see strokes appearing in the other *while drawing*.
- Try Undo/Redo (Ctrl+Z / Ctrl+Y) and observe global effect.
- Try `?room=alpha` and `?room=beta` to see isolation.

## 🧱 Known Limitations
- No persistence across server restarts (in-memory). (See `ARCHITECTURE.md` for persistence ideas.)
- Global undo strategy is a *last-committed-wins* tombstone approach. No per-user undo stack.
- Bounding boxes and shapes/text are not implemented (bonus ideas below).

## ⏱️ Time Spent
Roughly 5–7 hours to implement, comment, and document.

## 📦 Deployment
Any Node host works (Render, Railway, Fly.io, your VPS). Environment:
- Node 18+
- Single web process: `npm start`
- Expose port `$PORT` (defaults to 3000)
Make sure WebSockets are enabled on your platform.

## 📱 Bonus Ideas
- Persistent storage with periodic snapshots
- Shapes (rectangles, circles), text tool
- Replay mode (time slider)
- Latency compensation improvements (merge prediction & authoritative stroke better)
