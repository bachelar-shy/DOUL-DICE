using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Doul.Dice.Hybrid;

using var doc=JsonDocument.Parse(File.ReadAllBytes(args[0]));
var d=doc.RootElement;
var now=d.GetProperty("now").GetInt64();
var key=d.GetProperty("key").GetBytesFromBase64();
var objects=d.GetProperty("objects");
byte[] Envelope(JsonElement e)=>Encoding.UTF8.GetBytes(e.GetRawText());
byte[] Get(string name)=>Envelope(d.GetProperty(name).GetProperty("envelope"));
FixtureServiceObservation Observe(string name)=>JsonSerializer.Deserialize<FixtureServiceObservation>(
    d.GetProperty(name).GetProperty("observation"),new JsonSerializerOptions{PropertyNameCaseInsensitive=true})!;
byte[] Fetch(UiAsset asset)=>objects.GetProperty(asset.Sha256).GetBytesFromBase64();
var baseline=Get("base");var next=Get("next");var oldObs=Observe("base");var newObs=Observe("next");
var root=Path.GetFullPath(args[1]);
if(Directory.Exists(root))throw new InvalidOperationException("Use a fresh test store.");
var store=new VerifiedUiStore(root,key,10);
int count=0;
void Check(bool ok,string message){if(!ok)throw new InvalidOperationException(message);count++;Console.WriteLine("PASS "+message);}
void Reject(Action action,string message){
 bool rejected=false;
 try{action();}catch(Exception e)when(e is InvalidDataException or CryptographicException or JsonException or FormatException or IOException or InvalidOperationException or KeyNotFoundException){rejected=true;}
 Check(rejected,message);
}
Check(store.Select(oldObs,now).Mode=="remote","empty store uses server fallback");
var a=store.Activate(baseline,oldObs,now,Fetch);
var distinct=SignedUiManifest.Verify(baseline,key).Assets.Select(x=>x.Sha256).Distinct().Count();
Check(a.Downloads==distinct && a.Reused==77-distinct,"initial bundle fetches distinct static objects only");
Check(store.Select(oldObs,now).Bytes?.Count==77,"verified snapshot is complete");
Check(store.Select(null,now).Mode=="remote","no verified observation falls back");
Check(store.Select(oldObs with{IdentityVerified=false},now).Mode=="remote","unverified identity falls back");
Check(store.Select(oldObs with{Origin="https://other.invalid"},now).Mode=="remote","origin mismatch falls back");
Check(store.Select(oldObs with{Version="0.9.11"},now).Mode=="remote","server version mismatch falls back");
Check(store.Select(oldObs with{BuildSha256=new string('0',64)},now).Mode=="remote","same-version build mismatch falls back");
Check(store.Select(oldObs with{Contract="other"},now).Mode=="remote","contract mismatch falls back");
Check(store.Select(oldObs,now-61).Mode=="remote","future manifest cannot activate");
Check(store.Select(oldObs,now+3600).Mode=="remote","expired manifest cannot activate");
foreach(var name in new[]{"signature","unrelated","digest","origin","route"}){
 var bad=Envelope(d.GetProperty("bad").GetProperty(name));
 Reject(()=>store.Activate(bad,newObs,now,Fetch),"reject signed-envelope case "+name);
}
Reject(()=>store.Activate(next,newObs,now,_=>[0]),"corrupt changed asset rejected before activation");
Check(store.Select(oldObs,now).Sequence==10,"failed download retains previous verified pointer");
Check(store.Select(newObs,now).Mode=="remote","failed new version does not use incompatible old UI");
int transferred=0;
Reject(()=>store.Activate(next,newObs,now,x=>{transferred++;return Fetch(x);},()=>throw new IOException("injected interruption")),"interruption before pointer switch");
Check(transferred==1,"delta stages only changed object");
Check(store.Select(oldObs,now).Sequence==10,"interruption retains previous pointer");
Check(store.Select(newObs,now).Mode=="remote","no mixed-version activation");
var b=store.Activate(next,newObs,now,Fetch);
Check(b.Downloads==0 && b.Reused==77 && b.Sequence==11,"retry reuses verified staged objects");
Check(store.Select(newObs,now).Sequence==11,"new manifest activated");
Check(store.Select(oldObs,now).Mode=="remote","prior version no longer eligible");
Reject(()=>store.Activate(baseline,oldObs,now,Fetch),"sequence downgrade rejected");
var conflict=Envelope(d.GetProperty("bad").GetProperty("conflict"));
Reject(()=>store.Activate(conflict,newObs,now,Fetch),"same-sequence different manifest rejected");
var rollback=Envelope(d.GetProperty("bad").GetProperty("rollback"));
Reject(()=>store.Activate(rollback,oldObs,now,Fetch),"higher sequence cannot downgrade version");
var changed=SignedUiManifest.Verify(next,key).Assets.Single(x=>x.Route=="/ui/v018/core.js");
File.WriteAllBytes(Path.Combine(root,"objects",changed.Sha256),[1,2,3]);
Check(store.Select(newObs,now).Mode=="remote","corrupt cached object triggers complete server fallback");
File.WriteAllBytes(Path.Combine(root,"objects",changed.Sha256),new byte[changed.Size+1]);
Check(store.Select(newObs,now).Mode=="remote","oversized cached object triggers fallback");
var repair=store.Activate(next,newObs,now,Fetch);
Check(repair.Downloads==1 && repair.Reused==76,"only damaged object fetched on repair");
Check(store.Select(newObs,now).Sequence==11,"repaired snapshot usable");
File.WriteAllText(Path.Combine(root,"active.json"),"not signed json");
Check(store.Select(newObs,now).Mode=="remote","corrupt pointer triggers server fallback");
Reject(()=>store.Activate(next,newObs,now,Fetch),"corrupt pointer cannot silently reset high-water state");
Console.WriteLine($"{count} signed update and recovery checks passed; base payload {a.DownloadBytes} bytes; changed object {changed.Size} bytes.");
