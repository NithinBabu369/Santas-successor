// Smooth remote actors on noisy, low-rate connections.
//
// A hosted server (Render's free tier in particular) cannot always afford a
// real 30 Hz broadcast: snapshots may arrive slowly, late, or in bursts.
// Interpolating between two buffered snapshots then starves and the actor
// freezes and jumps. Instead, each snapshot carries the authoritative velocity,
// so we extrapolate from the newest state up to the current wall time and let
// the visual layer ease into each correction. This stays smooth whether the
// host manages 30 snapshots a second or eight.

const MAX_EXTRAPOLATION_S = 0.35;
const MAX_TRAVEL = 4;

export function createNetBuffer({ maxSnapshots = 6 } = {}) {
  return { snapshots: [], lastTick: -1, maxSnapshots };
}

export function resetNetBuffer(buf) {
  if (!buf) return;
  buf.snapshots.length = 0;
  buf.lastTick = -1;
}

// `actors` is a Map of id -> { x, y, z, angle, vx, vy, vz } from one snapshot.
export function pushSnapshot(buf, tick, actors, nowMs = performance.now()) {
  if (!buf || !Number.isFinite(tick) || tick <= buf.lastTick) return false;
  buf.lastTick = tick;
  buf.snapshots.push({ tick, arrival: nowMs, actors });
  if (buf.snapshots.length > buf.maxSnapshots) buf.snapshots.shift();
  return true;
}

// Kept so callers can drive the buffer from their frame loop; extrapolation
// is based on wall time, so there is no separate clock to advance.
export function advanceNetClock() {}

export function sampleActor(buf, id, nowMs = performance.now()) {
  const snaps = buf?.snapshots;
  if (!snaps || !snaps.length) return null;
  const latest = snaps[snaps.length - 1];
  const sample = latest.actors.get(id);
  if (!sample) return null;
  const elapsed = Math.min(MAX_EXTRAPOLATION_S, Math.max(0, (nowMs - latest.arrival) / 1000));
  let vx = Number.isFinite(sample.vx) ? sample.vx : 0;
  let vy = Number.isFinite(sample.vy) ? sample.vy : 0;
  let vz = Number.isFinite(sample.vz) ? sample.vz : 0;
  // The server's velocity is instantaneous and can be zero at the instant the
  // snapshot is packed. Derive velocity from the two most recent positions as
  // well, so moving actors don't freeze between low-rate snapshots.
  for (let i = snaps.length - 2; i >= 0; i -= 1) {
    const older = snaps[i].actors.get(id);
    if (!older) continue;
    const gap = (latest.arrival - snaps[i].arrival) / 1000;
    if (gap < 0.04) continue;
    const dvx = (sample.x - older.x) / gap;
    const dvy = ((sample.y || 0) - (older.y || 0)) / gap;
    const dvz = (sample.z - older.z) / gap;
    if (Math.hypot(dvx, dvz) > 0.05 || Math.hypot(vx, vz) < 0.05) {
      vx = Math.max(-9, Math.min(9, dvx));
      vy = Math.max(-9, Math.min(9, dvy));
      vz = Math.max(-9, Math.min(9, dvz));
    }
    break;
  }
  const dx = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vx * elapsed));
  const dy = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vy * elapsed));
  const dz = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vz * elapsed));
  return { x: sample.x + dx, y: (sample.y || 0) + dy, z: sample.z + dz, angle: sample.angle || 0 };
}
