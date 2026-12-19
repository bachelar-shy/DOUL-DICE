(goingToExit => {
    if (document.readyState !== "complete") return false;
    if (!window.dispatchEvent(new Event("beforeunload", { cancelable: true }))) return false;
    const visible = selector => [...document.querySelectorAll(selector)].some(node => node.getClientRects().length);
    if (visible("dialog[open], #mtg-panel:not([hidden])")) return false;
    if ([...document.querySelectorAll("textarea, [contenteditable='true'], input[type='file']")].some(node =>
        node.getClientRects().length && (node.value || node.files?.length || node.textContent.trim()))) return false;
    if (typeof loginBusy !== "undefined" && loginBusy) return false;
    if (typeof sending !== "undefined" && sending ||
        typeof threadSending !== "undefined" && threadSending ||
        typeof taskBusy !== "undefined" && taskBusy ||
        typeof fileReading !== "undefined" && fileReading ||
        typeof scheduleEditing !== "undefined" && scheduleEditing) return false;
    if (typeof fileDrafts !== "undefined" && [...fileDrafts.values()].some(files => files.length)) return false;
    if (typeof threadDrafts !== "undefined" && [...threadDrafts.values()].some(text => text.trim())) return false;
    return !goingToExit || (
        (typeof drafts === "undefined" || ![...drafts.values()].some(draft => draft.text?.trim() || draft.reply)) &&
        (typeof quoteDrafts === "undefined" || !quoteDrafts.size) &&
        (typeof localRoomOperations === "undefined" || !localRoomOperations.size) &&
        (typeof localThreadOperations === "undefined" || !localThreadOperations.size)
    );
})
