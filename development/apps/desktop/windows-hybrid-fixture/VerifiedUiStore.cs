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
    internal string Mode => manifest is null ? "remote" : "local";
    internal long? Sequence => manifest?.Sequence;
    internal string? Version => manifest?.Version;
    internal string? BuildSha256 => manifest?.BuildSha256;
    internal long? Expires => manifest?.Expires;
    internal int Count => routes?.Count ?? 0;
    internal UiSelection(SignedUiManifest? manifest = null, IReadOnlyDictionary<string, LocalResponse>? routes = null, Func<bool>? stillCurrent = null)
    { this.manifest = manifest; this.routes = routes; this.stillCurrent = stillCurrent; }

    // Each use requires the same still-fresh observation; no mutable byte arrays escape.
    internal LocalResponse? Read(string method, string uri, FixtureServiceObservation? observation)
    {
        if (manifest is null || stillCurrent?.Invoke() != true || !manifest.Compatible(observation) || method != "GET" ||
            !uri.StartsWith(LocalAssetBundle.Origin + "/", StringComparison.Ordinal)) return null;
        var path = uri[LocalAssetBundle.Origin.Length..];
        return routes!.TryGetValue(path, out var response) ? response with { Bytes = response.Bytes.ToArray() } : null;
    }
}

// Research-only store. A separately provisioned signed authority floor is mandatory.
// This does NOT implement an OS-protected monotonic counter or live server transport.
internal sealed class VerifiedUiStore
{
    private readonly string root, objects, pointer, floor;
    private readonly FixtureTrust trust;
    private readonly long minimumSequence;
    private long epoch;
    private const long StoreByteLimit = 20L * 1024 * 1024;
    private const int StoreFileLimit = 220;
    private static readonly Regex PendingName = new(@"\A[0-9a-f]{64}\.pending-[0-9a-f]{32}\z");

