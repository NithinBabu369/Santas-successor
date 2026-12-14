import { performance } from 'node:perf_hooks';
import { alive, createMatch, move, step } from '../rules.js';

const rooms = new Map();
const MAX_HUMANS = 10;
const MIN_PARTICIPANTS = 4;
const FIXED_STEP = 1 / 30;
// A hosted server may only wake eight times a second. Simulating a fixed
// 33 ms step each time makes the whole match run in slow motion; instead each
// tick advances by the real elapsed time (bounded to avoid huge jumps).
const MAX_STEP = 0.15;
const INPUT_TIMEOUT = 400;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function cleanName(value) {
  const name = String(value || '').trim();
  if (!name || name.length > 16) throw new Error('Enter a player name between 1 and 16 characters.');
  return name;
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    mode: room.mode,
    bots: room.bots,
    maxPlayers: MAX_HUMANS,
    minParticipants: MIN_PARTICIPANTS,
    players: room.players.map(({ id, name, heroIndex, team }) => ({
      id, name, heroIndex, team, isHost: id === room.hostId
    }))
  };
}

const r2 = (n) => Math.round((n || 0) * 100) / 100;

function packActor(actor, room) {
  const speed = actor.speed || 0;
  const inputPacket = room?.inputs?.get(actor.id);
  return {
    id: actor.id,
    name: actor.name,
    kind: actor.kind,
    style: actor.style,
    team: actor.team,
    ai: actor.ai,
    ackSeq: inputPacket?.clientSeq || 0,
    pos: [r2(actor.x), r2(actor.y || 0), r2(actor.z)],
    vel: [r2(-Math.sin(actor.angle) * speed), r2(actor.vy || 0), r2(-Math.cos(actor.angle) * speed)],
    hp: r2(actor.hp),
    maxHp: actor.maxHp,
    relic: actor.carry,
    inside: actor.inside,
    castleAccessEligible: actor.castleAccessEligible,
    hasCastlePass: actor.hasCastlePass,
    spawned: actor.spawned,
    dead: r2(actor.dead),
    deadAge: r2(actor.deadAge),
    angle: r2(actor.angle),
    speed: r2(speed),
    attack: r2(actor.attack),
    mode: actor.mode,
    flinch: r2(actor.flinch),
    wind: r2(actor.wind),
    cast: actor.cast,
    strike: r2(actor.strike),
    stun: r2(actor.stun),
    shield: actor.shield,
    ward: r2(actor.ward),
    immune: r2(actor.immune),
    cd: r2(actor.cd)
  };
}

function packEvent(event) {
  const packed = {};
  for (const key of ['type', 'text', 'status', 'item', 'fromGateWarden', 'winner']) {
    if (event[key] !== undefined) packed[key] = event[key];
  }
  for (const key of ['a', 'victim', 'warden']) {
    if (event[key]?.id) packed[`${key}Id`] = event[key].id;
  }
  if (event.r) packed.relicIndex = event.r.i;
  if (event.pass) packed.hasPass = true;
  return packed;
}

function serializeState(room) {
  const game = room.game;
  return {
    tick: room.tick,
    time: r2(game.time),
    mode: game.mode,
    status: game.status,
    players: game.players.map((actor) => packActor(actor, room)),
    mobs: game.mobs.map((actor) => packActor(actor)),
    relicGuardIds: game.relicGuards.map((actor) => actor.id),
    gateWardenId: game.gateWarden.id,
    guardianId: game.guardian.id,
    relics: game.relics.map((relic) => ({ ...relic, x: r2(relic.x), z: r2(relic.z) })),
    pass: { ...game.pass, x: r2(game.pass.x), z: r2(game.pass.z) },
    items: game.items.map((item) => ({ ...item, cd: r2(item.cd) })),
    bolts: game.bolts.map(({ owner, x, y, z, dx, dz, life }) => ({
      x: r2(x), y: r2(y), z: r2(z), dx: r2(dx), dz: r2(dz), life: r2(life), ownerId: owner.id
    })),
    unlocked: game.unlocked,
    throne: {
      hold: r2(game.hold),
      holder: game.holder,
      contested: game.contested,
      winner: game.winner,
      guardianHp: r2(game.guardian.hp)
    },
    events: game.events.splice(0).map(packEvent)
  };
}


