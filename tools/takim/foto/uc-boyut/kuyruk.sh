#!/bin/bash
# kuyruk klasöründeki .is dosyalarını (içinde komut) sırayla çalıştırır; "dur" dosyası gelince biter
cd ~/w/u3/kuyruk
while [ ! -e dur ]; do
  if pgrep -f "kod3d/resim.py" >/dev/null && [ ! -e ../resimle ]; then sleep 5; continue; fi
  f=$(ls *.is 2>/dev/null | head -1); if [ -z "$f" ]; then sleep 4; continue; fi
  mv "$f" "${f%.is}.calisiyor"; echo "$(date +%H:%M:%S) $f"; timeout 2400 bash "${f%.is}.calisiyor" > "../m/${f%.is}.log" 2>&1; echo "$(date +%H:%M:%S) bitti $f $?"; mv "${f%.is}.calisiyor" "${f%.is}.tamam"
done
