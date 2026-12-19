#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "İlk çalıştırma: paketler yükleniyor..."
  npm install
fi
node server.js
