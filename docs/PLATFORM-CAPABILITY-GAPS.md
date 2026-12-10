# What macOS, Windows 11 Pro and ChromeOS Have That PatOS Does Not

> Status: comparative research note, organized December 2026.
> Scope: capabilities documented by the platforms but not established as equivalent PatOS capabilities in the repository documentation reviewed.
> This is not a claim that PatOS must become a traditional desktop OS. Some gaps are intentionally outside a browser environment's control.

## How to read this comparison

- "Not documented" means the reviewed PatOS README and documentation do not establish an equivalent. It does not prove no experimental code exists anywhere.
- Availability varies by hardware, edition, region, account and configuration.
- Native OS and hardware integrations may only be approximated in a browser, or may require a separate native companion.
- PatOS already has meaningful equivalents in some areas; those are acknowledged below.

---

# 1. macOS capabilities not documented as equivalent in PatOS

## Apple hardware and device ecosystem

1. **Continuity Camera:** Use an iPhone as a Mac camera or microphone, including supported photo and document-scanning workflows.
2. **iPhone Mirroring:** View and interact with a nearby iPhone from a Mac, subject to Apple's requirements.
3. **Sidecar:** Use an iPad as an extended or mirrored Mac display.
4. **Universal Control:** Use one keyboard and pointer across a Mac and nearby iPad.
5. **AirPlay system integration:** Stream or mirror system content through native controls.
6. **Apple Watch integration:** Supported Mac unlock and authentication experiences.
7. **Native Continuity calling and SMS relay:** Handle supported iPhone calls and messages on a Mac.
8. **System-level AirDrop:** Discover nearby Apple devices and transfer supported content.
9. **Native Universal Clipboard:** Copy on one Apple device and paste on another through Continuity.

PatOS has PatDrop, Sync, Handoff and mobile interfaces, but its documentation does not establish Apple's hardware-level Continuity ecosystem or direct control of Apple device services.

## Native platform security and storage

10. **FileVault full-disk encryption:** Native encryption of the Mac startup disk and supported volumes.
11. **Gatekeeper and notarization:** Policies for downloaded software, developer identity and notarized apps.
12. **System Integrity Protection:** OS-level protections for critical system locations and processes.
13. **Secure Enclave integration:** Hardware-backed protection for supported cryptographic keys and sensitive operations.
14. **APFS snapshots and filesystem features:** Filesystem-level snapshots, cloning and native volume management.
15. **Time Machine:** System-level backup and restore workflows for Mac files, apps and supported system state.

PatOS has encrypted account/Sync features, encrypted backups, app sandboxing, integrity checks and recovery snapshots. Those are not equivalent to host-disk encryption, Secure Enclave enforcement, APFS or native macOS recovery.

## Native developer and application platform

16. **Native Swift, SwiftUI and AppKit ecosystem:** Native desktop apps with platform frameworks and deep system integration.
17. **Xcode and Apple toolchain:** IDE, SDKs, simulators, signing and distribution tools.
18. **Native system extensions and drivers:** Supported mechanisms for software that integrates with hardware and OS services beyond normal browser permissions.
19. **Native graphics and media frameworks:** Direct access to platform frameworks such as Metal and system media APIs.
20. **Native automation integrations:** Deep OS integrations through AppleScript, Automator, Shortcuts and supported app intents.

PatOS has Code Studio, PatCode, PitCode, Terminal, a developer SDK and Shortcuts, but not the same native Apple SDK, driver, signing or system-framework access.

---

# 2. Windows 11 Pro capabilities not documented as equivalent in PatOS

## Pro edition administration and security

1. **BitLocker Drive Encryption:** Native full-volume encryption with recovery-key and policy management.
2. **Remote Desktop host:** Windows 11 Pro can host supported incoming Remote Desktop sessions. PatOS has no documented equivalent for remotely controlling a Windows host.
3. **Domain join and Microsoft Entra ID join:** Organizational identity and device-management integration.
4. **Group Policy:** Centralized configuration and policy enforcement for managed Windows devices.
5. **Windows Sandbox:** An isolated, disposable Windows environment on supported Pro hardware/configurations.
6. **Hyper-V:** Microsoft's native virtualization platform for virtual machines.
7. **Enterprise deployment and management:** Integration with Windows provisioning, management and organizational policy systems.

PatOS has profiles, permissions, backups, recovery and a simulated system environment. These do not provide Windows host administration, device-domain membership, native hypervisor management or enforceable host security policy.

## Native hardware, filesystem and applications

