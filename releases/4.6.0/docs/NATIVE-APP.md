# The PatOS app (macOS 14+ and iOS 17+)

The PatOS app is a native window around the PatOS website (`https://realistic-production.up.railway.app`), made in Xcode with
SwiftUI and `WKWebView`. The app has no address bar, no Back button and no Reload: the website is the whole app. This page says
what the website does differently inside the app (`js/native.js`, `PatOS.hw.nativeApp` in `js/core.js`) and what the Swift side
can add.

## How PatOS knows it is in the app

In order, the first that matches:

1. **The app's name in the user agent** (recommended): `PatOSApp/<version>`. Set it once on the web view's configuration:
   ```swift
   config.applicationNameForUserAgent = "PatOSApp/1.0"
   ```
2. **The app's bridge**: a script message handler named `patos` (see below).
3. **A guess**: an Apple web view whose user agent has no `Safari/` (Safari, Chrome, Firefox and Edge always say who they are;
   the in-app browsers of Instagram, Facebook, Snapchat, TikTok, LINE and the Google app are left out).

`PatOS.native` then holds `{ app: true, platform: 'mac' | 'ios', version, bridge(), open(url), send(msg) }`, and the page has
the classes `native-app` and `standalone`.

## What changes inside the app

| In a browser | In the app | Why |
| --- | --- | --- |
| Links to other sites, `target="_blank"` and `window.open()` open a new tab or window | They open in **Safari** (with the bridge) or in **Patoogle** inside PatOS (without it) | The app sends pop-ups into its only window: that would replace PatOS with the other site, with no way back |
| Google apps open in a browser tab | Safari (bridge), or Patoogle | Same |
| "Install PatOS as an app" offers, Settings › Install & Start Up's Install button | Hidden: the app is installed | |
| On iPhone in Safari: "Add to Home Screen" hint, and Messages asks for it before notifications | Not shown | It is already an app |
| PatOS asks for full screen at login (Settings › General) | Not asked | The window has its own full screen (the green button, or ⌃⌘F) |
| Phone layout with a fake status bar in a browser tab | The phone's real safe areas (notch, Dynamic Island, home bar) | `standalone` |
| Terms of Use and Privacy Policy | Asked **once per version**, like everywhere | See below |

Nothing else changes: the same accounts, files, Sync, Messages and apps.

### The Terms are asked only once per version

The acceptance used to live only in `localStorage`. `WKWebView` writes `localStorage` to disk lazily, so quitting the app right
after accepting could lose it, and the Terms came back at the next launch. Since 4.1 beta 9 it is kept in three places
(`js/legal.js`): `localStorage`, PatOS's own database (IndexedDB, `policyAccepted`, never synced) and a first-party cookie.
The newest one counts and the others are written again from it. The Terms come back only when they were never accepted on
this device, or when a new version of them is published (`VERSION` in `js/legal.js`).

For this to work the web view must keep its data between launches: use the default, persistent data store (do **not** use
`WKWebsiteDataStore.nonPersistent()`):

```swift
config.websiteDataStore = .default()
```

## The bridge (optional, recommended)

With a `patos` message handler, PatOS sends the app small messages:

| Message | When | What the app should do |
| --- | --- | --- |
| `{ type: "ready", version }` | PatOS has started | Nothing required (hide a launch screen, for example) |
| `{ type: "open", url }` | A link to another site, `mailto:`, `tel:`, `sms:`, `facetime:`, `maps:` | Open it outside the app |

macOS (`ContentView.swift`):

```swift
final class PatOSBridge: NSObject, WKScriptMessageHandler {
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        if type == "open", let s = body["url"] as? String, let url = URL(string: s),
           ["https", "http", "mailto", "tel", "sms", "facetime", "maps"].contains(url.scheme?.lowercased() ?? "") {
            NSWorkspace.shared.open(url)          // iOS: UIApplication.shared.open(url)
        }
    }
}

// where the web view is made:
let config = WKWebViewConfiguration()
config.applicationNameForUserAgent = "PatOSApp/1.0"
config.websiteDataStore = .default()
config.userContentController.add(PatOSBridge(), name: "patos")
```

Only accept the schemes above, and only from the PatOS site (`message.frameInfo.securityOrigin.host` is
`realistic-production.up.railway.app` and `message.frameInfo.isMainFrame` is true), so a page shown inside Patoogle can never
use the bridge.

Keep your current `WKUIDelegate` pop-up handling for anything else, but load a pop-up in the app's window only when its URL is
on the PatOS site; send every other URL to `NSWorkspace.shared.open` / `UIApplication.shared.open`.

## Known limits of Apple's web view

- **Notifications:** `WKWebView` has no web notifications or Web Push. Messages, alarms and reminders still show PatOS's own
  banners while the app is open; device notifications when the app is closed would need the app to schedule them itself.
- **Offline start:** service workers only run in `WKWebView` for App-Bound Domains (`WKAppBoundDomains` in Info.plist with the
  PatOS domain, and `limitsNavigationsToAppBoundDomains = true`). Without that, the app needs the internet to open PatOS; once
  open, PatOS keeps working offline. PatOS works the same with or without the service worker.
- **Full screen inside PatOS** (`requestFullscreen`) needs `preferences.isElementFullscreenEnabled = true` on macOS.
