import AppKit
import WebKit
import Foundation

// Local synthetic trial only. The app owns its private Node server and never
// attaches to the existing DOUL service or an arbitrary loopback listener.
final class FixtureServer {
    private let process = Process()
    private let pipe = Pipe()
    private var buffer = Data()
    private var reported = false
    private var callback: ((Result<URL, Error>) -> Void)?
    private func finish(_ result: Result<URL, Error>) {
        guard !reported else { return }
        reported = true
        callback?(result)
        callback = nil
    }
    func start(database: URL, port: Int, completion: @escaping (Result<URL, Error>) -> Void) {
        callback = completion
        guard let resources = Bundle.main.resourceURL else {
            finish(.failure(NSError(domain: "DiceTrial", code: 1))); return
        }
        let runtime = resources.appendingPathComponent("runtime/node")
        let product = resources.appendingPathComponent("product", isDirectory: true)
        process.executableURL = runtime
        process.arguments = [product.appendingPathComponent("services/server.mjs").path]
        process.currentDirectoryURL = product
        var env = ProcessInfo.processInfo.environment
        env["DICE_MODE"] = "fixture"
        env["DICE_UI_VERSION"] = "v023"
        env["DICE_DB"] = database.path
        env["DICE_LOCAL_TRANSLATION"] = "0"
        env["PORT"] = String(port)
        // Do not inherit runtime instrumentation or external loader overrides.
        env.removeValue(forKey: "NODE_OPTIONS")
        env.removeValue(forKey: "NODE_PATH")
        process.environment = env
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        pipe.fileHandleForReading.readabilityHandler = { [weak self] h in
            let bytes = h.availableData
            DispatchQueue.main.async {
                guard let self = self else { return }
                if bytes.isEmpty { h.readabilityHandler = nil; return }
                if self.reported { return }
                self.buffer.append(bytes)
                guard self.buffer.count < 8192 else { self.finish(.failure(NSError(domain: "DiceTrial", code: 2))); self.stop(); return }
                if let line = String(data: self.buffer, encoding: .utf8),
                   let start = line.range(of: "Local fixture prototype: http://127.0.0.1:"),
                   let end = line[start.lowerBound...].firstIndex(of: "\n") {
                    let raw = line[start.lowerBound..<end].replacingOccurrences(of: "Local fixture prototype: ", with: "")
                    if let url = URL(string: raw), url.scheme == "http", url.host == "127.0.0.1",
                       let actual = url.port, actual > 0, port == 0 || actual == port, self.process.isRunning {
                        self.finish(.success(url))
                    } else {
                        self.finish(.failure(NSError(domain: "DiceTrial", code: 3))); self.stop()
                    }
                }
            }
        }
        process.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { self?.finish(.failure(NSError(domain: "DiceTrial", code: 4))) }
        }
        do { try process.run() } catch { finish(.failure(error)); return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            guard let self = self, !self.reported else { return }
            self.finish(.failure(NSError(domain: "DiceTrial", code: 5))); self.stop()
        }
    }
    func stop() {
        pipe.fileHandleForReading.readabilityHandler = nil
        if process.isRunning { process.terminate() }
    }
    func wait() { if process.isRunning { process.waitUntilExit() } }
}