8. **Native Windows driver model:** Support for the large ecosystem of hardware drivers and device-specific services.
9. **NTFS permissions and ACLs:** Filesystem-level access control for users, groups and applications on Windows volumes.
10. **Native Windows application compatibility:** Run supported Win32, Win64 and packaged Windows apps directly.
11. **DirectX and native gaming integration:** Access to Windows graphics, audio, input and gaming APIs.
12. **Windows Hello:** Native biometric and PIN authentication backed by supported device hardware.
13. **Windows Update and driver servicing:** Host OS and hardware-driver update management.
14. **WSL and host-integrated virtualization:** Linux integration with the Windows host and its filesystem/networking model.

PatOS Terminal documents a browser-contained Linux environment through v86 and Alpine, plus Python and JavaScript execution. That is not the same as WSL, Hyper-V or native Windows process and driver integration.

## Windows ecosystem and device integration

15. **Phone Link:** Integration with supported phones for notifications, calls, messages, photos and selected app experiences.
16. **Nearby sharing ecosystem:** Native sharing with compatible Windows and Android devices, depending on configuration and rollout.
17. **Native accessibility and input integrations:** OS-wide accessibility services and device integrations beyond browser control.
18. **Native multi-monitor/display management:** Host-level display configuration, refresh-rate and device controls.
19. **Windows service and process management:** Native services, process isolation, scheduling and resource controls beyond browser-managed app processes.

PatOS documents PIDs, app lifecycle, CPU-time accounting, Force Quit and window management. Those are PatOS-managed processes and windows, not Windows host processes or services.

---

# 3. ChromeOS capabilities not documented as equivalent in PatOS

## Android and Google ecosystem integration

1. **Google Play Store and Android app support:** Install and run supported Android apps on compatible Chromebooks.
2. **Android app windowing and integration:** Run Android applications alongside ChromeOS apps with platform-managed windows and system integration.
3. **Phone Hub:** Native integration with supported Android phones, including selected notifications, recent photos and hotspot controls.
4. **Google account and Workspace integration:** Deep integration with Google identity, Drive, Docs, Classroom and managed education services.
5. **Managed Play configuration:** Organization-controlled Android app installation and configuration on managed devices.

PatOS has its own app catalog, Messages, Cloud, office apps, account system and Shared Spaces, but does not document Android runtime compatibility or Google's managed Play ecosystem.

## Chromebook hardware and verified platform security

6. **Verified Boot:** Hardware-supported boot verification on supported Chromebooks.
7. **Hardware-backed security and recovery:** Chromebook-specific security hardware and recovery workflows, varying by model.
8. **Native Chromebook firmware/recovery integration:** Device-level recovery and firmware workflows outside the browser.
9. **Chromebook hardware management:** Native controls for supported keyboard, touchpad, display, battery, USB and other device features.
10. **Managed device enrollment:** Education/enterprise enrollment and policy enforcement at device level.

PatOS has a simulated boot/recovery experience and its own integrity/recovery mechanisms. Those are not ChromeOS Verified Boot or Chromebook firmware recovery.

## ChromeOS productivity and administration

11. **Linux development environment integration:** ChromeOS Linux development environment (Crostini), with managed integration between Linux and ChromeOS.
12. **Native Google Drive integration:** OS-level file access and offline handling for supported Drive content.
13. **ChromeOS Quick Share integration:** Native nearby sharing with compatible Android and ChromeOS devices.
14. **Native accessibility services:** Platform-integrated accessibility features, depending on device and configuration.
15. **Managed guest and kiosk sessions:** Device-level guest, kiosk and managed sessions for education and enterprise.
16. **Native Chrome browser/extension integration:** ChromeOS integration with Chrome, extensions and managed browser policies.
17. **Centralized ChromeOS device policies:** Admin-console management of enrolled devices, users, apps and networks.
18. **ChromeOS update and recovery lifecycle:** OS-level updates, recovery and firmware servicing.

PatOS has browser apps, Patoogle, developer tools, offline support, profiles and its own update/rollback mechanisms. These are not the same as ChromeOS device enrollment, browser policy management, Linux container integration or firmware servicing.

---

# 4. Cross-platform capability gaps

