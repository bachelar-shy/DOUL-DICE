using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Doul.Dice;

internal sealed record WindowsArtifact(string Filename, long Size, string Sha256);
internal sealed record ReleaseStamp(long Sequence, string Version, string Digest);
internal sealed record ReleaseCatalog(Version Version, long Sequence, long ExpiresAt,
    WindowsArtifact Artifact, byte[] SignedBytes, byte[] Signature)
{
    internal const int MaxCatalogBytes = 32 * 1024;
    internal const long MaxPackageBytes = 1024L * 1024 * 1024;
    internal const long MaxSafeInteger = 9007199254740991;
    private static readonly Regex VersionPattern = new(@"\A(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}\z");
    private static readonly Regex HashPattern = new(@"\A[0-9a-f]{64}\z");
    private static readonly Regex SignaturePattern = new(@"\A[A-Za-z0-9_-]{86}\z");

    internal ReleaseStamp Stamp => new(Sequence, Version.ToString(3), Convert.ToHexString(SHA256.HashData(SignedBytes)));

    internal static ReleaseCatalog Parse(byte[] json)
    {
        if (json.Length > MaxCatalogBytes) throw new InvalidDataException("Release catalog is too large.");
        using var document = JsonDocument.Parse(json, new JsonDocumentOptions { MaxDepth = 8 });
        var manifest = document.RootElement.GetProperty("manifest");
        if (manifest.GetProperty("format").GetInt32() != 1) throw new InvalidDataException("Unknown catalog format.");
        var version = String(manifest, "version", VersionPattern);
        var nativeVersion = System.Version.Parse(version);
        if (nativeVersion.Major > 65534 || nativeVersion.Minor > 65534 || nativeVersion.Build > 65534)
            throw new InvalidDataException("Release version exceeds Windows installer limits.");
        var sequence = Integer(manifest, "sequence", 1, MaxSafeInteger);
        var expiry = Integer(manifest, "expires_at", 1, MaxSafeInteger);
        var signature = String(manifest, "signature", SignaturePattern);
        var artifacts = manifest.GetProperty("artifacts");
        if (artifacts.GetArrayLength() != 2) throw new InvalidDataException("Invalid catalog platforms.");
        var sorted = artifacts.EnumerateArray()
            .OrderBy(a => a.GetProperty("platform").GetString(), StringComparer.Ordinal).ToArray();
        ReadArtifact(sorted[0], "macos-arm64", $"DICE-v{version}-connected-macos-arm64.zip");
        var artifact = ReadArtifact(sorted[1], "windows-x64", $"DICE-v{version}-win-x64-Setup.exe");

        // ASCII values and property order exactly match services/desktop-release.mjs releaseBytes().
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new
        {
            format = 1, version, sequence, expires_at = expiry,
            artifacts = sorted.Select(a => new
            {
                platform = a.GetProperty("platform").GetString(),
                filename = a.GetProperty("filename").GetString(),
                size = a.GetProperty("size").GetInt64(),
                sha256 = a.GetProperty("sha256").GetString()
            })
        });
        var decoded = Convert.FromBase64String(signature.Replace('-', '+').Replace('_', '/') + "==");
        if (!string.Equals(Convert.ToBase64String(decoded).TrimEnd('=').Replace('+', '-').Replace('/', '_'),
            signature, StringComparison.Ordinal)) throw new InvalidDataException("Invalid signature encoding.");
        return new ReleaseCatalog(nativeVersion, sequence, expiry, artifact, bytes, decoded);
    }

    internal bool IsCurrent(long now, long floor, ReleaseStamp? seen)
    {
        if (ExpiresAt <= now || Sequence < floor) return false;
        if (seen is null) return true;
        if (Sequence == seen.Sequence) return Stamp == seen;
        return Sequence > seen.Sequence && Version > System.Version.Parse(seen.Version);
    }

    internal bool IsUpgrade(Version installed) => Version > installed;

    internal bool MatchesPackage(Stream file)
    {
        if (file.Length != Artifact.Size) return false;
        var digest = SHA256.HashData(file);
        file.Position = 0;
        return CryptographicOperations.FixedTimeEquals(digest, Convert.FromHexString(Artifact.Sha256));
    }

    private static WindowsArtifact ReadArtifact(JsonElement item, string platform, string filename)
    {
        if (item.GetProperty("platform").GetString() != platform ||
            item.GetProperty("filename").GetString() != filename) throw new InvalidDataException("Invalid release artifact.");
        return new WindowsArtifact(filename, Integer(item, "size", 1, MaxPackageBytes), String(item, "sha256", HashPattern));
    }

    private static string String(JsonElement item, string key, Regex pattern)
    {
        var value = item.GetProperty(key).GetString();
        return value is not null && pattern.IsMatch(value) ? value : throw new InvalidDataException($"Invalid {key}.");
    }

    private static long Integer(JsonElement item, string key, long min, long max)
    {
        var value = item.GetProperty(key).GetInt64();
        return value >= min && value <= max ? value : throw new InvalidDataException($"Invalid {key}.");
    }
}
