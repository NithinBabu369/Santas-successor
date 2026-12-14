# Santa's Successor

## Pitch
A third-person Three.js winter action-adventure. Race rival adventurers through a snowy woodland, defeat the two monsters guarding each Christmas Relic, and carry the relics to the Castle Altar. Relic contributors earn permanent castle access; after the first enters, remaining players can team up to defeat the Gate Warden and fight over its stealable last-entry pass. Storm the keep, defeat its frost-stone Guardian, then hold the Throne for 60 seconds. Solo matches ignore rival occupants; team matches require the opposing team to stay out.

## First playable
One connected map with three distinct relic regions linked to the central village and altar courtyard: the Enchanted Forest Glade holds the Star of Bethlehem, the Frozen Relic Valley holds the Bell of Yuletide, and the Gingerbread Highlands hold the Evergreen Crown. Each region has a powerful monster and a minion; both must be defeated before its relic can be collected. A player who sockets any relic earns permanent access once all three relics awaken Yulekeep. The first permanent-pass entrant wakes the Gate Warden outside; defeating it drops a single stealable pass for players who did not socket a relic. Each relic region features its own landmark shrine or gateway. The lobby supports Solo Match and Team Match with up to 10 human seats; matches start with at least four total participants, counting humans and bots. New rooms default to three bots so the host can start either mode alone. Solo Match preserves the local AI-rival game; online Solo Match is free-for-all. Team Match lets players choose North or South; friendly fire is disabled and the opposing team contests throne capture. Online play uses server-authoritative 30 Hz simulation and room snapshots, client-side local movement/action prediction, and smoothed remote actors; bots do not occupy human seats.

## Match rules
- Three unique relics: Star of Bethlehem, Bell of Yuletide, Evergreen Crown. Each occupies exactly one state: in the world, carried by one player, or permanently socketed. Carry one at a time. Death and Krampus capture drop the relic at the encounter location and temporarily remove the player from play before respawn. A dropped relic is contestable, but a killing blow does not transfer it automatically.
- On a valid socket at the altar, remove the relic from the carrier and grant that player permanent castle eligibility for the match. Each relic region begins with two guards, and both must be defeated before that relic can be collected.
- All three sockets awaken the Castle. Eligible contributors may enter immediately, and the first such entrant spawns the Gate Warden outside the gate. Defeating the Warden drops one last-entry Castle Pass for non-contributors; only its carrier may use it. A successful hit between non-contributors steals a carried pass, and a carrier's death drops it outside the keep so it can be recovered. Display a specific rejection reason. Never permit an entrant to bypass the gate by jumping or going around a wall.
- Krampus patrols outdoors, then chases and telegraphs a grab. Break range, stun him, block one grab with Mistletoe Shield, or repel him with a Ward Lantern. A carried relic drops on capture or death.
- Defeat the Castle Guardian to enable the Throne circle. Solo Match: a living occupant starts a visible 60-second hold; rivals in the circle do not contest it. Team Match: an opposing-team entrant contests and resets the hold, while teammates can help defend the circle. Leaving or dying resets the active player's hold. First player to finish wins for themselves or their team; announce the winner and allow replay.

## Controls and feedback
WASD to move relative to the camera, Shift sprint, Space jump, mouse drag to orbit, left click melee, right click ranged, E pick up or socket. Provide touch movement, camera swipe and action buttons. Use range prompts and a visible aim/facing cue. HUD: health and buffs, three socket indicators, permanent-access or last-entry-pass status, current objective, and contextual guard, Gate Warden, Krampus, Guardian and Throne telegraphs. Include pickup, hit, gate and victory audio with mute.

## Art direction
Use `assets/reference.jpg` as a gameplay reference, not a backdrop. The Frost Vanguard reads as a fur-trimmed crimson Santa knight with a striped claymore and a glowing relic mounted on his back. Krampus is tall, hunched and horned with hanging chains. Layer faceted snowbanks and dark firs around a clear approach to a slate-blue castle with crenellations, banners and amber windows. Preserve a twilight sky, warm upward beams at the altar, and clear violet danger telegraphs. The throne chamber shifts to cool frost-stone and a warm claim circle. Adjust camera and geometry for legibility in motion; the reference is not a fixed composition.

## Full roster and animation target
All 12 share Walk, Run, Jump, Melee Attack, Shooting Attack, Take Damage and Die. Weapons mount to `RightHand`, relics to `Spine`, and the Ward Lantern to `LeftHand`. Roster: Frost Vanguard (Santa Knight), North Pole Scout (Tactical Elf), Toymaker Engineer, Glacial Valkyrie, Nutcracker Guard, Gingerbread Bruiser, Snowman Sentinel, Krampus Hunter, Hearthfire Mage, Reindeer Outrider, Ice Sprite Assassin, Caroler Bard.

- Krampus: Idle, Walk, Run, Capture_Grab, Stun_Flinch.
- Castle Guardian (colossal frost-stone gargoyle knight): Idle, Walk, Melee_Cleave, Frost_Nova_Cast, Take_Damage, Die.
- Frostbite Goblin: Idle, Run, Melee_Slash, Take_Damage, Die.
- Yeti Brute: Idle, Walk, Run, Ground_Pound, Take_Damage, Die.
- Corrupted Gingerbread Archer: Idle, Walk, Shoot_Bow, Take_Damage, Die.
- Cursed Nutcracker Sentinel: Idle, March_Walk, Melee_Thrust, Take_Damage, Die.
- Ice Wraith: Float_Idle, Float_Move, Ice_Bolt_Shoot, Take_Damage, Dissipate_Die.

## Full item target
Relics bob and rotate in the world; socketed relics cast light beams. Melee: Candy-Cane Claymore, Icicle Dagger, Nutcracker Halberd. Ranged: Snowball Gatling Blaster, Frostfire Crossbow, North Star Wand.

| Pickup | Effect | Visual feedback |
| --- | --- | --- |
| Hot Cocoa Flask | Instantly restores 50% of maximum HP, capped at full | Rising gold/green plus particles, warm body glow |
| Blizzard Boots | +35% movement speed for 12 seconds | Snowflake burst and cyan foot trails |
| Mistletoe Shield Orb | Blocks one hit or Krampus grab | Rotating translucent green hex dome that shatters on use |
| Krampus Ward Lantern | Repels Krampus within 10 m for 10 seconds | Left-hand lantern and pulsing purple ground rings |
| Overdrive Gift Box | +50% attack speed for 15 seconds | Confetti burst and red/gold weapon sparks |

## Playtest targets
Exercise guarded relic collection, relic and pass drops and recovery, pass theft, permanent access after socketing, delayed Warden spawn on first contributor entry, gate rejection and last-entry pass access, faster monster attacks with clear tells, and accurate nearby-monster health bars. Verify solo holds continue with other players present, team holds stop on an opposing-team contest, and teammate occupancy does not reset the hold. Test lobby creation/joining with 4 and 10 humans, bot-count changes, team choice, input/state replication, and replay.

## Local multiplayer server
Start the Socket.IO server from `server/` with `npm start`; it serves the game at `/siege` and multiplayer transport at the `/siege` namespace. The server binds to `PORT` (default 3001) and serves runtime `WS_URL` configuration to browsers; without `WS_URL`, a local preview on port 8000 connects to port 3001 automatically. For internet hosting, set `WS_URL` to the public `wss://` origin and configure a TLS-enabled reverse proxy to forward Socket.IO traffic to `PORT`. Set `CLIENT_URL` to the page origin(s) allowed by CORS.
