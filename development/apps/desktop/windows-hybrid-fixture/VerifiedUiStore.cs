using System.Security.Cryptography;
using System.Text.Json;

namespace Doul.Dice.Hybrid;

internal sealed record UiActivation(int Downloads, long DownloadBytes, int Reused, long Sequence);
internal sealed record UiSelection(string Mode, long? Sequence, IReadOnlyDictionary<string, byte[]>? Bytes);

// Portable isolated store experiment. One same-directory pointer replacement after every
// content-addressed object is verified. No production cache, credentials, network or keys.
internal sealed class VerifiedUiStore
{
    private readonly string root, objects, pointer;
    private readonly byte[] publicKey;
    private readonly long minimumSequence;
    internal VerifiedUiStore(string directory, byte[] pinnedPublicKey, long minimumSequence)
    {
        if (minimumSequence < 1) throw new ArgumentOutOfRangeException(nameof(minimumSequence));
        root = Path.GetFullPath(directory);
        objects = Path.Combine(root, "objects");
        pointer = Path.Combine(root, "active.json");
        publicKey = pinnedPublicKey.ToArray();
        this.minimumSequence = minimumSequence;
        Directory.CreateDirectory(objects);
        RejectLink(root); RejectLink(objects);
    }

    private static void RejectLink(string path)
    {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("Fixture store does not accept links.");
    }
    private FileStream Lock()
    {
        RejectLink(root); RejectLink(objects);
        var file = Path.Combine(root, ".update.lock");
        if (File.Exists(file)) RejectLink(file);
        return new FileStream(file, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
    }
    private static byte[] ReadBounded(string path, int max)
    {
        RejectLink(path);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length > max) throw new InvalidDataException("File exceeds fixture limit.");
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        if (stream.ReadByte() != -1) throw new InvalidDataException("File grew.");
        return bytes;
    }
    private static void Replace(string path, byte[] bytes)
    {
        var temp = path + ".pending-" + Guid.NewGuid().ToString("N");
        if (File.Exists(path)) RejectLink(path);
        try
        {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(bytes);
                stream.Flush(flushToDisk: true);
            }
            File.Move(temp, path, overwrite: true);
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }
    private SignedUiManifest? Previous()
    {
        if (!File.Exists(pointer)) return null;
        return SignedUiManifest.Verify(ReadBounded(pointer, SignedUiManifest.MaxEnvelope), publicKey);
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

    internal UiActivation Activate(byte[] envelope, FixtureServiceObservation? observation, long now,
        Func<UiAsset, byte[]> download, Action? beforePointerSwitch = null)
    {
        using var held = Lock();
        var next = SignedUiManifest.Verify(envelope, publicKey);
        if (!next.Compatible(observation, now) || next.Sequence < minimumSequence)
            throw new InvalidDataException("No compatible verified server observation.");
        next.CheckSuccessor(Previous()); // Corrupt pointer fails closed; never silently reset.
        int downloads = 0, reused = 0;
        long bytesReceived = 0;
        foreach (var asset in next.Assets)
        {
            if (Cached(asset) is not null) { reused++; continue; }
            var bytes = download(asset);
            if (!asset.Matches(bytes)) throw new InvalidDataException("Downloaded bytes fail integrity.");
            Replace(ObjectPath(asset), bytes);
            downloads++;
            bytesReceived += bytes.Length;
        }
        foreach (var asset in next.Assets)
            if (Cached(asset) is null) throw new InvalidDataException("Incomplete candidate.");
        beforePointerSwitch?.Invoke(); // deterministic interruption/failure injection
        Replace(pointer, envelope);
        return new(downloads, bytesReceived, reused, next.Sequence);
    }

    internal UiSelection Select(FixtureServiceObservation? observation, long now)
    {
        try
        {
            using var held = Lock();
            var current = Previous();
            if (current is null || current.Sequence < minimumSequence || !current.Compatible(observation, now))
                return new("remote", null, null);
            var snapshot = new Dictionary<string, byte[]>(StringComparer.Ordinal);
            foreach (var asset in current.Assets)
            {
                var bytes = Cached(asset);
                if (bytes is null) return new("remote", null, null);
                snapshot.Add(asset.Route, bytes);
            }
            return new("local", current.Sequence, snapshot);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException or CryptographicException or JsonException or FormatException or InvalidOperationException or KeyNotFoundException)
        { return new("remote", null, null); }
    }
}
