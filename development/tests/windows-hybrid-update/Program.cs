using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Doul.Dice.Hybrid;

using var doc=JsonDocument.Parse(File.ReadAllBytes(args[0]));
var d=doc.RootElement;
var now=d.GetProperty("now").GetInt64();
var trust=new FixtureTrust(d.GetProperty("keys").EnumerateArray().Select(x=>x.GetBytesFromBase64()),d.GetProperty("authorityKey").GetBytesFromBase64());
var objects=d.GetProperty("objects");
byte[] Envelope(JsonElement e)=>Encoding.UTF8.GetBytes(e.GetRawText());
JsonElement Entry(string name)=>name.StartsWith("bad.")?d.GetProperty("bad").GetProperty(name[4..]):d.GetProperty(name);
byte[] Get(string name)=>Envelope(Entry(name).GetProperty("envelope"));
FixtureServiceObservation Observe(string name,ManualClock? clock=null,string? challenge=null)
{
 var e=Entry(name);clock??=new ManualClock(now);
 return FixtureServiceObservation.Verify(Envelope(e.GetProperty("observation")),trust,challenge??e.GetProperty("challenge").GetString()!,clock,clock.GetTimestamp());
}
Stream Fetch(UiAsset asset)=>new MemoryStream(objects.GetProperty(asset.Sha256).GetBytesFromBase64(),false);
var baseline=Get("base");var next=Get("next");var oldObs=Observe("base");var newObs=Observe("next");
var root=Path.GetFullPath(args[1]);
if(Directory.Exists(root))throw new InvalidOperationException("Use a fresh test directory.");
Directory.CreateDirectory(root);
var anchor=Path.Combine(root,"authority-floor.json");
File.WriteAllBytes(anchor,oldObs.Proof); // independent authority provisioning, outside the cache
var cache=Path.Combine(root,"cache");
var pointer=Path.Combine(cache,"active.json");
var objectDir=Path.Combine(cache,"objects");
var store=new VerifiedUiStore(cache,anchor,trust,10,root);
int count=0;
void Check(bool ok,string message){if(!ok)throw new InvalidOperationException(message);count++;Console.WriteLine("PASS "+message);}
void Reject(Action action,string message){
 bool rejected=false;
 try{action();}catch(Exception e)when(e is InvalidDataException or CryptographicException or JsonException or FormatException or IOException or InvalidOperationException or KeyNotFoundException or UnauthorizedAccessException){rejected=true;}
 Check(rejected,message);
}
void RejectEntry(string name,string label)=>Reject(()=>store.Activate(Get(name),Observe(name),Fetch),label);
Check(store.Select(oldObs).Mode=="remote","empty cache uses remote fallback");
var a=store.Activate(baseline,oldObs,Fetch);
var distinct=SignedUiManifest.Verify(baseline,trust).Assets.Select(x=>x.Sha256).Distinct().Count();
Check(a.Downloads==distinct && a.Reused==77-distinct,"initial fetch deduplicates objects");
var selected=store.Select(oldObs);
var siblingStore=new VerifiedUiStore(cache,anchor,trust,10,root);
var siblingSelection=siblingStore.Select(oldObs);
Check(selected.Count==79 && selected.Version=="0.9.10" && selected.BuildSha256==oldObs.BuildSha256 && selected.Expires>now,"complete snapshot has signed metadata and aliases");
var uri=LocalAssetBundle.Origin+"/ui/v018/dice-icon.svg?v=1";
Check(selected.Read("GET",uri,oldObs)?.Mime=="image/svg+xml","signed alias and MIME served");
Check(selected.Read("GET",uri.Replace("v=1","v=2"),oldObs) is null,"unknown alias cannot serve");
Check(selected.Read("POST",uri,oldObs) is null && selected.Read("GET","https://else.invalid/",oldObs) is null,"snapshot denies writes and external origin");
var bytes=selected.Read("GET",uri,oldObs)!.Bytes;bytes[0]^=0xff;
Check(selected.Read("GET",uri,oldObs)!.Bytes[0]!=bytes[0],"snapshot cannot be mutated by caller");
Check(store.Select(null).Mode=="remote","no signed observation falls back");
Check(store.Select(newObs).Mode=="remote","server version mismatch falls back");
Check(store.Select(Observe("bad.wrongBuildObservation")).Mode=="remote","same-version build mismatch falls back");
Check(store.Select(Observe("bad.wrongManifestKey")).Mode=="remote","authority key approval mismatch falls back");
Reject(()=>Observe("bad.wrongAuthority"),"untrusted observation signer rejected");
var rogueTrust=new FixtureTrust(d.GetProperty("keys").EnumerateArray().Select(x=>x.GetBytesFromBase64()),d.GetProperty("unrelatedAuthorityKey").GetBytesFromBase64());
var rogueEntry=Entry("bad.wrongAuthority");var rogueClock=new ManualClock(now);
var rogueObs=FixtureServiceObservation.Verify(Envelope(rogueEntry.GetProperty("observation")),rogueTrust,rogueEntry.GetProperty("challenge").GetString()!,rogueClock,rogueClock.GetTimestamp());
Check(store.Select(rogueObs).Mode=="remote" && selected.Read("GET",uri,rogueObs) is null,"observation from another trust root cannot select or serve");
Reject(()=>store.Activate(baseline,rogueObs,Fetch),"observation from another trust root cannot poison floor");
Reject(()=>Observe("bad.wrongContract"),"wrong observation contract rejected");
Reject(()=>Observe("base",challenge:new string('0',64)),"replayed challenge rejected");
foreach(var name in new[]{"signature","unrelated","digest","origin","route","alias","highS","wrongDomain","future","expired","lowSequence"})
 RejectEntry("bad."+name,"reject fixture case "+name);
