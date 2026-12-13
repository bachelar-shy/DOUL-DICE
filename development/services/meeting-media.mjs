// Independent LiveKit transport adapter. No keys in browser or persisted metadata.
import {AccessToken,RoomServiceClient,EgressClient,EncodedFileOutput,EncodedFileType,TrackSource} from 'livekit-server-sdk';
const deny=(status,message)=>Object.assign(Error(message),{status});
const safeUrl=(value,protocols)=>{
 const u=new URL(value);
 if(!protocols.includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid dedicated media origin');
 if(['http:','ws:'].includes(u.protocol)&&!['127.0.0.1','localhost','[::1]'].includes(u.hostname))throw Error('Cleartext media is loopback-only');
 return u;
};
export const mediaRoom=(id,generation)=>'dice-meeting-'+id+'-g'+generation;
export function createLiveKitMedia({serverUrl,browserUrl,lanBrowserUrl=null,apiKey,apiSecret,egress=false,egressOutputDirectory,maxParticipants=30}){
 const server=safeUrl(serverUrl,['https:','http:']),browser=safeUrl(browserUrl,['wss:','ws:']),lan=lanBrowserUrl===null?null:safeUrl(lanBrowserUrl,['wss:']);
 if(typeof apiKey!=='string'||typeof apiSecret!=='string'||apiSecret.length<32)throw Error('Private LiveKit credentials required');
 if(egress&&(!egressOutputDirectory||!/^\/[a-zA-Z0-9_./-]+$/.test(egressOutputDirectory)))throw Error('Fixed private egress output mount required');
 if(!Number.isInteger(maxParticipants)||maxParticipants<2||maxParticipants>30)throw Error('Invalid media room capacity');
 const rooms=new RoomServiceClient(server.origin,apiKey,apiSecret,{requestTimeout:5});
 const egressClient=egress?new EgressClient(server.origin,apiKey,apiSecret,{requestTimeout:8}):null;
 async function guarded(fn){try{return await fn()}catch(e){throw deny(503,'Media service unavailable')}}
 return {
  browserOrigin:browser.origin,browserOrigins:[...new Set([browser.origin,...(lan?[lan.origin]:[])])],recordingAvailable:!!egressClient,
  async ready(){return guarded(()=>rooms.listRooms([])).then(()=>true)},
  async ensure(name){
   const existing=await guarded(()=>rooms.listRooms([name]));
   if(!existing.length)await guarded(()=>rooms.createRoom({name,maxParticipants,emptyTimeout:120,departureTimeout:30}));
  },
  async closeRoom(name){
   const existing=await guarded(()=>rooms.listRooms([name]));
   if(existing.length)await guarded(()=>rooms.deleteRoom(name));
  },
  async participants(name){const r=await guarded(()=>rooms.listRooms([name]));return r.length?guarded(()=>rooms.listParticipants(name)):[]},
  async token({name,identity,displayName,canShare}){
   const token=new AccessToken(apiKey,apiSecret,{identity,name:displayName,ttl:'60s'});
   token.addGrant({room:name,roomJoin:true,canSubscribe:true,canPublish:true,canPublishData:true,canPublishSources:[TrackSource.MICROPHONE,TrackSource.CAMERA,...(canShare?[TrackSource.SCREEN_SHARE,TrackSource.SCREEN_SHARE_AUDIO]:[])],canUpdateOwnMetadata:false});
   return {url:browser.origin,...(lan?{lanUrl:lan.origin}:{}),token:await token.toJwt(),expiresIn:60};
  },
  async setShare(name,identity,allow){
   const participant=(await this.participants(name)).find(p=>p.identity===identity);
   if(!participant){if(allow)throw deny(409,'Connect media before sharing');return}
   await guarded(()=>rooms.updateParticipant(name,identity,{permission:{canSubscribe:true,canPublish:true,canPublishData:true,canUpdateOwnMetadata:false,canPublishSources:[TrackSource.MICROPHONE,TrackSource.CAMERA,...(allow?[TrackSource.SCREEN_SHARE,TrackSource.SCREEN_SHARE_AUDIO]:[])]}}));
  },
  async disconnectParticipant(name,identity){if((await this.participants(name)).some(p=>p.identity===identity))await guarded(()=>rooms.removeParticipant(name,identity))},
  async mute(name,identity){
   const p=(await this.participants(name)).find(x=>x.identity===identity);
   for(const t of p?.tracks??[])if(t.source===TrackSource.MICROPHONE&&!t.muted)await guarded(()=>rooms.mutePublishedTrack(name,identity,t.sid,true));
  },
  async recordingStart(name,id,kind){
   if(!egressClient)throw deny(503,'Recording service unavailable');
   const file=new EncodedFileOutput({fileType:EncodedFileType.MP4,filepath:egressOutputDirectory+'/'+id+'.mp4'});
   const out=await guarded(()=>egressClient.startRoomCompositeEgress(name,file,{...(kind==='audio'?{}:{layout:'grid'}),audioOnly:kind==='audio',encodingOptions:{width:kind==='detail'?1920:1280,height:kind==='detail'?1080:720,framerate:15,videoBitrate:kind==='detail'?2200:1000,audioBitrate:48}}));
   if(!out.egressId)throw deny(503,'Recording did not start');
   return out.egressId;
  },
  async recordingStop(id){if(!egressClient)throw deny(503,'Recording service unavailable');return guarded(()=>egressClient.stopEgress(id))},
  async recordingStatus(id){if(!egressClient)return null;return (await guarded(()=>egressClient.listEgress({egressId:id})))[0]??null}
 };
}
