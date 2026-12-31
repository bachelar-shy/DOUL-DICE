using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace Doul.Dice;

internal static class BrowserRelease
{
    internal static string Script(string name)
    {
        using var stream = typeof(BrowserRelease).Assembly.GetManifestResourceStream("Doul.Dice." + name)
            ?? throw new InvalidOperationException("Missing desktop script.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    internal static async Task<JsonElement> CallAsync(CoreWebView2 web, string document, string function,
        object request, CancellationToken cancel)
    {
        var id = Guid.NewGuid().ToString("N");
        var result = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
        {
            if (!string.Equals(args.Source, document, StringComparison.Ordinal)) return;
            var json = args.WebMessageAsJson;
            if (json.Length > 360000) return; // 256 KiB binary plus base64 and envelope.
            try
            {
                using var data = JsonDocument.Parse(json, new JsonDocumentOptions { MaxDepth = 6 });
                var root = data.RootElement;
                if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("id", out var reply) &&
                    reply.ValueKind == JsonValueKind.String && reply.GetString() == id)
                    result.TrySetResult(root.GetProperty("value").Clone());
            }
            catch (JsonException) { }
            catch (KeyNotFoundException) { }
        }

        web.WebMessageReceived += Receive;
        try
        {
            var parameters = JsonSerializer.Serialize(new { id, request });
            var script = $$"""
                (() => {
                    if (location.href !== {{JsonSerializer.Serialize(document)}} || window !== window.top) return;
                    const { id, request } = {{parameters}};
                    {{function}}
                })()
                """;
            await web.ExecuteScriptAsync(script).WaitAsync(TimeSpan.FromSeconds(15), cancel);
            return await result.Task.WaitAsync(TimeSpan.FromSeconds(30), cancel);
        }
        finally { web.WebMessageReceived -= Receive; }
    }

    internal static Task<JsonElement> ReadAsync(CoreWebView2 web, string document, string action,
        string version, long length, CancellationToken cancel) =>
        CallAsync(web, document, "void window.__diceReleaseRequest?.({ id, ...request });",
            new { action, version, length }, cancel);
}

internal sealed class ReleaseSignature : IDisposable
{
    private const string Document = "https://dice-release-verifier.invalid/";
    private static readonly string VerifyScript = BrowserRelease.Script("ReleaseSignature.js");
    private CoreWebView2Controller? controller;

    internal async Task InitializeAsync(CoreWebView2Environment environment, IntPtr window)
    {
        var options = environment.CreateCoreWebView2ControllerOptions();
        options.IsInPrivateModeEnabled = true;
        options.ProfileName = "DICEReleaseVerifier";
        controller = await environment.CreateCoreWebView2ControllerAsync(window, options);
        controller.IsVisible = false;
        var browser = controller.CoreWebView2;
        browser.Settings.AreDevToolsEnabled = false;
        browser.Settings.AreHostObjectsAllowed = false;
        browser.NavigationStarting += (_, args) => args.Cancel = args.Uri != Document;
        browser.FrameNavigationStarting += (_, args) => args.Cancel = true;
        browser.NewWindowRequested += (_, args) => args.Handled = true;
        browser.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
            CoreWebView2WebResourceRequestSourceKinds.All);
        browser.WebResourceRequested += (_, args) =>
        {
            args.Response = args.Request.Uri == Document && args.ResourceContext == CoreWebView2WebResourceContext.Document
                ? environment.CreateWebResourceResponse(new MemoryStream("<!doctype html>"u8.ToArray()), 200, "OK",
                    "Content-Type: text/html\r\nContent-Security-Policy: default-src 'none'; base-uri 'none'\r\n")
                : environment.CreateWebResourceResponse(null, 403, "Forbidden", "");
        };
        var ready = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        void Complete(object? sender, CoreWebView2NavigationCompletedEventArgs args) => ready.TrySetResult(args.IsSuccess);
        browser.NavigationCompleted += Complete;
        try
        {
            browser.Navigate(Document);
            if (!await ready.Task.WaitAsync(TimeSpan.FromSeconds(15)))
                throw new InvalidOperationException("Release verifier could not start.");
        }
        finally { browser.NavigationCompleted -= Complete; }
    }

    internal async Task<bool> VerifyAsync(ReleaseCatalog catalog, string key, CancellationToken cancel)
    {
        var browser = controller?.CoreWebView2 ?? throw new InvalidOperationException("Release verifier unavailable.");
        var result = await BrowserRelease.CallAsync(browser, Document,
            $$"""
            void ({{VerifyScript}})(request).then(
                value => chrome.webview.postMessage({ id, value }),
                () => chrome.webview.postMessage({ id, value: false }));
            """, new { key, bytes = Convert.ToBase64String(catalog.SignedBytes),
                signature = Convert.ToBase64String(catalog.Signature) }, cancel);
        return result.ValueKind == JsonValueKind.True;
    }

    public void Dispose()
    {
        controller?.Close();
        controller = null;
    }
}