    internal VerifiedUiStore(string directory, string authorityFloor, FixtureTrust trust, long minimumSequence)
    {
        if (minimumSequence < 1) throw new ArgumentOutOfRangeException(nameof(minimumSequence));
        root = Path.GetFullPath(directory);
        floor = Path.GetFullPath(authorityFloor);
        if (floor == root || floor.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Authority floor must be outside the cache.");
        objects = Path.Combine(root, "objects");
        pointer = Path.Combine(root, "active.json");
        this.trust = trust;
        this.minimumSequence = minimumSequence;
        RejectAncestors(Path.GetDirectoryName(floor)!);
        _ = Floor(); // No silent provisioning or reset when the authority anchor disappears.
        EnsureDirectory(root);
        EnsureDirectory(objects);
    }

    private static void RejectLink(string path)
    {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("Fixture store does not accept links.");
    }
    private static void RejectIfPresent(string path)
    {
        try { RejectLink(path); }
        catch (FileNotFoundException) { }
        catch (DirectoryNotFoundException) { }
    }
    private static void RejectAncestors(string path)
    {
        var dirs = new Stack<DirectoryInfo>();
        for (var dir = new DirectoryInfo(path); dir is not null; dir = dir.Parent) dirs.Push(dir);
        foreach (var dir in dirs)
        {
            try { RejectLink(dir.FullName); }
            catch (FileNotFoundException) { }
            catch (DirectoryNotFoundException) { }
        }
    }
    private static void EnsureDirectory(string path)
    {
        RejectAncestors(path);
        Directory.CreateDirectory(path);
        RejectAncestors(path);
    }
    private FileStream Lock(string name)
    {
        RejectAncestors(root); RejectLink(objects);
        // All caches sharing the same independent anchor serialize the commit step.
        var file = name == ".commit.lock" ? floor + ".lock" : Path.Combine(root, name);
        RejectAncestors(Path.GetDirectoryName(file)!);
        RejectIfPresent(file);
        return new FileStream(file, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
    }
    private static byte[] ReadBounded(string path, int max)
    {
        RejectLink(path);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        if (stream.Length > max) throw new InvalidDataException("File exceeds fixture limit.");
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1) throw new InvalidDataException("File grew.");
        return bytes;
    }
    private static bool WindowsSharing(IOException e) => OperatingSystem.IsWindows() && ((e.HResult & 0xffff) is 32 or 33);
    private static void Replace(string path, byte[] bytes)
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
                try { File.Move(temp, path, overwrite: true); break; }
                catch (IOException e) when (WindowsSharing(e) && attempt < 3) { Thread.Sleep(20 * (attempt + 1)); }
            }
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }
    private SignedUiManifest Floor()
    {
        RejectAncestors(Path.GetDirectoryName(floor)!);
        var result = SignedUiManifest.Verify(ReadBounded(floor, SignedUiManifest.MaxEnvelope), trust);
        if (result.Sequence < minimumSequence) throw new InvalidDataException("Authority floor below binary minimum.");
        return result;
    }
    private static bool Same(SignedUiManifest a, SignedUiManifest b) =>
        a.Sequence == b.Sequence && a.Digest == b.Digest && a.KeyId == b.KeyId;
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
        var bytes = new byte[asset.Size]; // Signed per-object bound, never allocate from response length.
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1 || !asset.Matches(bytes)) throw new InvalidDataException("Downloaded bytes fail integrity/size.");
        return bytes;
    }
    private static HashSet<string> Hashes(params SignedUiManifest[] manifests) =>
        manifests.SelectMany(m => m.Assets).Select(a => a.Sha256).ToHashSet(StringComparer.Ordinal);
    private void Sweep(HashSet<string> keep)
    {
        RejectLink(objects);
        foreach (var path in Directory.EnumerateFileSystemEntries(objects))
        {
            var name = Path.GetFileName(path);
            RejectLink(path);
            if (!File.Exists(path)) throw new InvalidDataException("Unexpected non-file object entry.");
            if (PendingName.IsMatch(name) || SignedUiManifest.Hex(name) && !keep.Contains(name))
                File.Delete(path);
            else if (!SignedUiManifest.Hex(name))
                throw new InvalidDataException("Unexpected file in dedicated object directory.");
        }
    }
    private static void SweepPointerTemps(string target)
    {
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
        // Replacement temp also occupies space until rename, even for repair.
        if (incoming is not null && (bytes + incoming.Size > StoreByteLimit || files + 1 > StoreFileLimit))
            throw new InvalidDataException("Cache staging quota exceeded.");
    }
    internal UiActivation Activate(byte[] envelope, FixtureServiceObservation? observation,
        Func<UiAsset, Stream> download, Action? beforePointerSwitch = null, Action? afterFloorSwitch = null)
    {
        // One writer for staging/GC. Selection uses a separate lock and is not blocked during transfer.
        using var stage = Lock(".stage.lock");
        var next = SignedUiManifest.Verify(envelope, trust);
        if (!next.Compatible(observation) || next.Sequence < minimumSequence)
            throw new InvalidDataException("No compatible signed server observation.");
        SignedUiManifest previous;
        using (Lock(".commit.lock"))
        {
            previous = Floor();
            next.CheckSuccessor(previous);
            SweepPointerTemps(pointer); SweepPointerTemps(floor);
            Sweep(Hashes(previous, next)); CheckQuota();
        }
        int downloads = 0, reused = 0;
        long bytesReceived = 0;
        var verified = new HashSet<string>(StringComparer.Ordinal);
        foreach (var asset in next.Assets)
        {
            if (!verified.Add(asset.Sha256) || Cached(asset) is not null) { reused++; continue; }
            if (!next.Compatible(observation)) throw new InvalidDataException("Observation expired during staging.");
            CheckQuota(asset);
            var bytes = FetchBounded(asset, download);
            Replace(ObjectPath(asset), bytes);
            downloads++; bytesReceived += bytes.Length;
        }
        // No network callback under commit lock. Revalidate all objects and freshness.
        using (Lock(".commit.lock"))
        {
            next.CheckSuccessor(Floor());
            foreach (var asset in next.Assets.GroupBy(a => a.Sha256).Select(g => g.First()))
                if (Cached(asset) is null) throw new InvalidDataException("Incomplete candidate.");
            beforePointerSwitch?.Invoke();
            if (!next.Compatible(observation)) throw new InvalidDataException("Observation expired before activation.");
            // Advancing the external floor first is fail-closed on interruption:
            // old active pointer cannot be selected, same signed target can repair it.
            if (!Same(next, Floor()))
            {
                Replace(floor, envelope);
                Interlocked.Increment(ref epoch); // invalidate existing same-instance snapshots
            }
            afterFloorSwitch?.Invoke();
            if (!next.Compatible(observation)) throw new InvalidDataException("Observation expired after floor switch.");
            Replace(pointer, envelope);
            Interlocked.Increment(ref epoch);
            bool cleanupPending = false;
            try { Sweep(Hashes(next)); CheckQuota(); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException) { cleanupPending = true; }
            return new(downloads, bytesReceived, reused, next.Sequence, cleanupPending);
        }
    }

    internal UiSelection Select(FixtureServiceObservation? observation)
    {
        try
        {
            using var held = Lock(".commit.lock");
            var anchor = Floor();
            var current = SignedUiManifest.Verify(ReadBounded(pointer, SignedUiManifest.MaxEnvelope), trust);
            if (!Same(current, anchor) || !current.Compatible(observation)) return new();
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
            var capturedEpoch = Volatile.Read(ref epoch);
            return current.Compatible(observation) ? new(current, snapshot, () => Volatile.Read(ref epoch) == capturedEpoch) : new();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException or CryptographicException or JsonException or FormatException or InvalidOperationException or KeyNotFoundException)
        { return new(); }
    }
}
