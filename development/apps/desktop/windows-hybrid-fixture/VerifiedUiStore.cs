using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Doul.Dice.Hybrid;

internal sealed record UiActivation(int Downloads, long DownloadBytes, int Reused, long Sequence, bool CleanupPending);
internal sealed class UiSelection
{
    private readonly SignedUiManifest? manifest;
    private readonly IReadOnlyDictionary<string, LocalResponse>? routes;
    private readonly Func<bool>? stillCurrent;
    private readonly FixtureTrust? trust;
    internal string Mode => manifest is null ? "remote" : "local";
    internal long? Sequence => manifest?.Sequence;
    internal string? Version => manifest?.Version;
    internal string? BuildSha256 => manifest?.BuildSha256;
    internal long? Expires => manifest?.Expires;
    internal int Count => routes?.Count ?? 0;
    internal UiSelection(SignedUiManifest? manifest = null, IReadOnlyDictionary<string, LocalResponse>? routes = null, Func<bool>? stillCurrent = null, FixtureTrust? trust = null)
    { this.manifest = manifest; this.routes = routes; this.stillCurrent = stillCurrent; this.trust = trust; }

    internal LocalResponse? Read(string method, string uri, FixtureServiceObservation? observation)
    {
        if (manifest is null || trust is null || !manifest.Compatible(observation, trust) || method != "GET" ||
            !uri.StartsWith(LocalAssetBundle.Origin + "/", StringComparison.Ordinal)) return null;
        var path = uri[LocalAssetBundle.Origin.Length..];
        if (!routes!.TryGetValue(path, out var response) || stillCurrent?.Invoke() != true ||
            !manifest.Compatible(observation, trust)) return null;
        return response with { Bytes = response.Bytes.ToArray() };
    }
}

// Research-only. The caller supplies an existing application-owned boundary. Ancestors
// ABOVE it may be legitimate redirected profiles; links WITHIN it are rejected.
// This is not handle-based Windows containment, a protected counter, or live authority transport.
internal sealed class VerifiedUiStore
{
    private readonly string boundary, root, objects, pointer, floor;
    private readonly FixtureTrust trust;
    private readonly long minimumSequence;
    private const long StoreByteLimit = 20L * 1024 * 1024;
    private const int StoreFileLimit = 220;
    private static readonly StringComparison PathComparison =
        OperatingSystem.IsWindows() || OperatingSystem.IsMacOS() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
    private static string Normalize(string path) => Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
    private static bool Within(string parent, string path) =>
        path.Equals(parent, PathComparison) ||
        path.StartsWith(Path.EndsInDirectorySeparator(parent) ? parent : parent + Path.DirectorySeparatorChar, PathComparison);

    internal VerifiedUiStore(string directory, string authorityFloor, FixtureTrust trust, long minimumSequence, string applicationBoundary)
    {
        if (minimumSequence < 1) throw new ArgumentOutOfRangeException(nameof(minimumSequence));
        boundary = Normalize(applicationBoundary);
        root = Normalize(directory);
        floor = Normalize(authorityFloor);
        if (!Directory.Exists(boundary) || boundary == Path.GetPathRoot(boundary) || root.Equals(boundary, PathComparison) ||
            !Within(boundary, root) || !Within(boundary, floor) || Within(root, floor) || Within(floor, root) ||
            Within(root, floor + ".lock") || Within(floor + ".lock", root))
            throw new InvalidDataException("Cache and authority floor must be separate children of an existing application-owned boundary.");
        RejectLink(boundary);
        objects = Path.Combine(root, "objects");
        pointer = Path.Combine(root, "active.json");
        this.trust = trust;
        this.minimumSequence = minimumSequence;
        RejectAncestors(Path.GetDirectoryName(floor)!);
        _ = Floor(); // No silent provisioning or reset.
        EnsureDirectory(root);
        EnsureDirectory(objects);
    }

