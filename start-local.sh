#!/usr/bin/env fish
set -l root (dirname (status -f))
cd $root
set -lx PORT 8082
set -lx HOST 0.0.0.0
npm start &
echo $last_pid > server.pid
fish -c 'while not curl -fsS http://127.0.0.1:8082/api/stats >/dev/null; sleep 1; end'
xdg-open http://127.0.0.1:8082/ >/dev/null 2>&1 &
