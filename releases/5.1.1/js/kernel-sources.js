/* The reference kernel sources of /System/Kernel (C, headers, linker script, Makefile), moved out of js/firmware.js in 4.2:
   ~90 KB that every start parsed although they are only written when /System/Kernel is missing or KERNEL_REV changes.
   js/firmware.js reads this file only then (type="patos/kernel" in index.html, kept offline with the other files). */
window.PatKernelSources = () => ({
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
