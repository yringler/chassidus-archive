# sample random item ids 1..50000
for i in $(shuf -i 1-50500 -n 80 --random-source=<(yes)); do
 code=$(curl -s --compressed -o /tmp/claude-0/s/544513536175/scratchpad/chassidus/data/probe_$i.json -w "%{http_code}" "https://json.heichalapp.com/items/$i"); echo "$i $code"; sleep 0.4; done
