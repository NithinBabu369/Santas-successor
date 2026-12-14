import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { attachSiegeRealtime } from '../siegeRealtime.js';

class FakeSocket extends EventEmitter {
  constructor(namespace, id) {
    super();
    this.namespace = namespace;
    this.id = id;
    this.data = {};
    this.rooms = new Set([id]);
    this.outbox = [];
  }

  emit(event, ...args) {
    this.outbox.push({ event, args });
    return true;
  }

  receive(event, ...args) {
    return EventEmitter.prototype.emit.call(this, event, ...args);
  }

  join(room) {
    this.rooms.add(room);
  }

  leave(room) {
    this.rooms.delete(room);
  }

  last(event) {
    return this.outbox.filter((entry) => entry.event === event).at(-1);
  }
}

class FakeNamespace extends EventEmitter {
  constructor() {
    super();
    this.sockets = new Set();
  }

  connect(socket) {
    this.sockets.add(socket);
    EventEmitter.prototype.emit.call(this, 'connection', socket);
  }

  to(room) {
    const excluded = new Set();
    const operator = {
      except(id) {
        excluded.add(id);
        return operator;
      },
      emit: (event, ...args) => {
        for (const socket of this.sockets) {
          if (socket.rooms.has(room) && !excluded.has(socket.id)) socket.emit(event, ...args);
        }
      }
    };
    return operator;
  }
}

function request(socket, event, payload) {
  let response;
  const ack = (result) => { response = result; };
  if (payload === undefined) socket.receive(event, ack);
  else socket.receive(event, payload, ack);
  return response;
}

function connect(namespace, id) {
  const socket = new FakeSocket(namespace, id);
  namespace.connect(socket);
  return socket;
}

const namespace = new FakeNamespace();
const manager = attachSiegeRealtime({ of: () => namespace }, { schedule: false });
const host = connect(namespace, 'host');
const created = request(host, 'siege:host', { name: 'Host', mode: 'team', heroIndex: 0, bots: 2 });
assert.equal(created.ok, true);
assert.equal(created.room.bots, 2);
const roomCode = created.room.code;
assert.equal(request(host, 'siege:start').ok, false, 'match must wait for four total participants');

const players = [host];
for (let index = 1; index < 4; index += 1) {
  const player = connect(namespace, `player-${index}`);
  players.push(player);
  const joined = request(player, 'siege:join', {
    name: `Player ${index}`,
    code: roomCode,
    heroIndex: index % 3
  });
  assert.equal(joined.ok, true);
}

assert.deepEqual(
  new Set(players.map((player) => player.last('siege:lobby')?.args[0]?.players.find((entry) => entry.id === player.id)?.team)),
  new Set(['north', 'south'])
);
assert.equal(request(players[1], 'siege:bots', { count: 8 }).ok, false, 'only the host may configure bots');
assert.equal(request(host, 'siege:bots', { count: 8 }).room.bots, 8, 'host bot count should not be capped by the human seat count');
assert.equal(request(host, 'siege:start').ok, true);
assert.equal(host.last('siege:started').args[0].players.length, 4);

const initialState = host.last('siege:state').args[0];
assert.equal(initialState.mode, 'team');
assert.equal(initialState.throne.hold, 0);
assert.ok(Array.isArray(initialState.players[0].pos));
assert.ok(Array.isArray(initialState.players[0].vel));
assert.equal(initialState.players[0].relic, -1);
players[1].receive('siege:input', { seq: 1, x: 1, z: 0, run: true });
players[1].receive('siege:input', { seq: 2, x: 1, z: 0, run: true, jump: true });
assert.equal(host.last('siege:input'), undefined, 'inputs should be consumed by the server, not relayed');
manager.tick();
const movedState = host.last('siege:state').args[0];
const movedPlayer = movedState.players.find((player) => player.id === players[1].id);
const initialPlayer = initialState.players.find((player) => player.id === players[1].id);
assert.notEqual(movedPlayer.pos[0], initialPlayer.pos[0], 'server tick should simulate player movement');
assert.ok(movedPlayer.pos[1] > 0, 'edge-triggered jump arriving within burst window must not be dropped');
assert.equal(movedPlayer.ackSeq, 2, 'server snapshot should echo latest acknowledged client input seq');
assert.deepEqual(players[1].last('siege:state').args[0], movedState, 'room members should receive the same authoritative state');

