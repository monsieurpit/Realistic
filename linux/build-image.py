#!/usr/bin/env python3
"""Builds the Linux that runs inside PatOS Terminal (the `linux` command, 4.3): Alpine Linux 3.21 for x86 (32-bit), booted by
v86 in the browser. Run: python3 linux/build-image.py   (needs only Python 3 and an internet connection; no Docker, no root).

What it makes, in linux/image/:
  vmlinuz        Alpine's linux-virt kernel (6.12, 32-bit x86)
  initramfs.img  a tiny first stage (busybox-static + the 9p modules): it mounts the root file system v86 shares over virtio-9p
                 and hands over to /sbin/patos-init
  fs.json        the root file system's index (v86's "basefs" format, version 3)
  flat/          its files, one per content hash (fetched by v86 only when Linux reads them: most of them never are)
  SOURCES.txt    where every binary came from (Alpine's packages, with their versions), for the GPL and the other licenses

The root file system is Alpine's minirootfs plus bash (and readline/ncurses) and PatOS's start-up script. Everything else is
installed from inside, with `apk add` (Linux's internet goes through PatOS's server: linux-net.js). Files are taken from tar archives as they are (never
extracted on this computer), so owners, modes and device files stay right.
"""
import gzip, hashlib, io, json, os, shutil, sys, tarfile, time, urllib.request

ALPINE = 'https://dl-cdn.alpinelinux.org/alpine/v3.21'
ARCH = 'x86'
MINIROOTFS = 'alpine-minirootfs-3.21.9-x86.tar.gz'
KERNEL_PKG = 'linux-virt'
PACKAGES = ['busybox-static', 'bash', 'readline', 'ncurses-terminfo-base', 'libncursesw']
MODULES = ['kernel/fs/netfs/netfs.ko.gz', 'kernel/net/9p/9pnet.ko.gz', 'kernel/net/9p/9pnet_virtio.ko.gz', 'kernel/fs/9p/9p.ko.gz',
           'kernel/net/core/failover.ko.gz', 'kernel/drivers/net/net_failover.ko.gz', 'kernel/drivers/net/virtio_net.ko.gz']  # (the last three: the network card)
HASH_LENGTH = 10  # (v86's tools/fs2json.py: file names are the first 10 hex digits of the sha256)

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.cache')
OUT = os.path.join(HERE, 'image')

def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, name)
    if not os.path.exists(p):
        print('  downloading', url)
        with urllib.request.urlopen(url) as r, open(p + '.part', 'wb') as f: shutil.copyfileobj(r, f)
        os.rename(p + '.part', p)
    return p

def apkindex():
    p = fetch(ALPINE + '/main/' + ARCH + '/APKINDEX.tar.gz', 'APKINDEX-' + ARCH + '.tar.gz')
    txt = tarfile.open(p).extractfile('APKINDEX').read().decode()
    pk = {}
    for block in txt.split('\n\n'):
        d = dict(l.split(':', 1) for l in block.split('\n') if ':' in l)
        if 'P' in d: pk[d['P']] = d
    return pk

def apk(pk, name):
    v = pk[name]['V']; return fetch(ALPINE + '/main/' + ARCH + '/' + name + '-' + v + '.apk', name + '-' + v + '.apk'), v

