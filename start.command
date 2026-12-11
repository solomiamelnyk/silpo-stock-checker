#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js не знайдено. Встановіть Node 18+ з https://nodejs.org"
  read -n 1 -s -r -p "Натисніть будь-яку клавішу…"
  exit 1
fi
(sleep 1.5; open http://localhost:3000) &
node server.js
