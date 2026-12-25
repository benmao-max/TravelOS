# 來源:npm 的 @geo-maps/countries-land-100m(OpenStreetMap 資料,ODbL)。放在 /tmp/gm/100m 後依序執行
python3 dump.py && python3 -c "import json;open('/tmp/gm/names.txt','w').write('\n'.join(json.load(open('/tmp/gm/names.json'))))"
g++ -O3 -std=c++17 -o tile tile.cpp
# 誤差(度)、小島最小邊長、北方多島國家的最小邊長、一格幾度、座標單位(1/100000 度)、輸出、湖泊最小邊長
./tile .012 .035 .11 15 200 L1.txt .3
./tile .0035 .010 .03 5 50 L2.txt .08
./tile .0015 .0025 .012 2.5 20 L3.txt .02
python3 pack.py
