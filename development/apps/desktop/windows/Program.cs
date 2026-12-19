using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace Doul.Dice;

internal static class Program
{
    internal static readonly string Version = typeof(Program).Assembly.GetName().Version?.ToString(3) ?? "Unknown";
    internal static string DataDirectory => LocalPath("DOUL", "DICE");
    private static string InstallDirectory => LocalPath("Programs", "DOUL", "DICE");
    private static string LocalPath(params string[] parts) =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Path.Combine(parts));

    private static string? Setting(string key) => typeof(Program).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
        .FirstOrDefault(attribute => attribute.Key == key)?.Value;

    [STAThread]
    private static int Main(string[] args)
    {
        if (args is ["--verify-install", var version, var current]) return VerifyInstall(version, current);
        ApplicationConfiguration.Initialize();
        if (!Uri.TryCreate(Setting("DiceServerUrl"), UriKind.Absolute, out var origin) || origin.Scheme != "https" ||
            origin.HostNameType != UriHostNameType.Dns ||
            origin.UserInfo.Length != 0 || origin.AbsolutePath != "/" ||
            origin.Query.Length != 0 || origin.Fragment.Length != 0)
        {
            MessageBox.Show("The DICE app does not have a valid HTTPS service address.", "DICE", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
        FileStream installLock;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(InstallDirectory)!);
            installLock = new FileStream(InstallDirectory + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            MessageBox.Show("DICE is already open, or setup is in progress.", "DICE", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 1;
        }
        using (installLock)
        using (var updater = CreateUpdater())
        using (var window = new DiceWindow(origin, updater: updater))
        {
            Application.Run(window);
            if (window.CleanExit)
            {
                try { updater?.Apply(); }
                catch (System.ComponentModel.Win32Exception)
                {
                    MessageBox.Show("The DICE update could not start. DICE is still installed.", "DICE");
                }
            }
        }
        return 0;
    }

    private static ReleaseUpdater? CreateUpdater()
    {
        if (!string.Equals(Path.GetDirectoryName(Application.ExecutablePath), InstallDirectory, StringComparison.OrdinalIgnoreCase))
            return null;
        var key = Setting("DiceCatalogKey");
        var publisher = Setting("DicePublisherSha256");
        if (string.IsNullOrEmpty(key) || publisher?.Length != 64 ||
            !long.TryParse(Setting("DiceMinReleaseSequence"), out var floor) ||
            floor is < 1 or > ReleaseCatalog.MaxSafeInteger) return null;
        try { return new ReleaseUpdater(key, Convert.FromHexString(publisher), floor); }
        catch (FormatException) { return null; }
    }

    private static int VerifyInstall(string version, string current)
    {
        if (!Environment.Is64BitProcess || Version != version || !System.Version.TryParse(version, out var candidate)) return 1;
        if (!File.Exists(Path.Combine(AppContext.BaseDirectory, "WebView2Loader.dll"))) return 1;
        if (File.Exists(current))
        {
            var existing = FileVersionInfo.GetVersionInfo(current);
            var active = new Version(existing.FileMajorPart, existing.FileMinorPart, existing.FileBuildPart);
            if (active > candidate) return 1;
        }
        foreach (var process in Process.GetProcessesByName("Dice"))
        {
            using (process)
            {
                try
                {
                    if (string.Equals(process.MainModule?.FileName, current, StringComparison.OrdinalIgnoreCase)) return 1;
                }
                catch (InvalidOperationException) { /* exited during inspection */ }
                catch (System.ComponentModel.Win32Exception)
                {
                    if (!process.HasExited && process.SessionId == Process.GetCurrentProcess().SessionId) return 1;
                }
            }
        }
        return 0;
    }
}

internal sealed class DiceWindow : Form
{
    private const int SearchHotkeyId = 1;
    private const int TaskHotkeyId = 2;
    private const uint ControlNoRepeat = 0x4002;
    private const int GlobalHotkeyMessage = 0x0312;
    private const uint ControlAltNoRepeat = 0x4003;
    private const string StartupKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string StartupValue = "DOUL-DICE";
    private static readonly HttpClient VersionClient = new(new HttpClientHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(8)
    };

    private readonly Uri origin;
    private readonly bool main;
    private readonly ReleaseUpdater? updater;
    private readonly CancellationTokenSource lifetime = new();
    private readonly System.Windows.Forms.Timer updateTimer = new() { Interval = 60000 };
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill };
    private readonly Label feedback = new() { Dock = DockStyle.Bottom, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Visible = false };
    private readonly ToolStripMenuItem reload = new("Reload") { ShortcutKeys = Keys.Control | Keys.R, Enabled = false };
    private NotifyIcon? tray;
    private CoreWebView2Environment? environment;
    private bool hotkeyRegistered;
    private bool taskHotkeyRegistered;
    private bool checkingRelease;
    private bool checkingWebRefresh;
    private bool closing;
    private bool closeApproved;
    private bool pageLoaded;
    private int popupsOpening;
    private ulong? navigationInProgress;
    private ulong loadedNavigation;
    private DateTimeOffset nextReleaseCheck;
    internal bool CleanExit { get; private set; }

    internal DiceWindow(Uri origin, bool main = true, bool search = false, ReleaseUpdater? updater = null)
    {
        this.origin = origin;
        this.main = main;
        this.updater = updater;
        Text = main ? "DICE" : search ? "DICE Search" : "DICE Chat";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
        ClientSize = main ? new Size(1180, 760) : search ? new Size(920, 600) : new Size(1000, 680);
        MinimumSize = new Size(420, 480);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(browser);
        Controls.Add(feedback);

        var connection = new ToolStripMenuItem("DICE");
        reload.Click += async (_, _) => await ReloadAsync();
        connection.DropDownItems.Add(reload);
        var check = new ToolStripMenuItem("Check server version");
        check.Click += async (_, _) => await CheckVersionAsync();
        connection.DropDownItems.Add(check);
        var menu = new MenuStrip();
        menu.Items.Add(connection);
        MainMenuStrip = menu;
        Controls.Add(menu);

        if (main)
        {
            updateTimer.Tick += async (_, _) =>
            {
                await CheckReleaseAsync();
                await CheckWebRefreshAsync();
            };
            updateTimer.Start();
            var startup = new ToolStripMenuItem("Open at sign-in");
            startup.Checked = StartupEnabled();
            startup.Click += (_, _) => SetStartup(startup);
            connection.DropDownItems.Add(startup);
            var choices = new ContextMenuStrip();
            choices.Items.Add("Show DICE", null, (_, _) => ShowMain());
            choices.Items.Add("Search (Ctrl+Alt+K)", null, async (_, _) => await SearchAsync());
            choices.Items.Add("Quick Add Task (Ctrl+Space)", null, async (_, _) => await QuickAddTaskAsync());
            choices.Items.Add("Exit", null, (_, _) => Close());
            tray = new NotifyIcon { Text = "DICE", Icon = Icon, ContextMenuStrip = choices, Visible = true };
            tray.DoubleClick += (_, _) => ShowMain();
            Shown += async (_, _) => await StartMainAsync();
        }
    }

    private async Task StartMainAsync()
    {
        try
        {
            var profile = Path.Combine(Program.DataDirectory, "WebView");
            environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            await InitializeWebViewAsync(environment);
            browser.CoreWebView2.Navigate(origin.AbsoluteUri);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowFeedback("Microsoft Edge WebView2 Runtime was not found. Install or repair it and relaunch DICE.");
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            ShowFeedback("DICE could not open its local browser data folder. Check disk space and folder access; do not delete your profile.");
        }
        catch (Exception)
        {
            ShowFeedback("DICE could not initialize WebView2. Check the runtime and local browser profile, then relaunch.");
        }
    }

    private async Task InitializeWebViewAsync(CoreWebView2Environment profile)
    {
        environment = profile;
        await browser.EnsureCoreWebView2Async(profile);
        var web = browser.CoreWebView2;
        web.Settings.AreDevToolsEnabled = false;
        web.Settings.AreHostObjectsAllowed = false;
        web.Settings.AreBrowserAcceleratorKeysEnabled = false;
        web.NavigationStarting += (_, args) =>
        {
            if (Allowed(args.Uri))
            {
                navigationInProgress = args.NavigationId;
                return;
            }
            args.Cancel = true;
            if (args.IsUserInitiated && !args.IsRedirected) OpenExternal(args.Uri);
        };
        web.FrameNavigationStarting += (_, args) => args.Cancel = !Allowed(args.Uri);
        web.NavigationCompleted += (_, args) =>
        {
            if (navigationInProgress == args.NavigationId) navigationInProgress = null;
            if (args.IsSuccess)
            {
                loadedNavigation = args.NavigationId;
                pageLoaded = SameOrigin(web.Source);
                feedback.Visible = false;
                if (main && !closing) _ = CheckReleaseAsync();
            }
            else if (args.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
            {
                pageLoaded = false;
                ShowFeedback("DICE could not load. Check Tailscale and your network, then use DICE → Reload.");
            }
        };
        web.NewWindowRequested += OpenPopup;
        web.WindowCloseRequested += (_, _) => { if (!main) Close(); };
        var allowedOrigin = JsonSerializer.Serialize(origin.GetLeftPart(UriPartial.Authority));
        var script = BrowserRelease.Script("ReleaseBrowser.js")
            .Replace("__DICE_ORIGIN__", allowedOrigin, StringComparison.Ordinal)
            .Replace("__DICE_MAIN__", main ? "true" : "false", StringComparison.Ordinal);
        await web.AddScriptToExecuteOnDocumentCreatedAsync(script);
        if (main)
        {
            var refresh = BrowserRelease.Script("WebRefresh.js")
                .Replace("__DICE_ORIGIN__", allowedOrigin, StringComparison.Ordinal)
                .Replace("__DICE_WORK_GUARD__", BrowserRelease.Script("WorkGuard.js"), StringComparison.Ordinal);
            await web.AddScriptToExecuteOnDocumentCreatedAsync(refresh);
        }
        reload.Enabled = true;
    }

    private async void OpenPopup(object? sender, CoreWebView2NewWindowRequestedEventArgs request)
    {
        request.Handled = true;
        if (closing) return;
        if (!SameOrigin(request.Uri))
        {
            if (request.IsUserInitiated) OpenExternal(request.Uri);
            return;
        }
        if (environment is null) return;
        var search = new Uri(request.Uri).Query.Split('?', '&').Contains("search-window=1");
        using var pending = request.GetDeferral();
        DiceWindow? child = null;
        popupsOpening++;
        try
        {
            child = new DiceWindow(origin, main: false, search);
            child.CreateControl();
            await child.InitializeWebViewAsync(environment);
            if (IsDisposed) { child.Dispose(); return; }
            request.NewWindow = child.browser.CoreWebView2;
            child.Show(this);
        }
        catch (Exception)
        {
            child?.Dispose();
            ShowFeedback("DICE could not open the separate window.");
        }
        finally { popupsOpening--; pending.Complete(); }
    }

    private async Task CheckReleaseAsync()
    {
        if (updater is null || checkingRelease || checkingWebRefresh || closing || IsDisposed || environment is null ||
            browser.CoreWebView2 is not { } web || !SameOrigin(web.Source) ||
            new Uri(web.Source).AbsolutePath != "/" || DateTimeOffset.UtcNow < nextReleaseCheck) return;
        checkingRelease = true;
        nextReleaseCheck = DateTimeOffset.UtcNow.AddMinutes(1);
        try
        {
            if (await updater.CheckAsync(web, web.Source, environment, Handle, lifetime.Token))
                nextReleaseCheck = DateTimeOffset.UtcNow.AddHours(1);
            if (!closing && updater.Ready) ShowFeedback("A DICE app update is ready. It will install after you exit DICE.");
        }
        catch (Exception) when (closing || IsDisposed) { }
        catch (Exception)
        {
            nextReleaseCheck = DateTimeOffset.UtcNow.AddMinutes(10);
        }
        finally { checkingRelease = false; }
    }

    private bool CanRefreshWeb(CoreWebView2 web) =>
        !IsDisposed && !closing && !checkingRelease && pageLoaded && navigationInProgress is null &&
        OwnedForms.Length == 0 && popupsOpening == 0 && web.Source == origin.AbsoluteUri;

    private async Task CheckWebRefreshAsync()
    {
        if (checkingWebRefresh || IsDisposed || browser.CoreWebView2 is not { } web || !CanRefreshWeb(web))
            return;
        checkingWebRefresh = true;
        var navigation = loadedNavigation;
        try
        {
            var result = await BrowserRelease.CallAsync(web, origin.AbsoluteUri,
                """
                void Promise.resolve(window.__diceWebRefresh?.check()).then(
                    value => chrome.webview.postMessage({ id, value: value === true }));
                """, new { }, lifetime.Token);
            if (result.ValueKind == JsonValueKind.True && loadedNavigation == navigation && CanRefreshWeb(web))
                await web.ExecuteScriptAsync("window.__diceWebRefresh?.reload()")
                    .WaitAsync(TimeSpan.FromSeconds(3), lifetime.Token);
        }
        catch (Exception) { /* a failed check leaves the page in place */ }
        finally { checkingWebRefresh = false; }
    }

    private async Task<bool> IsCleanAsync(CoreWebView2 web, bool exit)
    {
        if (main && (OwnedForms.Length > 0 || popupsOpening > 0)) return false;
        if (!SameOrigin(web.Source)) return web.Source == "about:blank";
        try
        {
            var guard = BrowserRelease.Script("WorkGuard.js");
            return await web.ExecuteScriptAsync($"{guard}({(exit ? "true" : "false")})")
                .WaitAsync(TimeSpan.FromSeconds(3)) == "true";
        }
        catch (Exception) { return false; }
    }

    private async Task ReloadAsync()
    {
        if (closing || browser.CoreWebView2 is not { } web) return;
        if ((!pageLoaded && OwnedForms.Length == 0 && popupsOpening == 0) || await IsCleanAsync(web, exit: false))
            web.Reload();
        else if (!IsDisposed) ShowFeedback("Finish your current work and close other DICE windows before reloading.");
    }

    protected override void OnFormClosing(FormClosingEventArgs args)
    {
        base.OnFormClosing(args);
        if (args.Cancel || !main || closeApproved || args.CloseReason != CloseReason.UserClosing ||
            browser.CoreWebView2 is not { } web) return;
        if (!pageLoaded && OwnedForms.Length == 0 && popupsOpening == 0 && !closing) return;
        args.Cancel = true;
        if (!closing) _ = ExitAsync(web);
    }

    private async Task ExitAsync(CoreWebView2 web)
    {
        closing = true;
        browser.Enabled = false;
        try
        {
            if (!await IsCleanAsync(web, exit: true))
            {
                ShowMain();
                ShowFeedback("Finish your current work and close other DICE windows before exiting.");
                return;
            }
            if (!await LeavePageAsync(web))
            {
                ShowMain();
                ShowFeedback("DICE is still open. Finish your current work and try exiting again.");
                return;
            }
            CleanExit = true;
            closeApproved = true;
            Close();
        }
        finally
        {
            if (!IsDisposed)
            {
                browser.Enabled = true;
                closing = false;
            }
        }
    }

    private static async Task<bool> LeavePageAsync(CoreWebView2 web)
    {
        if (web.Source == "about:blank") return true;
        var result = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        void Complete(object? sender, CoreWebView2NavigationCompletedEventArgs args)
        {
            if (web.Source == "about:blank" || !args.IsSuccess) result.TrySetResult(args.IsSuccess && web.Source == "about:blank");
        }
        void Dialog(object? sender, CoreWebView2ScriptDialogOpeningEventArgs args) => result.TrySetResult(false);
        web.NavigationCompleted += Complete;
        web.ScriptDialogOpening += Dialog;
        try
        {
            web.Settings.AreDefaultScriptDialogsEnabled = false;
            web.Navigate("about:blank");
            return await result.Task.WaitAsync(TimeSpan.FromSeconds(5));
        }
        catch (Exception) { return false; }
        finally
        {
            web.NavigationCompleted -= Complete;
            web.ScriptDialogOpening -= Dialog;
            web.Settings.AreDefaultScriptDialogsEnabled = true;
        }
    }

    private bool Allowed(string value) => value == "about:blank" || SameOrigin(value);

    private bool SameOrigin(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var target) && target.Scheme == origin.Scheme &&
        target.Port == origin.Port && target.IdnHost.Equals(origin.IdnHost, StringComparison.OrdinalIgnoreCase) &&
        target.UserInfo.Length == 0;

    private void OpenExternal(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var target) ||
            (target.Scheme != "https" && target.Scheme != "http") || target.UserInfo.Length != 0) return;
        try { Process.Start(new ProcessStartInfo(target.AbsoluteUri) { UseShellExecute = true }); }
        catch (Exception) { ShowFeedback("The external link could not be opened."); }
    }

    private async Task CheckVersionAsync()
    {
        var released = "Unavailable";
        try
        {
            using var reply = await VersionClient.GetAsync(new Uri(origin, "/api/info"));
            reply.EnsureSuccessStatusCode();
            using var body = JsonDocument.Parse(await reply.Content.ReadAsStringAsync());
            if (body.RootElement.GetProperty("backend").GetString() == "postgres-password-pilot" &&
                System.Version.TryParse(body.RootElement.GetProperty("version").GetString(), out var version) &&
                version.Build >= 0 && version.Revision < 0)
                released = version.ToString(3);
        }
        catch (Exception) { }
        MessageBox.Show(this, $"Installed app: {Program.Version}\r\nServer: {released}", "DICE versions", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    private void ShowMain()
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Show();
        Activate();
    }

    private async Task SearchAsync()
    {
        if (closing) return;
        ShowMain();
        if (browser.CoreWebView2 is null) return;
        try { await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('rail-search')?.click();"); }
        catch (InvalidOperationException) { ShowFeedback("Search is unavailable while the server is reconnecting."); }
    }

    private async Task QuickAddTaskAsync()
    {
        if (closing) return;
        ShowMain();
        if (browser.CoreWebView2 is null || browser.Source is null || !SameOrigin(browser.Source.AbsoluteUri)) return;
        try
        {
            var opened = await browser.CoreWebView2.ExecuteScriptAsync("window.diceQuickAddTask?.() === true");
            if (opened != "true") ShowFeedback("Quick Add requires a signed-in Tasks session.");
        }
        catch (InvalidOperationException) { ShowFeedback("Tasks is unavailable while the server is reconnecting."); }
    }

    private void ShowFeedback(string message) { feedback.Text = message; feedback.Visible = true; }

    private static bool StartupEnabled()
    {
        try
        {
            using var registry = Registry.CurrentUser.OpenSubKey(StartupKey);
            return string.Equals(registry?.GetValue(StartupValue) as string, $"\"{Application.ExecutablePath}\"", StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception) { return false; }
    }

    private void SetStartup(ToolStripMenuItem menu)
    {
        try
        {
            using var registry = Registry.CurrentUser.CreateSubKey(StartupKey);
            if (menu.Checked) registry.DeleteValue(StartupValue, false);
            else registry.SetValue(StartupValue, $"\"{Application.ExecutablePath}\"");
            menu.Checked = !menu.Checked;
        }
        catch (Exception) { ShowFeedback("Windows sign-in settings could not be changed."); }
    }

    protected override void OnHandleCreated(EventArgs args)
    {
        base.OnHandleCreated(args);
        if (main)
        {
            hotkeyRegistered = RegisterHotKey(Handle, SearchHotkeyId, ControlAltNoRepeat, (uint)Keys.K);
            taskHotkeyRegistered = RegisterHotKey(Handle, TaskHotkeyId, ControlNoRepeat, (uint)Keys.Space);
        }
    }

    protected override void OnHandleDestroyed(EventArgs args)
    {
        if (hotkeyRegistered) { UnregisterHotKey(Handle, SearchHotkeyId); hotkeyRegistered = false; }
        if (taskHotkeyRegistered) { UnregisterHotKey(Handle, TaskHotkeyId); taskHotkeyRegistered = false; }
        base.OnHandleDestroyed(args);
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == GlobalHotkeyMessage && message.WParam.ToInt64() == SearchHotkeyId)
        {
            BeginInvoke((Action)(() => _ = SearchAsync()));
            return;
        }
        if (message.Msg == GlobalHotkeyMessage && message.WParam.ToInt64() == TaskHotkeyId)
        {
            BeginInvoke((Action)(() => _ = QuickAddTaskAsync()));
            return;
        }
        base.WndProc(ref message);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing && !IsDisposed)
        {
            updateTimer.Dispose();
            lifetime.Cancel();
            lifetime.Dispose();
        }
        if (disposing && tray is not null)
        {
            tray.Visible = false;
            tray.ContextMenuStrip?.Dispose();
            tray.Dispose();
            tray = null;
        }
        base.Dispose(disposing);
    }

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnregisterHotKey(IntPtr window, int id);
}
