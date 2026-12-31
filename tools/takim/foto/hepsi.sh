# bütün üretim, sırayla: hepsi.sh <takim klasörü>
T=$1; cd ~/w/f && python3 doku3.py $T >/tmp/u1.log 2>&1 && (python3 desen3.py $T >/tmp/u2.log 2>&1 & cd ~/w/b && python3 bot2.py gelen/bot.glb $T >/tmp/u3.log 2>&1 && cd ~/w/k && python3 kask3.py $T >/tmp/u4.log 2>&1; wait); tail -qn1 /tmp/u[1-4].log
