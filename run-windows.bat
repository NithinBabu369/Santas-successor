@echo off
rem Cinevva game launcher
rem This game uses JavaScript module imports, which browsers block when you open
rem index.html directly (file://). This script starts a small local web server
rem using a tool you already have (Python, PHP, or Node) and opens the game.
setlocal
set PORT=8000
cd /d "%~dp0"
set "URL=http://localhost:%PORT%/"

where python >nul 2>&1 && (
  start "" "%URL%"
  python -m http.server %PORT%
  goto :end
)
where py >nul 2>&1 && (
  start "" "%URL%"
  py -3 -m http.server %PORT%
  goto :end
)
where php >nul 2>&1 && (
  start "" "%URL%"
  php -S localhost:%PORT%
  goto :end
)
where npx >nul 2>&1 && (
  start "" "%URL%"
  npx --yes http-server -p %PORT%
  goto :end
)
echo No local web server found.
echo Please install Python 3, PHP, or Node.js, then run this script again.
pause
:end
