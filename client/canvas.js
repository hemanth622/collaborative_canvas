// canvas.js
import { throttle } from './util.js';

export class CanvasStage {
  constructor(baseEl, overlayEl) {
    this.base = baseEl;
    this.overlay = overlayEl;
    this.ctx = this.base.getContext('2d');
    this.ocx = this.overlay.getContext('2d');
    this.pixelRatio = Math.max(1, window.devicePixelRatio || 1);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.base);
    this.resize();
  }

  resize() {
    const r = this.base.getBoundingClientRect();
    const pr = this.pixelRatio;
    [this.base, this.overlay].forEach(c => {
      c.width = Math.floor(r.width * pr);
      c.height = Math.floor(r.height * pr);
      c.style.width = r.width + 'px';
      c.style.height = r.height + 'px';
    });
    this.clearAll();
    if (this.redraw) this.redraw(); // callback set by app
  }

  clearAll() {
    this.ctx.clearRect(0,0,this.base.width,this.base.height);
    this.ocx.clearRect(0,0,this.overlay.width,this.overlay.height);
    this.ocx.lineCap = 'round';
    this.ctx.lineCap = 'round';
    this.ocx.lineJoin = 'round';
    this.ctx.lineJoin = 'round';
  }

  drawStroke(ctx, stroke) {
    if (!stroke.points || stroke.points.length === 0) return;
    const isEraser = stroke.tool === 'eraser';
    ctx.save();
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    ctx.lineWidth = stroke.width;
    ctx.strokeStyle = stroke.color || '#222';
    ctx.beginPath();
    const pts = stroke.points;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
  }

  // Draws all committed strokes
  drawCommitted(strokes) {
    this.ctx.clearRect(0,0,this.base.width,this.base.height);
    for (const s of strokes) {
      if (s.tombstone) continue;
      this.drawStroke(this.ctx, s);
    }
  }

  // Draws transient/in-progress strokes (per user cursors)
  drawOverlay(transients, cursors) {
    this.ocx.clearRect(0,0,this.overlay.width,this.overlay.height);
    for (const s of transients.values()) this.drawStroke(this.ocx, s);
    // cursors
    this.ocx.save();
    for (const [uid, cur] of cursors.entries()) {
      this.ocx.beginPath();
      this.ocx.arc(cur.x, cur.y, 5, 0, Math.PI*2);
      this.ocx.fillStyle = cur.color || '#09f';
      this.ocx.fill();
    }
    this.ocx.restore();
  }
}

export class PointerInput {
  constructor(canvasEl, { onStart, onMove, onEnd, clientPrediction = true }) {
    this.el = canvasEl;
    this.onStart = onStart;
    this.onMove = onMove;
    this.onEnd = onEnd;
    this.clientPrediction = clientPrediction;

    this.isDown = false;
    this.lastEmit = 0;
    this.emitMove = throttle((pt)=>this.onMove(pt), 16);

    this.el.addEventListener('pointerdown', (e)=>this.handleStart(e));
    window.addEventListener('pointermove', (e)=>this.handleMove(e));
    window.addEventListener('pointerup', (e)=>this.handleEnd(e));
    this.el.addEventListener('touchstart', (e)=>e.preventDefault(), { passive:false });
  }

  pt(e) {
    const rect = this.el.getBoundingClientRect();
    const pr = window.devicePixelRatio || 1;
    return {
      x: (e.clientX - rect.left) * pr,
      y: (e.clientY - rect.top) * pr,
    };
  }

  handleStart(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isDown = true;
    this.onStart(this.pt(e));
  }
  handleMove(e) {
    if (!this.isDown) return;
    this.emitMove(this.pt(e));
  }
  handleEnd(e) {
    if (!this.isDown) return;
    this.isDown = false;
    this.onEnd(this.pt(e));
  }
}