var clock=new ManualClock(now);
var timed=Observe("base",clock);
clock.Wall=DateTimeOffset.FromUnixTimeSeconds(now-100000);
Check(store.Select(timed).Mode=="local","wall clock rollback does not change signed server time");
clock.Tick=120000;
Check(store.Select(timed).Mode=="remote" && selected.Read("GET",uri,timed) is null,"monotonic lease expiry disables cached snapshot");
Reject(()=>store.Activate(baseline,timed,Fetch),"expired observation rejects activation");
Reject(()=>store.Activate(next,newObs,_=>new MemoryStream([0])),"short changed object rejected");
Reject(()=>store.Activate(next,newObs,x=>new OversizeStream(x.Size)),"oversized stream rejected without reading full body");
Check(store.Select(oldObs).Sequence==10,"failed download retains previous selection");
Check(store.Select(newObs).Mode=="remote","failed update cannot mix versions");
int transferred=0;
var expiredDuringStage=new ManualClock(now);
var changing=Observe("next",expiredDuringStage);
Reject(()=>store.Activate(next,changing,x=>{expiredDuringStage.Tick=120000;return Fetch(x);}),"observation expired during staging cannot activate");
Check(store.Select(oldObs).Sequence==10,"expiry during staging retains previous floor");
var staleHash=new string('b',64);
File.WriteAllBytes(Path.Combine(objectDir,staleHash),[1,2,3]);
var temp=Path.Combine(objectDir,staleHash+".pending-"+new string('c',32));
File.WriteAllBytes(temp,[1,2,3]);
var pointerTemp=pointer+".pending-"+new string('d',32);
var floorTemp=anchor+".pending-"+new string('e',32);
File.WriteAllBytes(pointerTemp,[1]);File.WriteAllBytes(floorTemp,[1]);
Reject(()=>store.Activate(next,newObs,x=>{transferred++;return Fetch(x);},()=>throw new IOException("injected before floor")),"interruption before floor switch");
Check(!File.Exists(temp)&&!File.Exists(Path.Combine(objectDir,staleHash)),"stale temp and unused object swept");
Check(!File.Exists(pointerTemp)&&!File.Exists(floorTemp),"interrupted pointer and floor temps swept");
Check(store.Select(oldObs).Sequence==10,"pre-floor interruption retains old selection");
// Remove only the candidate object to force a bounded transfer and concurrent read test.
var changed=SignedUiManifest.Verify(next,trust).Assets.Single(x=>x.Route=="/ui/v018/core.js");
File.Delete(Path.Combine(objectDir,changed.Sha256));
bool oldReadable=false;
Reject(()=>store.Activate(next,newObs,x=>{oldReadable=store.Select(oldObs).Sequence==10;return Fetch(x);},afterFloorSwitch:()=>throw new IOException("injected after floor")),"interruption after floor before active pointer");
Check(oldReadable,"previous window remains readable during candidate transfer");
Check(store.Select(oldObs).Mode=="remote" && store.Select(newObs).Mode=="remote","after-floor interruption fails closed without mixed UI");
Check(selected.Read("GET",uri,oldObs) is null,"advancing floor invalidates existing same-instance snapshot");
Check(siblingSelection.Read("GET",uri,oldObs) is null,"advancing floor invalidates existing other-instance snapshot");
Reject(()=>store.Activate(baseline,oldObs,Fetch),"advanced independent floor blocks old release");
var b=store.Activate(next,newObs,Fetch);
Check(b.Downloads==0 && b.Reused==77 && b.Sequence==11,"same signed target repairs interrupted activation");
Check(store.Select(newObs).Sequence==11,"new rotated key manifest activated");
Check(store.Select(oldObs).Mode=="remote","old release no longer eligible");
RejectEntry("bad.conflict","same sequence equivocation rejected");
RejectEntry("bad.rollback","higher sequence cannot downgrade version");
File.Delete(pointer);
Check(store.Select(newObs).Mode=="remote","deleted active pointer falls back");
Reject(()=>store.Activate(baseline,oldObs,Fetch),"deleted pointer cannot reset independent high-water floor");
Check(store.Activate(next,newObs,Fetch).Sequence==11,"deleted pointer safely rebuilt");
File.WriteAllText(pointer,"not signed json");
Check(store.Select(newObs).Mode=="remote","corrupt pointer falls back");
Check(store.Activate(next,newObs,Fetch).Sequence==11,"corrupt pointer safely repaired using floor");
File.WriteAllBytes(Path.Combine(objectDir,changed.Sha256),[1,2,3]);
Check(store.Select(newObs).Mode=="remote","corrupt object falls back");
File.WriteAllBytes(Path.Combine(objectDir,changed.Sha256),new byte[changed.Size+1]);
Check(store.Select(newObs).Mode=="remote","oversized object falls back");
var repair=store.Activate(next,newObs,Fetch);
Check(repair.Downloads==1 && repair.Reused==76,"only damaged object downloaded during repair");
var samples=new List<double>();
for(int i=0;i<34;i++){
 var watch=System.Diagnostics.Stopwatch.StartNew();
 var snapshot=store.Select(newObs);
 watch.Stop();
 if(snapshot.Mode!="local")throw new InvalidOperationException("Diagnostic selection failed.");
 if(i>=4)samples.Add(watch.Elapsed.TotalMilliseconds);
}
samples.Sort();
Console.WriteLine(FormattableString.Invariant($"DIAGNOSTIC macOS portable store only; 4 warm-ups, {samples.Count} selections, p50 {samples[14]:F2} ms, p95 {samples[28]:F2} ms. Not Windows process startup."));

