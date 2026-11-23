#!/usr/bin/env fish
cd (dirname (status -f))
set -lx PORT 8090
set -lx HOST 0.0.0.0
set -lx TLS_CERT /etc/letsencrypt/live/91.146.159.189/fullchain.pem
set -lx TLS_KEY /etc/letsencrypt/live/91.146.159.189/privkey.pem
npm start
