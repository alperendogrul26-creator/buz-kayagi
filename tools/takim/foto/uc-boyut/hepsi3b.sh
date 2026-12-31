#!/bin/bash
# kalan eşyalar, sırayla: bash hepsi3b.sh <takim klasörü>/ <a006a44'teki takim klasörü>/   (kask3.py'den sonra çalışır)
cd "$(dirname "$0")"; for f in tam gozluk bere pelus baton mohawk maske3b el_yaris; do echo "== $f"; python3 $f.py "$1" "$2" | tail -2; done
