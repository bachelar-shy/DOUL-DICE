async ({ key, bytes, signature }) => {
    const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
    const publicKey = await crypto.subtle.importKey("spki", decode(key), "Ed25519", false, ["verify"]);
    return crypto.subtle.verify("Ed25519", publicKey, decode(signature), decode(bytes));
}
