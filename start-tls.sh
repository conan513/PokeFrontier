#!/usr/bin/env fish
cd (dirname (status -f))
set -lx PORT 8443
set -lx HOST 0.0.0.0
set -lx TLS_CERT certs/cert.pem
set -lx TLS_KEY certs/key.pem
npm start
