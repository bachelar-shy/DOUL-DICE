using System.Security.Cryptography;
using System.Text;
using Doul.Dice;

// Node's real desktop-release.mjs creates this fixture and the canonical bytes on stdin.
var inputs = Console.In.ReadToEnd().Split('\n', StringSplitOptions.RemoveEmptyEntries);
var json = Convert.FromBase64String(inputs[0]);
var catalog = ReleaseCatalog.Parse(json);
var expected = Convert.FromBase64String(inputs[1]);
var payload = "fixture installer"u8.ToArray();

var count = 0;
void Check(bool success, string label)
{
    if (!success) throw new InvalidOperationException(label);
    Console.WriteLine("PASS " + label);
    count++;
}

void Reject(string original, string replacement)
{
    try
    {
        ReleaseCatalog.Parse(Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(json)
            .Replace(original, replacement, StringComparison.Ordinal)));
    }
    catch (Exception error) when (error is InvalidDataException or FormatException or InvalidOperationException)
    {
        Console.WriteLine("PASS rejects " + replacement);
        count++;
        return;
    }
    throw new InvalidOperationException("Accepted malformed fixture: " + replacement);
}

Check(catalog.SignedBytes.AsSpan().SequenceEqual(expected), "canonical bytes match Node's server contract");
Check(catalog.Artifact.Filename == "DICE-v0.9.11-win-x64-Setup.exe", "selects canonical Windows artifact");
Check(catalog.Signature.Length == 64, "parses Ed25519 signature encoding");
Check(catalog.IsUpgrade(new Version(0, 9, 10)), "version advances");
Check(!catalog.IsUpgrade(new Version(0, 9, 11)), "same version is ineligible");
Check(!catalog.IsUpgrade(new Version(0, 9, 12)), "downgrade is ineligible");
Check(catalog.IsCurrent(1000, 10, null), "accepts active catalog at bootstrap floor");
Check(!catalog.IsCurrent(2000, 10, null), "rejects expiry boundary");
Check(!catalog.IsCurrent(1000, 11, null), "rejects catalog below bootstrap floor");
Check(catalog.IsCurrent(1000, 10, catalog.Stamp), "allows retry of identical verified release");
Check(!catalog.IsCurrent(1000, 10, catalog.Stamp with { Digest = new string('F', 64) }), "rejects sequence equivocation");
Check(!catalog.IsCurrent(1000, 10, catalog.Stamp with { Sequence = 11 }), "rejects replay below high-water mark");
Check(!catalog.IsCurrent(1000, 10, catalog.Stamp with { Sequence = 9, Version = "0.9.12" }), "rejects version regression at higher sequence");
Check(catalog.IsCurrent(1000, 10, catalog.Stamp with { Sequence = 9, Version = "0.9.10" }), "accepts higher sequence and version");
Check(catalog.MatchesPackage(new MemoryStream(payload)), "checks actual signed package length and SHA-256");
Check(!catalog.MatchesPackage(new MemoryStream(payload[..^1])), "rejects short package");
Check(!catalog.MatchesPackage(new MemoryStream(payload.Concat(new byte[1]).ToArray())), "rejects oversized package");
payload[0] ^= 1;
Check(!catalog.MatchesPackage(new MemoryStream(payload)), "rejects equal-length changed package");
Reject("DICE-v0.9.11-win-x64-Setup.exe", "../DICE-v0.9.11-win-x64-Setup.exe");
Reject("\"size\":17", "\"size\":1073741825");
Reject("\"sequence\":10", "\"sequence\":9007199254740992");
Reject("\"version\":\"0.9.11\"", "\"version\":\"0.09.11\"");

// E-01: canonical Ed25519 SPKI key namespacing, same-key fail-closed corruption,
// and key-rotation isolation without clearing or resetting same-key replay state.
var key1 = inputs[2];
var key2 = inputs[3];
var rotatedJson = Convert.FromBase64String(inputs[4]);
var rotatedCatalog = ReleaseCatalog.Parse(rotatedJson);
var digest1 = ReleaseCatalog.CatalogKeyDigest(key1);
var digest2 = ReleaseCatalog.CatalogKeyDigest(key2);
Check(digest1.Length == 64 && digest2.Length == 64 && digest1 != digest2,
    "derives distinct 64-hex digests from canonical Ed25519 SPKI keys");

foreach (var badKey in new[] { "", " " + key1, key1 + "\n", Convert.ToBase64String(new byte[44]),
    Convert.ToBase64String(new byte[43]), key1.TrimEnd('=') })
{
    var rejected = false;
    try { ReleaseCatalog.CatalogKeyDigest(badKey); }
    catch (FormatException) { rejected = true; }
    Check(rejected, "rejects non-canonical catalog SPKI key");
}

