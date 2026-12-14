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
  // (4.2) the sources themselves are in js/kernel-sources.js, read only when /System/Kernel needs writing (see ensureSystem)
  const KERNEL_SOURCES = () => (typeof window.PatKernelSources === 'function' ? window.PatKernelSources() : null);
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
    const ks = KERNEL_SOURCES(); // (null until js/kernel-sources.js is read: the Kernel folder is then left as it is)
    if (ks) { mergeTree(tree.Kernel, ks); tree.Kernel['kernel.cache'] = JSON.stringify({ kernel: version, rev: KERNEL_REV, checksums: kernelCache(tree.Kernel, '/System/Kernel', {}) }, null, 2) + '\n'; }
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
      // (4.2) the kernel sources: read and written only when the copy on disk is missing or older than KERNEL_REV
      const kc = PatOS.fs.exists('/System/Kernel/kernel.cache') ? PatOS.fs.get('/System/Kernel/kernel.cache') : null;
      if (!KERNEL_SOURCES() && (!kc || kc.fwRev !== KERNEL_REV)) loadKernelSources().then((ok) => { if (ok && fw().state !== 'nosystem') PatOS.fs.asRoot(() => make('/System', SYSTEM())); });
    });
  }
  let kernelLoading = null;
  function loadKernelSources() {
    if (KERNEL_SOURCES()) return Promise.resolve(true);
    if (!kernelLoading) kernelLoading = (async () => {
      const tag = document.querySelector('script[type="patos/kernel"]'); const r = await fetch((tag && tag.getAttribute('src')) || 'js/kernel-sources.js'); if (!r.ok) return false;
      const sc = document.createElement('script'); sc.text = await r.text(); document.head.appendChild(sc); return !!KERNEL_SOURCES();
    })().catch(() => { kernelLoading = null; return false; });
    return kernelLoading;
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
