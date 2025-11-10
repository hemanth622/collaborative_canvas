// util.js
export function throttle(fn, ms) {
  let last = 0;
  let timer = null;
  return function (...args) {
    const now = Date.now();
    const remaining = ms - (now - last);
    if (remaining <= 0) {
      last = now;
      fn.apply(this, args);
    } else if (!timer) {
      timer = setTimeout(()=>{
        last = Date.now();
        timer = null;
        fn.apply(this, args);
      }, remaining);
    }
  };
}

export function rdp(points, eps=1.5) {
  // Ramer–Douglas–Peucker simplification for stroke compression
  if (points.length < 3) return points;
  const d2 = (p,a,b) => {
    const A = {x:b.x-a.x, y:b.y-a.y};
    const B = {x:p.x-a.x, y:p.y-a.y};
    const t = Math.max(0, Math.min(1, (A.x*B.x + A.y*B.y) / (A.x*A.x + A.y*A.y)));
    const proj = {x: a.x + A.x*t, y: a.y + A.y*t};
    const dx = p.x - proj.x, dy = p.y - proj.y;
    return dx*dx + dy*dy;
  };
  const rec = (pts) => {
    if (pts.length < 3) return pts;
    let idx = -1, maxd = 0;
    for (let i=1;i<pts.length-1;i++) {
      const dist = d2(pts[i], pts[0], pts[pts.length-1]);
      if (dist > maxd) { maxd = dist; idx = i; }
    }
    if (Math.sqrt(maxd) > eps) {
      const left = rec(pts.slice(0, idx+1));
      const right = rec(pts.slice(idx));
      return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[pts.length-1]];
  };
  return rec(points);
}

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function parseRoomFromURL() {
  const url = new URL(location.href);
  return url.searchParams.get('room') || 'lobby';
}
