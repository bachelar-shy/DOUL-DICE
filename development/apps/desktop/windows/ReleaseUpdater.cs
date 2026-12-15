using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace Doul.Dice;

internal sealed class ReleaseUpdater : IDisposable
{
    private const int ChunkSize = 256 * 1024;
    private readonly string key;
    private readonly byte[] publisher;
    private readonly long floor;
    private readonly Version installed = Version.Parse(Program.Version);
    private readonly string root = Path.Combine(Program.DataDirectory, "Updates");
    private readonly ReleaseSignature verifier = new();
    private ReleaseStamp? seen;
    private ReleaseCatalog? staged;
    private FileStream? package;
    private bool initialized;
    private bool checkedDisk;
    private bool disposed;
    private string CatalogPath => Path.Combine(root, "catalog.json");
    private string PackagePath => Path.Combine(root, "package.exe");
    private static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    internal ReleaseUpdater(string key, byte[] publisher, long floor)
    {
        this.key = key;
        this.publisher = publisher;
        this.floor = floor;
    }

    internal bool Ready => package is not null && staged is not null && IsUpgrade(staged);

    internal async Task<bool> CheckAsync(CoreWebView2 web, string document, CoreWebView2Environment environment,
        IntPtr handle, CancellationToken cancel)
    {
        if (!initialized)
        {
            try { await verifier.InitializeAsync(environment, handle); }
            catch { verifier.Dispose(); throw; }
            initialized = true;
        }
        Directory.CreateDirectory(root);
        RequireLocalEntry(root);
        RequireLocalEntry(CatalogPath);
        RequireLocalEntry(PackagePath);
        if (!checkedDisk)
        {
            if (File.Exists(CatalogPath))
            {
                var bytes = ReadCachedCatalog();
                var cached = await VerifyAsync(bytes, cancel);
                seen = cached.Stamp;
                if (IsUpgrade(cached) && File.Exists(PackagePath))
                {
                    try { await HoldPackageAsync(cached, cancel); }
                    catch (InvalidDataException) { File.Delete(PackagePath); }
                }
            }
            checkedDisk = true;
        }

        using var manifest = new MemoryStream();
        var status = await DownloadAsync(web, document, "manifest", manifest, ReleaseCatalog.MaxCatalogBytes, null, cancel);
        if (status == 401) return false;
        if (status == 404) return true;
        if (status != 200) throw new InvalidDataException("Release catalog unavailable.");
        var json = manifest.ToArray();
        var catalog = await VerifyAsync(json, cancel);
        if (!catalog.IsCurrent(Now, floor, seen)) throw new InvalidDataException("Release is expired or replayed.");
        if (catalog.Stamp != seen)
        {
            WriteCatalog(json);
            seen = catalog.Stamp;
            ClearPackage();
        }
        if (!IsUpgrade(catalog) || Ready) return true;

        var partial = PackagePath + ".part";
        RequireLocalEntry(partial);
        try
        {
            await using (var output = new FileStream(partial, FileMode.Create, FileAccess.Write, FileShare.None,
                ChunkSize, FileOptions.Asynchronous))
            {
                status = await DownloadAsync(web, document, "package", output, catalog.Artifact.Size, catalog.Artifact.Size, cancel);
                if (status != 200) throw new InvalidDataException("Release package unavailable.");
            }
            cancel.ThrowIfCancellationRequested();
            File.Move(partial, PackagePath, overwrite: true);
            try { await HoldPackageAsync(catalog, cancel); }
            catch (InvalidDataException) { File.Delete(PackagePath); throw; }
        }
        finally { File.Delete(partial); }
        return true;
    }

    private bool IsUpgrade(ReleaseCatalog catalog) => catalog.IsCurrent(Now, floor, seen) && catalog.IsUpgrade(installed);

    private async Task<ReleaseCatalog> VerifyAsync(byte[] json, CancellationToken cancel)
    {
        var release = ReleaseCatalog.Parse(json);
        if (!await verifier.VerifyAsync(release, key, cancel)) throw new InvalidDataException("Invalid catalog signature.");
        return release;
    }

    private async Task HoldPackageAsync(ReleaseCatalog catalog, CancellationToken cancel)
    {
        // Keep this handle through Process.Start. Sharing denies replacement or writes after verification.
        var file = new FileStream(PackagePath, FileMode.Open, FileAccess.Read, FileShare.Read);
        try
        {
            var valid = await Task.Run(() => catalog.MatchesPackage(file) &&
                WindowsPublisher.IsTrusted(file, publisher, catalog.Version), cancel);
            cancel.ThrowIfCancellationRequested();
            if (!valid || !IsUpgrade(catalog) || disposed) throw new InvalidDataException("Untrusted release installer.");
            package = file;
            staged = catalog;
        }
        finally { if (package != file) file.Dispose(); }
    }

    internal void Apply()
    {
        if (Ready)
        {
            using var installer = Process.Start(new ProcessStartInfo(package!.Name, "/S /DICEUPDATE")
            {
                WorkingDirectory = Environment.SystemDirectory,
                UseShellExecute = false,
                CreateNoWindow = true
            });
        }
    }

    private byte[] ReadCachedCatalog()
    {
        using var file = File.OpenRead(CatalogPath);
        if (file.Length > ReleaseCatalog.MaxCatalogBytes) throw new InvalidDataException("Cached catalog is too large.");
        var bytes = new byte[(int)file.Length];
        file.ReadExactly(bytes);
        return bytes;
    }

    private void WriteCatalog(byte[] json)
    {
        var temporary = CatalogPath + ".tmp";
        RequireLocalEntry(temporary);
        using (var output = new FileStream(temporary, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            output.Write(json);
            output.Flush(flushToDisk: true);
        }
        File.Move(temporary, CatalogPath, overwrite: true);
    }

    private void ClearPackage()
    {
        package?.Dispose();
        package = null;
        staged = null;
        File.Delete(PackagePath);
    }

    private static void RequireLocalEntry(string path)
    {
        try
        {
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new InvalidDataException("Reparse points are not valid update cache locations.");
        }
        catch (FileNotFoundException) { }
    }

    private async Task<int> DownloadAsync(CoreWebView2 web, string document, string action, Stream output,
        long maximum, long? exact, CancellationToken cancel)
    {
        var version = installed.ToString(3);
        try
        {
            var response = await BrowserRelease.ReadAsync(web, document, action, version, exact ?? 0, cancel);
            var status = response.GetProperty("status").GetInt32();
            if (status != 200) return status;
            long count = 0;
            while (true)
            {
                response = await BrowserRelease.ReadAsync(web, document, "read", version,
                    Math.Min(ChunkSize, maximum - count + 1), cancel);
                if (response.GetProperty("status").GetInt32() != 200) throw new InvalidDataException("Incomplete release transfer.");
                if (response.TryGetProperty("done", out var done) && done.ValueKind == JsonValueKind.True) break;
                var bytes = Convert.FromBase64String(response.GetProperty("bytes").GetString() ?? "");
                count += bytes.Length;
                if (bytes.Length == 0 || count > maximum) throw new InvalidDataException("Release transfer exceeds the signed size.");
                await output.WriteAsync(bytes, cancel);
            }
            if (exact is not null && count != exact) throw new InvalidDataException("Release transfer is truncated.");
            return status;
        }
        catch
        {
            try { await web.ExecuteScriptAsync("void window.__diceReleaseRequest?.({action:'cancel'})"); }
            catch (Exception) { /* navigation may already have disposed the document */ }
            throw;
        }
    }

    public void Dispose()
    {
        disposed = true;
        package?.Dispose();
        verifier.Dispose();
    }
}
