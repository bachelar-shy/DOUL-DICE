using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Doul.Dice.Hybrid;

// Test-only trust roots. No production keys or live-origin authority are defined here.
internal sealed class FixtureTrust
{
    private readonly Dictionary<string, byte[]> keys;
    private readonly byte[] authority;
    internal FixtureTrust(IEnumerable<byte[]> manifestKeys, byte[] observationKey)
    {
        keys = manifestKeys.ToDictionary(KeyId, k => k.ToArray(), StringComparer.Ordinal);
        if (keys.Count is < 1 or > 8 || keys.ContainsKey(KeyId(observationKey)))
            throw new InvalidDataException("Separate fixture trust roots required.");
        authority = observationKey.ToArray();
    }
    internal string AuthorityId => KeyId(authority);
    internal static string KeyId(byte[] spki) => SignedUiManifest.Hash(spki);
    internal (byte[] Payload, string KeyId) Manifest(byte[] envelope) =>
        Verify(envelope, "dice-fixture-ui-manifest-v2", id => keys.GetValueOrDefault(id));
    internal byte[] Observation(byte[] envelope) =>
        Verify(envelope, "dice-fixture-ui-observation-v1", id => id == KeyId(authority) ? authority : null).Payload;

    private static readonly BigInteger HalfOrder = new BigInteger(Convert.FromHexString(
        "FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551"), true, true) / 2;

    private static (byte[] Payload, string KeyId) Verify(byte[] envelope, string domain, Func<string, byte[]?> resolve)
    {
        if (envelope.Length is < 1 or > SignedUiManifest.MaxEnvelope) throw new InvalidDataException("Envelope limit.");
        using var doc = JsonDocument.Parse(envelope, new JsonDocumentOptions { MaxDepth = 8 });
        var o = doc.RootElement;
        SignedUiManifest.Fields(o, "keyId", "manifest", "signature");
        var id = o.GetProperty("keyId").GetString() ?? "";
        var pinned = resolve(id) ?? throw new CryptographicException("Unknown signing key.");
        if (pinned.Length is < 1 or > 256 || id != KeyId(pinned)) throw new CryptographicException("Invalid key pin.");
        var payload = o.GetProperty("manifest").GetBytesFromBase64();
        var signature = o.GetProperty("signature").GetBytesFromBase64();
        using var key = ECDsa.Create();
        key.ImportSubjectPublicKeyInfo(pinned, out int consumed);
        if (consumed != pinned.Length || key.KeySize != 256 || key.ExportParameters(false).Curve.Oid.Value != "1.2.840.10045.3.1.7" ||
            signature.Length != 64) throw new CryptographicException("Invalid fixture key or signature.");
        var s = new BigInteger(signature.AsSpan(32), true, true);
        if (s <= 0 || s > HalfOrder) throw new CryptographicException("Noncanonical fixture signature.");
        var message = Encoding.UTF8.GetBytes(domain + "\n" + id + "\n").Concat(payload).ToArray();
        if (!key.VerifyData(message, signature, HashAlgorithmName.SHA256, DSASignatureFormat.IeeeP1363FixedFieldConcatenation))
            throw new CryptographicException("Untrusted fixture signature.");
        return (payload, id);
    }
}

// Historical identity is authorized by the independent observation authority,
// not by the release signing key. Reading it does NOT establish freshness.
internal sealed record FixtureReleaseStamp(long Sequence, string Version, string BuildSha256, string Digest, string KeyId);