var cacheRoot = Path.Combine(Path.GetTempPath(), "dice-release-cache-check-" + Guid.NewGuid().ToString("N"));
try
{
    var store1 = new ReleaseCacheStore(cacheRoot, key1);
    var store2 = new ReleaseCacheStore(cacheRoot, key2);
    Check(Path.GetFileName(store1.CatalogPath) == $"catalog-{digest1}.json", "namespaces catalog path by SPKI digest");
    Check(Path.GetFileName(store1.PackagePath) == $"package-{digest1}.exe", "namespaces package path by SPKI digest");
    Check(store1.CatalogPath != store2.CatalogPath && store1.PackagePath != store2.PackagePath,
        "isolates catalog and package paths across rotated keys");

    store1.PrepareDirectory();
    // Simulate pre-release unnamespaced files alongside key1 state.
    File.WriteAllText(Path.Combine(cacheRoot, "catalog.json"), "{corrupt legacy");
    File.WriteAllBytes(Path.Combine(cacheRoot, "package.exe"), payload);

    // Key1 has no cached catalog yet; legacy unnamespaced files are ignored.
    var emptyLoad = await store1.LoadCachedCatalogAsync((_, _) => Task.FromResult(true), CancellationToken.None);
    Check(emptyLoad is null, "ignores pre-release unnamespaced catalog files");

    // Persist valid key1 catalog and reload same-key high-water mark.
    store1.WriteCatalog(json);
    File.WriteAllBytes(store1.PackagePath, payload);
    var reloaded1 = await store1.LoadCachedCatalogAsync(
        (c, _) => Task.FromResult(c.Stamp == catalog.Stamp), CancellationToken.None);
    Check(reloaded1 is not null && reloaded1.Stamp == catalog.Stamp,
        "preserves authenticated high-water mark for same key");
    Check(!catalog.IsCurrent(1000, 10, reloaded1!.Stamp with { Sequence = reloaded1.Sequence + 1 }),
        "enforces preserved same-key high-water mark against replay");

    // Same-key signature failure fails closed and does NOT delete cached catalog.
    var sigFailed = false;
    try
    {
        await store1.LoadCachedCatalogAsync((_, _) => Task.FromResult(false), CancellationToken.None);
    }
    catch (InvalidDataException) { sigFailed = true; }
    Check(sigFailed && File.Exists(store1.CatalogPath),
        "fails closed on same-key signature failure without clearing cached catalog");

    // Same-key corrupt JSON fails closed and does NOT delete or reset replay state.
    File.WriteAllText(store1.CatalogPath, "{truncated-corrupt-catalog");
    var corruptFailed = false;
    try
    {
        await store1.LoadCachedCatalogAsync((_, _) => Task.FromResult(true), CancellationToken.None);
    }
    catch (Exception error) when (error is InvalidDataException or System.Text.Json.JsonException)
    {
        corruptFailed = true;
    }
    Check(corruptFailed && File.Exists(store1.CatalogPath),
        "fails closed on corrupt same-key catalog without clearing cached file");

    // Rotated key2 starts cleanly in its own namespace despite corrupt key1 and legacy files.
    var load2Before = await store2.LoadCachedCatalogAsync((_, _) => Task.FromResult(true), CancellationToken.None);
    Check(load2Before is null, "rotated key starts cleanly despite corrupt old-key cache");
    store2.WriteCatalog(rotatedJson);
    var load2After = await store2.LoadCachedCatalogAsync(
        (c, _) => Task.FromResult(c.Stamp == rotatedCatalog.Stamp), CancellationToken.None);
    Check(load2After is not null && load2After.Stamp == rotatedCatalog.Stamp && File.Exists(store1.CatalogPath),
        "rotated key persists its own catalog without disturbing old-key namespace");

    // Symlink / reparse-point refusal on namespaced cache entries.
    var symlinkTarget = Path.Combine(cacheRoot, "real.bin");
    File.WriteAllText(symlinkTarget, "data");
    File.CreateSymbolicLink(store2.PackagePath, symlinkTarget);
    var reparseBlocked = false;
    try { store2.PrepareDirectory(); }
    catch (InvalidDataException) { reparseBlocked = true; }
    Check(reparseBlocked, "rejects symlinked namespaced package cache entry");

    // E-06: WindowsPublisher.IsTrusted fails closed safely on invalid pin length or disposed FileStream.
    var dummyFile = Path.Combine(cacheRoot, "dummy.exe");
    File.WriteAllBytes(dummyFile, payload);
    using (var openStream = new FileStream(dummyFile, FileMode.Open, FileAccess.Read, FileShare.Read))
    {
        Check(!WindowsPublisher.IsTrusted(openStream, new byte[16], new Version(0, 9, 11)),
            "rejects non-32-byte publisher pin before native trust call");
    }
    var closedStream = new FileStream(dummyFile, FileMode.Open, FileAccess.Read, FileShare.Read);
    closedStream.Dispose();
    Check(!WindowsPublisher.IsTrusted(closedStream, new byte[32], new Version(0, 9, 11)),
        "fails closed on disposed FileStream without unhandled handle exception");
}
finally
{
    if (Directory.Exists(cacheRoot)) Directory.Delete(cacheRoot, recursive: true);
}

Console.WriteLine($"{count} Windows release client checks passed.");
