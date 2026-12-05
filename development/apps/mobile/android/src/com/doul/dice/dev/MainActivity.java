package com.doul.dice.dev;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.graphics.Color;
import android.view.View;
import android.widget.*;
import org.json.*;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native Android development fixture; no WebView or real employee account. */
public final class MainActivity extends Activity {
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final DiceApi api=new DiceApi();
    private PendingStore store;
    private LinearLayout root,timeline;
    private TextView status,title,replyLabel;
    private EditText input;
    private Button send;
    private ScrollView scroll;
    private String user="",room="general",pendingId,pendingText,pendingReply,replyId;
    private long cursor=0;
    private final Map<String,JSONObject> messages=new LinkedHashMap<>();
    private final Map<String,TextView> bubbles=new LinkedHashMap<>();
    private int generation=0;
    private boolean active=false,busy=false,sending=false,destroyed=false;
    private final Runnable tick=new Runnable(){public void run(){if(active&&!destroyed)poll();if(!destroyed)ui.postDelayed(this,1100);}};
    private int dp(float n){return Math.round(getResources().getDisplayMetrics().density*n);}
    private TextView text(String s,int size){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(Color.rgb(30,41,59));v.setPadding(dp(9),dp(7),dp(9),dp(7));return v;}
    private Button button(String label){Button b=new Button(this);b.setText(label);b.setAllCaps(false);return b;}
    private LinearLayout vertical(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    @Override public void onCreate(Bundle state){super.onCreate(state);store=new PendingStore(this);root=vertical();root.setBackgroundColor(Color.WHITE);root.setPadding(dp(14),dp(12),dp(14),dp(12));root.setFitsSystemWindows(true);setContentView(root);showLogin();ui.post(tick);}
    private void showLogin(){
        root.removeAllViews();TextView brand=text("dice",36);root.addView(brand);
        root.addView(text("Development preview — synthetic accounts only",14));
        status=text("Developer tunnel required",12);root.addView(status);
        for(String id:new String[]{"minh","jiwon"}){
            Button b=button("Continue as "+(id.equals("minh")?"Minh":"Jiwon"));root.addView(b);
            b.setOnClickListener(v->{b.setEnabled(false);status.setText("Connecting…");io.execute(()->{
                try{api.login(id);JSONArray rs=api.rooms();ui.post(()->{if(destroyed)return;user=id;showChat(rs);});}
                catch(Exception e){ui.post(()->{if(destroyed)return;status.setText("Cannot connect to local test server");b.setEnabled(true);});}
            });});
        }
    }
    private void showChat(JSONArray rs){
        root.removeAllViews();
        title=text("dice · "+user,22);root.addView(title);
        status=text("Local development connection",12);root.addView(status);
        LinearLayout nav=new LinearLayout(this);nav.setOrientation(LinearLayout.HORIZONTAL);
        for(int i=0;i<rs.length();i++){JSONObject r=rs.optJSONObject(i);if(r==null)continue;Button b=button(r.optString("name"));nav.addView(b,new LinearLayout.LayoutParams(0,-2,1));b.setOnClickListener(v->{if(pendingId!=null||sending){status.setText("Finish the queued message before switching chats");return;}selectRoom(r.optString("id"),r.optString("name"));});}
        root.addView(nav);scroll=new ScrollView(this);scroll.setFillViewport(false);
        timeline=vertical();scroll.addView(timeline);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        replyLabel=text("",12);replyLabel.setVisibility(View.GONE);replyLabel.setOnClickListener(v->{if(pendingId==null){replyId=null;replyLabel.setVisibility(View.GONE);}});root.addView(replyLabel);
        LinearLayout compose=new LinearLayout(this);compose.setOrientation(LinearLayout.HORIZONTAL);
        input=new EditText(this);input.setHint("Write a message");input.setMaxLines(3);compose.addView(input,new LinearLayout.LayoutParams(0,-2,1));send=button("Send");compose.addView(send);root.addView(compose);
        send.setOnClickListener(v->transmit());active=true;
        try{
            PendingStore.Entry saved=store.load(user);
            if(saved!=null){
                JSONObject selected=null;
                for(int i=0;i<rs.length();i++){JSONObject item=rs.optJSONObject(i);if(item!=null&&saved.room.equals(item.optString("id")))selected=item;}
                if(selected==null){status.setText("Pending chat unavailable");active=false;send.setEnabled(false);return;}
                selectRoom(saved.room,selected.optString("name"));pendingId=saved.id;pendingText=saved.text;pendingReply=saved.reply;
                input.setText(pendingText);input.setEnabled(false);status.setText("Pending message restored. Tap Send to retry.");return;
            }
        }catch(Exception e){status.setText("Cannot restore pending message");active=false;send.setEnabled(false);return;}
        selectRoom("general","General");
    }
    private void selectRoom(String id,String name){room=id;generation++;cursor=0;replyId=null;replyLabel.setVisibility(View.GONE);timeline.removeAllViews();messages.clear();bubbles.clear();title.setText("dice · "+name);poll();}
    private void poll(){
        if(!active||busy||destroyed)return;busy=true;final String selected=room;final long after=cursor;final int g=generation;
        io.execute(()->{try{
            JSONObject page=api.events(selected,after);JSONArray list=page.getJSONArray("events");long next=page.getLong("next");
            ui.post(()->{busy=false;if(destroyed||g!=generation)return;for(int i=0;i<list.length();i++){JSONObject event=list.optJSONObject(i);JSONObject m=event==null?null:event.optJSONObject("message");if(m!=null)upsertMessage(m);}
                cursor=next;status.setText("Connected · local test");if(list.length()>0)scroll.post(()->scroll.fullScroll(View.FOCUS_DOWN));
            });
        }catch(Exception e){ui.post(()->{busy=false;if(!destroyed&&g==generation)status.setText("Offline / retrying");});}});
    }
    private String messageText(JSONObject m){
        String author=m.optString("sender_name"),content=m.optString("text");
        String parent=m.optString("reply_to","");
        JSONObject latest=messages.get(parent);
        String quote=m.isNull("reply_to")?"":"↳ "+m.optString("reply_sender")+": "+(latest==null?m.optString("reply_text"):latest.optString("text"))+"\n";
        return author+"\n"+quote+content+(m.optInt("revision",0)>0?"\n(edited)":"");
    }
    private void upsertMessage(JSONObject m){
        String id=m.optString("id");if(id.isEmpty())return;
        JSONObject previous=messages.get(id);
        if(previous!=null&&previous.optInt("revision",0)>m.optInt("revision",0))return;
        messages.put(id,m);
        if(bubbles.containsKey(id))bubbles.get(id).setText(messageText(m));
        else addMessage(m);
        for(JSONObject child:messages.values())if(id.equals(child.optString("reply_to",""))){TextView b=bubbles.get(child.optString("id"));if(b!=null)b.setText(messageText(child));}
    }
    private void addMessage(JSONObject m){
        String author=m.optString("sender_name");
        TextView bubble=text(messageText(m),15);
        bubbles.put(m.optString("id"),bubble);
        bubble.setBackgroundColor(m.optString("sender_id").equals(user)?Color.rgb(229,238,255):Color.rgb(241,245,249));
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(0,dp(5),0,dp(5));timeline.addView(bubble,p);
        bubble.setOnLongClickListener(v->{if(pendingId!=null)return false;replyId=m.optString("id");replyLabel.setText("Reply to "+author+" · tap to cancel");replyLabel.setVisibility(View.VISIBLE);input.requestFocus();return true;});
    }
    private void transmit(){
        if(sending)return;
        if(pendingId==null){String s=input.getText().toString();if(s.trim().isEmpty()||s.length()>4000)return;pendingId=DiceApi.clientId();pendingText=s;pendingReply=replyId;
            try{if(!store.save(user,new PendingStore.Entry(room,pendingId,pendingText,pendingReply)))throw new Exception("write failed");}
            catch(Exception e){pendingId=null;pendingText=null;pendingReply=null;status.setText("Cannot save pending message");return;}
        }
        sending=true;send.setEnabled(false);input.setEnabled(false);status.setText("Sending…");
        final String r=room,id=pendingId,t=pendingText,reply=pendingReply;
        io.execute(()->{try{
            api.send(r,t,id,reply);boolean cleared=store.clear(user);ui.post(()->{if(destroyed)return;if(!cleared){sending=false;send.setEnabled(true);status.setText("Sent; retry to reconcile local queue");return;}pendingId=null;pendingText=null;pendingReply=null;replyId=null;replyLabel.setVisibility(View.GONE);input.setText("");input.setEnabled(true);send.setEnabled(true);sending=false;poll();});
        }catch(Exception e){ui.post(()->{if(destroyed)return;sending=false;send.setEnabled(true);status.setText("Not confirmed. Tap Send to retry.");});}});
    }
    @Override protected void onDestroy(){destroyed=true;active=false;ui.removeCallbacks(tick);io.shutdownNow();super.onDestroy();}
}