// The signed response must match a caller's fresh challenge. Monotonic elapsed time,
// not wall-clock time, bounds this short-lived synthetic server observation.
// The caller must generate a unique challenge before fetching; transport is NOT implemented.
internal sealed class FixtureServiceObservation
{
    private readonly TimeProvider clock;
    private readonly long started;
    private readonly int lease;
    private readonly byte[] proof;
    private readonly string authorityId;
    internal string Origin { get; }
    internal string Version { get; }
    internal string BuildSha256 { get; }
    internal string ManifestDigest { get; }
    internal string ManifestKeyId { get; }
    internal string Contract { get; }
    internal long Sequence { get; }
    internal long ServerUnixTime { get; }
    private FixtureServiceObservation(JsonElement o, TimeProvider clock, long started, byte[] proof, string authorityId)
    {
        this.clock = clock; this.started = started; this.proof = proof.ToArray(); this.authorityId = authorityId;
        Origin = o.GetProperty("origin").GetString() ?? "";
        Version = o.GetProperty("version").GetString() ?? "";
        BuildSha256 = o.GetProperty("buildSha256").GetString() ?? "";
        ManifestDigest = o.GetProperty("manifestDigest").GetString() ?? "";
        ManifestKeyId = o.GetProperty("manifestKeyId").GetString() ?? "";
        Contract = o.GetProperty("contract").GetString() ?? "";
        Sequence = o.GetProperty("sequence").GetInt64();
        ServerUnixTime = o.GetProperty("serverTime").GetInt64();
        lease = o.GetProperty("leaseSeconds").GetInt32();
        if (Origin != LocalAssetBundle.Origin || Contract != SignedUiManifest.Contract || !SignedUiManifest.VersionValid(Version) ||
            !SignedUiManifest.Hex(BuildSha256) || !SignedUiManifest.Hex(ManifestDigest) || !SignedUiManifest.Hex(ManifestKeyId) ||
            Sequence is < 1 or > 9007199254740991L || ServerUnixTime is < 1 or > 253402300600L || lease is < 1 or > 120)
            throw new InvalidDataException("Invalid observation.");
    }
    internal FixtureReleaseStamp Stamp => new(Sequence, Version, BuildSha256, ManifestDigest, ManifestKeyId);
    internal byte[] Proof => proof.ToArray();
    internal bool AuthorizedBy(FixtureTrust trust) => authorityId == trust.AuthorityId;
    private static FixtureServiceObservation Parse(byte[] envelope, FixtureTrust trust, TimeProvider clock, long started, string? challenge)
    {
        using var doc = JsonDocument.Parse(trust.Observation(envelope), new JsonDocumentOptions { MaxDepth = 6 });
        var o = doc.RootElement;
        SignedUiManifest.Fields(o, "schema", "challenge", "origin", "version", "buildSha256", "manifestDigest", "manifestKeyId", "contract", "sequence", "serverTime", "leaseSeconds");
        var actual = o.GetProperty("challenge").GetString();
        if (o.GetProperty("schema").GetInt32() != 1 || !SignedUiManifest.Hex(actual) ||
            challenge is not null && actual != challenge)
            throw new InvalidDataException("Observation challenge mismatch.");
        return new FixtureServiceObservation(o, clock, started, envelope, trust.AuthorityId);
    }
    internal static FixtureServiceObservation Verify(byte[] envelope, FixtureTrust trust, string challenge, TimeProvider clock, long started)
    {
        if (!SignedUiManifest.Hex(challenge)) throw new InvalidDataException("Challenge required.");
        var result = Parse(envelope, trust, clock, started, challenge);
        if (result.CurrentUnixTime is null) throw new InvalidDataException("Observation lease expired.");
        return result;
    }
    // Never return a usable lease from persisted history. Only the release stamp.
    internal static FixtureReleaseStamp VerifyHistoricalStamp(byte[] envelope, FixtureTrust trust) =>
        Parse(envelope, trust, TimeProvider.System, TimeProvider.System.GetTimestamp(), null).Stamp;
    internal long? CurrentUnixTime
    {
        get
        {
            var elapsed = clock.GetElapsedTime(started).TotalSeconds;
            if (elapsed < 0 || elapsed >= lease) return null;
            return ServerUnixTime + (long)elapsed;
        }
    }
}
internal sealed record UiAsset(string Route, string Mime, int Size, string Sha256, IReadOnlyList<string> Aliases)
{
    internal bool Matches(byte[] bytes) => bytes.Length == Size && SignedUiManifest.Hash(bytes) == Sha256;
}

internal sealed class SignedUiManifest
{
    internal const string Contract = "dice-hybrid-fixture-v2";
    internal const int MaxEnvelope = 128 * 1024;
    internal string Version { get; private init; } = "";
    internal string BuildSha256 { get; private init; } = "";
    internal string Digest { get; private init; } = "";
    internal string KeyId { get; private init; } = "";
    internal long Sequence { get; private init; }
    internal long Issued { get; private init; }
    internal long Expires { get; private init; }
    internal IReadOnlyList<UiAsset> Assets { get; private init; } = [];
    internal static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    internal static bool Hex(string? value) => value is not null && Regex.IsMatch(value, @"\A[0-9a-f]{64}\z");
    internal static bool VersionValid(string? value) => value is not null && Regex.IsMatch(value, @"\A(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}\z");
    internal static void Fields(JsonElement obj, params string[] expected)
    {
        if (obj.ValueKind != JsonValueKind.Object) throw new InvalidDataException("Expected object.");
        var names = obj.EnumerateObject().Select(p => p.Name).ToArray();
        if (names.Length != expected.Length || names.Distinct(StringComparer.Ordinal).Count() != names.Length ||
            !names.ToHashSet(StringComparer.Ordinal).SetEquals(expected))
            throw new InvalidDataException("Unexpected, missing or duplicate fields.");
    }

