using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Test-only Windows runtime probe. Never opens the installed DICE profile,
// native updater, global shortcuts, real accounts, or non-loopback origins.
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length != 4 || !Uri.TryCreate(args[0], UriKind.Absolute, out var origin) ||
            origin.Scheme != "http" || origin.Host != "127.0.0.1" || origin.AbsolutePath != "/" ||
            origin.UserInfo.Length != 0 || origin.Query.Length != 0 || origin.Fragment.Length != 0 ||
            !int.TryParse(args[3], out int count) || count < 1 || count > 40) return 2;
        var profile = Path.GetFullPath(args[1]);
        var output = Path.GetFullPath(args[2]);
        if (!profile.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase) ||
            !output.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase) ||
            File.Exists(output)) return 2;
        ApplicationConfiguration.Initialize();
        using var form = new Probe(origin, profile, output, count);
        Application.Run(form);
        return form.ExitCode;
    }
}
internal sealed class Probe : Form
{
    private readonly Uri origin;
    private readonly string profile, output;
    private readonly int count;
    private readonly WebView2 view = new() { Dock = DockStyle.Fill };
    private readonly Stopwatch startup = Stopwatch.StartNew();
    private CoreWebView2Environment? environment;
    private readonly List<object> samples = [];
    private readonly List<string> errors = [];
    private TaskCompletionSource<bool>? navigation;
    internal int ExitCode { get; private set; } = 1;
    protected override bool ShowWithoutActivation => true;
    internal Probe(Uri origin, string profile, string output, int count)
    {
        this.origin = origin; this.profile = profile; this.output = output; this.count = count;
        Text = "DICE isolated WebView2 cache research";
        ClientSize = new Size(1180, 760);
        ShowInTaskbar = false;
        Controls.Add(view);
        Shown += async (_, _) => await RunAsync();
    }
    private bool SameOrigin(string address) => Uri.TryCreate(address, UriKind.Absolute, out var u) &&
        u.Scheme == origin.Scheme && u.Host == origin.Host && u.Port == origin.Port && u.UserInfo.Length == 0;
    private async Task Navigate(string address)
    {
        navigation = new(TaskCreationOptions.RunContinuationsAsynchronously);
        view.CoreWebView2.Navigate(address);
        if (!await navigation.Task.WaitAsync(TimeSpan.FromSeconds(20)))
            throw new InvalidOperationException("Navigation failed");
        navigation = null;
    }
    private async Task<JsonElement> Script(string code)
    {
        var raw = await view.CoreWebView2.ExecuteScriptAsync(code).WaitAsync(TimeSpan.FromSeconds(10));
        using var doc = JsonDocument.Parse(raw);
        return doc.RootElement.Clone();
    }
    private async Task Until(string code)
    {
        var timer = Stopwatch.StartNew();
        while (timer.Elapsed < TimeSpan.FromSeconds(20))
        {
            if ((await Script(code)).ValueKind == JsonValueKind.True) return;
            await Task.Delay(20);
        }
        throw new TimeoutException("Application readiness timed out: " + code);
    }
    private object Resources()
    {
        long bytes = 0, cpuTicks = 0;
        var pids = environment!.GetProcessInfos().Select(p => p.ProcessId).Append(Environment.ProcessId).Distinct().ToArray();
        int measured = 0;
        foreach (var pid in pids)
        {
            try
            {
                using var p = Process.GetProcessById(pid);
                bytes += p.PrivateMemorySize64; cpuTicks += p.TotalProcessorTime.Ticks; measured++;
            }
            catch (ArgumentException) { }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
        }
        return new { processes = measured, privateBytes = bytes, cpuMs = cpuTicks / 10000.0 };
    }
    private async Task RunAsync()
    {
        string? failure = null;
        double initializeMs = 0;
        try
        {
            environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            await view.EnsureCoreWebView2Async(environment);
            initializeMs = startup.Elapsed.TotalMilliseconds;
            var browser = view.CoreWebView2;
            browser.Settings.AreDevToolsEnabled = false;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.IsWebMessageEnabled = false;
            browser.Settings.AreDefaultScriptDialogsEnabled = false;
            browser.Settings.AreBrowserAcceleratorKeysEnabled = false;
            browser.NavigationStarting += (_, e) => e.Cancel = e.Uri != "about:blank" && !SameOrigin(e.Uri);
            browser.FrameNavigationStarting += (_, e) => e.Cancel = !SameOrigin(e.Uri);
            browser.NewWindowRequested += (_, e) => e.Handled = true;
            browser.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            browser.DownloadStarting += (_, e) => e.Cancel = true;
            browser.NavigationCompleted += (_, e) => navigation?.TrySetResult(e.IsSuccess);
            browser.ProcessFailed += (_, e) => errors.Add(e.ProcessFailedKind.ToString());
            // Normal HTTP caching. No request interception or DevTools cache override.
            for (int i = 0; i < count; i++)
            {
                if (i > 0) await Navigate("about:blank");
                var timer = Stopwatch.StartNew();
                await Navigate(origin.AbsoluteUri);
                await Until("document.readyState==='complete' && !!document.querySelector('#fixture-login [data-user=minh]') && !document.getElementById('fixture-login').classList.contains('hidden')");
                var ready = timer.Elapsed.TotalMilliseconds;
                var resources = await Script("(()=>{const r=performance.getEntriesByType('resource').filter(x=>new URL(x.name).pathname.startsWith('/ui/'));return {entries:r.length,transfer:r.reduce((n,x)=>n+x.transferSize,0),zeroTransfer:r.filter(x=>x.transferSize===0).length,encoded:r.reduce((n,x)=>n+x.encodedBodySize,0)}})()");
                if (resources.GetProperty("entries").GetInt32() < 40) throw new InvalidDataException("Incomplete static assets");
                await Script("document.querySelector('#fixture-login [data-user=minh]').click(); true");
                await Until("typeof entryPending!=='undefined' && !entryPending && !!person && !document.querySelector('#app').classList.contains('hidden') && !!document.querySelector('#rooms [data-room=general]')");
                var authenticated = timer.Elapsed.TotalMilliseconds;
                await Script("document.querySelector('#rooms [data-room=general]').click(); true");
                await Until("document.body.innerText.includes('Synthetic Windows cache probe 19')");
                var usable = timer.Elapsed.TotalMilliseconds;
                if (errors.Count > 0) throw new InvalidOperationException("WebView2 process failure");
                samples.Add(new { index = i, readyMs = ready, authMs = authenticated - ready,
                    usableMs = usable, startupToUsableMs = startup.Elapsed.TotalMilliseconds, resources, processTree = Resources() });
            }
            ExitCode = 0;
        }
        catch (Exception e) { failure = e.GetType().Name + ": " + e.Message; }
        finally
        {
            var report = new { passed = ExitCode == 0, runtime = environment?.BrowserVersionString,
                initializeMs, samples, errors, failure };
            using var stream = new FileStream(output, FileMode.CreateNew, FileAccess.Write);
            await JsonSerializer.SerializeAsync(stream, report);
            Close();
        }
    }
}
