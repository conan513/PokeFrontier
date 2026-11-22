import json
import urllib.request

with open('/tmp/roms.json') as f:
    data = json.load(f)
print(len(data['files']))
for item in data['files']:
    url = 'http://127.0.0.1:8082' + item['url']
    with urllib.request.urlopen(url) as response:
        print(item['name'], response.status, response.headers.get('Content-Length'), response.read(16).hex())
