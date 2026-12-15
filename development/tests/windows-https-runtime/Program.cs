using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Read-only Windows WebView2 check of an explicitly selected HTTPS login
// origin. A new temporary UDF, no account, no cookie extraction, no bypass.
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length != 3 || !Uri.TryCreate(args[0], UriKind.Absolute, out var origin) ||
            origin.Scheme != "https" || origin.HostNameType != UriHostNameType.Dns ||
            origin.UserInfo.Length != 0 || origin.AbsolutePath != "/" ||
            origin.Query.Length != 0 || origin.Fragment.Length != 0) return 2;
        var folder = Path.GetFullPath(args[1]);
        var report = Path.GetFullPath(args[2]);
        if (!folder.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase) ||
            !report.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase) ||
            Directory.Exists(folder) || File.Exists(report)) return 2;
        ApplicationConfiguration.Initialize();
        using var form = new Probe(origin, folder, report);
        Application.Run(form);
        return form.ExitCode;
    }
}
internal sealed class Probe : Form
{
    private readonly Uri origin;
    private readonly string folder, report;
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill };
    internal int ExitCode { get; private set; } = 1;
    private readonly List<string> certErrors = [], processErrors = [];
    internal Probe(Uri origin, string folder, string report)
    {
        this.origin = origin; this.folder = folder; this.report = report;
        Text = "DICE read-only HTTPS WebView2 verification";
        ClientSize = new Size(1000, 680);
        ShowInTaskbar = false;
        Controls.Add(browser);
        Shown += async (_, _) => await Verify();
    }
    protected override bool ShowWithoutActivation => true;
    private bool SameOrigin(string value) => Uri.TryCreate(value, UriKind.Absolute, out var u)
        && u.Scheme == origin.Scheme && u.Host == origin.Host && u.Port == origin.Port && u.UserInfo.Length == 0;
    private async Task<JsonElement> Script(string value)
    {
        var raw = await browser.CoreWebView2.ExecuteScriptAsync(value).WaitAsync(TimeSpan.FromSeconds(10));
        using var json = JsonDocument.Parse(raw);
        return json.RootElement.Clone();
    }
    private async Task Verify()
    {
        string? runtime = null, failure = null, navStatus = null;
        JsonElement? page = null, info = null;
        double readyMs = 0;
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(userDataFolder: folder);
            runtime = env.BrowserVersionString;
            await browser.EnsureCoreWebView2Async(env);
            var core = browser.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreDefaultScriptDialogsEnabled = false;
            core.NavigationStarting += (_, e) => e.Cancel = !SameOrigin(e.Uri);
            core.FrameNavigationStarting += (_, e) => e.Cancel = !SameOrigin(e.Uri);
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            core.DownloadStarting += (_, e) => e.Cancel = true;
            core.ServerCertificateErrorDetected += (_, e) => {
                certErrors.Add(e.ErrorStatus.ToString());
                e.Action = CoreWebView2ServerCertificateErrorAction.Cancel;
            };
            core.ProcessFailed += (_, e) => processErrors.Add(e.ProcessFailedKind.ToString());
            var completion = new TaskCompletionSource<CoreWebView2NavigationCompletedEventArgs>(TaskCreationOptions.RunContinuationsAsynchronously);
            core.NavigationCompleted += (_, e) => completion.TrySetResult(e);
            var watch = Stopwatch.StartNew();
            core.Navigate(origin.AbsoluteUri);
            var nav = await completion.Task.WaitAsync(TimeSpan.FromSeconds(25));
            navStatus = nav.WebErrorStatus.ToString();
            if (!nav.IsSuccess) throw new InvalidOperationException("HTTPS navigation: " + navStatus);
            var timer = Stopwatch.StartNew();
            while (timer.Elapsed < TimeSpan.FromSeconds(15))
            {
                page = await Script("(()=>{const e=document.getElementById('pilot-login');return {secure:isSecureContext,origin:location.origin,ready:document.readyState,loginVisible:!!e&&e.getClientRects().length>0&&!e.classList.contains('hidden'),staticResources:performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/ui/')).length}})()");
                if (page.Value.GetProperty("loginVisible").GetBoolean()) break;
                await Task.Delay(100);
            }
            readyMs = watch.Elapsed.TotalMilliseconds;
            if (page is null || !page.Value.GetProperty("loginVisible").GetBoolean() ||
                !page.Value.GetProperty("secure").GetBoolean() ||
                !SameOrigin(page.Value.GetProperty("origin").GetString()!))
                throw new InvalidOperationException("Expected secure anonymous login page not ready");
            // Navigate the same fresh, anonymous view to the public metadata.
            // No credentials, no authenticated API, no local storage read.
            completion = new(TaskCreationOptions.RunContinuationsAsynchronously);
            core.Navigate(new Uri(origin, "/api/info").AbsoluteUri);
            var metadataNav = await completion.Task.WaitAsync(TimeSpan.FromSeconds(15));
            if (!metadataNav.IsSuccess) throw new InvalidOperationException("Metadata navigation failed");
            info = await Script("(()=>{const d=JSON.parse(document.body.innerText);return {mode:d.mode,version:d.version,backend:d.backend,ui_generation:d.ui_generation??null}})()");
            if (info.Value.GetProperty("mode").GetString() != "pilot" ||
                info.Value.GetProperty("backend").GetString() != "postgres-password-pilot" ||
                certErrors.Count != 0 || processErrors.Count != 0)
                throw new InvalidOperationException("Unexpected HTTPS endpoint or runtime errors");
            ExitCode = 0;
        }
        catch (Exception e) { failure = e.GetType().Name + ": " + e.Message; }
        finally
        {
            using var stream = new FileStream(report, FileMode.CreateNew, FileAccess.Write);
            await JsonSerializer.SerializeAsync(stream, new {
                passed = ExitCode == 0, runtime, navStatus, readyMs, page, info,
                certErrors, processErrors, failure
            });
            Close();
        }
    }
}
