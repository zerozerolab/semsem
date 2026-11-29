#!/bin/sh
# semsem 전체 테스트. 사용: sh tests/run_all.sh <앱폴더> [기준.json]
# 1) 기능 테스트(func_*.py): 오류 없이 끝나는지  2) golden.py: 기준과 화면·인쇄 결과가 같은지
DIR=${1:-.}; REF=${2:-tests/golden_base.json}
(cd "$DIR" && python3 -m http.server 8765 >/dev/null 2>&1) & SRV=$!; sleep 1
export SEMSEM_URL=http://localhost:8765/index.html
for f in tests/func_*.py; do printf "%s: " "$f"; timeout 120 python3 "$f" 2>&1 | tail -1; done
kill $SRV
python3 tests/golden.py "$DIR" --check "$REF"
