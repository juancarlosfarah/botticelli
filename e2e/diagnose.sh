# diagnose.sh <pid of the app>: what a hanging app waits for
D=quit/hung-$1
mkdir -p "$D"
ps -ef --forest > "$D/ps.txt"
for t in /proc/"$1"/task/*; do echo "$(basename "$t") $(cat "$t/comm") $(sudo cat "$t/wchan" 2>/dev/null)"; done > "$D/threads.txt"
sudo ss -tanp > "$D/sockets.txt"
sudo gdb -p "$1" -batch -ex 'set pagination off' -ex 'thread apply all bt 30' > "$D/gdb.txt" 2>&1