var renewed=store.Activate(Get("renewal"),Observe("renewal"),Fetch);
Check(renewed.Sequence==12&&renewed.Downloads==0,"same-version signed freshness renewal reuses content");
Check(store.Select(Observe("renewal")).Version=="0.9.11","renewed manifest version retained");
Check(store.Activate(Get("multi"),Observe("multi"),Fetch).Sequence==13 && store.Select(Observe("multi")).Version=="0.10.0","multi-digit versions compared numerically");
Reject(()=>store.Activate(Get("renewal"),Observe("renewal"),Fetch),"older semantic version blocked");
var featureObs=Observe("feature");
var featureActivation=store.Activate(Get("feature"),featureObs,Fetch);
var featureSelection=store.Select(featureObs);
Check(featureActivation.Sequence==14 && featureActivation.Downloads==2 && featureSelection.Count==80,"new menu root and module delivered as two-object delta");
Check(Encoding.UTF8.GetString(featureSelection.Read("GET",LocalAssetBundle.Origin+"/",featureObs)!.Bytes).Contains("nav-attendance-fixture"),"updated signed root contains synthetic attendance menu");
Check(Encoding.UTF8.GetString(featureSelection.Read("GET",LocalAssetBundle.Origin+"/ui/v018/attendance-fixture.js",featureObs)!.Bytes).Contains("attendanceFixture"),"new signed module served without native binary replacement");
Check(store.Select(Observe("multi")).Mode=="remote","previous UI generation cannot be mixed with feature update");
File.Delete(anchor);
Check(store.Select(featureObs).Mode=="remote","missing independent anchor fails closed");
Reject(()=>store.Activate(Get("feature"),featureObs,Fetch),"missing anchor cannot be automatically reset");
Reject(()=>new VerifiedUiStore(cache,anchor,trust,10,root),"new process refuses missing anchor");
// Fresh separately provisioned fixtures for path, quota and same-version drift tests.
var anchor2=Path.Combine(root,"authority-floor-2.json");File.WriteAllBytes(anchor2,oldObs.Proof);
var cache2=Path.Combine(root,"cache2");
var store2=new VerifiedUiStore(cache2,anchor2,trust,10,root);
store2.Activate(baseline,oldObs,Fetch);
Reject(()=>store2.Activate(Get("bad.sameVersionDrift"),Observe("bad.sameVersionDrift"),Fetch),"same-version changed build rejected");
var target=Path.Combine(root,"link-target");Directory.CreateDirectory(target);
var link=Path.Combine(root,"link-cache");Directory.CreateSymbolicLink(link,target);
Reject(()=>new VerifiedUiStore(link,anchor2,trust,10,root),"linked store root rejected before creation");
Check(!Directory.Exists(Path.Combine(target,"objects")),"no writes through linked root");
var linkedLock=Path.Combine(root,"cache2",".stage.lock");
File.Delete(linkedLock);
var missingTarget=Path.Combine(target,"must-not-create");
File.CreateSymbolicLink(linkedLock,missingTarget);
Reject(()=>store2.Activate(baseline,oldObs,Fetch),"dangling update-lock symlink rejected");
Check(!File.Exists(missingTarget),"dangling lock cannot create external target");
File.Delete(linkedLock);
var cache2Objects=Path.Combine(root,"cache2","objects");
var quotaFile=Path.Combine(cache2Objects,SignedUiManifest.Verify(baseline,trust).Assets[0].Sha256);
using(var f=new FileStream(quotaFile,FileMode.Open,FileAccess.Write))f.SetLength(21L*1024*1024);
Check(store2.Select(oldObs).Mode=="remote","quota damage fails closed");
File.WriteAllText(Path.Combine(cache2Objects,"Thumbs.db"),"disposable synthetic metadata");
var repairedQuota=store2.Activate(baseline,oldObs,Fetch);
Check(repairedQuota.Downloads==1 && store2.Select(oldObs).Mode=="local","oversized retained object repaired before quota check");
Check(!File.Exists(Path.Combine(cache2Objects,"Thumbs.db")),"stray regular cache metadata cannot brick repair");
// Containment and lock contention.
var embeddedFloor=Path.Combine(cache2,"bad-floor.json");
File.WriteAllBytes(embeddedFloor,oldObs.Proof);
Reject(()=>new VerifiedUiStore(cache2+Path.DirectorySeparatorChar,embeddedFloor,trust,10,root),"trailing separator cannot place floor inside cache");
File.Delete(embeddedFloor);
var lockFile=anchor2+".lock";
using(var held=new FileStream(lockFile,FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
 var waiting=Task.Run(()=>store2.Select(oldObs));
 Thread.Sleep(60);
 held.Dispose();
 Check(waiting.GetAwaiter().GetResult().Mode=="local","bounded lock retry tolerates transient contention");
}
var parallel=Enumerable.Range(0,4).Select(_=>Task.Run(()=>store2.Select(oldObs).Mode)).ToArray();
Task.WaitAll(parallel);
Check(parallel.All(x=>x.Result=="local"),"simultaneous window selections remain local");
using(var held=new FileStream(lockFile,FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
 var watch=System.Diagnostics.Stopwatch.StartNew();
 Check(store2.Select(oldObs).Mode=="remote" && watch.ElapsedMilliseconds<1000,"persistent lock contention fails closed within bounded wait");
}
// Revocation: authority-signed floor remains readable after the old release key is removed.
var newTrust=new FixtureTrust(d.GetProperty("keys").EnumerateArray().Skip(1).Select(x=>x.GetBytesFromBase64()),d.GetProperty("authorityKey").GetBytesFromBase64());
var revokedStore=new VerifiedUiStore(cache2,anchor2,newTrust,10,root);
Check(revokedStore.Select(oldObs).Mode=="remote","revoked manifest no longer selectable");
Reject(()=>revokedStore.Activate(baseline,oldObs,Fetch),"revoked manifest cannot reactivate");
Check(revokedStore.Activate(next,newObs,Fetch).Sequence==11 && revokedStore.Select(newObs).Mode=="local","authority floor survives key revocation and permits approved upgrade");
Reject(()=>revokedStore.Activate(baseline,oldObs,Fetch),"revocation recovery cannot downgrade");
var redirectedParent=Path.Combine(root,"redirected-parent");
Directory.CreateDirectory(redirectedParent);
var parentAlias=Path.Combine(root,"redirected-alias");
Directory.CreateSymbolicLink(parentAlias,redirectedParent);
var ownedBoundary=Path.Combine(parentAlias,"app-owned");
Directory.CreateDirectory(ownedBoundary);
var redirectedAnchor=Path.Combine(ownedBoundary,"authority.json");
File.WriteAllBytes(redirectedAnchor,oldObs.Proof);
var redirectedStore=new VerifiedUiStore(Path.Combine(ownedBoundary,"cache"),redirectedAnchor,trust,10,ownedBoundary);
Check(redirectedStore.Activate(baseline,oldObs,Fetch).Sequence==10 && redirectedStore.Select(oldObs).Mode=="local","legitimate redirected parent above trusted boundary works");
Reject(()=>new VerifiedUiStore(Path.Combine(parentAlias,"unsafe-cache"),redirectedAnchor,trust,10,ownedBoundary),"cache outside explicit application boundary rejected");
Reject(()=>new VerifiedUiStore(Path.Combine(parentAlias,"cache"),redirectedAnchor,trust,10,parentAlias),"linked application boundary rejected");
// A revoked release signature is never usable as an authority floor.
var badAnchor=Path.Combine(root,"manifest-as-floor.json");File.WriteAllBytes(badAnchor,baseline);
Reject(()=>new VerifiedUiStore(Path.Combine(root,"bad-authority-cache"),badAnchor,trust,10,root),"release-key-signed manifest cannot act as authority history");
Console.WriteLine($"{count} signed update, recovery and negative checks passed; base payload {a.DownloadBytes} bytes; changed object {changed.Size} bytes.");

sealed class ManualClock(long now) : TimeProvider
{
 public long Tick {get;set;}
 public DateTimeOffset Wall {get;set;}=DateTimeOffset.FromUnixTimeSeconds(now);
 public override long TimestampFrequency=>1000;
 public override long GetTimestamp()=>Tick;
 public override DateTimeOffset GetUtcNow()=>Wall;
}
sealed class OversizeStream(int size) : Stream
{
 private long read;
 public override bool CanRead=>true;
 public override bool CanSeek=>false;
 public override bool CanWrite=>false;
 public override long Length=>long.MaxValue;
 public override long Position{get=>read;set=>throw new NotSupportedException();}
 public override int Read(byte[] buffer,int offset,int count)
 {
  if(read>=size+1)throw new InvalidOperationException("Read exceeded signed size + one byte.");
  int n=(int)Math.Min(count,size+1-read);Array.Clear(buffer,offset,n);read+=n;return n;
 }
 public override void Flush()=>throw new NotSupportedException();
 public override long Seek(long offset,SeekOrigin origin)=>throw new NotSupportedException();
 public override void SetLength(long value)=>throw new NotSupportedException();
 public override void Write(byte[] buffer,int offset,int count)=>throw new NotSupportedException();
}
