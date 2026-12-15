using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Doul.Dice.Hybrid;

// Research-only contract. The observation is injected by the fixture tests;
// it is NOT a production TLS/authentication verifier.
internal sealed record FixtureServiceObservation(string Origin, string Version, string BuildSha256,
    string Contract, bool IdentityVerified);
internal sealed record UiAsset(string Route, string Mime, int Size, string Sha256)
{
    internal bool Matches(byte[] bytes) => bytes.Length == Size &&
        SignedUiManifest.Hash(bytes) == Sha256;
}

internal sealed class SignedUiManifest
{
    internal const string Contract = "dice-hybrid-fixture-v1";
    internal const int MaxEnvelope = 128 * 1024;
    internal string Version { get; private init; } = "";
    internal string BuildSha256 { get; private init; } = "";
    internal string Digest { get; private init; } = "";
    internal long Sequence { get; private init; }
    internal long Issued { get; private init; }
    internal long Expires { get; private init; }
    internal IReadOnlyList<UiAsset> Assets { get; private init; } = [];
    internal static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    private static bool Hex(string? value) => value is not null && Regex.IsMatch(value, @"\A[0-9a-f]{64}\z");
    private static bool VersionValid(string? value) => value is not null && Regex.IsMatch(value, @"\A(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}\z");

    private static void Fields(JsonElement obj, params string[] expected)
    {
        if (obj.ValueKind != JsonValueKind.Object) throw new InvalidDataException("Expected object.");
        var names = obj.EnumerateObject().Select(p => p.Name).ToArray();
        if (names.Length != expected.Length || names.Distinct(StringComparer.Ordinal).Count() != names.Length ||
            !names.ToHashSet(StringComparer.Ordinal).SetEquals(expected))
            throw new InvalidDataException("Unexpected, missing or duplicate fields.");
    }

    internal static SignedUiManifest Verify(byte[] envelope, byte[] pinnedPublicKey)
    {
        if (envelope.Length is < 1 or > MaxEnvelope || pinnedPublicKey.Length is < 1 or > 256)
            throw new InvalidDataException("Envelope/key limit.");
        using var outer = JsonDocument.Parse(envelope, new JsonDocumentOptions { MaxDepth = 8 });
        var o = outer.RootElement;
        Fields(o, "manifest", "signature");
        var payload = o.GetProperty("manifest").GetBytesFromBase64();
        var signature = o.GetProperty("signature").GetBytesFromBase64();
        using var key = ECDsa.Create();
        key.ImportSubjectPublicKeyInfo(pinnedPublicKey, out int consumed);
        if (consumed != pinnedPublicKey.Length || key.KeySize != 256 ||
            key.ExportParameters(false).Curve.Oid.Value != "1.2.840.10045.3.1.7" ||
            signature.Length != 64 || !key.VerifyData(payload, signature, HashAlgorithmName.SHA256,
                DSASignatureFormat.IeeeP1363FixedFieldConcatenation))
            throw new CryptographicException("Untrusted fixture signature.");
        using var doc = JsonDocument.Parse(payload, new JsonDocumentOptions { MaxDepth = 8 });
        var root = doc.RootElement;
        Fields(root, "schema", "channel", "origin", "version", "contract", "buildSha256", "sequence", "issued", "expires", "assets");
        var version = root.GetProperty("version").GetString();
        var build = root.GetProperty("buildSha256").GetString();
        var sequence = root.GetProperty("sequence").GetInt64();
        var issued = root.GetProperty("issued").GetInt64();
        var expires = root.GetProperty("expires").GetInt64();
        if (root.GetProperty("schema").GetInt32() != 1 ||
            root.GetProperty("channel").GetString() != "research-fixture" ||
            root.GetProperty("origin").GetString() != LocalAssetBundle.Origin ||
            root.GetProperty("contract").GetString() != Contract || !VersionValid(version) || !Hex(build) ||
            sequence is < 1 or > 9007199254740991L || issued < 1 || expires <= issued || expires > 253402300799L || expires - issued > 86400)
            throw new InvalidDataException("Incompatible manifest metadata.");
        var entries = root.GetProperty("assets");
        if (entries.GetArrayLength() is < 1 or > 100) throw new InvalidDataException("Asset count.");
        var assets = new List<UiAsset>();
        var routes = new HashSet<string>(StringComparer.Ordinal);
        long total = 0;
        foreach (var entry in entries.EnumerateArray())
        {
            Fields(entry, "route", "mime", "size", "sha256");
            var route = entry.GetProperty("route").GetString() ?? "";
            var mime = entry.GetProperty("mime").GetString();
            var size = entry.GetProperty("size").GetInt32();
            var hash = entry.GetProperty("sha256").GetString();
            if (mime is null || mime != LocalAssetBundle.MimeFor(route) || size is < 1 or > 2 * 1024 * 1024 ||
                !Hex(hash) || !routes.Add(route)) throw new InvalidDataException("Invalid asset descriptor.");
            total += size;
            if (total > 8 * 1024 * 1024) throw new InvalidDataException("Asset limit.");
            assets.Add(new(route, mime, size, hash!));
        }
        if (!routes.Contains("/")) throw new InvalidDataException("No root document.");
        // Hash the canonical descriptor lines; bind every exact route, MIME, size and content hash.
        var canonical = string.Join("\n", assets.OrderBy(a=>a.Route,StringComparer.Ordinal)
            .Select(a=>$"{a.Route}\t{a.Mime}\t{a.Size.ToString(System.Globalization.CultureInfo.InvariantCulture)}\t{a.Sha256}")) + "\n";
        if (Hash(System.Text.Encoding.UTF8.GetBytes(canonical)) != build) throw new InvalidDataException("Build digest mismatch.");
        return new() { Version = version!, BuildSha256 = build!, Sequence = sequence, Issued = issued,
            Expires = expires, Digest = Hash(payload), Assets = assets.AsReadOnly() };
    }

    internal bool Compatible(FixtureServiceObservation? observation, long now) =>
        observation is { IdentityVerified: true } &&
        observation.Origin == LocalAssetBundle.Origin && observation.Version == Version &&
        observation.BuildSha256 == BuildSha256 && observation.Contract == Contract &&
        now >= Issued && now < Expires;

    internal void CheckSuccessor(SignedUiManifest? previous)
    {
        if (previous is null) return;
        if (Sequence < previous.Sequence || new Version(Version) < new Version(previous.Version) ||
            Sequence == previous.Sequence && Digest != previous.Digest)
            throw new InvalidDataException("Replay, version rollback or same-sequence equivocation.");
    }
}