// Seconds of simulation a loop that woke at `now` should advance. Keeping this
// separate makes the slow-host behaviour testable.
export function elapsedStep(now, lastAt, maxStep = MAX_STEP) {
  return Math.max(0, Math.min(maxStep, (now - lastAt) / 1000));
}

function tickRoom(namespace, room, dt = FIXED_STEP, emit = true) {
  if (!room.game) return;

  if (room.game.status === 'playing') {
    const controls = {};

    for (const player of room.game.players) {
      if (player.ai) continue;

      const packet = room.inputs.get(player.id);

      if (!packet || performance.now() - packet.receivedAt > INPUT_TIMEOUT) {
        controls[player.id] = {};
        continue;
      }

      const input = { ...packet.input };

      // Consume jump/use only once, even if the movement packet
      // is reused across multiple server ticks.
      if (packet.consumedSequence === packet.sequence) {
        input.jump = false;
        input.use = false;
      } else {
        packet.consumedSequence = packet.sequence;
      }

      // Let the authoritative server simulate movement using
      // the same movement rules as the client prediction.
      controls[player.id] = input;
    }

    step(room.game, {}, dt, controls);
  }

  room.tick += 1;
  if (emit) namespace.to(room.code).emit('siege:state', serializeState(room));

  if (room.game.status !== 'playing') {
    room.status = 'finished';
  }
}


function reply(ack, data, error) {
  if (typeof ack === 'function') ack(error ? { ok: false, error } : { ok: true, ...data });
}

function emitLobby(namespace, room) {
  namespace.to(room.code).emit('siege:lobby', publicRoom(room));
}

function findRoom(socket) {
  return [...rooms.values()].find((room) => room.players.some((player) => player.id === socket.id));
}

function getBalancedTeam(players) {
  const north = players.filter((player) => player.team === 'north').length;
  const south = players.filter((player) => player.team === 'south').length;
  return north <= south ? 'north' : 'south';
}

function validateHero(value) {
  const heroIndex = Number(value);
  if (!Number.isInteger(heroIndex) || heroIndex < 0 || heroIndex > 2) throw new Error('Choose a valid champion.');
  return heroIndex;
}

function validateBotCount(value) {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Bot count must be a non-negative whole number.');
  return count;
}

function detach(socket, namespace, notify = true, reconnectGrace = false) {
  const room = findRoom(socket);
  if (!room) return;
  if (room.hostId === socket.id) {
    // A dropped connection must not destroy the room: Render can restart or
    // recycle a socket mid-match. Keep the seat for a short grace period so
    // the host can reconnect and rejoin the same game.
    if (!reconnectGrace) {
      namespace.to(room.code).emit('siege:closed', 'The host left the match.');
      rooms.delete(room.code);
    } else {
      room.hostGoneAt = Date.now();
      const actor = room.status === 'playing' && room.game?.players.find((player) => player.id === socket.id);
      if (actor) {
        actor.ai = true;
        actor.delay = 0;
      }
      setTimeout(() => {
        if (room.hostGoneAt && Date.now() - room.hostGoneAt >= 60_000 && rooms.get(room.code) === room) {
          rooms.delete(room.code);
          namespace.to(room.code).emit('siege:closed', 'The host did not reconnect.');
        }
      }, 60_000).unref?.();
    }
  } else {
    // Keep the seat on a transient drop so a reconnect can restore it. An
    // explicit `siege:leave` (reconnectGrace = false) still removes it.
    if (!reconnectGrace) {
      room.players = room.players.filter((player) => player.id !== socket.id);
      room.inputs.delete(socket.id);
      room.poseTimes?.delete(socket.id);
    }
    if (room.status === 'playing') {
      const actor = room.game?.players.find((player) => player.id === socket.id);
      if (actor) {
        actor.ai = true;
        actor.delay = 0;
      }
    }
    if (notify) emitLobby(namespace, room);
  }
  socket.leave(room.code);
}

