using System.Text;
using System.Text.Json.Nodes;
using Doul.Dice.Hybrid;

var data = File.ReadAllBytes(args.Single());
var bundle = LocalAssetBundle.Load(new MemoryStream(data));
var count = 0;
void Check(bool ok, string label)
{
    if (!ok) throw new InvalidOperationException(label);
    Console.WriteLine("PASS " + label);
    count++;
}
void Reject(Action<JsonObject> change, string label)
{
    var doc = JsonNode.Parse(data)!.AsObject();
    change(doc);
    bool rejected = false;
    try { _ = LocalAssetBundle.Load(new MemoryStream(Encoding.UTF8.GetBytes(doc.ToJsonString()))); }
    catch (Exception e) when (e is InvalidDataException or FormatException or InvalidOperationException) { rejected = true; }
    Check(rejected, label);
}
var origin = LocalAssetBundle.Origin;
Check(bundle.Count > 60, "shared assets loaded");
Check(bundle.Resolve("GET", origin + "/").Mime.StartsWith("text/html"), "local entry");
Check(bundle.Resolve("GET", origin + "/api/info").Status == 200, "synthetic version endpoint");
Check(bundle.Resolve("GET", origin + "/ui/v018/dice-icon.svg?v=1").Status == 200, "canonical icon version query");
Check(bundle.Resolve("GET", origin + "/ui/phase2/calendar/calendar-ui.js").Status == 200, "calendar module bytes");
Check(bundle.Resolve("GET", origin + "/ui/phase2/mail/mail-ui.js").Status == 200, "mail module bytes");
Check(bundle.Resolve("GET", origin + "/ui/phase2/project-execution/workspace.js").Status == 200, "projects module bytes");
foreach (var uri in new[] { "https://external.invalid/", origin + ".external.invalid/", "http://dice-hybrid-fixture.invalid/", "https://dice-hybrid-fixture.invalid:444/" })
    Check(bundle.Resolve("GET", uri).Status == 403, "denies nonfixture origin: " + uri);
Check(bundle.Resolve("POST", origin + "/api/auth/login").Status == 403, "denies live login");
Check(bundle.Resolve("POST", origin + "/api/dev/login").Status == 403, "denies fixture writes");
Check(bundle.Resolve("GET", origin + "/api/rooms").Status == 404, "no live API data");
Check(bundle.Resolve("GET", origin + "/ui/v018/../v018/core.js").Status == 404, "raw traversal denied");
Check(bundle.Resolve("GET", origin + "/ui/v018/%63ore.js").Status == 404, "encoded alternate route denied");
Check(bundle.Resolve("GET", origin + "/ui/v018/core.js?other=1").Status == 404, "unknown query denied");
Reject(d => d["assets"]![0]!["sha256"] = new string('0',64), "tampered hash rejected");
Reject(d => d["assets"]![0]!["size"] = 1, "incorrect size rejected");
Reject(d => d["assets"]![0]!["route"] = "/api/auth/login", "manifest API route rejected");
Reject(d => d["assets"]!.AsArray().Add(d["assets"]![0]!.DeepClone()), "duplicate route rejected");
Reject(d => d["assets"]![0]!["mime"] = "text/plain", "incorrect MIME rejected");
Console.WriteLine($"{count} hybrid bundle checks passed.");
