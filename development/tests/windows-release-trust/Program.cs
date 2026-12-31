using System.Text.Json;
using System.Diagnostics;
using Doul.Dice;
// Invoke the production verification routine on read-only fixture packages.
// Never sign, install, modify trust settings, or launch the tested files.
if (!OperatingSystem.IsWindows() || args.Length != 3 ||
    !Path.IsPathFullyQualified(args[0]) || !Version.TryParse(args[2], out var version))
    return 2;
try
{
    var pin = Convert.FromHexString(args[1]);
    if (pin.Length != 32 || version.Build < 0 || version.Revision != -1)
        return 2;
    using var file = File.Open(args[0], FileMode.Open, FileAccess.Read, FileShare.Read);
    var trusted = WindowsPublisher.IsTrusted(file, pin, version);
    var metadata = FileVersionInfo.GetVersionInfo(file.Name);
    Console.WriteLine(JsonSerializer.Serialize(new {
        accepted = trusted, version = version.ToString(),
        fileVersion = metadata.FileVersion
    }));
    return 0;
}
catch (Exception error)
{
    Console.WriteLine(JsonSerializer.Serialize(new { error = error.GetType().Name }));
    return 1;
}