export function attachSiegeRealtime(io, { schedule = true } = {}) {
  const namespace = io.of('/siege');
  let closed = false;
  let timer = null;
  let lastStepAt = performance.now();

  function tick(dt = FIXED_STEP, emit = true) {
    for (const room of rooms.values()) {
      if (room.status === 'playing') tickRoom(namespace, room, dt, emit);
    }
  }

  function scheduleLoop() {
    if (!schedule || closed) return;
    const now = performance.now();
    // Advance by real elapsed time, not a fixed 33 ms per wakeup. A host that
    // only manages 8 loops a second still simulates 8 x ~125 ms = 1 s of game
    // time, so matches never run in slow motion and bots keep proper speed.
    const dt = elapsedStep(now, lastStepAt);
    lastStepAt = now;
    if (dt > 0) tick(dt);
    const spent = performance.now() - now;
    const delay = Math.max(1, Math.min(16, Math.round(FIXED_STEP * 1000 - spent)));
    timer = setTimeout(scheduleLoop, delay);
    timer.unref?.();
  }
  if (schedule) {
    timer = setTimeout(scheduleLoop, Math.round(FIXED_STEP * 1000));
    timer.unref?.();
  }

  namespace.on('connection', (socket) => {
    socket.on('siege:host', (payload, ack) => {
      try {
        if (findRoom(socket)) throw new Error('Leave your current room first.');
        const mode = payload?.mode === 'team' ? 'team' : 'solo';
        const player = {
          id: socket.id,
          name: cleanName(payload?.name),
          heroIndex: validateHero(payload?.heroIndex),
          team: mode === 'team' ? 'north' : null
        };
        const room = {
          code: makeCode(),
          hostId: socket.id,
          status: 'waiting',
          mode,
          bots: validateBotCount(payload?.bots ?? 3),
          players: [player],
          inputs: new Map(),
          poseTimes: new Map(),
          game: null,
          tick: 0,
          hostGoneAt: 0
        };
        rooms.set(room.code, room);
        socket.join(room.code);
        const result = publicRoom(room);
        reply(ack, { room: result });
        emitLobby(namespace, room);
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:join', (payload, ack) => {
      try {
        if (findRoom(socket)) throw new Error('Leave your current room first.');
        const code = String(payload?.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) throw new Error('Room not found. Check the room code.');
        if (room.status !== 'waiting') throw new Error('This match has already started.');
        if (room.players.length >= MAX_HUMANS) throw new Error('This room already has 10 human players.');
        const player = {
          id: socket.id,
          name: cleanName(payload?.name),
          heroIndex: validateHero(payload?.heroIndex),
          team: room.mode === 'team' ? getBalancedTeam(room.players) : null
        };
        room.players.push(player);
        socket.join(room.code);
        reply(ack, { room: publicRoom(room) });
        emitLobby(namespace, room);
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:rejoin', (payload, ack) => {
      try {
        const code = String(payload?.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) throw new Error('That room is no longer available.');
        const previousId = String(payload?.id || '');
        const player = room.players.find((entry) => entry.id === previousId);
        if (!player) throw new Error('Your seat is no longer available.');
        if (socket.rooms.has(code)) throw new Error('You are already in this room.');
        const wasHost = room.hostId === previousId;
        player.id = socket.id;
        if (wasHost) room.hostId = socket.id;
        room.hostGoneAt = 0;
        room.inputs.delete(previousId);
        room.poseTimes?.delete(previousId);
        if (room.status === 'playing') {
          const actor = room.game?.players.find((entry) => entry.id === previousId);
          if (actor) {
            actor.id = socket.id;
            actor.ai = false;
            actor.delay = 0;
          }
          if (room.game?.holder === previousId) room.game.holder = socket.id;
        }
        socket.join(room.code);
        reply(ack, { room: publicRoom(room) });
        emitLobby(namespace, room);
        if (room.status === 'playing') namespace.to(room.code).emit('siege:started', publicRoom(room));
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:team', (payload, ack) => {
      try {
        const room = findRoom(socket);
        if (!room || room.status !== 'waiting' || room.mode !== 'team') throw new Error('Team selection is unavailable.');
        const team = payload?.team;
        if (!['north', 'south'].includes(team)) throw new Error('Choose North or South team.');
        const player = room.players.find((entry) => entry.id === socket.id);
        player.team = team;
        const result = publicRoom(room);
        reply(ack, { room: result });
        emitLobby(namespace, room);
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:hero', (payload, ack) => {
      try {
        const room = findRoom(socket);
        if (!room || room.status !== 'waiting') throw new Error('Champion selection is locked.');
        const player = room.players.find((entry) => entry.id === socket.id);
        player.heroIndex = validateHero(payload?.heroIndex);
        const result = publicRoom(room);
        reply(ack, { room: result });
        emitLobby(namespace, room);
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:bots', (payload, ack) => {
      try {
        const room = findRoom(socket);
        if (!room || room.status !== 'waiting') throw new Error('Bot count can only be changed in a lobby.');
        if (room.hostId !== socket.id) throw new Error('Only the host can configure bots.');
        room.bots = validateBotCount(payload?.count);
        const result = publicRoom(room);
        reply(ack, { room: result });
        emitLobby(namespace, room);
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:start', (ack) => {
      try {
        const room = findRoom(socket);
        if (!room || room.status !== 'waiting') throw new Error('There is no waiting lobby to start.');
        if (room.hostId !== socket.id) throw new Error('Only the host can start the match.');
        if (room.players.length + room.bots < MIN_PARTICIPANTS) {
          throw new Error(`At least ${MIN_PARTICIPANTS} total players, counting humans and bots, are required.`);
        }
        if (room.mode === 'team' && new Set(room.players.map((player) => player.team)).size < 2 && room.bots === 0) {
          throw new Error('Team matches need at least one player on each team.');
        }
        room.game = createMatch(room.players[0].heroIndex, {
          mode: room.mode,
          players: room.players.map(({ id, name, heroIndex, team, isHost }) => ({
            id, name, heroIndex, team, isHost: id === room.hostId || isHost
          })),
          bots: room.bots
        });
        room.inputs.clear();
        room.poseTimes.clear();
        room.tick = 0;
        room.status = 'playing';
        const result = publicRoom(room);
        reply(ack, { room: result });
        namespace.to(room.code).emit('siege:started', result);
        namespace.to(room.code).emit('siege:state', serializeState(room));
      } catch (error) {
        reply(ack, null, error.message);
      }
    });

    socket.on('siege:input', (payload) => {
      const room = findRoom(socket);
      if (!room || room.status !== 'playing') return;
      const now = Date.now();
      const previous = room.inputs.get(socket.id);
      const number = (value) => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
      const clientSeq = Number.isInteger(payload?.seq) && payload.seq >= 0 ? payload.seq : (previous?.clientSeq || 0);
      const hasPose = Number.isFinite(payload?.px) && Number.isFinite(payload?.pz);
      const input = {
        x: number(payload?.x),
        z: number(payload?.z),
        angle: Number.isFinite(payload?.angle) ? payload.angle : 0,
        run: Boolean(payload?.run),
        jump: Boolean(payload?.jump),
        use: Boolean(payload?.use),
        melee: Boolean(payload?.melee),
        shoot: Boolean(payload?.shoot),
        hasPose,
        px: hasPose ? payload.px : 0,
        py: Number.isFinite(payload?.py) ? payload.py : 0,
        pz: hasPose ? payload.pz : 0,
        pspeed: Number.isFinite(payload?.pspeed) ? Math.max(0, Math.min(9, payload.pspeed)) : 0
      };
      // Rate-limit bursts above ~100 Hz while never dropping edge-triggered jump/use presses
      if (now - (socket.data.siegeInputAt || 0) < 10) {
        if (previous && (input.jump || input.use)) {
          previous.input.jump = previous.input.jump || input.jump;
          previous.input.use = previous.input.use || input.use;
          previous.sequence += 1;
          previous.clientSeq = Math.max(previous.clientSeq || 0, clientSeq);
          previous.receivedAt = performance.now();
        }
        return;
      }
      socket.data.siegeInputAt = now;
      const unconsumedPrev = previous && previous.consumedSequence !== previous.sequence;
      if (unconsumedPrev) {
        input.jump = input.jump || previous.input.jump;
        input.use = input.use || previous.input.use;
      }
      room.inputs.set(socket.id, {
        sequence: (previous?.sequence || 0) + 1,
        consumedSequence: previous?.consumedSequence || 0,
        clientSeq,
        receivedAt: performance.now(),
        input
      });
    });

    socket.on('siege:leave', (ack) => {
      detach(socket, namespace);
      reply(ack, { left: true });
    });

    socket.on('disconnect', () => detach(socket, namespace, true, true));
  });

  return {
    get roomCount() { return rooms.size; },
    tick,
    close() { closed = true; if (timer) clearTimeout(timer); }
  };
}
