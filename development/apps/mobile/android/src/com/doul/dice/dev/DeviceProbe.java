package com.doul.dice.dev;

import android.app.Activity;
import android.app.Instrumentation;
import android.os.Bundle;
import org.json.*;
public final class DeviceProbe extends Instrumentation {
    private Bundle args;
    @Override public void onCreate(Bundle arguments){super.onCreate(arguments);args=arguments;start();}
    @Override public void onStart(){
        Bundle result=new Bundle();
        try {
            String phase=args.getString("outbox_phase");
            if(phase!=null){
                String key=args.getString("probe_key");
                if(key==null||!key.startsWith("probe-"))throw new Exception("Invalid synthetic key");
                PendingStore store=new PendingStore(getTargetContext());
                if("save".equals(phase)){
                    if(!store.save(key,new PendingStore.Entry("general",key,"synthetic durable outbox",null)))throw new Exception("Save failed");
                }else if("restore".equals(phase)){
                    PendingStore.Entry entry=store.load(key);
                    if(entry==null||!entry.room.equals("general")||!entry.id.equals(key)||!entry.text.equals("synthetic durable outbox")||entry.reply!=null)throw new Exception("Restore mismatch");
                    if(!store.clear(key)||store.load(key)!=null)throw new Exception("Clear failed");
                }else throw new Exception("Invalid phase");
                result.putString("stream","PASS durable outbox "+phase+"\n");
                finish(Activity.RESULT_OK,result);return;
            }
            String seed=args.getString("seed");
            if(seed==null)throw new Exception("Missing seed");
            DiceApi phone=new DiceApi();phone.login("jiwon");
            JSONArray messages=phone.messages("general",0).getJSONArray("messages");
            JSONObject origin=null;
            for(int i=0;i<messages.length();i++){JSONObject m=messages.getJSONObject(i);if(seed.equals(m.optString("text")))origin=m;}
            if(origin==null)throw new Exception("Mac message not received");
            String id=DiceApi.clientId();
            JSONObject first=phone.send("general","Android received "+seed,id,origin.getString("id")).getJSONObject("message");
            JSONObject retry=phone.send("general","Android received "+seed,id,origin.getString("id")).getJSONObject("message");
            if(!first.getString("id").equals(retry.getString("id")))throw new Exception("Duplicate");
            phone.read("general",first.getLong("seq"));
            JSONArray journal=phone.events("general",0).getJSONArray("events");
            boolean edited=false;
            for(int i=0;i<journal.length();i++){
                JSONObject event=journal.getJSONObject(i),m=event.getJSONObject("message");
                if("message.edited".equals(event.optString("type"))&&origin.getString("id").equals(m.getString("id"))&&seed.equals(m.getString("text"))&&m.getInt("revision")==1)edited=true;
            }
            if(!edited)throw new Exception("Edited projection not received through event API");
            result.putString("dice_edit_event","PASS Android edit event and current message projection");
            result.putString("stream","PASS native Android HTTP: Mac-to-phone, phone-to-Mac reply, duplicate retry, read cursor, edited event\n");
            finish(Activity.RESULT_OK,result);
        } catch(Exception e){result.putString("stream","FAIL "+e.getClass().getSimpleName()+": "+e.getMessage()+"\n");finish(Activity.RESULT_CANCELED,result);}
    }
}
