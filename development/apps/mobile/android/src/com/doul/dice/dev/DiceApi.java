package com.doul.dice.dev;

import org.json.JSONObject;
import org.json.JSONArray;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Local device test only. A release client must require HTTPS and production auth. */
final class DiceApi {
    static final String BASE="http://127.0.0.1:18806";
    private String token;
    JSONObject request(String path, String method, JSONObject body) throws Exception {
        if(!path.startsWith("/api/")) throw new IllegalArgumentException("Invalid API path");
        HttpURLConnection c=(HttpURLConnection)new URL(BASE+path).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(4000);c.setReadTimeout(4000);
        c.setRequestMethod(method);
        if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
        try {
            if(body!=null){
                c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
                byte[] data=body.toString().getBytes(StandardCharsets.UTF_8);
                try(java.io.OutputStream out=c.getOutputStream()){out.write(data);}
            }
            int status=c.getResponseCode();
            if(status<200||status>=300)throw new java.io.IOException("HTTP "+status);
            try(InputStream in=c.getInputStream(); ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){if(out.size()+n>5*1024*1024)throw new java.io.IOException("Response too large");out.write(buf,0,n);}
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally {c.disconnect();}
    }
    JSONObject login(String id) throws Exception {
        JSONObject data=request("/api/dev/login","POST",new JSONObject().put("user",id));
        token=data.getString("token");return data.getJSONObject("user");
    }
    JSONArray rooms() throws Exception {return request("/api/rooms","GET",null).getJSONArray("rooms");}
    JSONObject messages(String room,long after) throws Exception {return request("/api/rooms/"+room+"/messages?after="+after,"GET",null);}
    JSONObject events(String room,long after) throws Exception {return request("/api/rooms/"+room+"/events?after="+after,"GET",null);}
    JSONObject send(String room,String text,String clientId,String reply) throws Exception {
        return request("/api/rooms/"+room+"/messages","POST",new JSONObject().put("client_id",clientId).put("text",text).put("reply_to",reply==null?JSONObject.NULL:reply));
    }
    void read(String room,long seq) throws Exception {request("/api/rooms/"+room+"/read","POST",new JSONObject().put("seq",seq));}
    static String clientId(){return UUID.randomUUID().toString();}
}
