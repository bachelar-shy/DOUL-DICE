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
Console.WriteLine($"{count} Windows release client checks passed.");
