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

    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        var setting = typeof(Program).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
            .FirstOrDefault(attribute => attribute.Key == "DiceServerUrl")?.Value;
        if (!Uri.TryCreate(setting, UriKind.Absolute, out var origin) || origin.Scheme != "https" ||
            origin.UserInfo.Length != 0 || origin.AbsolutePath != "/" ||
            origin.Query.Length != 0 || origin.Fragment.Length != 0)
        {
            MessageBox.Show("The DICE app does not have a valid HTTPS service address.", "DICE", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        Application.Run(new DiceWindow(origin));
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
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill };
    private readonly Label feedback = new() { Dock = DockStyle.Bottom, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Visible = false };
    private readonly ToolStripMenuItem reload = new("Reload") { ShortcutKeys = Keys.Control | Keys.R, Enabled = false };
    private NotifyIcon? tray;
    private CoreWebView2Environment? environment;
    private bool hotkeyRegistered;
    private bool taskHotkeyRegistered;

    internal DiceWindow(Uri origin, bool main = true, bool search = false)
    {
        this.origin = origin;
        this.main = main;
        Text = main ? "DICE" : search ? "DICE Search" : "DICE Chat";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
        ClientSize = main ? new Size(1180, 760) : search ? new Size(920, 600) : new Size(1000, 680);
        MinimumSize = new Size(420, 480);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(browser);
        Controls.Add(feedback);

        var connection = new ToolStripMenuItem("DICE");
        reload.Click += (_, _) => browser.CoreWebView2?.Reload();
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
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DOUL", "DICE", "WebView");
            environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            await InitializeWebViewAsync(environment);
            browser.CoreWebView2.Navigate(origin.AbsoluteUri);
        }
        catch (Exception)
        {
            ShowFeedback("DICE could not start WebView2. Install or repair the Microsoft Edge WebView2 Runtime and relaunch.");
        }
    }

    private async Task InitializeWebViewAsync(CoreWebView2Environment profile)
    {
        environment = profile;
        await browser.EnsureCoreWebView2Async(profile);
        var web = browser.CoreWebView2;
        web.Settings.AreDevToolsEnabled = false;
        web.NavigationStarting += (_, args) =>
        {
            if (Allowed(args.Uri)) return;
            args.Cancel = true;
            if (args.IsUserInitiated && !args.IsRedirected) OpenExternal(args.Uri);
        };
        web.FrameNavigationStarting += (_, args) => args.Cancel = !Allowed(args.Uri);
        web.NavigationCompleted += (_, args) =>
        {
            if (args.IsSuccess)
            {
                feedback.Visible = false;
            }
            else if (args.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
            {
                ShowFeedback("DICE could not load. Check Tailscale and your network, then use DICE → Reload.");
            }
        };
        web.NewWindowRequested += OpenPopup;
        web.WindowCloseRequested += (_, _) => { if (!main) Close(); };
        var allowedOrigin = JsonSerializer.Serialize(origin.GetLeftPart(UriPartial.Authority));
        await web.AddScriptToExecuteOnDocumentCreatedAsync(
            $"if (window.top === window && location.origin === {allowedOrigin}) window.__diceNativeShell = true;");
        reload.Enabled = true;
    }

    private async void OpenPopup(object? sender, CoreWebView2NewWindowRequestedEventArgs request)
    {
        request.Handled = true;
        if (!SameOrigin(request.Uri))
        {
            if (request.IsUserInitiated) OpenExternal(request.Uri);
            return;
        }
        if (environment is null) return;
        var search = new Uri(request.Uri).Query.Split('?', '&').Contains("search-window=1");
        using var pending = request.GetDeferral();
        DiceWindow? child = null;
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
        finally { pending.Complete(); }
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
        ShowMain();
        if (browser.CoreWebView2 is null) return;
        try { await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('rail-search')?.click();"); }
        catch (InvalidOperationException) { ShowFeedback("Search is unavailable while the server is reconnecting."); }
    }

    private async Task QuickAddTaskAsync()
    {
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