| Capability | macOS | Windows 11 Pro | ChromeOS | PatOS documentation |
|---|---|---|---|---|
| Host full-disk encryption | FileVault | BitLocker | Platform/device encryption | App/account/Sync encryption, not host disk control |
| Native virtualization | Native virtualization frameworks | Hyper-V | Linux VM/container infrastructure on supported devices | v86 Linux emulation inside PatOS |
| Native hardware drivers | Yes | Yes | Supported Chromebook hardware | Browser/native-wrapper exposed APIs |
| Native app ecosystems | Swift/AppKit apps | Win32/Win64/packaged apps | Android, web and Linux apps | PatOS web apps and sandboxed apps |
| Remote desktop host | Available through native/third-party tools | Pro Remote Desktop host | Remote access tools | No documented full remote PatOS session |
| Verified boot/security | Apple platform security | Secure Boot and TPM-backed features | Verified Boot on supported devices | Simulated PatOS startup/recovery |
| Enterprise device management | MDM | AD/Entra, Group Policy and management tools | Admin console enrollment/policies | No equivalent host-device management |
| Cross-device ecosystem | Continuity | Phone Link and sharing | Phone Hub and Quick Share | PatDrop, Sync and Handoff |
| Native automation | Shortcuts, AppleScript, app intents | PowerShell and Windows APIs | ChromeOS/Google integrations | PatOS Shortcuts and Pat capabilities |
| OS-level filesystem controls | APFS and permissions | NTFS ACLs | ChromeOS filesystem/policies | PatOS virtual filesystem and IndexedDB |

---

# 5. Which gaps are realistic PatOS opportunities?

Not every gap should be copied. Some require OS privileges, hardware integration or platform-vendor access unavailable to a browser app.

## High-value opportunities within PatOS's architecture

1. Universal Undo and recovery.
2. Automation Studio.
3. Universal app communication.
4. Advanced Permission Center.
5. Universal Search across permitted apps and document contents.
6. Background Task Center.
7. Portable workspaces.
8. PatOS Mesh for secure pairing, transfer, clipboard and handoff.
9. Knowledge Engine with source-grounded information.
10. A secure extension ecosystem.

## Gaps that may require a native companion or platform-specific integration

- Hardware-level device discovery and management.
- Native notifications/background execution while the browser is closed.
- Host-level remote desktop control.
- Host OS process and service management.
- Native display, driver and peripheral configuration.
- Hardware-backed key storage and host disk encryption.
- Deep phone-to-computer integrations such as iPhone Mirroring, Sidecar or Phone Hub.

A future PatOS native companion could expose a small, auditable set of capabilities to the browser environment. It should not become an unrestricted bridge to the host machine.

## Do not claim these are equivalent

- PatOS simulated Recovery or simulated kernel panic is not host firmware recovery or a real kernel panic.
- PatOS Activity Monitor tracks PatOS-managed processes, not all host OS processes.
- PatOS v86 Linux is not WSL or a host-integrated Linux VM.
- PatOS account/Sync encryption is not FileVault or BitLocker full-disk encryption.
- PatOS app sandboxing is not the same security boundary as native OS process isolation.
- PatOS profiles are not separate host OS user accounts or enterprise device-management profiles.

---

# Sources and research notes

Feature availability changes and depends on device, edition, region and configuration. Revisit this document after major platform releases.

## Apple
- [Apple Continuity overview](https://support.apple.com/guide/mac-help/continuity-mchleee00ec8/mac)
- [Apple Platform Security](https://support.apple.com/guide/security/welcome/web)
- [FileVault on Mac](https://support.apple.com/guide/mac-help/protect-data-on-your-mac-with-filevault-mh11785/mac)
- [Time Machine](https://support.apple.com/guide/mac-help/back-up-files-mh35860/mac)
- [Xcode](https://developer.apple.com/xcode/)

## Microsoft
- [Windows 11 Pro](https://www.microsoft.com/windows/business/windows-11-pro)
- [BitLocker overview](https://learn.microsoft.com/windows/security/operating-system-security/data-protection/bitlocker/)
- [Remote Desktop](https://learn.microsoft.com/windows-server/remote/remote-desktop-services/clients/remote-desktop-clients)
- [Hyper-V on Windows](https://learn.microsoft.com/windows-server/virtualization/hyper-v/hyper-v-on-windows)
- [Windows Sandbox](https://learn.microsoft.com/windows/security/application-security/application-isolation/windows-sandbox/)
- [Microsoft Entra device join](https://learn.microsoft.com/entra/identity/devices/concept-directory-join)

## Google
- [ChromeOS Phone Hub](https://support.google.com/chromebook/answer/10480029)
- [Linux on Chromebook](https://support.google.com/chromebook/answer/9145439)
- [Quick Share on Chromebook](https://support.google.com/chromebook/answer/13718728)
- [ChromeOS device management](https://support.google.com/chrome/a/answer/1289314)

## PatOS comparison basis

The PatOS side is based on the repository README and reviewed documentation for the desktop, apps, filesystem, storage, security, terminal, SDK, profiles, Sync, backups, notifications, process management, Pat Intelligence and roadmap. This is a documentation-based comparison, not a claim that every source file or runtime path was exhaustively inspected.