// Validated client pose sync: honors smooth pose within speed limit, clamps speed-hacks and locked gate crossings
players[2].receive('siege:input', {
  seq: 1,
  px: initialState.players[2].pos[0] + 0.3,
  py: 0,
  pz: -35, // attempt to teleport across locked castle gate (gate = -24)
  pspeed: 8.1,
  angle: 0
});
manager.tick();
const guardedPlayer = host.last('siege:state').args[0].players.find((player) => player.id === players[2].id);
assert.equal(guardedPlayer.inside, false, 'client pose sync must not bypass the locked castle gate');
assert.ok(guardedPlayer.pos[2] >= -23.3, `client pose sync must clamp at locked gate (-23.28), got ${guardedPlayer.pos[2]}`);

for (const player of players) { player.receive('siege:leave'); player.receive('disconnect'); }
assert.equal(manager.roomCount, 0);

for (const mode of ['solo', 'team']) {
  const botHost = connect(namespace, `${mode}-bot-host`);
  const createdWithBots = request(botHost, 'siege:host', { name: 'Host', mode, heroIndex: 0 });
  assert.equal(createdWithBots.ok, true);
  assert.equal(createdWithBots.room.bots, 3, 'new lobbies should default to enough bots to meet the start minimum');
  assert.equal(createdWithBots.room.minParticipants, 4);
  assert.equal(request(botHost, 'siege:start').ok, true, `${mode} match should start with one human and three bots`);
  assert.equal(botHost.last('siege:started').args[0].status, 'playing');
  const botState = botHost.last('siege:state').args[0];
  assert.equal(botState.players.filter((player) => player.ai).length, 3);
  manager.tick(1 / 30, false);
  assert.equal(botHost.last('siege:state').args[0].tick, botState.tick, 'silent ticks must not emit a snapshot');
  manager.tick();
  assert.equal(botHost.last('siege:state').args[0].tick, botState.tick + 2, 'the next tick emits one snapshot');
  botHost.receive('siege:leave'); botHost.receive('disconnect');
}
assert.equal(manager.roomCount, 0);

const capacityHost = connect(namespace, 'capacity-host');
const capacityRoom = request(capacityHost, 'siege:host', { name: 'Host', mode: 'solo', heroIndex: 0, bots: 0 }).room;
for (let index = 1; index < 10; index += 1) {
  const player = connect(namespace, `capacity-${index}`);
  const response = request(player, 'siege:join', { name: `Seat ${index}`, code: capacityRoom.code, heroIndex: 0 });
  assert.equal(response.ok, true);
}
const extra = connect(namespace, 'capacity-extra');
assert.equal(request(extra, 'siege:join', { name: 'Extra', code: capacityRoom.code, heroIndex: 0 }).ok, false);
assert.equal(manager.roomCount, 1);
for (const socket of namespace.sockets) { socket.receive('siege:leave'); socket.receive('disconnect'); }
assert.equal(manager.roomCount, 0);

// A transient drop keeps the room alive and lets the host reclaim the seat.
const rejoinHost = connect(namespace, 'rejoin-host');
const rejoinRoom = request(rejoinHost, 'siege:host', { name: 'Rejoin', mode: 'solo', heroIndex: 0, bots: 3 }).room;
assert.equal(request(rejoinHost, 'siege:start').ok, true);
rejoinHost.receive('disconnect');
assert.equal(manager.roomCount, 1, 'a dropped host must not destroy the room immediately');
const reconnected = connect(namespace, 'rejoin-host-new');
const rejoined = request(reconnected, 'siege:rejoin', { code: rejoinRoom.code, id: 'rejoin-host' });
assert.equal(rejoined.ok, true, `host should reclaim their seat: ${rejoined.error}`);
assert.equal(rejoined.room.hostId, 'rejoin-host-new');
manager.tick();
const reclaimed = reconnected.last('siege:state').args[0].players.find((player) => player.id === 'rejoin-host-new');
assert.equal(reclaimed.ai, false, 'rejoined host must be human-controlled again');
reconnected.receive('siege:leave');
reconnected.receive('disconnect');
assert.equal(manager.roomCount, 0);

console.log('[PASS] Authoritative Siege rooms: lobby limits, team balance, host bots, fixed ticks, input simulation, snapshots, and reconnect/rejoin');
