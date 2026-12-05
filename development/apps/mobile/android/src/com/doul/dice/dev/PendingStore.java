package com.doul.dice.dev;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;
/** App-private durable synthetic outbox. Never use for production secrets. */
final class PendingStore {
    static final class Entry {
        final String room,id,text,reply;
        Entry(String r,String i,String t,String p){room=r;id=i;text=t;reply=p;}
    }
    private final SharedPreferences prefs;
    PendingStore(Context context){prefs=context.getSharedPreferences("dice_dev_outbox",Context.MODE_PRIVATE);}
    private String key(String user){return "pending."+user;}
    Entry load(String user) throws Exception {
        String raw=prefs.getString(key(user),null);if(raw==null)return null;
        JSONObject j=new JSONObject(raw);
        return new Entry(j.getString("room"),j.getString("id"),j.getString("text"),j.isNull("reply")?null:j.getString("reply"));
    }
    boolean save(String user,Entry e) throws Exception {
        JSONObject j=new JSONObject().put("room",e.room).put("id",e.id).put("text",e.text).put("reply",e.reply==null?JSONObject.NULL:e.reply);
        return prefs.edit().putString(key(user),j.toString()).commit();
    }
    boolean clear(String user){return prefs.edit().remove(key(user)).commit();}
}
