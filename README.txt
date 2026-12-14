SANTA'S SUCCESSOR
=================

HOW TO RUN THIS GAME
====================

This game uses JavaScript module imports, so it must be served over http://.
Opening index.html directly (file://) will not work.

  macOS:   double-click run-mac.command   (or in a terminal: ./run-mac.command)
  Linux:   in a terminal: ./run-linux.sh
  Windows: double-click run-windows.bat

Each launcher starts a small local web server using a tool that's already
installed (Python, PHP, Ruby, or Node.js) and opens the game in your browser
at http://localhost:8000/. This supports local Solo Match.

MULTIPLAYER
===========

Install the server dependencies once, then start the Socket.IO server:

From this game folder, run:

  cd server
  npm install
  npm start

Open http://localhost:3001/siege/ for Solo or Team Match lobbies. The server
defaults to port 3001. Set PORT to choose another listening port; set WS_URL to
the public WebSocket origin that browsers should use. Leave WS_URL unset for
local play, where the game discovers the local server automatically.

Windows PowerShell example for an internet-hosted server behind a TLS-enabled
reverse proxy:

  $env:PORT="3001"
  $env:WS_URL="wss://game.example.com"
  $env:CLIENT_URL="https://game.example.com"
  npm start

The proxy must forward Socket.IO/WebSocket traffic to the server's PORT.
CLIENT_URL is the comma-separated list of web page origins permitted by CORS;
configure it when the game page is hosted on a different origin. For LAN play,
open http://<host-ip>:3001/siege/ and allow the selected PORT through the host
firewall.

The server advances each match at a fixed 30 Hz and broadcasts authoritative
room snapshots. Clients send input at the same rate, predict their own
movement/actions locally, and smooth remote actors between received states.
Lobbies support up to 10 human players and start with at least 4 total
participants (humans plus bots). New rooms default to 3 bots; the host can
change the bot count before starting.

If none of those tools are installed, install any one of them and run the
launcher again.




----------------------------------------------------------


---------------------------------------------------------


Do not launch with run-windows.bat for multiplayer—start the Node server instead, then share the URL and the 5-character ROOM CODE shown in your lobby.

Option 1 — Same Wi-Fi / Local Network (LAN)

  
Start the multiplayer server in PowerShell on the host PC:
  
powershell
cd C:\c_disk\Santa-successor\christmas-relic-siege\server
npm.cmd start

  

  
Find your PC's local IPv4 address:
  
powershell
ipconfig

  Look for the IPv4 Address under your active Wi-Fi/Ethernet adapter (for example 192.168.1.30).

  
Allow port 3001 through Windows Firewall (if Windows prompts, allow Private networks; or allow TCP inbound on port 3001 in Windows Defender Firewall).

  
Open the game:
  
  

  
On your PC: http://localhost:3001/siege/

  
On the other phone/laptop (connected to the same Wi-Fi): http://192.168.1.42:3001/siege/ (replace with your IPv4 address).

  

  
Option 2 — Over the Internet (Quick Tunnel, No Hosting Needed)

  
Start the server locally:
  
powershell
cd C:\c_disk\Santa-successor\christmas-relic-siege\server
npm.cmd start

  

  
Expose port 3001 with a tunnel (e.g., ngrok http 3001 or cloudflared tunnel --url http://localhost:3001).

  
Share the HTTPS tunnel URL with /siege/ at the end (for example https://abc123.ngrok-free.app/siege/).
  
  

  
Because server/index.js serves both the game and WebSockets on the same origin, leaving WS_URL unset lets the remote browser automatically connect back to the tunnel's origin.

  

  
Option 3 — Deployed on a Cloud Host (Render / Railway / VPS)

Run the server from christmas-relic-siege/server/ (npm start) with these environment variables:


  
NODE_ENV=production

  
PORT=3001 (or the host's assigned PORT)

  
WS_URL=wss://your-domain.com (public WebSocket/HTTPS URL served via /siege/config.js)

  
CLIENT_URL=https://your-domain.com (needed if the frontend HTML is hosted on a different domain than the Node server)

  

Then both players simply open https://your-domain.com/siege/.

How They Join Your Match

  
On your device: enter PLAYER NAME, pick your champion and Solo Match or Team Match, and click Host multiplayer.

  
Read the 5-character ROOM CODE displayed in the lobby.

  
On the other device (same Wi-Fi IP or public/tunnel URL): enter a PLAYER NAME, choose a champion, type that ROOM CODE, and click Join.

  
Once everyone appears in the player list (at least 4 total participants including host bots, which default to 3), click Start match.



///    192.165.20.3

///   http://192.165.20.3:3001/siege/