// drawing-state.js
// Left as a small facade in case you want to extend persistence / snapshots
export function strokesFromLog(log) {
  return log.filter(op => op.type === 'stroke').map(op => op.stroke);
}