# ---------------- PatOS's start-up script (PID 1 inside Linux) ----------------
PATOS_INIT = r'''#!/bin/sh
# PatOS Linux: PID 1. Mounts the usual file systems, then keeps a bash on the serial line that PatOS Terminal shows.
# When bash exits (`exit` in Linux), PatOS is told (an escape sequence it watches for) and gets its own shell back; Linux keeps
# running in the background until PatOS sends a line again (`linux` once more), so re-entering is instant.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/root TERM=xterm-256color LANG=C.UTF-8
mount -t proc proc /proc 2>/dev/null; mount -t sysfs sysfs /sys 2>/dev/null; mount -t devtmpfs devtmpfs /dev 2>/dev/null
mkdir -p /dev/pts /dev/shm; mount -t devpts devpts /dev/pts 2>/dev/null; mount -t tmpfs tmpfs /dev/shm 2>/dev/null
mount -t tmpfs -o mode=1777 tmpfs /tmp 2>/dev/null; mount -t tmpfs tmpfs /run 2>/dev/null
hostname -F /etc/hostname 2>/dev/null; ip link set lo up 2>/dev/null
# the internet, when PatOS gives Linux a network card: v86's network always gives 192.168.86.100, with its router and DNS
# (answered in the browser) at .1, so the address is set directly (instant; DHCP would also need the af_packet module)
if ip link set eth0 up 2>/dev/null; then
  ip addr add 192.168.86.100/24 dev eth0 2>/dev/null; ip route add default via 192.168.86.1 2>/dev/null
  grep -q '^nameserver' /etc/resolv.conf 2>/dev/null || echo 'nameserver 192.168.86.1' > /etc/resolv.conf
fi
[ -x /etc/patos-boot.sh ] && /etc/patos-boot.sh
cd /root
# Four serial lines (ttyS0-3), so up to four Terminal tabs can each have a Linux shell at the same time. On each line: say
# "up", wait for PatOS to send the tab's size (one line, not echoed), start bash, and when bash ends, write everything out
# (PatOS saves Linux's files then) and say "exit"; then wait for the next tab.
serve() {
  T=/dev/$1; FIRST=1
  while true; do
    stty -F $T -echo 2>/dev/null
    printf '\033]777;patos-linux;up\007' > $T
    read -r SIZE < $T
    stty -F $T $SIZE echo 2>/dev/null
    [ $FIRST = 1 ] && cat /etc/motd > $T; FIRST=0
    printf '\033]777;patos-linux;ready\007' > $T
    setsid -c /bin/bash -l < $T > $T 2>&1
    sync
    printf '\033]777;patos-linux;exit\007' > $T
  done
}
for p in ttyS1 ttyS2 ttyS3; do serve $p & done
serve ttyS0
'''
INITRAMFS_INIT = r'''#!/bin/busybox sh
/bin/busybox mkdir -p /proc /dev /newroot
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t devtmpfs devtmpfs /dev
for m in netfs 9pnet 9pnet_virtio 9p; do /bin/busybox insmod /lib/modules/$m.ko || echo "patos: could not load $m"; done
for m in failover net_failover virtio_net; do /bin/busybox insmod /lib/modules/$m.ko 2>&1 | /bin/busybox grep -v "File exists"; done  # (no network card when PatOS gives none: fine)
if ! /bin/busybox mount -t 9p host9p /newroot -o trans=virtio,version=9p2000.L,cache=loose,msize=512000; then
  echo "patos: the root file system could not be mounted"; exec /bin/busybox sh
fi
/bin/busybox umount /proc; /bin/busybox umount /dev
exec /bin/busybox switch_root /newroot /sbin/patos-init
'''
BASHRC = r'''# PatOS Linux
PS1='\[\e[1;32m\]\u@linux\[\e[0m\] \[\e[1;34m\]\w\[\e[0m\] \$ '
alias ls='ls --color=auto' ll='ls -l' la='ls -A'
export EDITOR=vi PAGER=less
export OLLAMA_HOST=http://192.168.86.1:11434 OPENAI_BASE_URL=http://192.168.86.1:11434/v1 OPENAI_API_KEY=patos
'''
APT = r'''#!/bin/sh
# apt, for people used to Debian and Ubuntu: Alpine's package manager is apk, and this passes the usual commands to it.
cmd=$1; [ $# -gt 0 ] && shift
y=""; set -- $(for a in "$@"; do case "$a" in -y|--yes|--assume-yes|-q|--quiet|--no-install-recommends) ;; *) printf '%s ' "$a" ;; esac; done)
case "$cmd" in
  update) exec apk update ;;
  upgrade|full-upgrade|dist-upgrade) exec apk upgrade ;;
  install) [ $# -eq 0 ] && { echo "apt install <package>…" >&2; exit 1; }; echo "(Alpine Linux: apk add $*)"; exec apk add "$@" ;;
  remove|purge|autoremove) [ $# -eq 0 ] && exit 0; exec apk del "$@" ;;
  search) exec apk search "$@" ;;
  show|info|policy) exec apk info -a "$@" ;;
  list) [ "$1" = "--installed" ] && exec apk info; exec apk list "$@" ;;
  ''|-h|--help|help) echo "apt (PatOS Linux is Alpine Linux, whose package manager is apk):"; echo "  apt update | upgrade | install <pkg> | remove <pkg> | search <word> | show <pkg> | list --installed"; echo "Some Debian names differ on Alpine: build-essential is build-base, python3-pip is py3-pip." ;;
  *) echo "apt: '$cmd' isn't known here; apk is Alpine's package manager (apk --help)" >&2; exit 1 ;;
esac
'''
SUDO = r'''#!/bin/sh
# sudo: you are already root in PatOS Linux, so it just runs the command (accepting sudo's usual options).
while [ $# -gt 0 ]; do case "$1" in -E|-H|-S|-n|-k|-i|-s|--preserve-env|--preserve-env=*) shift ;; -u) shift 2 ;; --) shift; break ;; *) break ;; esac; done
[ $# -eq 0 ] && exec /bin/bash -l
exec "$@"
'''
HOSTS = '''127.0.0.1\tlocalhost linux
::1\t\tlocalhost
192.168.86.1\tpatos host.patos ollama
'''
MOTD = '''Welcome to Linux in PatOS: Alpine Linux 3.21 (x86, 32-bit), running in your browser.
  apk add <package>   install software (nano, git, python3, gcc, curl...; apt works too)
  ollama run llama3.2:1b   AI models with llama.cpp, on this device (also llama-cli, llama-server)
  exit                back to PatOS's shell (Linux keeps running)
'''