    private static bool Recoverable(Exception e) =>
        e is IOException or UnauthorizedAccessException or InvalidDataException or CryptographicException or
            JsonException or FormatException or InvalidOperationException or KeyNotFoundException;
    private static void RejectLink(string path)
    {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("Fixture store does not accept links inside its boundary.");
    }
    private static void RejectIfPresent(string path)
    {
        try { RejectLink(path); }
        catch (FileNotFoundException) { }
        catch (DirectoryNotFoundException) { }
    }
    private void RejectAncestors(string path)
    {
        var current = Normalize(path);
        if (!Within(boundary, current)) throw new InvalidDataException("Path outside application boundary.");
        var dirs = new Stack<string>();
        while (!current.Equals(boundary, PathComparison))
        {
            dirs.Push(current);
            current = Path.GetDirectoryName(current) ?? throw new InvalidDataException("Missing application boundary.");
            if (!Within(boundary, current)) throw new InvalidDataException("Path outside application boundary.");
        }
        RejectLink(boundary);
        foreach (var dir in dirs) RejectIfPresent(dir);
    }
    private void EnsureDirectory(string path)
    {
        RejectAncestors(path);
        Directory.CreateDirectory(path);
        RejectAncestors(path);
    }
    private FileStream Lock(string name)
    {
        var file = name == ".commit.lock" ? floor + ".lock" : Path.Combine(root, name);
        var wait = Stopwatch.StartNew();
        while (true)
        {
            RejectAncestors(root); RejectLink(objects);
            RejectAncestors(Path.GetDirectoryName(file)!); RejectIfPresent(file);
            try { return new FileStream(file, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) when (wait.ElapsedMilliseconds < 250) { Thread.Sleep(10); }
        }
    }
    private byte[] ReadBounded(string path, int max)
    {
        RejectAncestors(Path.GetDirectoryName(path)!);
        RejectLink(path);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        if (stream.Length > max) throw new InvalidDataException("File exceeds fixture limit.");
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1) throw new InvalidDataException("File grew.");
        return bytes;
    }
    private static bool WindowsSharing(IOException e) => OperatingSystem.IsWindows() && ((e.HResult & 0xffff) is 32 or 33);
    private void Replace(string path, byte[] bytes)
    {
        RejectAncestors(Path.GetDirectoryName(path)!);
        var temp = path + ".pending-" + Guid.NewGuid().ToString("N");
        RejectIfPresent(path);
        try
        {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(bytes);
                stream.Flush(flushToDisk: true);
            }
            for (int attempt = 0;; attempt++)
            {
                try { RejectIfPresent(path); File.Move(temp, path, overwrite: true); break; }
                catch (IOException e) when (WindowsSharing(e) && attempt < 3) { Thread.Sleep(20 * (attempt + 1)); }
            }
        }
        finally { if (File.Exists(temp)) { RejectLink(temp); File.Delete(temp); } }
    }
    private FixtureReleaseStamp Floor()
    {
        var result = FixtureServiceObservation.VerifyHistoricalStamp(ReadBounded(floor, SignedUiManifest.MaxEnvelope), trust);
        if (result.Sequence < minimumSequence) throw new InvalidDataException("Authority floor below binary minimum.");
        return result;
    }
    private SignedUiManifest? Active(FixtureReleaseStamp anchor)
    {
        try
        {
            var current = SignedUiManifest.Verify(ReadBounded(pointer, SignedUiManifest.MaxEnvelope), trust);
            return current.Stamp == anchor ? current : null;
        }
        catch (Exception e) when (Recoverable(e)) { return null; }
    }
    private string ObjectPath(UiAsset asset) => Path.Combine(objects, asset.Sha256);
    private byte[]? Cached(UiAsset asset)
    {
        try
        {
            var path = ObjectPath(asset);
            if (!File.Exists(path)) return null;
            var bytes = ReadBounded(path, asset.Size);
            return asset.Matches(bytes) ? bytes : null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException) { return null; }
    }
    private static byte[] FetchBounded(UiAsset asset, Func<UiAsset, Stream> download)
    {
        using var stream = download(asset);
        var bytes = new byte[asset.Size];
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1 || !asset.Matches(bytes)) throw new InvalidDataException("Downloaded bytes fail integrity/size.");
        return bytes;
    }
    private static Dictionary<string,int> Keep(SignedUiManifest next, SignedUiManifest? previous = null) =>
        next.Assets.Concat(previous?.Assets ?? []).GroupBy(a => a.Sha256).ToDictionary(g => g.Key, g =>
        {
            if (g.Select(a => a.Size).Distinct().Count() != 1) throw new InvalidDataException("Inconsistent signed object sizes.");
            return g.First().Size;
        }, StringComparer.Ordinal);

    // Dedicated synthetic cache only. Never delete unexpected directories/reparse points.
    // Non-object regular files are disposable cache entries; no user content belongs here.
    private void Sweep(IReadOnlyDictionary<string,int> keep)
    {
        RejectAncestors(objects);
        foreach (var path in Directory.EnumerateFileSystemEntries(objects))
        {
            var name = Path.GetFileName(path);
            RejectLink(path);
            if (!File.Exists(path)) throw new InvalidDataException("Unexpected non-file object entry.");
            if (!keep.TryGetValue(name, out var size) || new FileInfo(path).Length != size)
                File.Delete(path);
        }
    }
    private void SweepPointerTemps(string target)
    {
        RejectAncestors(Path.GetDirectoryName(target)!);
        var prefix = Path.GetFileName(target) + ".pending-";
        foreach (var path in Directory.EnumerateFileSystemEntries(Path.GetDirectoryName(target)!))
        {
            var name = Path.GetFileName(path);
            if (!name.StartsWith(prefix, StringComparison.Ordinal) ||
                !Regex.IsMatch(name[prefix.Length..], @"\A[0-9a-f]{32}\z")) continue;
            RejectLink(path);
            if (!File.Exists(path)) throw new InvalidDataException("Unexpected pointer temp.");
            File.Delete(path);
        }
    }
    private void CheckQuota(UiAsset? incoming = null)
    {
        RejectAncestors(objects);
        long bytes = 0; int files = 0;
        foreach (var path in Directory.EnumerateFileSystemEntries(objects))
        {
            RejectLink(path);
            if (!File.Exists(path)) throw new InvalidDataException("Non-file object entry.");
            var length = new FileInfo(path).Length;
            if (length < 0 || length > StoreByteLimit - bytes || ++files > StoreFileLimit)
                throw new InvalidDataException("Cache quota exceeded.");
            bytes += length;
        }
        if (incoming is not null && (bytes + incoming.Size > StoreByteLimit || files + 1 > StoreFileLimit))
            throw new InvalidDataException("Cache staging quota exceeded.");
    }
    internal UiActivation Activate(byte[] envelope, FixtureServiceObservation? observation,
        Func<UiAsset, Stream> download, Action? beforePointerSwitch = null, Action? afterFloorSwitch = null)
    {
        using var stage = Lock(".stage.lock");
        var next = SignedUiManifest.Verify(envelope, trust);
        if (!next.Compatible(observation, trust) || next.Sequence < minimumSequence)
            throw new InvalidDataException("No compatible signed server observation.");
        SignedUiManifest? previous;
        using (Lock(".commit.lock"))
        {
            var anchor = Floor();
            next.CheckSuccessor(anchor);
            previous = Active(anchor);
            SweepPointerTemps(pointer); SweepPointerTemps(floor);
        }
        // Staging lock serializes cache writers. Reads may proceed; absent/damaged
        // bytes always fail closed. Other caches sharing the anchor recheck at commit.
        Sweep(Keep(next, previous)); CheckQuota();
        int downloads = 0, reused = 0;
        long bytesReceived = 0;
        var verified = new HashSet<string>(StringComparer.Ordinal);
        foreach (var asset in next.Assets)
        {
            if (!verified.Add(asset.Sha256) || Cached(asset) is not null) { reused++; continue; }
            if (!next.Compatible(observation, trust)) throw new InvalidDataException("Observation expired during staging.");
            CheckQuota(asset);
            var bytes = FetchBounded(asset, download);
            Replace(ObjectPath(asset), bytes);
            downloads++; bytesReceived += bytes.Length;
        }
        foreach (var asset in next.Assets.GroupBy(a => a.Sha256).Select(g => g.First()))
            if (Cached(asset) is null) throw new InvalidDataException("Incomplete candidate.");
        using (Lock(".commit.lock"))
        {
            var currentFloor = Floor();
            next.CheckSuccessor(currentFloor);
            beforePointerSwitch?.Invoke();
            if (!next.Compatible(observation, trust)) throw new InvalidDataException("Observation expired before activation.");
            // History is signed by the authority, not the now-revocable release key.
            if (next.Stamp != currentFloor) Replace(floor, observation!.Proof);
            afterFloorSwitch?.Invoke();
            if (!next.Compatible(observation, trust)) throw new InvalidDataException("Observation expired after floor switch.");
            Replace(pointer, envelope);
        }
        bool cleanupPending = false;
        try { Sweep(Keep(next)); CheckQuota(); }
        catch (Exception e) when (Recoverable(e)) { cleanupPending = true; }
        return new(downloads, bytesReceived, reused, next.Sequence, cleanupPending);
    }

    // Recheck the exact persisted generation under the shared anchor lock, across
    // instances/processes. This is not atomic with subsequent browser execution.
    private bool IsCurrent(FixtureReleaseStamp stamp)
    {
        try
        {
            using var held = Lock(".commit.lock");
            return Floor() == stamp && Active(stamp) is not null;
        }
        catch (Exception e) when (Recoverable(e)) { return false; }
    }
    internal UiSelection Select(FixtureServiceObservation? observation)
    {
        try
        {
            SignedUiManifest? current;
            using (Lock(".commit.lock"))
            {
                var anchor = Floor();
                current = Active(anchor);
                if (current is null || !current.Compatible(observation, trust)) return new();
            }
            // Read and hash each unique immutable object outside the commit lock.
            var verified = new Dictionary<string, byte[]>(StringComparer.Ordinal);
            var snapshot = new Dictionary<string, LocalResponse>(StringComparer.Ordinal);
            foreach (var asset in current.Assets)
            {
                if (!verified.TryGetValue(asset.Sha256, out var bytes))
                {
                    bytes = Cached(asset);
                    if (bytes is null) return new();
                    verified.Add(asset.Sha256, bytes);
                }
                var response = new LocalResponse(200, asset.Mime, bytes);
                snapshot.Add(asset.Route, response);
                foreach (var alias in asset.Aliases) snapshot.Add(alias, response);
            }
            var stamp = current.Stamp;
            return current.Compatible(observation, trust) && IsCurrent(stamp)
                ? new(current, snapshot, () => IsCurrent(stamp), trust) : new();
        }
        catch (Exception e) when (Recoverable(e)) { return new(); }
    }
}
