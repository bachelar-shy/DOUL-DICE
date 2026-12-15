(() => {
    const root = __DICE_ORIGIN__ + "/";
    if (window !== window.top || location.href !== root) return;

    const workIsClean = __DICE_WORK_GUARD__;
    const idleTime = 2 * 60 * 1000;
    const checkInterval = 5 * 60 * 1000;
    const attemptKey = "dice.desktop.web.refresh-attempt.v1";
    let lastActivity = performance.now();
    let nextCheck = 0;
    let candidate;

    for (const event of ["pointermove", "pointerdown", "keydown", "wheel", "input", "dragover", "drop", "touchstart"]) {
        window.addEventListener(event, event => {
            if (event.isTrusted) lastActivity = performance.now();
        }, { capture: true, passive: true });
    }
    window.addEventListener("focus", () => { lastActivity = performance.now(); });

    function version(value) {
        if (typeof value !== "string" || value !== value.trim() ||
            !/^(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}$/.test(value)) return null;
        return value.split(".").map(Number);
    }

    const newer = (next, current) =>
        (next[0] - current[0] || next[1] - current[1] || next[2] - current[2]) > 0;

    const pilot = info => info?.mode === "pilot" && info.backend === "postgres-password-pilot" &&
        info.password_login === true && info.profile_directory === true;

    const currentSession = () => {
        return typeof token === "string" && /^[a-f0-9]{64}$/.test(token) &&
            token === sessionStorage.getItem("dice.web.session.v1") &&
            typeof person?.id === "string" && person.id ? { bearer: token, actor: person.id } : null;
    };

    function stillSignedIn(session) {
        const current = currentSession();
        return current?.bearer === session.bearer && current.actor === session.actor;
    }

    function idle(info) {
        if (location.href !== root || performance.now() - lastActivity < idleTime ||
            document.readyState !== "complete" || navigator.onLine !== true) return false;
        const app = document.getElementById("app");
        if (app?.dataset.nav !== "messages" || app.classList.contains("hidden") ||
            !document.getElementById("session-startup")?.classList.contains("hidden") ||
            !document.getElementById("text")) return false;
        // These are the web pilot's work states. Missing state prevents automatic refresh.
        if (![loginBusy, sending, threadSending, fileReading, taskBusy, forwardBusy, bulkBusy,
            workflowSyncBusy, autoRetryRunning, inactiveRetryRunning, draftTranslationInFlight]
            .every(value => value === false) || outboxReady !== true || Object.keys(queued).length ||
            threadPending.size || reply || threadRoot || scheduleEditing || filterEditDraft) return false;
        if (![drafts, quoteDrafts, fileDrafts, threadDrafts, threadPending, localRoomOperations, localThreadOperations, synced]
            .every(state => state instanceof Map) ||
            [...synced.values()].some(state => state.busy || state.timer || state.conflict || state.error)) return false;
        const meeting = document.getElementById("mtg-panel");
        const meetingCenter = document.getElementById("mtg-center");
        if (info.meetings === true && (!meeting || !meetingCenter)) return false;
        if ((meeting && !meeting.hidden) || (meetingCenter && !meetingCenter.hidden)) return false;
        if (document.querySelector("[aria-busy='true'], iframe")) return false;
        return workIsClean(true);
    }

    async function readJson(path, session) {
        // The normal web API helper logs out on a 401. Polling leaves session handling to the web app.
        const response = await fetch(new URL(path, root), {
            headers: { Authorization: "Bearer " + session.bearer },
            mode: "same-origin", credentials: "same-origin", cache: "no-store", redirect: "error",
            signal: AbortSignal.timeout(8000)
        });
        if (response.status !== 200 || !response.body ||
            !/^application\/json(?:;|$)/i.test(response.headers.get("Content-Type") ?? "")) return null;
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let bytes = 0;
        let text = "";
        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) return JSON.parse(text + decoder.decode());
                bytes += value.length;
                if (bytes > 32 * 1024) return null;
                text += decoder.decode(value, { stream: true });
            }
        } finally {
            void reader.cancel().catch(() => {});
        }
    }

    window.__diceWebRefresh = {
        async check() {
            candidate = undefined;
            try {
                if (performance.now() < nextCheck || typeof appInfo === "undefined") return false;
                const info = await appInfo;
                const session = currentSession();
                const loaded = version(info?.version);
                if (performance.now() < nextCheck || !loaded || !pilot(info) || !session || !idle(info)) return false;
                const previous = sessionStorage.getItem(attemptKey);
                const attempted = previous === null ? null : version(previous);
                if (previous !== null && !attempted) return false;
                nextCheck = performance.now() + checkInterval;
                const remote = await readJson("/api/info", session);
                const next = version(remote?.version);
                if (!pilot(remote) || !next || !newer(next, loaded) || attempted && !newer(next, attempted) ||
                    !stillSignedIn(session) || !idle(info)) return false;
                const account = await readJson("/api/me/profile", session);
                if (account?.profile?.id !== session.actor || !stillSignedIn(session) || !idle(info)) return false;
                candidate = { info, session, version: remote.version, deadline: performance.now() + 5000 };
                return true;
            } catch { return false; }
        },

        reload() {
            const ready = candidate;
            candidate = undefined;
            try {
                if (!ready || performance.now() >= ready.deadline ||
                    !stillSignedIn(ready.session) || !idle(ready.info)) return;
                // Retained by a normal reload. An unchanged or failed navigation gets one attempt per version.
                sessionStorage.setItem(attemptKey, ready.version);
                location.reload();
            } catch { /* manual Reload remains available */ }
        }
    };
})();