def tarinfo(name, data=b'', mode=0o644, kind=tarfile.REGTYPE, link=''):
    ti = tarfile.TarInfo(name); ti.mode = mode; ti.type = kind; ti.mtime = int(time.time()); ti.uid = ti.gid = 0; ti.uname = ti.gname = 'root'
    if kind == tarfile.REGTYPE: ti.size = len(data)
    if link: ti.linkname = link
    return ti

def build():
    pk = apkindex(); sources = []
    # ---- the root file system, as one tar: minirootfs, then the packages, then PatOS's files (later ones win) ----
    entries = {}  # path -> (TarInfo, bytes or None)
    def clean(n):
        while n.startswith('./'): n = n[2:]
        return n.rstrip('/')
    def add(ti, data):
        name = clean(ti.name)
        if name in ('', '.'): return
        if '/' not in name and (name.startswith('.SIGN') or name == '.PKGINFO' or name.startswith('.pre-') or name.startswith('.post-') or name.startswith('.trigger')): return  # (apk's control files)
        ti.name = name
        if ti.islnk(): ti.linkname = clean(ti.linkname)
        entries[name] = (ti, data)
    rf = fetch(ALPINE + '/releases/' + ARCH + '/' + MINIROOTFS, MINIROOTFS); sources.append('minirootfs ' + MINIROOTFS)
    with tarfile.open(rf, 'r:gz') as t:
        for m in t.getmembers(): add(m, t.extractfile(m).read() if m.isfile() else None)
    for name in PACKAGES:
        p, v = apk(pk, name); sources.append(name + ' ' + v)
        with tarfile.open(p, 'r:gz') as t:
            for m in t.getmembers(): add(m, t.extractfile(m).read() if m.isfile() else None)
    for path, data, mode in [('sbin/patos-init', PATOS_INIT.encode(), 0o755), ('root/.bashrc', BASHRC.encode(), 0o644),
                             ('root/.bash_profile', b'[ -f ~/.bashrc ] && . ~/.bashrc\n', 0o644), ('etc/motd', MOTD.encode(), 0o644),
                             ('etc/hostname', b'linux\n', 0o644), ('etc/hosts', HOSTS.encode(), 0o644),
                             ('usr/local/bin/ollama', open(os.path.join(HERE, 'ollama.sh'), 'rb').read(), 0o755),
                             ('usr/local/bin/apt', APT.encode(), 0o755), ('usr/local/bin/apt-get', APT.encode(), 0o755), ('usr/local/bin/sudo', SUDO.encode(), 0o755)]:
        add(tarinfo(path, data, mode), data)
    for ln in ['llama-cli', 'llama-server', 'llama']: add(tarinfo('usr/local/bin/' + ln, kind=tarfile.SYMTYPE, mode=0o777, link='ollama'), None)
    # bash as root's shell
    if 'etc/passwd' in entries:
        ti, data = entries['etc/passwd']; data = data.replace(b'root:x:0:0:root:/root:/bin/sh', b'root:x:0:0:root:/root:/bin/bash'); ti.size = len(data); entries['etc/passwd'] = (ti, data)
    # parents before children (v86's fs2json walks the tar in order)
    names = sorted(entries, key=lambda n: (n.count('/'), n))
    # ---- v86's basefs: fs.json + flat/<hash>.bin ----
    # (flat/ keeps the files of earlier builds: they are named by their content, and Linux files saved on a device may still
    #  point at them after an update)
    os.makedirs(os.path.join(OUT, 'flat'), exist_ok=True)
    S_IFLNK, S_IFREG, S_IFDIR = 0xA000, 0x8000, 0x4000
    root = []; by_path = {'': root}; total = 0; files = 0
    for n in names:
        ti, data = entries[n]
        parent = n.rsplit('/', 1)[0] if '/' in n else ''
        if parent not in by_path:  # (a folder only implied by its files)
            raise SystemExit('missing parent folder for ' + n)
        obj = [n.rsplit('/', 1)[-1], ti.size, int(ti.mtime), ti.mode, ti.uid, ti.gid, None]
        if ti.isdir(): obj[3] |= S_IFDIR; obj[6] = []; by_path[n] = obj[6]
        elif ti.issym(): obj[3] |= S_IFLNK; obj[6] = ti.linkname
        elif ti.islnk(): data = entries[ti.linkname][1]; ti.size = len(data); obj[1] = len(data); obj[3] |= S_IFREG
        if ti.isfile() or ti.islnk():
            obj[3] |= S_IFREG; h = hashlib.sha256(data).hexdigest(); fn = h[:HASH_LENGTH] + '.bin'; obj[6] = fn
            p = os.path.join(OUT, 'flat', fn)
            if not os.path.exists(p):
                with open(p, 'wb') as f: f.write(data)
            total += len(data); files += 1
        elif not (ti.isdir() or ti.issym()):
            continue  # (device files and fifos: devtmpfs gives Linux its own /dev)
        by_path[parent].append(obj)
    with open(os.path.join(OUT, 'fs.json'), 'w') as f: json.dump({'fsroot': root, 'version': 3, 'size': total}, f, separators=(',', ':'))
    # ---- the kernel, and the first stage (initramfs: a gzip'd newc cpio) ----
    kp, kv = apk(pk, KERNEL_PKG); sources.append(KERNEL_PKG + ' ' + kv)
    with tarfile.open(kp, 'r:gz') as t:
        kernel = t.extractfile('boot/vmlinuz-virt').read()
        kdir = [m.name for m in t.getmembers() if m.name.startswith('lib/modules/') and m.name.count('/') == 2][0]
        mods = {m.split('/')[-1].replace('.ko.gz', ''): gzip.decompress(t.extractfile(kdir + '/' + m).read()) for m in MODULES}
    with open(os.path.join(OUT, 'vmlinuz'), 'wb') as f: f.write(kernel)
    bp, _ = apk(pk, 'busybox-static')
    with tarfile.open(bp, 'r:gz') as t: busybox = t.extractfile('bin/busybox.static').read()
    cpio = io.BytesIO(); ino = [1]
    def c(name, data=b'', mode=0o100644):
        hdr = '070701' + ''.join('%08X' % x for x in [ino[0], mode, 0, 0, 1, 0, len(data), 0, 0, 0, 0, len(name) + 1, 0]); ino[0] += 1
        cpio.write(hdr.encode() + name.encode() + b'\0'); cpio.write(b'\0' * ((4 - cpio.tell() % 4) % 4))
        cpio.write(data); cpio.write(b'\0' * ((4 - cpio.tell() % 4) % 4))
    for d in ['bin', 'dev', 'proc', 'newroot', 'lib', 'lib/modules']: c(d, mode=0o040755)
    c('dev/console', mode=0o020600)
    c('init', INITRAMFS_INIT.encode(), 0o100755); c('bin/busybox', busybox, 0o100755); c('bin/sh', b'busybox', 0o120777)
    for k, v in mods.items(): c('lib/modules/' + k + '.ko', v)
    c('TRAILER!!!', mode=0)
    with open(os.path.join(OUT, 'initramfs.img'), 'wb') as f: f.write(gzip.compress(cpio.getvalue(), 9))
    with open(os.path.join(OUT, 'SOURCES.txt'), 'w') as f:
        f.write('PatOS Linux (built by linux/build-image.py) is made of these Alpine Linux ' + ALPINE.split('/')[-1] + ' (' + ARCH + ') files, unchanged:\n')
        f.write('\n'.join('  ' + s for s in sources) + '\n')
        f.write('Their source code: https://gitlab.alpinelinux.org/alpine/aports (the ' + ALPINE.split('/')[-1] + '-stable branch). Each package keeps its own license\n(the kernel and busybox: GPL-2.0; bash and readline: GPL-3.0; musl: MIT; ncurses: MIT-style).\n')
    size = sum(os.path.getsize(os.path.join(OUT, 'flat', x)) for x in os.listdir(os.path.join(OUT, 'flat')))
    print('PatOS Linux: kernel %.1f MB, initramfs %.1f MB, root file system %d files, %.1f MB (%d unique)' % (len(kernel) / 1e6, os.path.getsize(os.path.join(OUT, 'initramfs.img')) / 1e6, files, size / 1e6, len(os.listdir(os.path.join(OUT, 'flat')))))

if __name__ == '__main__':
    build()
