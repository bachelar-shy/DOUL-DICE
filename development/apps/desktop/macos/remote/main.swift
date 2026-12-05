import AppKit
import WebKit
import Foundation

final class RemoteApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let smoke = CommandLine.arguments.contains("--self-test")
    private var base: URL?
    private var windows: [NSWindow] = []
    private var webviews: [WKWebView] = []
    private var finished = false

    // The signed bundle supplies the HTTPS service origin. WebKit performs standard TLS validation.
    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "DICEServerURL") as? String,
              let parts = URLComponents(string: raw), parts.scheme == "https", parts.host?.isEmpty == false,
              parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
              ["", "/"].contains(parts.path), let url = parts.url else {
            fail("Invalid DICE HTTPS endpoint")
            return
        }
        base = url
        if !smoke { NSApp.setActivationPolicy(.regular); makeMenu() }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = smoke ? .nonPersistent() : .default()
        config.userContentController.addUserScript(WKUserScript(source: "window.__diceNativeShell=true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let view = makeWebView(config)
        if !smoke { showWindow(view, title: "DICE", size: NSSize(width: 1280, height: 820), frameName: "DICE.Main"); NSApp.activate(ignoringOtherApps: true) }
        view.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20))
        if smoke { DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [weak self] in self?.fail("Remote HTTPS WebKit smoke timed out") } }
    }
    private func makeMenu() {
        let bar = NSMenu()
        let appItem = NSMenuItem()
        bar.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About DICE", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        let check = appMenu.addItem(withTitle: "Check server version", action: #selector(checkServerVersion(_:)), keyEquivalent: "")
        check.target = self
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit DICE", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        let editItem = NSMenuItem()
        bar.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(NSMenuItem.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        let windowItem = NSMenuItem()
        bar.addItem(windowItem)
        let windowMenu = NSMenu(title: "Window")
        let reload = windowMenu.addItem(withTitle: "Reload", action: #selector(reloadWindow(_:)), keyEquivalent: "r")
        reload.target = self
        let quickTask = windowMenu.addItem(withTitle: "Quick Add Task", action: #selector(quickAddTask(_:)), keyEquivalent: " ")
        quickTask.keyEquivalentModifierMask = [.control]
        quickTask.target = self
        windowMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowItem.submenu = windowMenu
        NSApp.windowsMenu = windowMenu
        NSApp.mainMenu = bar
    }
    @objc private func quickAddTask(_ sender: Any?) {
        guard let view = NSApp.keyWindow?.contentView as? WKWebView, local(view.url) else { return }
        view.evaluateJavaScript("window.diceQuickAddTask?.() === true") { _, _ in }
    }
    @objc private func reloadWindow(_ sender: Any?) {
        guard let view = NSApp.keyWindow?.contentView as? WKWebView else { return }
        if view.url != nil { view.reload() } else if let base = base { view.load(URLRequest(url: base, timeoutInterval: 20)) }
    }
    @objc private func checkServerVersion(_ sender: Any?) {
        guard let endpoint = base?.appendingPathComponent("api").appendingPathComponent("info") else { return }
        URLSession.shared.dataTask(with: URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)) { [weak self] data, response, _ in
            DispatchQueue.main.async {
                let advertised: String?
                if let http = response as? HTTPURLResponse, http.statusCode == 200, self?.local(http.url) == true,
                   let data = data, let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                   object["backend"] as? String == "postgres-password-pilot", let value = object["version"] as? String,
                   value.range(of: #"^[0-9]+[.][0-9]+[.][0-9]+$"#, options: .regularExpression) != nil {
                    advertised = value
                } else { advertised = nil }
                let installed = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unknown"
                let alert = NSAlert()
                alert.messageText = advertised == nil ? "Unable to check DICE server" : "DICE versions"
                alert.informativeText = "Installed app: " + installed + "\nServer: " + (advertised ?? "Unavailable")
                if let window = NSApp.keyWindow { alert.beginSheetModal(for: window) } else { alert.runModal() }
            }
        }.resume()
    }
    private func makeWebView(_ config: WKWebViewConfiguration) -> WKWebView {
        let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 820), configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        webviews.append(view)
        return view
    }
    private func showWindow(_ view: WKWebView, title: String, size: NSSize, frameName: String) {
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        window.title = title
        window.minSize = NSSize(width: 420, height: 480)
        window.isReleasedWhenClosed = false
        window.contentView = view
        window.delegate = self
        windows.append(window)
        window.center()
        if window.setFrameUsingName(frameName),
           !NSScreen.screens.contains(where: { screen in
               let visible = screen.visibleFrame.intersection(window.frame)
               return !visible.isNull && visible.width >= 260 && visible.height >= 200
           }) {
            window.setContentSize(size)
            window.center()
        }
        window.setFrameAutosaveName(frameName)
        window.makeKeyAndOrderFront(nil)
    }
    private func local(_ url: URL?) -> Bool {
        guard let url = url, let base = base else { return false }
        return url.scheme == "https" && url.host?.lowercased() == base.host?.lowercased() && (url.port ?? 443) == (base.port ?? 443) && url.user == nil && url.password == nil
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload && (local(url) || url?.scheme == "blob") { decisionHandler(.download); return }
        if local(url) || url?.absoluteString == "about:blank" { decisionHandler(.allow); return }
        if !smoke && action.navigationType == .linkActivated, let url = url, ["http","https"].contains(url.scheme ?? ""), url.user == nil, url.password == nil {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if local(response.response.url) || response.response.url?.scheme == "blob" {
            decisionHandler(response.canShowMIMEType ? .allow : .download)
        } else { decisionHandler(.cancel) }
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let search = URLComponents(url: action.request.url ?? URL(fileURLWithPath: "/"), resolvingAgainstBaseURL: false)?.queryItems?.contains(where: { $0.name == "search-window" && $0.value == "1" }) == true
        if smoke && !search { return nil }
        guard local(action.request.url) else {
            if action.navigationType == .linkActivated, let url = action.request.url, ["http","https"].contains(url.scheme ?? ""), url.user == nil, url.password == nil { NSWorkspace.shared.open(url) }
            return nil
        }
        let child = makeWebView(configuration)
        if !smoke { showWindow(child, title: search ? "DICE Search" : "DICE Chat", size: search ? NSSize(width: 920, height: 600) : NSSize(width: 1000, height: 680), frameName: search ? "DICE.Search" : "DICE.Chat") }
        return child
    }
    func webViewDidClose(_ webView: WKWebView) {
        windows.first { $0.contentView === webView }?.close()
        if smoke { webviews.removeAll { $0 === webView } }
    }
    func windowWillClose(_ notification: Notification) {
        guard let window = notification.object as? NSWindow else { return }
        if let view = window.contentView as? WKWebView { view.stopLoading();webviews.removeAll { $0 === view } }
        windows.removeAll { $0 === window }
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        if smoke { completionHandler(nil); return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = URL(fileURLWithPath: suggestedFilename).lastPathComponent
        panel.begin { result in completionHandler(result == .OK ? panel.url : nil) }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard smoke, !finished else { return }
        let script = """
        const pause=ms=>new Promise(r=>setTimeout(r,ms));
        await appInfo;
        const h=await fetch('/health',{cache:'no-store'}).then(r=>r.json());
        const i=await fetch('/api/info',{cache:'no-store'}).then(r=>r.json());
        const anon=await fetch('/api/rooms');
        for(let j=0;j<30;j++){if(!document.querySelector('#pilot-login').classList.contains('hidden'))break;await pause(100)}
        return h.database===true&&h.mode==='loopback-postgres-password-pilot'&&i.backend==='postgres-password-pilot'&&i.password_login===true&&anon.status===401&&!document.querySelector('#pilot-login').classList.contains('hidden')&&window.isSecureContext&&!!navigator.locks&&!!window.indexedDB;
        """
        webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self = self, !self.finished else { return }
            if case .success(let v) = result, v as? Bool == true {
                print("{\"status\":\"pass\",\"https\":true,\"postgres\":true,\"password_login_screen\":true,\"anonymous_denied\":true,\"secure_context\":true}")
                self.endSmoke(0)
            } else { self.fail("Remote WebKit login-page verification failed") }
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        if smoke { fail("Remote HTTPS navigation failed"); return }
        guard let window = webView.window, window.attachedSheet == nil else { return }
        let alert = NSAlert()
        alert.messageText = "DICE server unavailable"
        alert.informativeText = "Check your network and Tailscale connection, then retry."
        alert.addButton(withTitle: "Retry")
        alert.addButton(withTitle: "Dismiss")
        alert.beginSheetModal(for: window) { [weak self, weak webView] result in
            guard result == .alertFirstButtonReturn, let view = webView, let base = self?.base else { return }
            let destination = self?.local(view.url) == true ? view.url ?? base : base
            view.load(URLRequest(url: destination, timeoutInterval: 20))
        }
    }
    private func endSmoke(_ code: Int32) {
        guard !finished else { return }; finished = true
        for view in webviews { view.stopLoading() }
        webviews.removeAll()
        exit(code)
    }
    private func fail(_ text: String) {
        if smoke { fputs(text + "\n", stderr); endSmoke(1); return }
        let alert = NSAlert(); alert.messageText = text; alert.runModal(); NSApp.terminate(nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { return !smoke }

}
let app = NSApplication.shared
let delegate = RemoteApp()
app.delegate = delegate
if CommandLine.arguments.contains("--self-test") { app.setActivationPolicy(.prohibited) }
app.run()
