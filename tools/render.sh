set -e
g++ -std=c++17 -fopenmp -ffast-math -O3 -march=native tools/sky.cpp -o /tmp/sky
OMP_NUM_THREADS=7 /tmp/sky "$1" >/tmp/sky.rgb
convert -size "$1"x"$(($1/4))" -depth 8 rgb:/tmp/sky.rgb -sampling-factor 4:4:4 -quality 95 dist/sky%d.jpg