    internal static SignedUiManifest Verify(byte[] envelope, FixtureTrust trust)
    {
        var (payload, keyId) = trust.Manifest(envelope);
        using var doc = JsonDocument.Parse(payload, new JsonDocumentOptions { MaxDepth = 8 });
        var root = doc.RootElement;
        Fields(root, "schema", "channel", "origin", "version", "contract", "buildSha256", "sequence", "issued", "expires", "assets");
        var version = root.GetProperty("version").GetString();
        var build = root.GetProperty("buildSha256").GetString();
        var sequence = root.GetProperty("sequence").GetInt64();
        var issued = root.GetProperty("issued").GetInt64();
        var expires = root.GetProperty("expires").GetInt64();
        if (root.GetProperty("schema").GetInt32() != 2 || root.GetProperty("channel").GetString() != "research-fixture" ||
            root.GetProperty("origin").GetString() != LocalAssetBundle.Origin || root.GetProperty("contract").GetString() != Contract ||
            !VersionValid(version) || !Hex(build) || sequence is < 1 or > 9007199254740991L || issued < 1 || expires <= issued ||
            expires > 253402300799L || expires - issued > 30L * 86400)
            throw new InvalidDataException("Incompatible manifest metadata.");
        var entries = root.GetProperty("assets");
        if (entries.GetArrayLength() is < 1 or > 100) throw new InvalidDataException("Asset count.");
        var assets = new List<UiAsset>();
        var routes = new HashSet<string>(StringComparer.Ordinal);
        var aliases = new HashSet<string>(StringComparer.Ordinal);
        var sizes = new Dictionary<string, int>(StringComparer.Ordinal);
        long total = 0;
        foreach (var entry in entries.EnumerateArray())
        {
            Fields(entry, "route", "mime", "size", "sha256", "aliases");
            var route = entry.GetProperty("route").GetString() ?? "";
            var mime = entry.GetProperty("mime").GetString();
            var size = entry.GetProperty("size").GetInt32();
            var hash = entry.GetProperty("sha256").GetString();
            if (mime is null || mime != LocalAssetBundle.MimeFor(route) || size is < 1 or > 2 * 1024 * 1024 || !Hex(hash) || !routes.Add(route))
                throw new InvalidDataException("Invalid asset descriptor.");
            if (sizes.TryGetValue(hash!, out var oldSize) && size != oldSize) throw new InvalidDataException("Conflicting object sizes.");
            sizes[hash!] = size;
            total += size;
            if (total > 8 * 1024 * 1024) throw new InvalidDataException("Asset limit.");
            var list = entry.GetProperty("aliases");
            if (list.GetArrayLength() > 4) throw new InvalidDataException("Alias limit.");
            var values = new List<string>();
            foreach (var item in list.EnumerateArray())
            {
                var alias = item.GetString() ?? "";
                if (!LocalAssetBundle.ValidAlias(route, alias) || !aliases.Add(alias)) throw new InvalidDataException("Invalid alias.");
                values.Add(alias);
            }
            assets.Add(new(route, mime, size, hash!, values.OrderBy(a => a, StringComparer.Ordinal).ToArray()));
        }
        if (!routes.Contains("/")) throw new InvalidDataException("No root document.");
        var canonical = string.Join("\n", assets.OrderBy(a=>a.Route,StringComparer.Ordinal)
            .Select(a=>$"{a.Route}\t{a.Mime}\t{a.Size.ToString(System.Globalization.CultureInfo.InvariantCulture)}\t{a.Sha256}\t{string.Join(",",a.Aliases)}")) + "\n";
        if (Hash(Encoding.UTF8.GetBytes(canonical)) != build) throw new InvalidDataException("Build digest mismatch.");
        return new() { Version = version!, BuildSha256 = build!, Sequence = sequence, Issued = issued, Expires = expires,
            Digest = Hash(payload), KeyId = keyId, Assets = assets.AsReadOnly() };
    }

    internal bool Compatible(FixtureServiceObservation? observation, FixtureTrust trust) =>
        observation is not null && observation.AuthorizedBy(trust) && observation.Origin == LocalAssetBundle.Origin && observation.Version == Version &&
        observation.BuildSha256 == BuildSha256 && observation.ManifestDigest == Digest && observation.ManifestKeyId == KeyId &&
        observation.Sequence == Sequence && observation.Contract == Contract &&
        observation.CurrentUnixTime is long now && now >= Issued && now < Expires;

    internal FixtureReleaseStamp Stamp => new(Sequence, Version, BuildSha256, Digest, KeyId);

    internal void CheckSuccessor(FixtureReleaseStamp previous)
    {
        if (Sequence < previous.Sequence || new Version(Version) < new Version(previous.Version) ||
            Sequence == previous.Sequence && (Digest != previous.Digest || KeyId != previous.KeyId) ||
            Sequence > previous.Sequence && Version == previous.Version && BuildSha256 != previous.BuildSha256)
            throw new InvalidDataException("Replay, rollback, same-version build drift or sequence equivocation.");
    }
}
