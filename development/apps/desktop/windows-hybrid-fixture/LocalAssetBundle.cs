using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Doul.Dice.Hybrid;

internal sealed record LocalResponse(int Status, string Mime, byte[] Bytes);

internal sealed class LocalAssetBundle
{
    internal const string Origin = "https://dice-hybrid-fixture.invalid";
    internal const string Csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self'; media-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private readonly Dictionary<string, LocalResponse> assets = new(StringComparer.Ordinal);
    private readonly Dictionary<string, string> aliases = new(StringComparer.Ordinal);
    internal string Version { get; private init; } = "";
    internal int Count => assets.Count;

    internal static LocalAssetBundle Load(Stream stream)
    {
        using var bytes = new MemoryStream();
        var buffer = new byte[65536];
        for (int read; (read = stream.Read(buffer, 0, buffer.Length)) != 0;)
        {
            if (bytes.Length + read > 12 * 1024 * 1024) throw new InvalidDataException("Bundle too large.");
            bytes.Write(buffer, 0, read);
        }
        using var doc = JsonDocument.Parse(bytes.ToArray(), new JsonDocumentOptions { MaxDepth = 8 });
        var root = doc.RootElement;
        if (root.GetProperty("schema").GetInt32() != 1) throw new InvalidDataException("Unknown schema.");
        var version = root.GetProperty("version").GetString() ?? "";
        if (!Regex.IsMatch(version, @"\A[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}\z") ||
            !Regex.IsMatch(root.GetProperty("sourceRouteSha256").GetString() ?? "", @"\A[0-9a-f]{64}\z"))
            throw new InvalidDataException("Invalid metadata.");
        var result = new LocalAssetBundle { Version = version };
        var entries = root.GetProperty("assets");
        if (entries.GetArrayLength() is < 1 or > 100) throw new InvalidDataException("Invalid asset count.");
        long total = 0;
        foreach (var item in entries.EnumerateArray())
        {
            var route = item.GetProperty("route").GetString() ?? "";
            var expectedMime = MimeFor(route);
            var mime = item.GetProperty("mime").GetString();
            var size = item.GetProperty("size").GetInt32();
            if (expectedMime is null || mime != expectedMime || size is < 1 or > 2 * 1024 * 1024)
                throw new InvalidDataException("Invalid asset metadata.");
            var content = item.GetProperty("content").GetBytesFromBase64();
            var hash = Convert.ToHexString(SHA256.HashData(content)).ToLowerInvariant();
            if (content.Length != size || hash != item.GetProperty("sha256").GetString())
                throw new InvalidDataException("Asset integrity check failed.");
            total += size;
            if (total > 8 * 1024 * 1024 || !result.assets.TryAdd(route, new(200, expectedMime, content)))
                throw new InvalidDataException("Asset limit or duplicate route.");
            var aliasEntries = item.GetProperty("aliases");
            if (aliasEntries.GetArrayLength() > 4) throw new InvalidDataException("Alias limit.");
            foreach (var aliasEntry in aliasEntries.EnumerateArray())
            {
                var alias = aliasEntry.GetString() ?? "";
                if (!ValidAlias(route, alias) || !result.aliases.TryAdd(alias, route))
                    throw new InvalidDataException("Invalid or duplicate alias.");
            }
        }
        if (!result.assets.ContainsKey("/")) throw new InvalidDataException("Missing entry document.");
        return result;
    }

    internal static string? MimeFor(string route)
    {
        if (route == "/") return "text/html; charset=utf-8";
        if (!Regex.IsMatch(route, @"\A/ui/(?:v018/[a-z0-9-]+\.[a-z0-9]+|phase2/[a-z0-9-]+/[a-z0-9-]+\.[a-z0-9]+)\z"))
            return null;
        return Path.GetExtension(route) switch
        {
            ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8",
            ".png" => "image/png", ".svg" => "image/svg+xml", _ => null
        };
    }

    internal static bool ValidAlias(string route, string alias) =>
        route != "/" && alias.StartsWith(route + "?v=", StringComparison.Ordinal) &&
        Regex.IsMatch(alias[(route.Length + 3)..], @"\A[A-Za-z0-9._-]{1,64}\z");

    private static LocalResponse Json(int status, object body) =>
        new(status, "application/json; charset=utf-8", JsonSerializer.SerializeToUtf8Bytes(body));

    internal LocalResponse Resolve(string method, string uri)
    {
        // Raw, exact synthetic-origin prefix; never normalize attacker-controlled paths into disk paths.
        if (!uri.StartsWith(Origin + "/", StringComparison.Ordinal) || method != "GET")
            return Json(403, new { error = "Fixture denies external origins and writes." });
        var route = uri[Origin.Length..];
        if (route == "/api/info")
            return Json(200, new { mode = "fixture", version = Version, password_login = false, fixture = true });
        if (aliases.TryGetValue(route, out var canonical)) route = canonical;
        if (assets.TryGetValue(route, out var asset)) return asset;
        return Json(404, new { error = "Not included in the isolated fixture." });
    }
}