final class TrialApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let server = FixtureServer()
    private let smoke = CommandLine.arguments.contains("--self-test")
    private var temp: URL?
    private var base: URL?
    private var windows: [NSWindow] = []
    private var webviews: [WKWebView] = []
    private var finished = false
    private weak var smokeParent: WKWebView?

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let root: URL
            if smoke {
                root = FileManager.default.temporaryDirectory.appendingPathComponent("dice-native-qa-" + UUID().uuidString, isDirectory: true)
                temp = root
            } else {
                root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("DOUL/dice-trial-v023", isDirectory: true)
                NSApp.setActivationPolicy(.regular)
                makeMenu()
            }
            try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            server.start(database: root.appendingPathComponent("fixture.sqlite"), port: smoke ? 0 : 18824) { [weak self] result in
                guard let self = self else { return }
                switch result {
                case .failure:
                    self.fail("Could not start the isolated DICE trial server. Check port 18824.")
                case .success(let url):
                    self.base = url
                    let config = WKWebViewConfiguration()
                    config.websiteDataStore = self.smoke ? .nonPersistent() : .default()
                    config.userContentController.addUserScript(WKUserScript(source: "window.__diceNativeShell=true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
                    if self.smoke { config.preferences.javaScriptCanOpenWindowsAutomatically = true }
                    let view = self.makeWebView(config)
                    if !self.smoke {
                        self.showWindow(view, title: "DICE Trial", size: NSSize(width: 1280, height: 820))
                        NSApp.activate(ignoringOtherApps: true)
                    }
                    view.load(URLRequest(url: url))
                    if self.smoke {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 35) { [weak self] in self?.fail("Native WebKit test timed out") }
                    }
                }
            }
        } catch { fail("Could not create the private trial data directory.") }
    }
    private func makeMenu() {
        let bar = NSMenu()
        let appItem = NSMenuItem()
        bar.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quit DICE Trial", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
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
        windowMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowItem.submenu = windowMenu
        NSApp.windowsMenu = windowMenu
        NSApp.mainMenu = bar
    }
    private func makeWebView(_ config: WKWebViewConfiguration) -> WKWebView {
        let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 820), configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        webviews.append(view)
        return view
    }
    private func showWindow(_ view: WKWebView, title: String, size: NSSize) {
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        window.title = title
        window.minSize = NSSize(width: 420, height: 480)
        window.isReleasedWhenClosed = false
        window.contentView = view
        window.delegate = self
        windows.append(window)
        window.center()
        window.makeKeyAndOrderFront(nil)
    }
    private func local(_ url: URL?) -> Bool {
        guard let url = url, let base = base else { return false }
        return url.scheme == "http" && url.host == "127.0.0.1" && url.port == base.port && url.user == nil && url.password == nil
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
        if !smoke { showWindow(child, title: search ? "DICE Search" : "DICE Chat", size: search ? NSSize(width: 920, height: 600) : NSSize(width: 1000, height: 680)) }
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
        if webView.url?.query?.contains("search-window=1") == true {
            let searchTest = """
            const pause=ms=>new Promise(r=>setTimeout(r,ms));
            for(let i=0;i<100;i++){if(nativeSearchMode&&person&&document.querySelector('#global-dialog').open)break;await pause(100)}
            if(!person||!document.querySelector('#global-dialog').open)return false;
            document.querySelector('#global-query').value='native WebKit smoke';
            await performGlobal(true);
            return document.querySelector('#global-results').textContent.includes('SYNTHETIC native WebKit smoke');
            """
            webView.callAsyncJavaScript(searchTest, arguments: [:], in: nil, in: .page) { [weak self, weak webView] result in
                guard let self = self, !self.finished else { return }
                guard case .success(let v) = result, v as? Bool == true, let parent = self.smokeParent else { self.fail("Native WebKit search window failed"); return }
                webView?.evaluateJavaScript("closeGlobal()") { _,_ in
                    let restore = """
                    const pause=ms=>new Promise(r=>setTimeout(r,ms));
                    for(let i=0;i<100;i++){if(nativeSearchEntry===null)break;await pause(100)}
                    const e=document.querySelector('#text');
                    return nativeSearchEntry===null&&e.value==='SYNTHETIC native preserved draft'&&e.selectionStart===7;
                    """
                    parent.callAsyncJavaScript(restore, arguments: [:], in: nil, in: .page) { r in
                        if case .success(let v) = r, v as? Bool == true {
                            print("{\"status\":\"pass\",\"native_webkit\":true,\"indexeddb\":true,\"web_locks\":true,\"fixture_send\":true,\"search_webview\":true,\"draft_and_caret\":true}")
                            self.endSmoke(0)
                        } else { self.fail("Native WebKit search close did not restore draft") }
                    }
                }
            }
            return
        }
        let script = """
        if (!document.querySelector('[data-user=minh]') || !window.indexedDB || !navigator.locks) return {ok:false,reason:'browser capabilities'};
        const pause=ms=>new Promise(r=>setTimeout(r,ms));
        document.querySelector('[data-user=minh]').click();
        for(let i=0;i<120;i++){if(!document.querySelector('#app').classList.contains('hidden')&&!entryPending&&room&&outboxReady)break;await pause(100)}
        if(!person||!room||!outboxReady)return {ok:false,reason:'login/outbox'};
        const input=document.querySelector('#text');input.value='SYNTHETIC native WebKit smoke';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#send').click();
        for(let i=0;i<120;i++){if(!sending&&document.querySelector('#timeline').textContent.includes('SYNTHETIC native WebKit smoke'))return {ok:true,webLocks:true,indexedDB:true,send:true};await pause(100)}
        return {ok:false,reason:'send timeout'};
        """
        webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self = self, !self.finished else { return }
            if case .success(let value) = result, let data = value as? [String:Any], data["ok"] as? Bool == true {
                self.smokeParent = webView
                let prepare = """
                const e=document.querySelector('#text');e.value='SYNTHETIC native preserved draft';e.focus();e.setSelectionRange(7,7);openGlobal();
                return !!nativeSearchEntry;
                """
                webView.callAsyncJavaScript(prepare, arguments: [:], in: nil, in: .page) { r in
                    if case .success(let v) = r, v as? Bool == true { return }
                    self.fail("Native WebKit search popup did not open")
                }
            } else {
                self.fail("Native WebKit synthetic browser smoke did not pass")
            }
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { if smoke { fail("Native WebKit navigation failed") } }
    private func endSmoke(_ code: Int32) {
        guard !finished else { return }; finished = true
        for view in webviews { view.stopLoading() }
        webviews.removeAll()
        server.stop()
        DispatchQueue.global().async { [server,temp] in
            server.wait()
            if let temp = temp { try? FileManager.default.removeItem(at: temp) }
            exit(code)
        }
    }
    private func fail(_ text: String) {
        if smoke { fputs(text + "\n", stderr); endSmoke(1); return }
        let alert = NSAlert(); alert.messageText = text; alert.runModal(); NSApp.terminate(nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { return !smoke }
    func applicationWillTerminate(_ notification: Notification) { server.stop() }
}
let app = NSApplication.shared
let delegate = TrialApp()
app.delegate = delegate
if CommandLine.arguments.contains("--self-test") { app.setActivationPolicy(.prohibited) }
app.run()
