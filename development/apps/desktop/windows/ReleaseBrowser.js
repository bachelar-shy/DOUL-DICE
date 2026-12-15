(() => {
    if (window !== window.top || location.origin !== __DICE_ORIGIN__) return;
    window.__diceNativeShell = true;

    // Keep the existing web session within the dedicated, same-origin WebView profile.
    // The web app still authorizes it on every normal startup and clears it on logout/401.
    if (location.pathname === "/") {
        const key = "dice.web.session.v1";
        const savedKey = "dice.desktop.web.session.v1";
        const valid = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
        try {
            const tab = sessionStorage;
            const profile = localStorage;
            const { getItem, setItem, removeItem, clear } = Storage.prototype;
            const saved = getItem.call(profile, savedKey);
            if (__DICE_MAIN__ && !getItem.call(tab, key) && valid(saved)) setItem.call(tab, key, saved);
            const forget = () => {
                if (__DICE_MAIN__ || getItem.call(tab, key) === getItem.call(profile, savedKey))
                    removeItem.call(profile, savedKey);
            };
            Storage.prototype.setItem = function (name, value) {
                setItem.call(this, name, value);
                if (__DICE_MAIN__ && this === tab && name === key && valid(value)) setItem.call(profile, savedKey, value);
            };
            Storage.prototype.removeItem = function (name) {
                if (this === tab && name === key) forget();
                removeItem.call(this, name);
            };
            Storage.prototype.clear = function () {
                if (this === tab) forget();
                clear.call(this);
            };
            // A logout or expiry in another DICE window supersedes this tab's copy.
            window.addEventListener("storage", event => {
                if (event.storageArea === profile &&
                    (event.key === savedKey || event.key === null) &&
                    getItem.call(tab, key) === event.oldValue) removeItem.call(tab, key);
            });
        } catch { /* normal web login remains available */ }
    }

    if (!__DICE_MAIN__ || location.pathname !== "/") return;

    let download;
    const cancel = () => {
        download?.controller.abort();
        download = undefined;
    };
    window.addEventListener("pagehide", cancel);

    // Requests and bearer remain in the authenticated web document. Only status and bytes cross the bridge.
    window.__diceReleaseRequest = async ({ id, action, version, length }) => {
        const answer = value => window.chrome.webview.postMessage({ id, value });
        try {
            if (action === "cancel") { cancel(); return; }
            if (action === "manifest" || action === "package") {
                cancel();
                if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) ||
                    sessionStorage.getItem("dice.web.session.v1") !== token ||
                    typeof person === "undefined" || !person) return answer({ status: 401 });
                const session = token;
                const controller = new AbortController();
                download = { controller, session };
                const query = new URLSearchParams({ platform: "windows-x64" });
                if (action === "manifest") query.set("version", version);
                const path = action === "manifest" ? "/api/desktop/release" : "/api/desktop/artifact";
                const response = await fetch(path + "?" + query, {
                    headers: { Authorization: "Bearer " + session },
                    credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal
                });
                if (download?.controller !== controller) return answer({ status: 0 });
                if (response.status !== 200) { cancel(); return answer({ status: response.status }); }
                if (!response.body || (action === "package" &&
                    Number(response.headers.get("Content-Length")) !== length)) {
                    cancel();
                    return answer({ status: 0 });
                }
                download.reader = response.body.getReader({ mode: "byob" });
                return answer({ status: 200 });
            }

            if (action !== "read" || !download?.reader || token !== download.session ||
                sessionStorage.getItem("dice.web.session.v1") !== download.session ||
                !Number.isInteger(length) || length < 1 || length > 262144) {
                cancel();
                return answer({ status: 0 });
            }
            const current = download;
            const { value, done } = await current.reader.read(new Uint8Array(length));
            if (download !== current || token !== current.session ||
                sessionStorage.getItem("dice.web.session.v1") !== current.session) {
                cancel();
                return answer({ status: 0 });
            }
            if (done) { cancel(); return answer({ status: 200, done: true }); }
            let binary = "";
            for (let i = 0; i < value.length; i += 8192)
                binary += String.fromCharCode(...value.subarray(i, i + 8192));
            return answer({ status: 200, bytes: btoa(binary) });
        } catch {
            cancel();
            if (action !== "cancel") answer({ status: 0 });
        }
    };
})();
