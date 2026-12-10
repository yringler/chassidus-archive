#!/bin/bash
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
D="$(cd "$(dirname "$0")/.." && pwd)/raw/rest-media"   # gitignored working dir
mkdir -p "$D"
F="id,date,modified,slug,link,title,mime_type,media_details,post,source_url,author,caption"
for p in $(seq 1 106); do
  [ -s $D/p$p.json ] && continue
  curl -sS -A "$UA" --max-time 60 -o $D/p$p.json "https://otzerhachassidus.com/wp-json/wp/v2/media?per_page=100&page=$p&orderby=id&order=asc&_fields=$F" || echo "fail $p"
  sleep 1.2
done
echo done
