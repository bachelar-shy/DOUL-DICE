using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Doul.Dice.Hybrid;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new FixtureWindow());
    }
}

// Isolated render-only experiment. No server setting, production profile, credential access,
// native update integration, device permissions, external navigation or live API forwarding.
internal sealed class FixtureWindow : Form
{
    private readonly WebView2 web = new() { Dock = DockStyle.Fill };
    private readonly Label note = new() { Dock = DockStyle.Top, Height = 30, Text = "DICE HYBRID FIXTURE — local UI only. No account or live server.", TextAlign = ContentAlignment.MiddleLeft };
    private readonly Stopwatch stopwatch = Stopwatch.StartNew();

    internal FixtureWindow()
    {
        Text = "DICE — HYBRID RESEARCH FIXTURE";
        ClientSize = new Size(1180, 760);
        Controls.Add(web);
        Controls.Add(note);
        Shown += async (_, _) => await StartAsync();
    }

    private async Task StartAsync()
    {
        try
        {
            using var stream = typeof(FixtureWindow).Assembly.GetManifestResourceStream("Dice.HybridFixture.bundle.json")
                ?? throw new InvalidDataException("No embedded bundle.");
            var bundle = LocalAssetBundle.Load(stream);
            var profile = Path.Combine(Path.GetTempPath(), "DICE-Hybrid-Fixture-" + Guid.NewGuid().ToString("N"));
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            await web.EnsureCoreWebView2Async(environment);
            var browser = web.CoreWebView2;
            browser.Settings.AreDevToolsEnabled = false;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.IsWebMessageEnabled = false;
            browser.Settings.AreDefaultScriptDialogsEnabled = false;
            browser.Settings.AreBrowserAcceleratorKeysEnabled = false;
            browser.NavigationStarting += (_, e) => e.Cancel = e.Uri != LocalAssetBundle.Origin + "/";
            browser.FrameNavigationStarting += (_, e) => e.Cancel = true;
            browser.NewWindowRequested += (_, e) => e.Handled = true;
            browser.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            browser.DownloadStarting += (_, e) => e.Cancel = true;
            browser.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            browser.WebResourceRequested += (_, e) =>
            {
                var response = bundle.Resolve(e.Request.Method, e.Request.Uri);
                var headers = "Content-Type: " + response.Mime + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: " + LocalAssetBundle.Csp + "\r\nReferrer-Policy: no-referrer\r\n";
                e.Response = environment.CreateWebResourceResponse(new MemoryStream(response.Bytes, writable: false),
                    response.Status, response.Status == 200 ? "OK" : response.Status == 403 ? "Forbidden" : "Not Found", headers);
            };
            browser.NavigationCompleted += (_, e) =>
            {
                note.Text = e.IsSuccess
                    ? $"HYBRID FIXTURE — {bundle.Count} local assets | navigation completed {stopwatch.ElapsedMilliseconds} ms | no live login"
                    : "HYBRID FIXTURE — navigation failed.";
            };
            browser.Navigate(LocalAssetBundle.Origin + "/");
        }
        catch (Exception error)
        {
            note.Text = "HYBRID FIXTURE — startup rejected: " + error.GetType().Name;
        }
    }
}
