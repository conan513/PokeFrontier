#!/usr/bin/env fish
set -l root (dirname (status -f))
cd $root
mkdir -p certs
openssl req -x509 -newkey rsa:3072 -nodes -days 365 \
  -keyout certs/key.pem \
  -out certs/cert.pem \
  -subj '/CN=pokefrontier-local' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:192.168.0.173'
chmod 600 certs/key.pem
printf 'Created certs/cert.pem and certs/key.pem\n'
