/* PatOS firmware: what makes PatOS start like a real operating system (all of it pretend: nothing here touches the device).
   - /System: PatOS's system folder. You can't open, change or delete it, except with sudo in the Terminal.
   - Deleting it (sudo rm -rf /System): PatOS freezes, restarts, can't find its system ("PatOS might have been deleted from this
     device"), and offers to reinstall. Reinstalling erases PatOS and starts it fresh (setup again), and /System is back. Before
     erasing, a copy of your files and settings is kept on this device (outside PatOS's own storage) and offered back after setup,
     so a reinstall never loses your work.
   - Startup keys, held while PatOS starts: R Recovery, Shift Safe Mode, V verbose boot (the boot log instead of the logo),
     Alt/Option the startup disk picker. Also from the Terminal: reboot --recovery / --safe / --verbose.
   - Recovery: restore a snapshot, reinstall PatOS, Disk Utility (First Aid), a Terminal (resetpassword, csrutil), restart.
   - Kernel panic (sudo kill 1), and the real restart and shut down sequences.
   The state that must survive a restart (or a reinstall) is in localStorage "patos-fw", outside PatOS's own data. */
(function () {
  'use strict';
  const { h } = PatOS;
  const T = (s) => PatOS.t(s);
  const KEY = 'patos-fw', RESCUE_DB = 'patos-rescue';
  const fw = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const setFw = (o) => { try { if (o && Object.keys(o).length) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch (e) {} };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const reload = () => { PatOS._leaving = true; location.reload(); };

  /* ---------- startup keys (held keys repeat, so they are seen as soon as PatOS listens) ---------- */
  const held = new Set(), t0 = Date.now();
  const onKey = (e) => { if (Date.now() - t0 > 5000) return; const k = e.key; if (k === 'Shift') held.add('shift'); else if (k === 'Alt') held.add('alt'); else if (/^r$/i.test(k)) held.add('r'); else if (/^v$/i.test(k)) held.add('v'); };
  addEventListener('keydown', onKey, true); setTimeout(() => removeEventListener('keydown', onKey, true), 5000);


  /* ---------- /System ---------- */
  const v = () => PatOS.version || '3';

  /* ---------- /System/Kernel: the reference kernel sources (C, headers, linker script, Makefile) ---------- */
  // Real, readable code that documents how each PatOS kernel subsystem is designed. It is not compiled: PatOS runs in the browser.
  const KERNEL_REV = 12; // bump when these files change: existing installs get the new copies (see ensureSystem)
  const KERNEL_SOURCES = () => ({
    "kernel.ld": `/* Linker script for the PatOS kernel reference image. */
ENTRY(patos_kernel_entry)
SECTIONS
{
    . = 0xFFFFFFFF80000000;
    .text   : ALIGN(4096) { *(.text.entry) *(.text .text.*) }
    .rodata : ALIGN(4096) { *(.rodata .rodata.*) }
    .data   : ALIGN(4096) { *(.data .data.*) }
    .bss    : ALIGN(4096) { __bss_start = .; *(.bss .bss.*) *(COMMON) __bss_end = .; }
    /DISCARD/ : { *(.comment) *(.eh_frame) }
}
`,
    "Makefile": `# Reference build description for the PatOS kernel sources.
# The browser runtime does not compile these files; they document the design of each subsystem.
CC      ?= clang
ARCH    := x86_64
CFLAGS  := -std=c11 -ffreestanding -fno-builtin -fno-stack-protector -Wall -Wextra -Werror -O2 -target $(ARCH)-unknown-none
SUBDIRS := Boot Drivers Filesystem Interrupts IPC Lib Memory Scheduler Security Syscalls Tracing
SRCS    := $(foreach d,$(SUBDIRS),$(wildcard $(d)/*.c))
OBJS    := $(SRCS:.c=.o)

all: patos-kernel

patos-kernel: $(OBJS)
	$(CC) $(CFLAGS) -nostdlib -Wl,-T,kernel.ld -o $@ $(OBJS)

%.o: %.c $(wildcard Include/*.h)
	$(CC) $(CFLAGS) -c $< -o $@

clean:
	rm -f $(OBJS) patos-kernel

.PHONY: all clean
`,
    "patos-kernel": `# patos-kernel: linked kernel image description (reference build output)
# Produced by \`make\` in /System/Kernel from the sources in this folder.
.section .text.entry
.global patos_kernel_entry
patos_kernel_entry:
    cli                              # no interrupts until the IRQ table exists
    mov   $boot_stack_top, %rsp      # temporary boot stack
    xor   %rbp, %rbp
    mov   %rdi, %r12                 # boot_info pointer from the firmware
    lea   __bss_start(%rip), %rdi    # clear .bss
    lea   __bss_end(%rip), %rcx
    sub   %rdi, %rcx
    xor   %eax, %eax
    rep   stosb
    mov   %r12, %rdi
    call  patos_kernel_main
    test  %eax, %eax
    jnz   .Lhalt
    sti
.Lidle:
    hlt                              # the scheduler wakes the CPU on the next tick
    jmp   .Lidle
.Lhalt:
    cli
    hlt
    jmp   .Lhalt

.section .bss
.align 4096
boot_stack:      .skip 16384
boot_stack_top:
`,
    "Boot": {
      "main.c": `/* patos_kernel_main: the order in which a PatOS kernel brings itself up. */
#include "../Include/types.h"
#include "../Scheduler/task.h"

extern void printk(int level, const char *fmt, ...);
extern void buddy_init(void *map, u32 npages);
extern void timer_init(void);
extern void sched_init(void);
extern void vfs_init(void);
extern void bus_init(void);
extern int driver_probe_all(void);
extern void random_seed(const u8 *entropy, size_t len);
extern u32 crc32(const void *data, size_t len);
extern void panic(const char *reason);

struct boot_info { const char *version; u32 pages; const u8 *entropy; u32 entropy_len; u32 flags; void *page_map; };
#define BOOT_SAFE    BIT(0)
#define BOOT_VERBOSE BIT(1)
#define BOOT_RECOVERY BIT(2)

int patos_kernel_main(const struct boot_info *bi) {
    printk(6, "PatOS kernel %s starting", bi->version);
    random_seed(bi->entropy, bi->entropy_len);
    buddy_init(bi->page_map, bi->pages);
    printk(6, "memory: %u pages (%u MiB)", bi->pages, bi->pages >> 8);
    timer_init();
    sched_init();
    vfs_init();
    bus_init();

    int failed = driver_probe_all();
    if (failed && !(bi->flags & BOOT_SAFE)) printk(4, "boot: %d driver(s) did not start", failed);

    struct task *launchd = task_create("launchd", CLASS_SYSTEM, NULL);       /* pid 1 */
    if (!launchd || launchd->pid != 1) panic("launchd did not get pid 1");
    task_create("kernel_task", CLASS_KERNEL, NULL);
    task_create("windowserver", CLASS_SYSTEM, launchd);
    if (!(bi->flags & BOOT_SAFE)) { task_create("spotlightd", CLASS_BACKGROUND, launchd); task_create("syncd", CLASS_BACKGROUND, launchd); }
    task_create("loginwindow", CLASS_FOREGROUND, launchd);
    printk(6, "boot: handing off to launchd");
    return 0;
}
`,
      "panic.c": `/* Kernel panic: stop the scheduler, record a report, and ask the firmware to show the crash screen. */
#include "../Include/types.h"

extern void printk(int level, const char *fmt, ...);
extern u64 patos_uptime_ms(void);
extern size_t printk_read(char *out, size_t max);
extern void firmware_show_panic(const char *reason, u64 uptime_ms, const char *log, size_t log_len);

#define PANIC_LOG_TAIL 2048
static bool panicking;

void panic(const char *reason) {
    char tail[PANIC_LOG_TAIL];
    if (panicking) for (;;) { }                  /* a second panic while reporting: give up */
    panicking = true;
    printk(0, "Kernel panic: %s", reason);
    size_t n = printk_read(tail, sizeof tail - 1);
    tail[n] = 0;
    firmware_show_panic(reason, patos_uptime_ms(), tail, n);
    for (;;) { }                                 /* the firmware restarts PatOS after the report is saved */
}

#define BUG_ON(cond) do { if (cond) panic("BUG: " #cond); } while (0)
`
    },
    "Drivers": {
      "driver.c": `/* Driver registry: browser-backed devices register here and are probed in priority order. */
#include "../Include/types.h"
#include "../Include/list.h"

extern void printk(int level, const char *fmt, ...);

struct driver {
    const char *name;
    int priority;                 /* lower probes first */
    bool required;
    int (*probe)(void);
    void (*remove)(void);
    bool bound;
    struct list_head link;
};

static LIST_HEAD(drivers);

void driver_register(struct driver *d) {
    struct list_head *pos;
    list_for_each(pos, &drivers) {                       /* keep the list sorted by priority */
        struct driver *o = list_entry(pos, struct driver, link);
        if (o->priority > d->priority) { list_add_tail(&d->link, pos); return; }
    }
    list_add_tail(&d->link, &drivers);
}

/* Returns the number of drivers that failed; a failing required driver stops boot. */
int driver_probe_all(void) {
    int failed = 0;
    struct list_head *pos;
    list_for_each(pos, &drivers) {
        struct driver *d = list_entry(pos, struct driver, link);
        int r = d->probe ? d->probe() : 0;
        if (r < 0) {
            printk(d->required ? 3 : 4, "driver: %s failed to start (%d)", d->name, r);
            failed++;
            if (d->required) return failed;
        } else { d->bound = true; printk(6, "driver: %s ready", d->name); }
    }
    return failed;
}

void driver_remove_all(void) {
    struct list_head *pos;
    for (pos = drivers.prev; pos != &drivers; pos = pos->prev) {   /* reverse order on shutdown */
        struct driver *d = list_entry(pos, struct driver, link);
        if (d->bound && d->remove) d->remove();
        d->bound = false;
    }
}
`
    },
    "Filesystem": {
      "vfs.c": `/* Path lookup, file creation and descriptor I/O over the in-memory inode tree. */
#include "vfs.h"
#include "../Scheduler/task.h"
#include "../Syscalls/syscall.h"

extern void *kmem_cache_alloc(void *cache);
extern void kmem_cache_free(void *cache, void *p);
extern int strcmp(const char *a, const char *b);
extern int strncmp(const char *a, const char *b, size_t n);
extern size_t strlcpy(char *dst, const char *src, size_t size);
extern void *memcpy(void *dst, const void *src, size_t n);
extern void *inode_cache, *file_cache;
extern u64 patos_uptime_ms(void);
extern bool sip_enabled(void);

static struct inode root_inode;
static u64 next_ino = 2;

void vfs_init(void) {
    root_inode.ino = 1; root_inode.type = INODE_DIR; root_inode.mode = 0755; root_inode.nlink = 2;
    root_inode.name[0] = '/'; root_inode.parent = &root_inode;
    list_init(&root_inode.children);
}

static struct inode *child_named(struct inode *dir, const char *name, size_t len) {
    struct list_head *pos;
    list_for_each(pos, &dir->children) {
        struct inode *c = list_entry(pos, struct inode, sibling);
        if (strncmp(c->name, name, len) == 0 && c->name[len] == 0) return c;
    }
    return NULL;
}

/* Resolves an absolute path component by component, handling "." and "..". */
struct inode *vfs_lookup(const char *path) {
    struct inode *cur = &root_inode;
    if (!path || path[0] != '/') return NULL;
    while (*path) {
        while (*path == '/') path++;
        if (!*path) break;
        const char *end = path;
        while (*end && *end != '/') end++;
        size_t len = (size_t)(end - path);
        if (cur->type != INODE_DIR) return NULL;
        if (len == 1 && path[0] == '.') { /* stay */ }
        else if (len == 2 && path[0] == '.' && path[1] == '.') cur = cur->parent;
        else if (!(cur = child_named(cur, path, len))) return NULL;
        path = end;
    }
    return cur;
}

bool vfs_is_protected(const struct inode *node) {
    for (; node && node != &root_inode; node = node->parent)
        if (node->parent == &root_inode && strcmp(node->name, "System") == 0) return sip_enabled();
    return false;
}

struct inode *vfs_create(const char *path, enum inode_type type, u32 mode) {
    const char *slash = path, *p;
    for (p = path; *p; p++) if (*p == '/') slash = p;
    char dir[PATOS_PATH_MAX];
    size_t dlen = (size_t)(slash - path);
    if (dlen >= sizeof dir) return NULL;
    memcpy(dir, path, dlen); dir[dlen] = 0;
    struct inode *parent = vfs_lookup(dlen ? dir : "/");
    if (!parent || parent->type != INODE_DIR) return NULL;
    if (child_named(parent, slash + 1, (size_t)(p - slash - 1))) return NULL;
    struct inode *n = kmem_cache_alloc(inode_cache);
    if (!n) return NULL;
    n->ino = next_ino++; n->type = type; n->mode = mode; n->nlink = 1; n->parent = parent;
    n->mtime_ms = patos_uptime_ms();
    strlcpy(n->name, slash + 1, sizeof n->name);
    list_init(&n->children);
    list_add_tail(&n->sibling, &parent->children);
    return n;
}

static int fd_alloc(struct task *t, struct file *f) {
    for (int fd = 3; fd < PATOS_MAX_FDS; fd++) if (!t->fds[fd]) { t->fds[fd] = f; return fd; }
    return -EMFILE;
}

int vfs_open(struct task *t, const char *path, int flags) {
    struct inode *n = vfs_lookup(path);
    bool writing = (flags & (O_WRONLY | O_RDWR | O_CREAT | O_TRUNC)) != 0;
    if (!n) {
        if (!(flags & O_CREAT)) return -ENOENT;
        n = vfs_create(path, INODE_FILE, 0644);
        if (!n) return -ENOENT;
    }
    if (n->type == INODE_DIR && writing) return -EISDIR;
    if (writing && t->uid != 0 && vfs_is_protected(n)) return -EACCES;   /* System Integrity Protection */
    struct file *f = kmem_cache_alloc(file_cache);
    if (!f) return -ENOMEM;
    f->inode = n; f->flags = flags; f->refcount = 1;
    f->offset = (flags & O_APPEND) ? n->size : 0;
    int fd = fd_alloc(t, f);
    if (fd < 0) kmem_cache_free(file_cache, f);
    return fd;
}

int vfs_close(struct task *t, int fd) {
    if (fd < 0 || fd >= PATOS_MAX_FDS || !t->fds[fd]) return -EBADF;
    struct file *f = t->fds[fd];
    t->fds[fd] = NULL;
    if (--f->refcount == 0) kmem_cache_free(file_cache, f);
    return 0;
}

ssize_t vfs_read(struct task *t, int fd, void *buf, size_t n) {
    if (fd < 0 || fd >= PATOS_MAX_FDS || !t->fds[fd]) return -EBADF;
    struct file *f = t->fds[fd];
    if (f->inode->type == INODE_DIR) return -EISDIR;
    if (f->offset >= f->inode->size) return 0;
    size_t avail = (size_t)(f->inode->size - f->offset), take = MIN(n, avail);
    memcpy(buf, (char *)f->inode->data + f->offset, take);
    f->offset += take;
    return (ssize_t)take;
}

ssize_t vfs_write(struct task *t, int fd, const void *buf, size_t n) {
    if (fd < 0 || fd >= PATOS_MAX_FDS || !t->fds[fd]) return -EBADF;
    struct file *f = t->fds[fd];
    if (!(f->flags & (O_WRONLY | O_RDWR))) return -EBADF;
    extern int inode_resize(struct inode *node, u64 size);
    if (f->offset + n > f->inode->size) { int r = inode_resize(f->inode, f->offset + n); if (r < 0) return r; }
    memcpy((char *)f->inode->data + f->offset, buf, n);
    f->offset += n; f->inode->mtime_ms = patos_uptime_ms();
    return (ssize_t)n;
}

int vfs_mkdir(const char *path) { return vfs_create(path, INODE_DIR, 0755) ? 0 : -EEXIST; }

int vfs_unlink(const char *path) {
    struct inode *n = vfs_lookup(path);
    if (!n) return -ENOENT;
    if (vfs_is_protected(n)) return -EACCES;
    if (n->type == INODE_DIR && !list_empty(&n->children)) return -EINVAL;
    list_del(&n->sibling);
    kmem_cache_free(inode_cache, n);
    return 0;
}
`,
      "vfs.h": `/* Virtual file system: the layer between system calls and the PatOS file tree. */
#ifndef PATOS_VFS_H
#define PATOS_VFS_H
#include "../Include/types.h"
#include "../Include/list.h"

enum inode_type { INODE_FILE, INODE_DIR, INODE_LINK };

struct inode {
    u64 ino;
    enum inode_type type;
    u32 mode, uid, nlink;
    u64 size, mtime_ms;
    struct inode *parent;
    struct list_head children, sibling;
    char name[PATOS_NAME_MAX + 1];
    void *data;                       /* file contents, owned by the filesystem bridge */
};

struct file { struct inode *inode; u64 offset; int flags; u32 refcount; };

struct inode *vfs_lookup(const char *path);
struct inode *vfs_create(const char *path, enum inode_type type, u32 mode);
bool vfs_is_protected(const struct inode *node);

#endif /* PATOS_VFS_H */
`
    },
    "Include": {
      "list.h": `/* Intrusive doubly linked list, in the style used throughout the PatOS kernel. */
#ifndef PATOS_LIST_H
#define PATOS_LIST_H
#include "types.h"

struct list_head { struct list_head *next, *prev; };

#define LIST_HEAD_INIT(name) { &(name), &(name) }
#define LIST_HEAD(name) struct list_head name = LIST_HEAD_INIT(name)

static inline void list_init(struct list_head *h) { h->next = h; h->prev = h; }
static inline bool list_empty(const struct list_head *h) { return h->next == h; }

static inline void __list_add(struct list_head *n, struct list_head *prev, struct list_head *next) {
    next->prev = n; n->next = next; n->prev = prev; prev->next = n;
}
static inline void list_add(struct list_head *n, struct list_head *head) { __list_add(n, head, head->next); }
static inline void list_add_tail(struct list_head *n, struct list_head *head) { __list_add(n, head->prev, head); }
static inline void list_del(struct list_head *e) {
    e->prev->next = e->next; e->next->prev = e->prev;
    e->next = e->prev = NULL;
}
static inline void list_move_tail(struct list_head *e, struct list_head *head) { list_del(e); list_add_tail(e, head); }

#define list_entry(ptr, type, member) container_of(ptr, type, member)
#define list_first_entry(head, type, member) list_entry((head)->next, type, member)
#define list_for_each(pos, head) for (pos = (head)->next; pos != (head); pos = pos->next)
#define list_for_each_safe(pos, tmp, head) \\
    for (pos = (head)->next, tmp = pos->next; pos != (head); pos = tmp, tmp = pos->next)

#endif /* PATOS_LIST_H */
`,
      "spinlock.h": `/* Spinlocks. The browser runs PatOS on one thread, so these also document ordering rules. */
#ifndef PATOS_SPINLOCK_H
#define PATOS_SPINLOCK_H
#include "types.h"

typedef struct { volatile u32 locked; const char *name; u64 acquired; } spinlock_t;

#define SPINLOCK_INIT(n) { 0, (n), 0 }

static inline void spin_lock(spinlock_t *l) {
    while (__sync_lock_test_and_set(&l->locked, 1)) { /* spin until released */ }
    l->acquired++;
}
static inline bool spin_trylock(spinlock_t *l) {
    if (__sync_lock_test_and_set(&l->locked, 1)) return false;
    l->acquired++;
    return true;
}
static inline void spin_unlock(spinlock_t *l) { __sync_lock_release(&l->locked); }

#endif /* PATOS_SPINLOCK_H */
`,
      "types.h": `/* PatOS kernel: fixed-width types and helper macros. */
#ifndef PATOS_TYPES_H
#define PATOS_TYPES_H

typedef unsigned char      u8;
typedef unsigned short     u16;
typedef unsigned int       u32;
typedef unsigned long long u64;
typedef signed char        s8;
typedef signed short       s16;
typedef signed int         s32;
typedef signed long long   s64;
typedef u64                size_t;
typedef s64                ssize_t;
typedef s32                pid_t;
typedef u64                uptr_t;
typedef _Bool              bool;

#define true  1
#define false 0
#define NULL  ((void *)0)

#define ARRAY_SIZE(a)      (sizeof(a) / sizeof((a)[0]))
#define MIN(a, b)          ((a) < (b) ? (a) : (b))
#define MAX(a, b)          ((a) > (b) ? (a) : (b))
#define CLAMP(v, lo, hi)   (MIN(MAX((v), (lo)), (hi)))
#define ALIGN_UP(x, a)     (((x) + ((a) - 1)) & ~((a) - 1))
#define ALIGN_DOWN(x, a)   ((x) & ~((a) - 1))
#define BIT(n)             (1ULL << (n))
#define container_of(ptr, type, member) \\
    ((type *)((char *)(ptr) - __builtin_offsetof(type, member)))

#define PATOS_PAGE_SHIFT 12
#define PATOS_PAGE_SIZE  (1UL << PATOS_PAGE_SHIFT)
#define PATOS_MAX_PROCS  256
#define PATOS_MAX_FDS    64
#define PATOS_NAME_MAX   255
#define PATOS_PATH_MAX   1024

/* Error numbers, returned negated from system calls. */
#define EPERM    1
#define ENOENT   2
#define ESRCH    3
#define EIO      5
#define EBADF    9
#define EAGAIN  11
#define ENOMEM  12
#define EACCES  13
#define EEXIST  17
#define ENOTDIR 20
#define EISDIR  21
#define EINVAL  22
#define EMFILE  24
#define ENOSPC  28
#define ENOSYS  38

#endif /* PATOS_TYPES_H */
`
    },
    "Interrupts": {
      "irq.c": `/* Interrupt dispatch. Browser events (keyboard, pointer, network) are turned into IRQs. */
#include "../Include/types.h"

#define NR_IRQS 32
enum { IRQ_TIMER, IRQ_KEYBOARD, IRQ_POINTER, IRQ_TOUCH, IRQ_AUDIO, IRQ_NETWORK, IRQ_STORAGE, IRQ_DISPLAY, IRQ_VISIBILITY };

typedef void (*irq_handler_t)(u32 irq, void *dev);
struct irq_action { irq_handler_t handler; void *dev; const char *name; u64 count; bool masked; };

static struct irq_action irq_table[NR_IRQS];
static u64 spurious;

int irq_register(u32 irq, irq_handler_t handler, void *dev, const char *name) {
    if (irq >= NR_IRQS) return -EINVAL;
    if (irq_table[irq].handler) return -EEXIST;
    irq_table[irq] = (struct irq_action){ handler, dev, name, 0, false };
    return 0;
}

void irq_unregister(u32 irq) { if (irq < NR_IRQS) irq_table[irq] = (struct irq_action){ 0 }; }
void irq_mask(u32 irq)   { if (irq < NR_IRQS) irq_table[irq].masked = true; }
void irq_unmask(u32 irq) { if (irq < NR_IRQS) irq_table[irq].masked = false; }

void irq_dispatch(u32 irq) {
    struct irq_action *a = irq < NR_IRQS ? &irq_table[irq] : NULL;
    if (!a || !a->handler) { spurious++; return; }
    if (a->masked) return;
    a->count++;
    a->handler(irq, a->dev);
}

u64 irq_count(u32 irq) { return irq < NR_IRQS ? irq_table[irq].count : 0; }
u64 irq_spurious(void) { return spurious; }
`,
      "timer.c": `/* Programmable interval timer: a 100 Hz tick driven by the browser's performance clock. */
#include "../Include/types.h"

#define TIMER_HZ 100
extern void sched_tick(u64 now_ms);
extern void printk(int level, const char *fmt, ...);

struct kernel_timer { u64 expires_ms, period_ms; void (*fn)(void *arg); void *arg; bool active; };

static struct kernel_timer timers[64];
static volatile u64 uptime_ms, ticks;

u64 patos_uptime_ms(void) { return uptime_ms; }
u64 patos_ticks(void) { return ticks; }

int timer_add(u64 delay_ms, u64 period_ms, void (*fn)(void *), void *arg) {
    for (int i = 0; i < (int)ARRAY_SIZE(timers); i++) {
        if (timers[i].active) continue;
        timers[i] = (struct kernel_timer){ uptime_ms + delay_ms, period_ms, fn, arg, true };
        return i;
    }
    return -ENOMEM;
}

void timer_cancel(int id) { if (id >= 0 && id < (int)ARRAY_SIZE(timers)) timers[id].active = false; }

/* The firmware calls this from requestAnimationFrame/setInterval with the elapsed time. */
void timer_interrupt(u64 elapsed_ms) {
    uptime_ms += elapsed_ms; ticks++;
    for (int i = 0; i < (int)ARRAY_SIZE(timers); i++) {
        struct kernel_timer *t = &timers[i];
        if (!t->active || t->expires_ms > uptime_ms) continue;
        t->fn(t->arg);
        if (t->period_ms) t->expires_ms += t->period_ms; else t->active = false;
    }
    sched_tick(uptime_ms);
}

void timer_init(void) {
    uptime_ms = ticks = 0;
    printk(6, "timer: %d Hz tick, %d software timers", TIMER_HZ, (int)ARRAY_SIZE(timers));
}
`
    },
    "IPC": {
      "message_bus.c": `/* Message bus: named channels, subscribers and permission checks. Messages never leave the page. */
#include "../Include/types.h"
#include "../Include/list.h"

extern u32 ringbuf_write(void *r, const void *src, u32 len);
extern int strcmp(const char *a, const char *b);
extern size_t strlcpy(char *dst, const char *src, size_t size);

#define MAX_CHANNELS 32
#define MAX_SUBSCRIBERS 16
#define MSG_MAX 512

struct message { u32 sender_pid; u32 type; u32 len; u8 payload[MSG_MAX]; };
typedef void (*msg_handler_t)(const struct message *m, void *ctx);

struct subscriber { msg_handler_t fn; void *ctx; u32 pid; };
struct channel {
    char name[32];
    bool in_use, system_only;
    struct subscriber subs[MAX_SUBSCRIBERS];
    u32 nsubs;
    u64 delivered, rejected;
};

static struct channel channels[MAX_CHANNELS];

static struct channel *find_channel(const char *name) {
    for (int i = 0; i < MAX_CHANNELS; i++) if (channels[i].in_use && strcmp(channels[i].name, name) == 0) return &channels[i];
    return NULL;
}

int bus_create(const char *name, bool system_only) {
    if (find_channel(name)) return -EEXIST;
    for (int i = 0; i < MAX_CHANNELS; i++) {
        if (channels[i].in_use) continue;
        channels[i] = (struct channel){ .in_use = true, .system_only = system_only };
        strlcpy(channels[i].name, name, sizeof channels[i].name);
        return i;
    }
    return -ENOSPC;
}

int bus_subscribe(const char *name, msg_handler_t fn, void *ctx, u32 pid) {
    struct channel *c = find_channel(name);
    if (!c) return -ENOENT;
    if (c->nsubs == MAX_SUBSCRIBERS) return -ENOSPC;
    c->subs[c->nsubs++] = (struct subscriber){ fn, ctx, pid };
    return 0;
}

/* Delivers to every subscriber in order. User processes cannot post to system-only channels. */
int bus_publish(const char *name, const struct message *m, bool sender_is_system) {
    struct channel *c = find_channel(name);
    if (!c) return -ENOENT;
    if (c->system_only && !sender_is_system) { c->rejected++; return -EPERM; }
    if (m->len > MSG_MAX) return -EINVAL;
    for (u32 i = 0; i < c->nsubs; i++) c->subs[i].fn(m, c->subs[i].ctx);
    c->delivered++;
    return (int)c->nsubs;
}

void bus_init(void) {
    bus_create("system", true); bus_create("window", false); bus_create("filesystem", true);
    bus_create("notifications", false); bus_create("activities", false);
}
`,
      "ringbuf.c": `/* Single-producer, single-consumer ring buffer used by the IPC message bus. */
#include "../Include/types.h"

struct ringbuf { u8 *data; u32 size, head, tail; u64 dropped; };

void ringbuf_init(struct ringbuf *r, u8 *storage, u32 size_pow2) {
    r->data = storage; r->size = size_pow2; r->head = r->tail = 0; r->dropped = 0;
}

static inline u32 rb_used(const struct ringbuf *r) { return r->head - r->tail; }
static inline u32 rb_free(const struct ringbuf *r) { return r->size - rb_used(r); }

u32 ringbuf_write(struct ringbuf *r, const void *src, u32 len) {
    if (len > rb_free(r)) { r->dropped++; return 0; }
    const u8 *s = src;
    for (u32 i = 0; i < len; i++) r->data[(r->head + i) & (r->size - 1)] = s[i];
    __sync_synchronize();
    r->head += len;
    return len;
}

u32 ringbuf_read(struct ringbuf *r, void *dst, u32 len) {
    u32 take = MIN(len, rb_used(r));
    u8 *d = dst;
    for (u32 i = 0; i < take; i++) d[i] = r->data[(r->tail + i) & (r->size - 1)];
    __sync_synchronize();
    r->tail += take;
    return take;
}
`
    },
    "Lib": {
      "bitmap.c": `/* Bitmaps: used for the page allocator, the PID table and file descriptor tables. */
#include "../Include/types.h"

void bitmap_set(u64 *map, u32 bit) { map[bit / 64] |= BIT(bit % 64); }
void bitmap_clear(u64 *map, u32 bit) { map[bit / 64] &= ~BIT(bit % 64); }
bool bitmap_test(const u64 *map, u32 bit) { return (map[bit / 64] >> (bit % 64)) & 1; }

/* Returns the first clear bit below nbits, or -1 when every bit is set. */
s32 bitmap_find_zero(const u64 *map, u32 nbits) {
    for (u32 w = 0; w * 64 < nbits; w++) {
        if (map[w] == ~0ull) continue;
        u32 bit = w * 64 + (u32)__builtin_ctzll(~map[w]);
        return bit < nbits ? (s32)bit : -1;
    }
    return -1;
}

/* Finds a run of count clear bits and returns its first bit, or -1. */
s32 bitmap_find_run(const u64 *map, u32 nbits, u32 count) {
    u32 run = 0;
    for (u32 i = 0; i < nbits; i++) {
        run = bitmap_test(map, i) ? 0 : run + 1;
        if (run == count) return (s32)(i + 1 - count);
    }
    return -1;
}

u32 bitmap_weight(const u64 *map, u32 nbits) {
    u32 n = 0;
    for (u32 i = 0; i < nbits; i++) n += bitmap_test(map, i);
    return n;
}
`,
      "crc32.c": `/* CRC-32 (IEEE 802.3), used to verify System files and boot manifests. */
#include "../Include/types.h"

static u32 table[256];
static bool ready;

static void crc32_init(void) {
    for (u32 i = 0; i < 256; i++) {
        u32 c = i;
        for (int k = 0; k < 8; k++) c = (c & 1) ? 0xEDB88320u ^ (c >> 1) : c >> 1;
        table[i] = c;
    }
    ready = true;
}

u32 crc32_update(u32 crc, const void *data, size_t len) {
    const u8 *p = data;
    if (!ready) crc32_init();
    crc = ~crc;
    while (len--) crc = table[(crc ^ *p++) & 0xFF] ^ (crc >> 8);
    return ~crc;
}

u32 crc32(const void *data, size_t len) { return crc32_update(0, data, len); }
`,
      "printk.c": `/* printk: the kernel log. Messages go to a ring buffer that /System/Kernel/Diagnostics/kernel.log mirrors. */
#include "../Include/types.h"
#include "../Include/spinlock.h"

#define LOG_BUF_SIZE 16384
enum { KERN_EMERG, KERN_ALERT, KERN_CRIT, KERN_ERR, KERN_WARNING, KERN_NOTICE, KERN_INFO, KERN_DEBUG };

static char log_buf[LOG_BUF_SIZE];
static u32 log_head, log_tail;
static spinlock_t log_lock = SPINLOCK_INIT("printk");
static int console_level = KERN_INFO;
extern u64 patos_uptime_ms(void);
extern int utoa(u64 value, char *out, int base);
extern size_t strlen(const char *s);

static void log_putc(char c) {
    log_buf[log_head] = c;
    log_head = (log_head + 1) % LOG_BUF_SIZE;
    if (log_head == log_tail) log_tail = (log_tail + 1) % LOG_BUF_SIZE; /* overwrite the oldest byte */
}

static void log_puts(const char *s) { while (*s) log_putc(*s++); }

static void log_number(u64 v, int base, int width, char pad) {
    char tmp[66]; int n = utoa(v, tmp, base);
    for (; n < width; n++) log_putc(pad);
    log_puts(tmp);
}

/* Supports %s %c %d %u %x %p %% with optional zero padding and width. */
void vprintk(int level, const char *fmt, __builtin_va_list ap) {
    if (level > console_level) return;
    spin_lock(&log_lock);
    log_putc('['); log_number(patos_uptime_ms() / 1000, 10, 5, ' ');
    log_putc('.'); log_number(patos_uptime_ms() % 1000, 10, 3, '0'); log_puts("] ");
    for (; *fmt; fmt++) {
        if (*fmt != '%') { log_putc(*fmt); continue; }
        char pad = ' '; int width = 0;
        fmt++;
        if (*fmt == '0') { pad = '0'; fmt++; }
        while (*fmt >= '0' && *fmt <= '9') width = width * 10 + (*fmt++ - '0');
        switch (*fmt) {
        case 's': { const char *s = __builtin_va_arg(ap, const char *); log_puts(s ? s : "(null)"); break; }
        case 'c': log_putc((char)__builtin_va_arg(ap, int)); break;
        case 'd': { s64 v = __builtin_va_arg(ap, int); if (v < 0) { log_putc('-'); v = -v; } log_number((u64)v, 10, width, pad); break; }
        case 'u': log_number(__builtin_va_arg(ap, u32), 10, width, pad); break;
        case 'x': log_number(__builtin_va_arg(ap, u32), 16, width, pad); break;
        case 'p': log_puts("0x"); log_number((u64)__builtin_va_arg(ap, void *), 16, 8, '0'); break;
        case '%': log_putc('%'); break;
        default: log_putc('%'); log_putc(*fmt); break;
        }
    }
    log_putc('\\n');
    spin_unlock(&log_lock);
}

void printk(int level, const char *fmt, ...) {
    __builtin_va_list ap;
    __builtin_va_start(ap, fmt);
    vprintk(level, fmt, ap);
    __builtin_va_end(ap);
}

/* Copies the buffer, oldest first, into out; returns the number of bytes written. */
size_t printk_read(char *out, size_t max) {
    size_t n = 0;
    spin_lock(&log_lock);
    for (u32 i = log_tail; i != log_head && n < max; i = (i + 1) % LOG_BUF_SIZE) out[n++] = log_buf[i];
    spin_unlock(&log_lock);
    return n;
}

void printk_set_level(int level) { console_level = level; }
`,
      "random.c": `/* Entropy pool and xorshift generator. The seed comes from the browser's crypto.getRandomValues. */
#include "../Include/types.h"

static u64 state[2] = { 0x9E3779B97F4A7C15ull, 0xBF58476D1CE4E5B9ull };

void random_seed(const u8 *entropy, size_t len) {
    for (size_t i = 0; i < len; i++) state[i & 1] = (state[i & 1] ^ entropy[i]) * 0x100000001B3ull;
    if (!state[0] && !state[1]) state[0] = 1;
}

u64 random_u64(void) {
    u64 s1 = state[0]; const u64 s0 = state[1];
    state[0] = s0;
    s1 ^= s1 << 23;
    state[1] = s1 ^ s0 ^ (s1 >> 18) ^ (s0 >> 5);
    return state[1] + s0;
}

u32 random_range(u32 lo, u32 hi) { return hi <= lo ? lo : lo + (u32)(random_u64() % (hi - lo)); }

void random_bytes(void *out, size_t len) {
    u8 *p = out;
    while (len) {
        u64 v = random_u64();
        for (int i = 0; i < 8 && len; i++, len--) { *p++ = (u8)v; v >>= 8; }
    }
}
`,
      "string.c": `/* Freestanding string and memory routines used by every kernel subsystem. */
#include "../Include/types.h"

size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }

size_t strnlen(const char *s, size_t max) { size_t n = 0; while (n < max && s[n]) n++; return n; }

int strcmp(const char *a, const char *b) {
    while (*a && *a == *b) { a++; b++; }
    return (u8)*a - (u8)*b;
}

int strncmp(const char *a, const char *b, size_t n) {
    while (n && *a && *a == *b) { a++; b++; n--; }
    return n ? (u8)*a - (u8)*b : 0;
}

char *strncpy(char *dst, const char *src, size_t n) {
    size_t i = 0;
    for (; i < n && src[i]; i++) dst[i] = src[i];
    for (; i < n; i++) dst[i] = 0;
    return dst;
}

/* Copies at most size-1 bytes and always terminates; returns the length of src. */
size_t strlcpy(char *dst, const char *src, size_t size) {
    size_t len = strlen(src);
    if (size) {
        size_t n = len >= size ? size - 1 : len;
        for (size_t i = 0; i < n; i++) dst[i] = src[i];
        dst[n] = 0;
    }
    return len;
}

char *strchr(const char *s, int c) {
    for (; *s; s++) if (*s == (char)c) return (char *)s;
    return c == 0 ? (char *)s : NULL;
}

char *strrchr(const char *s, int c) {
    const char *last = NULL;
    for (; *s; s++) if (*s == (char)c) last = s;
    return c == 0 ? (char *)s : (char *)last;
}

void *memset(void *dst, int c, size_t n) {
    u8 *p = dst;
    while (n--) *p++ = (u8)c;
    return dst;
}

void *memcpy(void *dst, const void *src, size_t n) {
    u8 *d = dst; const u8 *s = src;
    while (n--) *d++ = *s++;
    return dst;
}

void *memmove(void *dst, const void *src, size_t n) {
    u8 *d = dst; const u8 *s = src;
    if (d == s || n == 0) return dst;
    if (d < s) { while (n--) *d++ = *s++; }
    else { d += n; s += n; while (n--) *--d = *--s; }
    return dst;
}

int memcmp(const void *a, const void *b, size_t n) {
    const u8 *x = a, *y = b;
    for (; n; n--, x++, y++) if (*x != *y) return *x - *y;
    return 0;
}

/* Converts a number to text in the given base (2..16); returns the length. */
int utoa(u64 value, char *out, int base) {
    static const char digits[] = "0123456789abcdef";
    char tmp[65]; int n = 0, i = 0;
    if (base < 2 || base > 16) { out[0] = 0; return 0; }
    do { tmp[n++] = digits[value % (u64)base]; value /= (u64)base; } while (value);
    while (n) out[i++] = tmp[--n];
    out[i] = 0;
    return i;
}
`
    },
    "Memory": {
      "buddy.c": `/* Buddy page allocator. Orders 0..10 hand out runs of 1..1024 logical pages. */
#include "../Include/types.h"
#include "../Include/list.h"
#include "../Include/spinlock.h"

#define MAX_ORDER 10

struct page { u32 flags; u8 order; u8 free; struct list_head link; };
struct free_area { struct list_head head; u32 count; };

static struct free_area areas[MAX_ORDER + 1];
static struct page *pages;
static u32 total_pages, free_pages_count;
static spinlock_t buddy_lock = SPINLOCK_INIT("buddy");

static inline u32 buddy_of(u32 pfn, u32 order) { return pfn ^ (1u << order); }

void buddy_init(struct page *map, u32 npages) {
    pages = map; total_pages = npages; free_pages_count = 0;
    for (int o = 0; o <= MAX_ORDER; o++) { list_init(&areas[o].head); areas[o].count = 0; }
    for (u32 i = 0; i < npages; i++) { pages[i].flags = 0; pages[i].free = 0; pages[i].order = 0; }
}

static void insert_free(u32 pfn, u32 order) {
    pages[pfn].free = 1; pages[pfn].order = (u8)order;
    list_add(&pages[pfn].link, &areas[order].head);
    areas[order].count++;
}

static void remove_free(u32 pfn, u32 order) {
    list_del(&pages[pfn].link);
    pages[pfn].free = 0;
    areas[order].count--;
}

/* Marks a run of pages free, merging with free buddies as far as possible. */
void buddy_free(u32 pfn, u32 order) {
    spin_lock(&buddy_lock);
    free_pages_count += 1u << order;
    while (order < MAX_ORDER) {
        u32 b = buddy_of(pfn, order);
        if (b >= total_pages || !pages[b].free || pages[b].order != order) break;
        remove_free(b, order);
        pfn = MIN(pfn, b);
        order++;
    }
    insert_free(pfn, order);
    spin_unlock(&buddy_lock);
}

/* Returns the first page number of a free run of 2^order pages, or -ENOMEM. */
s32 buddy_alloc(u32 order) {
    spin_lock(&buddy_lock);
    for (u32 o = order; o <= MAX_ORDER; o++) {
        if (list_empty(&areas[o].head)) continue;
        struct page *pg = list_first_entry(&areas[o].head, struct page, link);
        u32 pfn = (u32)(pg - pages);
        remove_free(pfn, o);
        while (o > order) {          /* split, keeping the lower half */
            o--;
            insert_free(pfn + (1u << o), o);
        }
        free_pages_count -= 1u << order;
        spin_unlock(&buddy_lock);
        return (s32)pfn;
    }
    spin_unlock(&buddy_lock);
    return -ENOMEM;
}

u32 buddy_free_pages(void) { return free_pages_count; }
u32 buddy_total_pages(void) { return total_pages; }
`,
      "slab.c": `/* Slab caches: fixed-size object pools carved out of buddy pages. */
#include "../Include/types.h"
#include "../Include/list.h"

extern s32 buddy_alloc(u32 order);
extern void buddy_free(u32 pfn, u32 order);
extern void *pfn_to_virt(u32 pfn);
extern u32 virt_to_pfn(void *p);
extern void *memset(void *dst, int c, size_t n);

struct slab { struct list_head link; void *free_list; u32 in_use, capacity; u32 pfn; };
struct kmem_cache {
    const char *name;
    u32 object_size, objects_per_slab;
    struct list_head partial, full;
    u64 allocs, frees;
};

void kmem_cache_init(struct kmem_cache *c, const char *name, u32 size) {
    c->name = name;
    c->object_size = ALIGN_UP(MAX(size, (u32)sizeof(void *)), 16);
    c->objects_per_slab = (u32)((PATOS_PAGE_SIZE - sizeof(struct slab)) / c->object_size);
    list_init(&c->partial); list_init(&c->full);
    c->allocs = c->frees = 0;
}

static struct slab *slab_new(struct kmem_cache *c) {
    s32 pfn = buddy_alloc(0);
    if (pfn < 0) return NULL;
    struct slab *s = pfn_to_virt((u32)pfn);
    char *base = (char *)s + sizeof(struct slab);
    s->pfn = (u32)pfn; s->in_use = 0; s->capacity = c->objects_per_slab; s->free_list = NULL;
    for (u32 i = c->objects_per_slab; i-- > 0;) {   /* thread objects into a singly linked free list */
        void **obj = (void **)(base + i * c->object_size);
        *obj = s->free_list; s->free_list = obj;
    }
    list_add(&s->link, &c->partial);
    return s;
}

void *kmem_cache_alloc(struct kmem_cache *c) {
    struct slab *s = list_empty(&c->partial) ? slab_new(c) : list_first_entry(&c->partial, struct slab, link);
    if (!s) return NULL;
    void **obj = s->free_list;
    s->free_list = *obj; s->in_use++; c->allocs++;
    if (s->in_use == s->capacity) list_move_tail(&s->link, &c->full);
    memset(obj, 0, c->object_size);
    return obj;
}

void kmem_cache_free(struct kmem_cache *c, void *p) {
    struct slab *s = (struct slab *)ALIGN_DOWN((uptr_t)p, PATOS_PAGE_SIZE);
    bool was_full = s->in_use == s->capacity;
    *(void **)p = s->free_list; s->free_list = p; s->in_use--; c->frees++;
    if (was_full) list_move_tail(&s->link, &c->partial);
    if (s->in_use == 0) { list_del(&s->link); buddy_free(s->pfn, 0); }
}
`
    },
    "Modules": {
      "patos-device.c": `/* Kernel module: patos-device (browser device adapters). */
#include "../Include/types.h"

struct kmodule { const char *name, *version, *license; int (*init)(void); void (*exit)(void); bool required; };


extern void printk(int level, const char *fmt, ...);

static int patos_device_init(void) {
    printk(6, "module patos-device: loading");
    driver_probe_all();
    return 0;
}

static void patos_device_exit(void) { printk(6, "module patos-device: unloaded"); }

const struct kmodule patos_device_module __attribute__((section(".kmodules"))) = {
    .name = "patos-device", .version = "1.0", .license = "MIT",
    .init = patos_device_init, .exit = patos_device_exit,
    .required = false,
};
`,
      "patos-fs.c": `/* Kernel module: patos-fs (virtual filesystem bridge). */
#include "../Include/types.h"

struct kmodule { const char *name, *version, *license; int (*init)(void); void (*exit)(void); bool required; };

extern void vfs_init(void);
extern void printk(int level, const char *fmt, ...);

static int patos_fs_init(void) {
    printk(6, "module patos-fs: loading");
    vfs_init();
    return 0;
}

static void patos_fs_exit(void) { printk(6, "module patos-fs: unloaded"); }

const struct kmodule patos_fs_module __attribute__((section(".kmodules"))) = {
    .name = "patos-fs", .version = "1.0", .license = "MIT",
    .init = patos_fs_init, .exit = patos_fs_exit,
    .required = true,
};
`,
      "patos-ipc.c": `/* Kernel module: patos-ipc (internal message bus). */
#include "../Include/types.h"

struct kmodule { const char *name, *version, *license; int (*init)(void); void (*exit)(void); bool required; };

extern void bus_init(void);
extern void printk(int level, const char *fmt, ...);

static int patos_ipc_init(void) {
    printk(6, "module patos-ipc: loading");
    bus_init();
    return 0;
}

static void patos_ipc_exit(void) { printk(6, "module patos-ipc: unloaded"); }

const struct kmodule patos_ipc_module __attribute__((section(".kmodules"))) = {
    .name = "patos-ipc", .version = "1.0", .license = "MIT",
    .init = patos_ipc_init, .exit = patos_ipc_exit,
    .required = true,
};
`,
      "patos-process.c": `/* Kernel module: patos-process (process accounting and lifecycle). */
#include "../Include/types.h"

struct kmodule { const char *name, *version, *license; int (*init)(void); void (*exit)(void); bool required; };

extern void sched_init(void);
extern void printk(int level, const char *fmt, ...);

static int patos_process_init(void) {
    printk(6, "module patos-process: loading");
    sched_init();
    return 0;
}

static void patos_process_exit(void) { printk(6, "module patos-process: unloaded"); }

const struct kmodule patos_process_module __attribute__((section(".kmodules"))) = {
    .name = "patos-process", .version = "1.0", .license = "MIT",
    .init = patos_process_init, .exit = patos_process_exit,
    .required = true,
};
`
    },
    "Scheduler": {
      "process.c": `/* Process table: PID allocation, creation, exit, reaping and signals. */
#include "task.h"
#include "../Include/spinlock.h"

extern void *kmem_cache_alloc(void *cache);
extern void kmem_cache_free(void *cache, void *p);
extern void printk(int level, const char *fmt, ...);
extern size_t strlcpy(char *dst, const char *src, size_t size);
extern u64 patos_uptime_ms(void);
extern void *task_cache;

#define SIGHUP 1
#define SIGINT 2
#define SIGKILL 9
#define SIGTERM 15

static struct task *table[PATOS_MAX_PROCS];
static pid_t next_pid = 1;
static spinlock_t proc_lock = SPINLOCK_INIT("proctable");

static pid_t alloc_pid(void) {
    for (int tries = 0; tries < PATOS_MAX_PROCS; tries++) {
        pid_t pid = next_pid;
        next_pid = next_pid % (PATOS_MAX_PROCS - 1) + 1;
        if (!table[pid]) return pid;
    }
    return -EAGAIN;
}

struct task *task_create(const char *name, enum task_class klass, struct task *parent) {
    spin_lock(&proc_lock);
    pid_t pid = alloc_pid();
    struct task *t = pid < 0 ? NULL : kmem_cache_alloc(task_cache);
    if (!t) { spin_unlock(&proc_lock); return NULL; }
    t->pid = pid; t->ppid = parent ? parent->pid : 0; t->parent = parent;
    strlcpy(t->name, name, sizeof t->name);
    t->klass = klass; t->priority = 20; t->state = TASK_NEW; t->started_ms = patos_uptime_ms();
    list_init(&t->children);
    if (parent) list_add_tail(&t->child_link, &parent->children);
    table[pid] = t;
    spin_unlock(&proc_lock);
    sched_enqueue(t);
    printk(6, "proc: started %s as pid %d", t->name, t->pid);
    return t;
}

struct task *task_find(pid_t pid) { return pid > 0 && pid < PATOS_MAX_PROCS ? table[pid] : NULL; }

void task_exit(struct task *t, s32 code) {
    t->exit_code = code; t->state = TASK_ZOMBIE;
    struct list_head *pos;
    list_for_each(pos, &t->children) {              /* orphans are adopted by launchd (pid 1) */
        struct task *c = list_entry(pos, struct task, child_link);
        c->parent = task_find(1); c->ppid = 1;
    }
    printk(6, "proc: %s (pid %d) exited with %d", t->name, t->pid, code);
}

/* Reaps a zombie child and returns its exit code, or -ECHILD style errors. */
int task_reap(struct task *t) {
    if (t->state != TASK_ZOMBIE) return -EAGAIN;
    int code = t->exit_code;
    spin_lock(&proc_lock);
    table[t->pid] = NULL;
    if (t->parent) list_del(&t->child_link);
    spin_unlock(&proc_lock);
    t->state = TASK_DEAD;
    kmem_cache_free(task_cache, t);
    return code;
}

/* Kernel tasks (pid 42) and launchd (pid 1) cannot be killed by user signals: that is a panic. */
int task_kill(pid_t pid, int sig) {
    struct task *t = task_find(pid);
    if (!t) return -ESRCH;
    if (sig == 0) return 0;                        /* existence check */
    if (pid == 1 || t->klass == CLASS_KERNEL) { printk(2, "panic: attempted to kill pid %d (%s)", pid, t->name); return -EPERM; }
    if (sig == SIGKILL || sig == SIGTERM || sig == SIGINT || sig == SIGHUP) { task_exit(t, 128 + sig); return 0; }
    return -EINVAL;
}
`,
      "sched.c": `/* Weighted fair scheduler. Each class has its own run queue; the lowest vruntime runs first. */
#include "task.h"
#include "../Include/spinlock.h"

extern u64 patos_uptime_ms(void);
extern void printk(int level, const char *fmt, ...);

#define QUANTUM_MS 10
static const u32 class_weight[CLASS_COUNT] = { 1024, 512, 256, 64 };

static struct list_head runq[CLASS_COUNT];
static struct list_head sleepers;
static struct task idle_task;
struct task *current = &idle_task;
static spinlock_t sched_lock = SPINLOCK_INIT("sched");
static u64 last_tick_ms, context_switches;

void sched_init(void) {
    for (int i = 0; i < CLASS_COUNT; i++) list_init(&runq[i]);
    list_init(&sleepers);
    idle_task.pid = 0; idle_task.state = TASK_RUNNING;
    idle_task.klass = CLASS_KERNEL;
    printk(6, "sched: %d classes, quantum %dms", CLASS_COUNT, QUANTUM_MS);
}

void sched_enqueue(struct task *t) {
    spin_lock(&sched_lock);
    t->state = TASK_READY;
    list_add_tail(&t->run_link, &runq[t->klass]);
    spin_unlock(&sched_lock);
}

/* Lowest vruntime wins; higher classes are always checked first. */
struct task *sched_pick_next(void) {
    for (int c = 0; c < CLASS_COUNT; c++) {
        struct task *best = NULL;
        struct list_head *pos;
        list_for_each(pos, &runq[c]) {
            struct task *t = list_entry(pos, struct task, run_link);
            if (!best || t->vruntime < best->vruntime) best = t;
        }
        if (best) return best;
    }
    return &idle_task;
}

static void wake_sleepers(u64 now_ms) {
    struct list_head *pos, *tmp;
    list_for_each_safe(pos, tmp, &sleepers) {
        struct task *t = list_entry(pos, struct task, run_link);
        if (t->wake_at_ms <= now_ms) { list_del(&t->run_link); t->state = TASK_READY; list_add_tail(&t->run_link, &runq[t->klass]); }
    }
}

static void switch_to(struct task *next) {
    if (next == current) return;
    if (current->state == TASK_RUNNING) { current->state = TASK_READY; if (current != &idle_task) list_add_tail(&current->run_link, &runq[current->klass]); }
    if (next != &idle_task) list_del(&next->run_link);
    next->state = TASK_RUNNING;
    current = next;
    context_switches++;
}

/* Called on every timer interrupt: charge the running task, wake sleepers, maybe preempt. */
void sched_tick(u64 now_ms) {
    spin_lock(&sched_lock);
    u64 delta = now_ms - last_tick_ms; last_tick_ms = now_ms;
    current->cpu_ms += delta;
    current->vruntime += delta * 1024 / class_weight[current->klass] * (u64)(current->priority + 20) / 20;
    wake_sleepers(now_ms);
    if (delta >= QUANTUM_MS || current == &idle_task || current->state != TASK_RUNNING) switch_to(sched_pick_next());
    spin_unlock(&sched_lock);
}

void sched_yield(void) {
    spin_lock(&sched_lock);
    switch_to(sched_pick_next());
    spin_unlock(&sched_lock);
}

void sched_sleep(struct task *t, u64 ms) {
    spin_lock(&sched_lock);
    t->state = TASK_SLEEPING; t->wake_at_ms = patos_uptime_ms() + ms;
    if (t != &idle_task && t->run_link.next) list_del(&t->run_link);
    list_add_tail(&t->run_link, &sleepers);
    if (t == current) switch_to(sched_pick_next());
    spin_unlock(&sched_lock);
}

u64 sched_switch_count(void) { return context_switches; }
`,
      "task.h": `/* Task control block shared by the scheduler, the process table and the system call layer. */
#ifndef PATOS_TASK_H
#define PATOS_TASK_H
#include "../Include/types.h"
#include "../Include/list.h"

enum task_state { TASK_NEW, TASK_READY, TASK_RUNNING, TASK_SLEEPING, TASK_BLOCKED, TASK_ZOMBIE, TASK_DEAD };
enum task_class { CLASS_KERNEL, CLASS_SYSTEM, CLASS_FOREGROUND, CLASS_BACKGROUND, CLASS_COUNT };

struct file;

struct task {
    pid_t pid, ppid;
    char name[32];
    enum task_state state;
    enum task_class klass;
    s32 priority;               /* 0 (highest) .. 39 (lowest) */
    u64 vruntime;               /* weighted CPU time, used to pick the next task */
    u64 cpu_ms, started_ms, wake_at_ms;
    s32 exit_code;
    u32 uid;
    struct file *fds[PATOS_MAX_FDS];
    struct list_head run_link, child_link, children;
    struct task *parent;
};

extern struct task *current;

struct task *task_create(const char *name, enum task_class klass, struct task *parent);
void task_exit(struct task *t, s32 code);
int  task_kill(pid_t pid, int sig);
struct task *task_find(pid_t pid);

void sched_init(void);
void sched_enqueue(struct task *t);
void sched_tick(u64 now_ms);
void sched_yield(void);
void sched_sleep(struct task *t, u64 ms);
struct task *sched_pick_next(void);

#endif /* PATOS_TASK_H */
`
    },
    "Security": {
      "sip.c": `/* System Integrity Protection: /System is read-only unless root or recovery turns protection off. */
#include "../Include/types.h"

static bool sip_on = true;
static u32 root_depth;

bool sip_enabled(void) { return sip_on && root_depth == 0; }

/* csrutil disable/enable: only honored from the Recovery environment. */
int sip_set(bool enabled, bool from_recovery) {
    if (!from_recovery) return -EPERM;
    sip_on = enabled;
    return 0;
}

void sip_enter_root(void) { root_depth++; }
void sip_leave_root(void) { if (root_depth) root_depth--; }

/* Returns 0 when the operation on path is allowed. */
int sip_check_write(const char *path, u32 uid) {
    if (!sip_enabled()) return 0;
    if (path[0] == '/' && path[1] == 'S' && path[2] == 'y' && path[3] == 's' && path[4] == 't' && path[5] == 'e' && path[6] == 'm' && (path[7] == '/' || path[7] == 0))
        return uid == 0 ? 0 : -EACCES;
    return 0;
}
`
    },
    "Syscalls": {
      "syscall.c": `/* System call dispatcher: validates arguments, checks permissions and calls the subsystem. */
#include "syscall.h"
#include "../Scheduler/task.h"

extern int vfs_open(struct task *t, const char *path, int flags);
extern ssize_t vfs_read(struct task *t, int fd, void *buf, size_t n);
extern ssize_t vfs_write(struct task *t, int fd, const void *buf, size_t n);
extern int vfs_close(struct task *t, int fd);
extern int vfs_mkdir(const char *path);
extern int vfs_unlink(const char *path);
extern u64 patos_uptime_ms(void);
extern u32 buddy_free_pages(void);
extern u32 buddy_total_pages(void);
extern int task_reap(struct task *t);
extern size_t strnlen(const char *s, size_t max);

typedef s64 (*syscall_fn)(struct task *t, u64 a0, u64 a1, u64 a2);

static s64 sys_open(struct task *t, u64 path, u64 flags, u64 mode) { (void)mode; return vfs_open(t, (const char *)path, (int)flags); }
static s64 sys_read(struct task *t, u64 fd, u64 buf, u64 n)  { return vfs_read(t, (int)fd, (void *)buf, n); }
static s64 sys_write(struct task *t, u64 fd, u64 buf, u64 n) { return vfs_write(t, (int)fd, (const void *)buf, n); }
static s64 sys_close(struct task *t, u64 fd, u64 a, u64 b)   { (void)a; (void)b; return vfs_close(t, (int)fd); }
static s64 sys_mkdir(struct task *t, u64 path, u64 a, u64 b) { (void)t; (void)a; (void)b; return vfs_mkdir((const char *)path); }
static s64 sys_unlink(struct task *t, u64 path, u64 a, u64 b){ (void)t; (void)a; (void)b; return vfs_unlink((const char *)path); }
static s64 sys_getpid(struct task *t, u64 a, u64 b, u64 c)   { (void)a; (void)b; (void)c; return t->pid; }
static s64 sys_uptime(struct task *t, u64 a, u64 b, u64 c)   { (void)t; (void)a; (void)b; (void)c; return (s64)patos_uptime_ms(); }
static s64 sys_kill(struct task *t, u64 pid, u64 sig, u64 c) { (void)c; if (t->uid != 0 && pid <= 1) return -EPERM; return task_kill((pid_t)pid, (int)sig); }
static s64 sys_sleep(struct task *t, u64 ms, u64 b, u64 c)   { (void)b; (void)c; sched_sleep(t, ms); return 0; }
static s64 sys_exit(struct task *t, u64 code, u64 b, u64 c)  { (void)b; (void)c; task_exit(t, (s32)code); return 0; }
static s64 sys_wait(struct task *t, u64 pid, u64 b, u64 c) {
    (void)t; (void)b; (void)c;
    struct task *child = task_find((pid_t)pid);
    return child ? task_reap(child) : -ESRCH;
}
static s64 sys_sysinfo(struct task *t, u64 out, u64 b, u64 c) {
    (void)t; (void)b; (void)c;
    u64 *info = (u64 *)out;
    info[0] = patos_uptime_ms(); info[1] = buddy_total_pages() * PATOS_PAGE_SIZE; info[2] = buddy_free_pages() * PATOS_PAGE_SIZE;
    return 0;
}

static const syscall_fn table[NR_SYSCALLS] = {
    [SYS_OPEN] = sys_open, [SYS_READ] = sys_read, [SYS_WRITE] = sys_write, [SYS_CLOSE] = sys_close,
    [SYS_MKDIR] = sys_mkdir, [SYS_UNLINK] = sys_unlink, [SYS_GETPID] = sys_getpid, [SYS_EXIT] = sys_exit,
    [SYS_WAIT] = sys_wait, [SYS_KILL] = sys_kill, [SYS_SLEEP] = sys_sleep, [SYS_UPTIME] = sys_uptime,
    [SYS_SYSINFO] = sys_sysinfo,
};

static u64 counts[NR_SYSCALLS];

s64 syscall_dispatch(struct task *t, u32 nr, u64 a0, u64 a1, u64 a2) {
    if (nr >= NR_SYSCALLS || !table[nr]) return -ENOSYS;
    counts[nr]++;
    return table[nr](t, a0, a1, a2);
}

u64 syscall_count(u32 nr) { return nr < NR_SYSCALLS ? counts[nr] : 0; }
`,
      "syscall.h": `/* System call numbers. They match /System/Kernel/Tracing/syscalls.map. */
#ifndef PATOS_SYSCALL_H
#define PATOS_SYSCALL_H

#define SYS_OPEN    0x01
#define SYS_READ    0x02
#define SYS_WRITE   0x03
#define SYS_CLOSE   0x04
#define SYS_STAT    0x05
#define SYS_MKDIR   0x06
#define SYS_UNLINK  0x07
#define SYS_RENAME  0x08
#define SYS_READDIR 0x09
#define SYS_GETPID  0x10
#define SYS_FORK    0x11
#define SYS_EXIT    0x12
#define SYS_WAIT    0x13
#define SYS_KILL    0x14
#define SYS_SLEEP   0x15
#define SYS_UPTIME  0x20
#define SYS_UNAME   0x21
#define SYS_SYSINFO 0x22
#define NR_SYSCALLS 0x30

#define O_RDONLY 0x0
#define O_WRONLY 0x1
#define O_RDWR   0x2
#define O_CREAT  0x40
#define O_TRUNC  0x200
#define O_APPEND 0x400

#endif /* PATOS_SYSCALL_H */
`
    },
    "Tracing": {
      "trace.c": `/* Event tracing: a fixed ring of records, off by default (see Tracing/trace.conf). */
#include "../Include/types.h"

enum trace_event { TR_SYSCALL, TR_SWITCH, TR_IRQ, TR_FS, TR_PANIC };
struct trace_record { u64 ts_ms; u32 pid; u16 event; u16 arg; u64 value; };

#define TRACE_RECORDS 1024
static struct trace_record ring[TRACE_RECORDS];
static u32 head, count;
static bool enabled;
extern u64 patos_uptime_ms(void);

void trace_enable(bool on) { enabled = on; if (on) head = count = 0; }

void trace_event(u32 pid, enum trace_event ev, u16 arg, u64 value) {
    if (!enabled) return;
    ring[head] = (struct trace_record){ patos_uptime_ms(), pid, (u16)ev, arg, value };
    head = (head + 1) % TRACE_RECORDS;
    if (count < TRACE_RECORDS) count++;
}

u32 trace_snapshot(struct trace_record *out, u32 max) {
    u32 n = MIN(max, count), start = (head + TRACE_RECORDS - count) % TRACE_RECORDS;
    for (u32 i = 0; i < n; i++) out[i] = ring[(start + i) % TRACE_RECORDS];
    return n;
}
`
    }
  });
  const crc32 = (s) => { let c, crc = 0xFFFFFFFF; for (let i = 0; i < s.length; i++) { c = (crc ^ s.charCodeAt(i)) & 0xFF; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (~crc) >>> 0; };
  const mergeTree = (a, b) => { Object.keys(b).forEach((k) => { if (b[k] && typeof b[k] === 'object' && a[k] && typeof a[k] === 'object') mergeTree(a[k], b[k]); else a[k] = b[k]; }); return a; };
  const kernelCache = (tree, prefix, acc) => { Object.keys(tree).sort().forEach((k) => { const v = tree[k]; if (typeof v === 'string') acc[prefix + '/' + k] = crc32(v).toString(16).padStart(8, '0'); else kernelCache(v, prefix + '/' + k, acc); }); return acc; };

  // These are virtual System files. They are readable from PatOS Finder/Terminal
  // (with the normal System Integrity Protection rules), but are not host binaries.
  const SYSTEM = () => {
    const version = v();
    const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const pstr = (key, value) => `<key>${xml(key)}</key><string>${xml(value)}</string>`;
    const plist = (items) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${items.join('\n')}
</dict>
</plist>
`;
    const service = (label, executable, processName, pid) => plist([
      pstr('Label', label),
      `<key>ProgramArguments</key><array><string>${xml(executable)}</string></array>`,
      '<key>RunAtLoad</key><true/>',
      '<key>PatOSManaged</key><true/>',
      pstr('PatOSProcessName', processName),
      ...(pid == null ? [] : [`<key>PatOSProcessID</key><integer>${pid}</integer>`])
    ]);
    const framework = (name, description, api) => ({
      'Info.plist': plist([
        pstr('CFBundleIdentifier', 'com.patos.framework.' + name.toLowerCase()),
        pstr('CFBundleName', name),
        pstr('CFBundleVersion', version),
        pstr('PatOSDescription', description)
      ]),
      Headers: {
        [name + '.h']: `/* ${name} public interface — PatOS ${version} */
#ifndef ${name.toUpperCase()}_H
#define ${name.toUpperCase()}_H
/* This header documents the browser-safe PatOS interface. */
typedef struct { const char *name; const char *version; } patos_framework_info_t;
#endif
`
      },
      Modules: {
        'module.modulemap': `framework module ${name} {
  umbrella header "${name}.h"
  export *
}
`
      },
      Resources: { 'README.txt': description + '\n' },
      Sources: { [name + '.js']: api.trim() + '\n' }
    });
    const appBundle = (name, bundleId, sourceModule, description) => ({
      Contents: {
        'Info.plist': plist([
          pstr('CFBundleIdentifier', bundleId),
          pstr('CFBundleName', name),
          pstr('CFBundleVersion', version),
          pstr('PatOSSourceModule', sourceModule),
          pstr('PatOSDescription', description)
        ]),
        'AppManifest.json': JSON.stringify({
          name, bundleId, version, sourceModule,
          platform: 'PatOS browser runtime',
          executable: 'Loaded by the PatOS application manager'
        }, null, 2) + '\n',
        Resources: { 'README.txt': description + '\n' }
      }
    });

    const tree = {
      Kernel: {
        // Keep these original paths and names for compatibility with existing installs.
        'patos-kernel': 'PatOS kernel ' + version + ' (x86_64)\n',
        'kernel.cache': '\u0000'.repeat(32),
        'kernel.version': 'PatOS Kernel ' + version + '\nABI=patos-browser-1\nARCH=x86_64\n',
        'KernelConfig.plist': plist([
          pstr('ProductName', 'PatOS Kernel'),
          pstr('ProductVersion', version),
          pstr('Architecture', 'x86_64'),
          pstr('ExecutionModel', 'Browser-hosted simulation'),
          '<key>PreemptiveScheduling</key><true/>',
          '<key>ProtectedSystemVolume</key><true/>',
          '<key>PhysicalHardwareAccess</key><false/>'
        ]),
        'boot-arguments.conf': '# Default PatOS kernel boot arguments\nquiet=true\nsafe-mode=false\nverbose=false\nroot-volume=PatOS\n',
        'symbols.map': '00000000 T patos_kernel_entry\n00000120 T patos_scheduler_start\n00000240 T patos_memory_init\n00000360 T patos_ipc_init\n00000480 T patos_driver_registry_init\n',
        Architecture: {
          'x86_64.json': JSON.stringify({
            architecture: 'x86_64',
            profile: 'compatibility',
            addressModel: 'virtual',
            wordSize: 64,
            endianness: 'little',
            note: 'Reported architecture profile; execution remains inside the browser runtime.'
          }, null, 2) + '\n',
          'platform.h': `/* PatOS platform abstraction */
#pragma once
#define PATOS_ARCH_X86_64 1
#define PATOS_WORD_SIZE 64
#define PATOS_PLATFORM "browser"
typedef unsigned long patos_size_t;
typedef int patos_status_t;
`,
          'cpu-info.json': JSON.stringify({
            provider: 'navigator.hardwareConcurrency',
            reportedProcessors: 'runtime-detected',
            instructionExecution: 'JavaScript engine',
            hardwareIsolation: 'browser sandbox'
          }, null, 2) + '\n'
        },
        Documentation: {
          'layout.txt': 'Kernel reference tree\\n\\nArchitecture/  Platform and ABI profile\\nBoot/          Kernel entry and startup interfaces\\nDrivers/       Browser-backed device adapters\\nExtensions/    Loadable driver bundle manifests\\nIPC/           Internal message interfaces\\nMemory/        Runtime-managed memory interfaces\\nModules/       PatOS kernel module descriptors\\nScheduler/     Process scheduling model\\nSecurity/      System protection policy\\nTracing/       Diagnostic event configuration\\n'
        },
        Boot: {
          'entry.c': `/* Simulated kernel entry point — documentation/source reference only. */
#include "kernel.h"
int patos_kernel_entry(const patos_boot_context_t *boot) {
    if (boot == 0) return PATOS_EINVAL;
    patos_console_init();
    patos_memory_init(boot);
    patos_ipc_init();
    patos_driver_registry_init();
    return patos_scheduler_start();
}
`,
          'init.c': `/* Early startup order used by the PatOS firmware model. */
#include "kernel.h"
static const char *startup_services[] = {
    "launchd", "windowserver", "spotlightd", "syncd",
    "pilld", "timelined", "notifyd", "loginwindow"
};
unsigned int patos_startup_service_count(void) {
    return sizeof(startup_services) / sizeof(startup_services[0]);
}
`,
          'initramfs.manifest': 'volume=PatOS\nmount=/System\nrequired=/System/Kernel/patos-kernel\nrequired=/System/CoreServices/launchd\nrequired=/System/Library/LaunchDaemons\n',
          'kernel.h': `/* Shared kernel declarations for the PatOS reference model. */
#pragma once
#define PATOS_OK 0
#define PATOS_EINVAL 22
typedef struct { const char *volume; const char *boot_mode; } patos_boot_context_t;
void patos_console_init(void);
void patos_memory_init(const patos_boot_context_t *boot);
void patos_ipc_init(void);
void patos_driver_registry_init(void);
int patos_scheduler_start(void);
`
        },
        Memory: {
          'allocator.c': `/* Virtual allocator interface; memory remains managed by the browser. */
#include "memory.h"
void *patos_alloc(patos_size_t size) {
    if (size == 0) return 0;
    return patos_runtime_allocate(size);
}
void patos_free(void *pointer) {
    if (pointer != 0) patos_runtime_release(pointer);
}
`,
          'memory.h': `#pragma once
typedef unsigned long patos_size_t;
void *patos_runtime_allocate(patos_size_t size);
void patos_runtime_release(void *pointer);
void *patos_alloc(patos_size_t size);
void patos_free(void *pointer);
`,
          'virtual-memory.conf': 'mode=browser-managed\npage-size=logical\naddress-space=isolated\nswap=disabled\nphysical-memory-access=denied\n'
        },
        Scheduler: {
          'scheduler.c': `/* Process scheduling model; actual execution is managed by the PatOS process layer. */
typedef struct { int pid; const char *name; int system_process; } patos_task_t;
int patos_task_is_system(const patos_task_t *task) {
    return task != 0 && task->system_process != 0;
}
`,
          'process-table.json': JSON.stringify([
            { pid: 1, name: 'launchd', type: 'system' },
            { pid: 42, name: 'kernel_task', type: 'kernel' },
            { pid: 88, name: 'windowserver', type: 'system' },
            { pid: 97, name: 'spotlightd', type: 'system' },
            { pid: 103, name: 'syncd', type: 'system' },
            { pid: 110, name: 'pilld', type: 'system' },
            { pid: 120, name: 'wallpaperd', type: 'system' }
          ], null, 2) + '\n',
          'scheduler.conf': 'policy=priority-aware\nquantum=runtime-managed\nbackground-tasks=throttled\napp-process-isolation=PatOS-process-manager\n'
        },
        IPC: {
          'ipc.h': `#pragma once
typedef struct { unsigned int id; unsigned int length; } patos_message_header_t;
int patos_ipc_send(unsigned int endpoint, const void *message);
int patos_ipc_receive(unsigned int endpoint, void *buffer);
`,
          'message-bus.json': JSON.stringify({
            transport: 'in-memory event bus',
            namespaces: ['system', 'window', 'filesystem', 'notifications', 'activities'],
            access: 'permission-checked',
            persistence: false
          }, null, 2) + '\n'
        },
        Drivers: {
          Display: {
            'display.c': `/* Browser display adapter — never accesses the physical display directly. */
int patos_display_attach(void) { return patos_runtime_has_dom() ? 0 : -1; }
`,
            'display.conf': 'backend=DOM\ncompositor=windowserver\nscaling=devicePixelRatio\n'
          },
          Audio: {
            'audio.c': `/* Audio output adapter for the browser media runtime. */
int patos_audio_available(void) { return patos_runtime_audio_allowed(); }
`,
            'audio.conf': 'backend=WebAudio\npermission=browser-managed\n'
          },
          Input: {
            'input.c': `/* Keyboard, pointer and touch events are delivered by the browser. */
int patos_input_register(void) { return patos_runtime_register_input(); }
`,
            'input.conf': 'keyboard=DOM-events\npointer=PointerEvents\ntouch=PointerEvents\n'
          },
          Network: {
            'network.c': `/* Network status adapter; requests remain subject to browser policy. */
int patos_network_online(void) { return patos_runtime_online(); }
`,
            'network.conf': 'backend=Fetch\nconnectivity=navigator.onLine\ncredentials=origin-policy\n'
          },
          Storage: {
            'storage.c': `/* Storage adapter for PatOS virtual files and browser persistence. */
int patos_storage_mount(void) { return patos_runtime_mount("PatOS"); }
`,
            'storage.conf': 'volume=PatOS\nmetadata=IndexedDB\npersistent-state=browser-storage\n'
          }
        },
        Extensions: {
          'com.patos.display.kext': {
            Contents: {
              'Info.plist': plist([pstr('CFBundleIdentifier', 'com.patos.display'), pstr('CFBundleName', 'PatOS Display Extension'), pstr('PatOSBackend', 'DOM compositor')]),
              'Driver.c': `/* Display extension interface; rendered by the browser compositor. */
int patos_display_extension_start(void) { return patos_runtime_has_dom() ? 0 : -1; }
`
            }
          },
          'com.patos.input.kext': {
            Contents: {
              'Info.plist': plist([pstr('CFBundleIdentifier', 'com.patos.input'), pstr('CFBundleName', 'PatOS Input Extension'), pstr('PatOSBackend', 'Browser input events')]),
              'Driver.c': `/* Input extension interface; events are browser-delivered. */
int patos_input_extension_start(void) { return patos_runtime_register_input(); }
`
            }
          },
          'com.patos.storage.kext': {
            Contents: {
              'Info.plist': plist([pstr('CFBundleIdentifier', 'com.patos.storage'), pstr('CFBundleName', 'PatOS Storage Extension'), pstr('PatOSBackend', 'Virtual filesystem')]),
              'Driver.c': `/* Storage extension interface for the PatOS virtual volume. */
int patos_storage_extension_start(void) { return patos_runtime_mount("PatOS"); }
`
            }
          }
        },
        Modules: {
          'patos-fs.module': 'name=patos-fs\\nrole=virtual-filesystem-bridge\\nrequired=true\\n',
          'patos-ipc.module': 'name=patos-ipc\\nrole=internal-message-bus\\nrequired=true\\n',
          'patos-process.module': 'name=patos-process\\nrole=process-accounting-and-lifecycle\\nrequired=true\\n',
          'patos-device.module': 'name=patos-device\\nrole=browser-device-adapters\\nrequired=false\\n'
        },
        Tracing: {
          'trace.conf': 'enabled-by-default=false\\nbuffer=runtime-managed\\ninclude=kernel,process,filesystem,boot\\n',
          'syscalls.map': '0x01 patos_open\\n0x02 patos_read\\n0x03 patos_write\\n0x04 patos_close\\n0x10 patos_spawn\\n0x11 patos_signal\\n'
        },
        Security: {
          'system-integrity.conf': 'enabled-by-default=true\nprotected-path=/System\nroot-required=true\nrecovery-override=csrutil\n',
          'sandbox-policy.json': JSON.stringify({
            hostFilesystem: 'not-accessible',
            hostProcesses: 'not-accessible',
            hardware: 'browser-permission-controlled',
            systemFolder: 'PatOS virtual filesystem only'
          }, null, 2) + '\n'
        },
        Diagnostics: {
          'panic-format.txt': 'PatOS Kernel Panic\nKernel: patos-kernel\nFields: reason, timestamp, uptime, backtrace\nReport: stored in PatOS firmware state\n',
          'kernel.log': '[boot] PatOS kernel reference image loaded\n[boot] virtual runtime detected\n[boot] waiting for launchd\n'
        }
      },

      Boot: {
        'boot.efi': 'PatOS firmware boot entry\nArchitecture: x86_64\nVolume: PatOS\nNext: /System/Kernel/patos-kernel\n',
        'boot-manifest.json': JSON.stringify({
          label: 'PatOS',
          version,
          kernel: '/System/Kernel/patos-kernel',
          init: '/System/CoreServices/launchd',
          login: '/System/CoreServices/loginwindow',
          integrity: 'System Integrity Protection'
        }, null, 2) + '\n',
        'boot-args.conf': 'default=normal\nrecovery-key=R\nsafe-boot-key=Shift\nverbose-key=V\nstartup-picker-key=Alt\n',
        Startup: {
          'BootServices.plist': plist([
            '<key>Services</key><array><string>launchd</string><string>windowserver</string><string>notifyd</string><string>loginwindow</string></array>',
            '<key>VerifySystemVolume</key><true/>',
            '<key>ShowBootProgress</key><true/>'
          ]),
          'StartupItems.json': JSON.stringify([
            'mount-system-volume', 'verify-system-folder', 'load-kernel',
            'start-launchd', 'start-windowserver', 'start-loginwindow'
          ], null, 2) + '\n'
        }
      },

      CoreServices: {
        // Original CoreServices entries are retained for compatibility.
        'boot.efi': 'PatOS boot loader\n',
        'launchd': 'PatOS service manager\nRole: PID 1\nConfig: /System/Library/LaunchDaemons\n',
        'windowserver': 'PatOS window and compositor service\nRole: PID 88\nFramework: /System/Library/Frameworks/Windows.framework\n',
        'loginwindow': 'PatOS login window\n',
        'loginwindow.conf': 'lock-screen=PatOS\npassword-provider=PatOS-settings\nsession-manager=PatOS-shell\n',
        'SystemVersion.plist': plist([
          pstr('ProductName', 'PatOS'),
          pstr('ProductVersion', version),
          pstr('BuildType', 'Browser Runtime'),
          pstr('SystemRoot', '/System')
        ]),
        'SystemServices.plist': plist([
          '<key>CoreServices</key><array><string>launchd</string><string>loginwindow</string><string>windowserver</string></array>',
          '<key>RequiresKernel</key><true/>'
        ])
      },

      Applications: {
        'Finder.app': appBundle('Finder', 'com.patos.finder', 'js/apps/finder.js', 'PatOS file manager and virtual volume browser.'),
        'Terminal.app': appBundle('Terminal', 'com.patos.terminal', 'js/apps/terminal.js', 'PatOS command-line interface with simulated system commands.'),
        'Activity Monitor.app': appBundle('Activity Monitor', 'com.patos.activity', 'js/apps/activity.js', 'Process list, PID inspection, CPU tracking and Force Quit.'),
        'System Settings.app': appBundle('System Settings', 'com.patos.settings', 'js/apps/settings.js', 'PatOS preferences, devices, security and system configuration.')
      },

      Library: {
        Drivers: {
          // Keep the four original driver files in their original locations.
          'display.driver': '',
          'audio.driver': '',
          'input.driver': '',
          'network.driver': '',
          Display: { 'DisplayDriver.plist': plist([pstr('Driver', 'PatOS Display'), pstr('Backend', 'DOM compositor')]) },
          Audio: { 'AudioDriver.plist': plist([pstr('Driver', 'PatOS Audio'), pstr('Backend', 'Web Audio')]) },
          Input: { 'InputDriver.plist': plist([pstr('Driver', 'PatOS Input'), pstr('Backend', 'Browser events')]) },
          Network: { 'NetworkDriver.plist': plist([pstr('Driver', 'PatOS Network'), pstr('Backend', 'Fetch API')]) },
          Storage: { 'StorageDriver.plist': plist([pstr('Driver', 'PatOS Storage'), pstr('Backend', 'IndexedDB')]) }
        },
        Fonts: {
          'PatOS Sans.font': '',
          'PatOS Mono.font': 'Family=PatOS Mono\nRole=System monospace interface\n',
          'FontCatalog.plist': plist([pstr('Default', 'PatOS Sans'), pstr('Monospace', 'PatOS Mono')])
        },
        Frameworks: {
          'PatCore.framework': framework('PatCore', 'Core runtime interfaces and shared system primitives.', `export const PatCore = Object.freeze({
  version: "${version}",
  runtime: "PatOS",
  storage: "virtual-filesystem",
  events: "system-event-bus"
});`),
          'Windows.framework': framework('Windows', 'Window lifecycle, focus, panels and workspace coordination.', `export const WindowSystem = {
  get windows() { return PatOS.wm.windows; },
  get active() { return PatOS.wm.active; },
  closeAll() { return PatOS.wm.closeAll(); }
};`),
          'LiquidGlass.framework': framework('LiquidGlass', 'PatOS visual materials, translucency and motion tokens.', `export const LiquidGlass = Object.freeze({
  material: "liquid-glass",
  motion: "system",
  rendering: "browser-compositor"
});`),
          'Spotlight.framework': framework('Spotlight', 'System-wide indexing and search interfaces.', `export const Spotlight = {
  show() { return PatOS.spotlight.show(); },
  hide() { return PatOS.spotlight.hide(); },
  toggle() { return PatOS.spotlight.toggle(); }
};`),
          'SharedSpaces.framework': framework('SharedSpaces', 'Shared workspaces and collaboration interfaces.', `export const SharedSpaces = {
  provider: "PatOS",
  persistence: "account-and-device",
  transport: "permission-controlled"
};`),
          'UniversalActions.framework': framework('UniversalActions', 'Shared action registration and dispatch.', `export const UniversalActions = {
  list() { return PatOS.actions ? PatOS.actions.list() : []; }
};`)
        },
        PrivateFrameworks: {
          'PatOSFirmware.framework': framework('PatOSFirmware', 'Startup, recovery, reinstall and simulated power management.', `export const Firmware = {
  restart() { return PatOS.firmware.power("restart"); },
  recovery() { return PatOS.firmware.recovery(); }
};`),
          'PatOSProcess.framework': framework('PatOSProcess', 'Process accounting, system PIDs and process lifecycle.', `export const ProcessRuntime = {
  systemProcesses: ["launchd", "kernel_task", "windowserver", "spotlightd", "syncd", "pilld", "wallpaperd"]
};`)
        },
        LaunchDaemons: {
          'com.patos.launchd.plist': service('com.patos.launchd', '/System/CoreServices/launchd', 'launchd', 1),
          'com.patos.windowserver.plist': service('com.patos.windowserver', '/System/CoreServices/windowserver', 'windowserver', 88),
          'com.patos.spotlightd.plist': service('com.patos.spotlightd', '/System/Library/Services/spotlightd', 'spotlightd', 97),
          'com.patos.syncd.plist': service('com.patos.syncd', '/System/Library/Services/syncd', 'syncd', 103),
          'com.patos.pilld.plist': service('com.patos.pilld', '/System/Library/Services/pilld', 'pilld', 110),
          'com.patos.wallpaperd.plist': service('com.patos.wallpaperd', '/System/Library/Services/wallpaperd', 'wallpaperd', 120),
          'com.patos.notifyd.plist': service('com.patos.notifyd', '/System/Library/Services/notifyd', 'notifyd'),
          'com.patos.timelined.plist': service('com.patos.timelined', '/System/Library/Services/timelined', 'timelined'),
          'com.patos.backupd.plist': service('com.patos.backupd', '/System/Library/Services/backupd', 'backupd')
        },
        LaunchAgents: {
          'com.patos.finder.plist': service('com.patos.finder', '/System/Applications/Finder.app', 'Finder'),
          'com.patos.dock.plist': service('com.patos.dock', '/System/Library/Services/dock', 'Dock'),
          'com.patos.menubar.plist': service('com.patos.menubar', '/System/Library/Services/menubar', 'MenuBar'),
          'com.patos.patvoice.plist': service('com.patos.patvoice', '/System/Library/Services/patvoice', 'PatVoice')
        },
        Preferences: {
          'SystemConfiguration.plist': plist([
            pstr('ComputerName', 'PatOS'),
            pstr('StartupVolume', 'PatOS'),
            pstr('InterfaceStyle', 'Liquid Glass'),
            '<key>AutomaticUpdates</key><true/>'
          ]),
          'Security.plist': plist([
            '<key>SystemIntegrityProtection</key><true/>',
            '<key>RequireRootForSystemChanges</key><true/>',
            '<key>AllowRecoveryOverride</key><true/>'
          ]),
          'PowerManagement.plist': plist([
            '<key>RestartSupported</key><true/>',
            '<key>ShutdownSupported</key><true/>',
            '<key>SleepManagedByBrowser</key><true/>'
          ])
        },
        Services: {
          'README.txt': 'Service entry points are managed by launchd. These descriptors document PatOS services; they are not host daemons.\n',
          'spotlightd': 'PatOS search and indexing service\n',
          'syncd': 'PatOS local-first synchronization service\n',
          'pilld': 'PatOS Pill and Live Activities service\n',
          'wallpaperd': 'PatOS wallpaper and desktop presentation service\n',
          'notifyd': 'PatOS notification delivery service\n',
          'timelined': 'PatOS timeline and activity history service\n',
          'backupd': 'PatOS backup and snapshot service\n',
          'dock': 'PatOS Dock and application launcher service\n',
          'menubar': 'PatOS menu bar and system status service\n',
          'patvoice': 'PatOS optional voice activation service\n'
        }
      },

      Configuration: {
        'SystemProfile.plist': plist([
          pstr('ProductName', 'PatOS'),
          pstr('ProductVersion', version),
          pstr('ModelName', 'PatOS Browser Computer'),
          pstr('BootVolume', 'PatOS'),
          pstr('KernelPath', '/System/Kernel/patos-kernel')
        ]),
        Network: {
          'networkd.conf': 'backend=browser-fetch\nonline-state=navigator.onLine\nproxy=browser-policy\n',
          'interfaces.json': JSON.stringify({ interfaces: ['browser-network'], physicalInterfacesVisible: false }, null, 2) + '\n'
        },
        Security: {
          'SIP.conf': 'SystemIntegrityProtection=enabled\nProtectedPaths=/System\nRootAccess=Terminal-sudo-or-Recovery\nStateOverride=localStorage:patos-fw\n',
          'permissions.json': JSON.stringify({
            systemFolder: 'root-only',
            appIsolation: 'PatOS process and permission model',
            hostOperatingSystem: 'unavailable'
          }, null, 2) + '\n'
        },
        Storage: {
          'volumes.conf': 'PatOS=virtual\nmetadata=IndexedDB\nsettings=localStorage\nrescue-volume=patos-rescue\n',
          'mounts.json': JSON.stringify([{ name: 'PatOS', path: '/', type: 'virtual-volume' }], null, 2) + '\n'
        }
      },

      Resources: {
        'PatOS.icns': 'PatOS virtual system icon resource\n',
        'BootLogo.txt': 'P\nPatOS startup mark\n',
        'en.lproj': { 'System.strings': '"ProductName" = "PatOS";\n"Recovery" = "PatOS Recovery";\n' },
        'fr.lproj': { 'System.strings': '"ProductName" = "PatOS";\n"Recovery" = "Récupération de PatOS";\n' }
      },

      Diagnostics: {
        'README.txt': 'System diagnostics and reports generated by the PatOS firmware model.\n',
        'boot.log': '[boot] firmware initialized\n[boot] System volume mounted\n[boot] kernel loaded\n[boot] launchd started\n',
        'panic-reports': { 'README.txt': 'Kernel panic reports are generated when the simulated PatOS kernel stops.\n' },
        'install.log': 'PatOS installer log\nInstall target: /System\n'
      },

      usr: {
        bin: {
          'patctl.manifest': 'command=patctl\npurpose=PatOS system information and service control\nbackend=PatOS Terminal\n',
          'launchctl.manifest': 'command=launchctl\npurpose=Inspect and manage simulated launch services\nbackend=PatOS Terminal\n',
          'fsck.patos.manifest': 'command=fsck.patos\npurpose=Check the PatOS virtual filesystem\nbackend=Recovery First Aid\n',
          'system_profiler.manifest': 'command=system_profiler\npurpose=Display the PatOS virtual system profile\nbackend=PatOS system metadata\n'
        },
        sbin: {
          'reboot.manifest': 'command=reboot\npurpose=Restart into normal, recovery, safe or verbose startup\n',
          'shutdown.manifest': 'command=shutdown\npurpose=Simulated PatOS shutdown\n'
        }
      },

      'README.txt': `PatOS System Volume
==================

Product: PatOS
Version: ${version}
Kernel: /System/Kernel/patos-kernel
Boot loader: /System/Boot/boot.efi
Service manager: /System/CoreServices/launchd

This is PatOS's protected virtual System directory. It contains the kernel
reference files, startup manifests, service definitions, framework interfaces,
drivers, application manifests and system configuration.

These files live inside PatOS's virtual filesystem. They are not files in the
computer's real operating system, do not execute as host binaries, and do not
provide direct access to physical hardware.

System Integrity Protection protects this directory. Use the PatOS Recovery
environment or the supported sudo workflow to make system-level changes.
`
    };
    // the kernel sources are added to the Kernel folder, and kernel.cache lists the checksum of each one
    mergeTree(tree.Kernel, KERNEL_SOURCES());
    tree.Kernel['kernel.cache'] = JSON.stringify({ kernel: version, rev: KERNEL_REV, checksums: kernelCache(tree.Kernel, '/System/Kernel', {}) }, null, 2) + '\n';
    return tree;
  };

  function ensureSystem() {
    if (fw().state === 'nosystem' || !PatOS.fs) return;
    PatOS.fs.asRoot(() => {
      if (!PatOS.fs.exists('/System')) PatOS.fs.mkdir('/System');
      if (!PatOS.fs.isDir('/System')) return;

      // Add missing entries to existing installs without overwriting user/system data.
      // In particular, the original /System/Kernel/patos-kernel is left untouched.
      // Files under /System/Kernel are kept current: they are rewritten when KERNEL_REV is newer than the copy on disk.
      const make = (dir, tree) => Object.entries(tree).forEach(([name, val]) => {
        const path = dir + '/' + name;
        const kernel = path.startsWith('/System/Kernel/');
        if (typeof val === 'string') {
          const n = PatOS.fs.exists(path) ? PatOS.fs.get(path) : null;
          if (!n) PatOS.fs.write(path, val, kernel ? { fwRev: KERNEL_REV } : undefined);
          else if (kernel && n.type === 'file' && n.fwRev !== KERNEL_REV) PatOS.fs.write(path, val, { fwRev: KERNEL_REV });
          return;
        }
        if (!PatOS.fs.exists(path)) PatOS.fs.mkdir(path);
        if (PatOS.fs.isDir(path)) make(path, val);
      });
      make('/System', SYSTEM());
    });
  }
  // the Terminal (or anything with sudo) removed /System: PatOS freezes, then restarts and can't find itself
  async function systemDeleted() {
    setFw(Object.assign(fw(), { state: 'nosystem', t: Date.now() }));
    freeze();
    await wait(3000);
    power('restart', true);
  }
  function freeze() {
    document.documentElement.classList.add('fw-frozen');
    const veil = h('div', { class: 'fw-freeze', tabindex: '-1' }); document.body.appendChild(veil);
    ['keydown', 'keyup', 'pointerdown', 'wheel', 'contextmenu'].forEach((ev) => veil.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); }, { capture: true, passive: false }));
    addEventListener('keydown', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
    veil.focus();
  }

  /* ---------- screens ---------- */
  function screen(cls, ...kids) { if (window.__patosBootOK) window.__patosBootOK(); // (PatOS started fine: a firmware screen is not a failed start, js/preload.js)
    const s = h('div', { class: 'fw-screen ' + cls }, ...kids); document.body.appendChild(s); requestAnimationFrame(() => s.classList.add('in')); return s; }
  const hideBoot = () => { const b = document.getElementById('boot'); if (b) b.classList.add('hidden'); };
  function bootBar(msg) {
    const b = document.getElementById('boot'); if (!b) return { set() {} };
    b.classList.remove('hidden'); const fill = b.querySelector('.boot-fill'); let m = b.querySelector('.boot-msg'); if (msg) { if (!m) { m = h('div', { class: 'boot-msg' }); b.appendChild(m); } m.textContent = msg; }
    return { set(p) { if (fill) fill.style.width = p + '%'; } };
  }
  const DISK = '<svg viewBox="0 0 64 64" width="96" height="96" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="8" y="18" width="48" height="30" rx="5"/><path d="M8 38h48"/><circle cx="48" cy="43" r="1.8" fill="currentColor"/><path d="M27 26.5a5 5 0 1 1 6.5 4.8c-1.3.4-1.5 1.2-1.5 2.4" stroke-linecap="round"/></svg>';

  // the boot that can't find /System: the bar creeps, stops, and the firmware says so
  async function failedBoot() {
    const bar = bootBar(''); bar.set(8);
    const ms = 3000 + Math.random() * 2000, s0 = Date.now();
    while (Date.now() - s0 < ms) { bar.set(8 + 30 * (Date.now() - s0) / ms); await wait(120); }
    await wait(500); hideBoot();
    const sc = screen('fw-nosys',
      h('div', { class: 'fw-ic', html: DISK }),
      h('h1', {}, T('PatOS might have been deleted from this device')),
      h('p', {}, T('PatOS couldn’t find its System folder, so it can’t start.')),
      h('div', { class: 'fw-btns' }, h('button', { class: 'fw-btn primary', onclick: () => { sc.remove(); reinstall(); } }, T('Reinstall PatOS')), h('button', { class: 'fw-btn', onclick: () => { sc.remove(); setFw(Object.assign(fw(), {})); power('restart', true); } }, T('Restart'))),
      h('small', {}, T('This erases PatOS on this device. Your files and settings are kept and offered back after setup.')));
    return sc;
  }

  /* ---------- reinstall (with a rescue copy of your work) ---------- */
  function rescueDB() { return new Promise((ok, bad) => { const r = indexedDB.open(RESCUE_DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); }
  async function rescueSet(val) { const db = await rescueDB(); await new Promise((ok, bad) => { const tx = db.transaction('x', 'readwrite'); if (val == null) tx.objectStore('x').delete('state'); else tx.objectStore('x').put(val, 'state'); tx.oncomplete = ok; tx.onerror = () => bad(tx.error); }); db.close(); }
  async function rescueGet() { const db = await rescueDB(); const v2 = await new Promise((ok) => { const r = db.transaction('x').objectStore('x').get('state'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); db.close(); return v2; }
  async function reinstall() {
    hideBoot();
    const step = h('p', {}, ''), fill = h('div', { class: 'fw-fill' });
    const sc = screen('fw-install', h('div', { class: 'fw-logo' }, 'P'), h('h1', {}, T('Reinstalling PatOS')), h('div', { class: 'fw-bar' }, fill), step);
    const steps = ['Keeping a copy of your files and settings…', 'Preparing the disk…', 'Copying the system files…', 'Installing the System folder…', 'Setting up apps…', 'Finishing…'];
    let rescued = false;
    for (let i = 0; i < steps.length; i++) {
      step.textContent = T(steps[i]); fill.style.width = Math.round((i + 1) / steps.length * 100) + '%';
      if (i === 0) { try { if (PatOS.backup && PatOS.backup.collect) { const st = await PatOS.backup.collect({ blobs: false }); await rescueSet({ t: Date.now(), state: st }); rescued = true; } } catch (e) { rescued = false; } }
      await wait(i === 0 ? 900 : 1000 + Math.random() * 900);
    }
    step.textContent = T('PatOS is installed. Restarting…'); await wait(900); void sc;
    setFw({ state: 'installed', rescue: rescued, t: Date.now() });
    try { localStorage.setItem('patos-wipe', '1'); } catch (e) {}
    reload();
  }
  // after setup: bring back what you had before reinstalling?
  async function offerRescue() {
    const f = fw(); if (f.state !== 'installed') return;
    // only once setup is finished and someone is signed in
    while (!PatOS.store.get('setupDone', false) || !PatOS.loggedIn || document.getElementById('setup')) await wait(1000);
    await wait(800);
    setFw({});
    if (!f.rescue) return;
    let r = null; try { r = await rescueGet(); } catch (e) {}
    if (!r || !r.state) return;
    const yes = await PatOS.confirmBox(T('Bring back your files and settings?'), T('PatOS was reinstalled. A copy of what you had before is on this device.'), { ok: T('Bring Back'), icon: 'settings' });
    if (yes) { try { await PatOS.backup.apply(r.state); await rescueSet(null); PatOS.notify({ title: T('Your files are back'), body: T('PatOS restarts to finish.'), icon: 'settings' }); await wait(1200); power('restart', true); } catch (e) { PatOS.alertBox(T('That didn’t work'), e.message, { icon: 'settings' }); } }
    else { try { await rescueSet(null); } catch (e) {} }
  }

  /* ---------- Recovery ---------- */
  function recovery() {
    hideBoot();
    const body = h('div', { class: 'fw-rbody' });
    const opt = (ic, title, sub, fn) => h('button', { class: 'fw-ropt', onclick: fn }, h('span', { class: 'fw-ric' }, ic), h('span', {}, h('b', {}, T(title)), h('small', {}, T(sub))));
    const home = () => { body.innerHTML = ''; body.append(
      opt('↺', 'Restore from a Snapshot', 'Go back to how PatOS was at an earlier moment.', snapshots),
      opt('⤓', 'Reinstall PatOS', 'Install PatOS again (your files are kept and offered back).', () => { sc.remove(); reinstall(); }),
      opt('✚', 'Disk Utility', 'Check PatOS’s disk with First Aid.', firstAid),
      opt('>_', 'Terminal', 'Commands for recovery: resetpassword, csrutil, reboot.', terminal)); };
    const back = () => h('button', { class: 'fw-btn', onclick: home }, '‹ ' + T('Back'));
    async function snapshots() {
      body.innerHTML = ''; const l = PatOS.backup ? PatOS.backup.list() : [];
      body.append(h('h2', {}, T('Restore from a Snapshot')));
      if (!l.length) body.append(h('p', {}, T('There are no snapshots on this device.')));
      l.slice(0, 12).forEach((s) => body.append(h('button', { class: 'fw-ropt small', onclick: async (e) => { e.currentTarget.disabled = true; try { await PatOS.backup.restoreSnapshot(s.key); body.innerHTML = ''; body.append(h('h2', {}, T('Restored')), h('p', {}, T('PatOS restarts with that snapshot.')), h('button', { class: 'fw-btn primary', onclick: () => { setFw({}); reload(); } }, T('Restart'))); } catch (x) { PatOS.alertBox(T('That didn’t work'), x.message); } } },
        h('span', {}, h('b', {}, s.label || T('Snapshot')), h('small', {}, new Date(s.t).toLocaleString(PatOS.locale) + ' · ' + (s.files || 0) + ' ' + T('files'))))));
      body.append(back());
    }
    async function firstAid() {
      body.innerHTML = ''; const log = h('pre', { class: 'fw-log' }); body.append(h('h2', {}, T('First Aid on “PatOS”')), log);
      const line = async (s, ms) => { log.textContent += s + '\n'; await wait(ms || 600); };
      let files = 0, dirs = 0; try { PatOS.fs.asRoot(() => PatOS.fs.walk('/', (p, n) => { if (n.type === 'dir') dirs++; else files++; })); } catch (e) {}
      let used = '?'; try { const e = await navigator.storage.estimate(); used = Math.round((e.usage || 0) / 1048576) + ' MB'; } catch (e) {}
      await line(T('Checking the volume “PatOS”…'));
      await line(T('Checking the file system:') + ' ' + files + ' ' + T('files') + ', ' + dirs + ' ' + T('folders'), 900);
      await line(T('Checking storage:') + ' ' + used + ' ' + T('used'));
      const sys = PatOS.fs.exists('/System') && fw().state !== 'nosystem';
      await line(sys ? T('Checking the System folder… OK') : T('The System folder is missing. First Aid can’t repair this: reinstall PatOS.'), 900);
      await line(sys ? T('First Aid finished. The volume “PatOS” appears to be OK.') : T('First Aid found a problem it can’t repair.'), 200);
      body.append(back());
    }
    function terminal() {
      body.innerHTML = ''; const log = h('pre', { class: 'fw-log' }, 'PatOS Recovery Terminal. Type help.\n'); const inp = h('input', { class: 'fw-tin', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Command' });
      const out = (s) => { log.textContent += s + '\n'; log.scrollTop = log.scrollHeight; };
      inp.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return; const c = inp.value.trim(); inp.value = ''; out('# ' + c); const [cmd, arg] = c.split(/\s+/);
        if (cmd === 'help') out('resetpassword   remove the login password\ncsrutil status|disable|enable   System Integrity Protection\nreboot   restart\nexit   back');
        else if (cmd === 'resetpassword') { if (await PatOS.confirmBox(T('Remove the login password?'), T('PatOS will start without asking for a password.'))) { PatOS.setSetting('password', ''); out('The login password was removed.'); } }
        else if (cmd === 'csrutil') { const f = fw(); if (arg === 'disable') { setFw(Object.assign(f, { sip: false })); out('System Integrity Protection is off. Restart for it to take effect.'); } else if (arg === 'enable') { delete f.sip; setFw(f); out('System Integrity Protection is on.'); } else out('System Integrity Protection status: ' + (f.sip === false ? 'disabled' : 'enabled') + '.'); }
        else if (cmd === 'reboot') { setFw(Object.assign(fw(), {})); reload(); }
        else if (cmd === 'exit') home();
        else if (cmd) out(cmd + ': command not found');
      });
      body.append(log, inp, back()); setTimeout(() => inp.focus(), 50);
    }
    const sc = screen('fw-recovery', h('div', { class: 'fw-rhead' }, h('div', { class: 'fw-logo sm' }, 'P'), h('b', {}, 'PatOS Recovery'), h('div', { style: { flex: 1 } }), h('button', { class: 'fw-btn', onclick: () => { setFw(Object.assign(fw(), {})); reload(); } }, T('Restart'))), body);
    home();
  }

  /* ---------- boot picker (Alt/Option) ---------- */
  function picker(normal) {
    hideBoot();
    const go = (fn) => { sc.remove(); fn(); };
    const disk = (name, fn, on) => { const b = h('button', { class: 'fw-disk' + (on ? ' on' : ''), onclick: () => go(fn) }, h('span', { class: 'fw-ic', html: DISK.replace('M27 26.5a5 5 0 1 1 6.5 4.8c-1.3.4-1.5 1.2-1.5 2.4', '') }), h('span', {}, name)); return b; };
    const sc = screen('fw-picker', h('div', { class: 'fw-disks' }, disk('PatOS', () => { const b = document.getElementById('boot'); if (b) b.classList.remove('hidden'); normal(); }, true), disk('Recovery', recovery)), h('small', {}, T('Choose the startup disk')));
    sc.querySelector('.fw-disk').focus();
  }

  /* ---------- verbose boot (V): the boot log instead of the logo ---------- */
  const LOG = () => ['PatOS boot loader ' + v(), 'Loading kernel /System/Kernel/patos-kernel', 'kernel: PatOS ' + v() + ' x86_64', 'kernel: memory map: ' + (navigator.deviceMemory || 4) + ' GB usable', 'kernel: ' + (navigator.hardwareConcurrency || 4) + ' processors online',
    'acpi: power button ready', 'pci: display controller (' + screen_() + ')', 'input: keyboard, pointer' + (navigator.maxTouchPoints ? ', touchscreen' : ''), 'audio: output device ready', 'net: ' + (navigator.onLine ? 'link up' : 'no link'),
    'fs: mounting “PatOS” (IndexedDB)', 'fs: journal replayed, 0 errors', 'storage: persistent', 'sip: System Integrity Protection ' + (fw().sip === false ? 'disabled' : 'enabled'), 'launchd: starting services',
    'launchd: windowserver (Liquid Glass)', 'launchd: spotlightd', 'launchd: syncd', 'launchd: timelined', 'launchd: notifyd', 'launchd: loginwindow', 'boot: done'];
  function screen_() { return Math.round(window.screen.width * devicePixelRatio) + 'x' + Math.round(window.screen.height * devicePixelRatio); }
  async function verbose(normal) {
    hideBoot();
    const log = h('pre', {}); const sc = screen('fw-verbose', log); let ms = 0;
    for (const l of LOG()) { ms = (performance.now() / 1000).toFixed(6); log.textContent += '[' + String(ms).padStart(12) + '] ' + l + '\n'; await wait(40 + Math.random() * 90); }
    await wait(400); sc.remove(); const b = document.getElementById('boot'); if (b) b.classList.remove('hidden'); normal();
  }

  /* ---------- kernel panic ---------- */
  let panicking = false;
  async function panic(reason) {
    panicking = true;
    setFw(Object.assign(fw(), { panic: { t: Date.now(), reason: String(reason || 'Attempted to kill init!').slice(0, 200) } }));
    freeze();
    const log = h('pre', {}, 'panic(cpu 0 caller 0xffffff8001a2c3d4): "' + (reason || 'Attempted to kill init!') + '"\n' +
      'Backtrace (CPU 0), Frame : Return Address\n' + Array.from({ length: 8 }, () => '0x' + Math.random().toString(16).slice(2, 14) + ' : 0x' + Math.random().toString(16).slice(2, 14)).join('\n') +
      '\n\nKernel version: PatOS ' + v() + ' patos-kernel\nSystem uptime: ' + Math.round(performance.now() / 1000) + ' s');
    const left = h('b', {}, '5');
    screen('fw-panic', h('h1', {}, T('PatOS ran into a problem and needs to restart.')), log, h('p', {}, T('Restarting in'), ' ', left, ' s'));
    for (let i = 5; i > 0; i--) { left.textContent = String(i); await wait(1000); }
    reload();
  }
  async function panicReport() {
    const f = fw(); if (!f.panic || panicking) return; const p = f.panic; delete f.panic; setFw(f);
    if (await PatOS.confirmBox(T('PatOS restarted because of a problem'), T('Your windows were closed. You can see the report of what happened.'), { ok: T('Show Report'), icon: 'settings' }))
      PatOS.alertBox(T('Problem report'), 'panic: ' + p.reason + '\n' + new Date(p.t).toLocaleString(PatOS.locale) + '\nPatOS ' + v(), { icon: 'settings' });
  }

  /* ---------- restart and shut down, like a computer ---------- */
  async function power(kind, now) {
    if (!now && !(await PatOS.confirmBox(T(kind === 'restart' ? 'Restart PatOS?' : 'Shut down PatOS?'), T('Open windows will close.'), { ok: T(kind === 'restart' ? 'Restart' : 'Shut Down') }))) return;
    try { PatOS.session && PatOS.session.snapshot(); await PatOS.flush(); } catch (e) {}
    try { PatOS.wm.closeAll(); } catch (e) {}
    PatOS.loggedIn = false;
    const sc = screen('fw-power', h('div', { class: 'fw-spin' }), h('p', {}, T(kind === 'restart' ? 'Restarting…' : 'Shutting down…')));
    await wait(1400); sc.classList.add('black'); await wait(700);
    if (kind === 'restart') return reload();
    try { PatOS.wallpaper.stop(); } catch (e) {}
    const d = document.getElementById('desktop'); if (d) d.classList.add('hidden');
    const off = document.getElementById('off'); if (off) { off.querySelector('.off-msg').innerHTML = T('PatOS is shut down.') + '<br><small>' + T('Click anywhere to start up.') + '</small>'; off.classList.remove('hidden'); off.addEventListener('pointerdown', reload, { once: true }); }
    sc.remove();
  }
  if (PatOS.power) { PatOS.power.restart = () => power('restart'); PatOS.power.shutdown = () => power('shutdown'); }

  /* ---------- the boot ---------- */
  function start(normal) {
    const f = fw();
    if (f.state === 'nosystem') { failedBoot(); return; }
    const once = f.next || null; if (once) { delete f.next; setFw(f); }
    const go = () => {
      if (once === 'recovery' || held.has('r')) return recovery();
      if (held.has('alt')) return picker(normal);
      // Safe Boot lasts until the next normal start (a restart without Shift)
      try { if (once === 'safe' || held.has('shift')) sessionStorage.setItem('patos-safe', '1'); else sessionStorage.removeItem('patos-safe'); } catch (e) {}
      applySafe();
      if (once === 'verbose' || held.has('v') || f.verboseAlways) return verbose(normal);
      normal();
    };
    setTimeout(go, held.size ? 0 : 150);
  }
  function applySafe() {
    const safe = (() => { try { return sessionStorage.getItem('patos-safe') === '1'; } catch (e) { return false; } })();
    PatOS.safeBoot = safe; document.documentElement.classList.toggle('safe-boot', safe);
  }
  PatOS.on('wm:ready', () => { setTimeout(() => { panicReport(); if (PatOS.safeBoot) PatOS.notify({ title: T('Safe Boot'), body: T('Safe Boot: no widgets, 3D wallpaper or automations. Restart to leave it.'), icon: 'settings' }); }, 1200); });

  ensureSystem();
  if (PatOS.repoMirror && !sessionStorage.getItem('patos-safe')) PatOS.repoMirror.start(); // the live GitHub copy in /System (js/core.js)
  if (fw().state === 'installed') offerRescue();
  PatOS.firmware = {
    start, ensureSystem, systemDeleted, panic, recovery, reinstall, power, freeze,
    sipOff: () => fw().sip === false,
    next(kind) { const f = fw(); f.next = kind; setFw(f); },
    verboseAlways(on) { const f = fw(); if (on) f.verboseAlways = true; else delete f.verboseAlways; setFw(f); },
    log: LOG, state: fw
  };
})();
