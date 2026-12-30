package com.lotuscloud.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.util.Iterator;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import okhttp3.*;

final class MusicNetwork {
    private static final ExecutorService pool=Executors.newFixedThreadPool(5);
    private static final OkHttpClient system=new OkHttpClient.Builder()
        .connectTimeout(10,TimeUnit.SECONDS).readTimeout(25,TimeUnit.SECONDS)
        .followSslRedirects(false).build();
    static volatile OkHttpClient active=system;
    static void activate(OkHttpClient client){ active=client; }
    static void cacheAudio(PluginCall call,android.content.Context context){
        pool.execute(()->{
            try{
                String url=call.getString("url","");
                String name=call.getString("name","");
                if(!url.startsWith("https://")||name.contains("/")||name.contains("\\")||!name.endsWith(".audio.part"))
                    throw new IllegalArgumentException();
                java.io.File dir=new java.io.File(context.getCacheDir(),"songs");
                dir.mkdirs();
                try(Response response=active.newCall(new Request.Builder().url(url).build()).execute()){
                    if(!response.isSuccessful()||response.body()==null)throw new java.io.IOException();
                    try(java.io.InputStream in=response.body().byteStream();
                        java.io.OutputStream out=new java.io.FileOutputStream(new java.io.File(dir,name))){
                        byte[] buffer=new byte[32768];
                        int n;
                        while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                    }
                }
                call.resolve();
            }catch(Exception e){call.reject("Не удалось загрузить файл",e);}
        });
    }
    static OkHttpClient client(PluginCall call){
        String mode=call.getString("mode","system");
        if("system".equals(mode))return system;
        if("direct".equals(mode))return system.newBuilder().proxy(Proxy.NO_PROXY).build();
        String host=call.getString("host","");
        int port=call.getInt("port",0);
        if(!host.matches("[A-Za-z0-9.-]{1,253}")||port<1||port>65535||
           !("http".equals(mode)||"socks5".equals(mode)))throw new IllegalArgumentException();
        Proxy.Type type=mode.equals("http")?Proxy.Type.HTTP:Proxy.Type.SOCKS;
        return system.newBuilder().proxy(new Proxy(type,InetSocketAddress.createUnresolved(host,port))).build();
    }
    private static final java.util.concurrent.ConcurrentMap<String,java.util.concurrent.atomic.AtomicReference<Call>> pending=
        new java.util.concurrent.ConcurrentHashMap<>();
    static void cancelRequest(PluginCall call){
        java.util.concurrent.atomic.AtomicReference<Call> slot=pending.remove(call.getString("requestId",""));
        Call job=slot==null?null:slot.get();
        if(job!=null)job.cancel();
        call.resolve();
    }
    static void request(PluginCall call){
        String id=call.getString("requestId","");
        java.util.concurrent.atomic.AtomicReference<Call> slot=new java.util.concurrent.atomic.AtomicReference<>();
        if(!id.isEmpty())pending.put(id,slot);
        pool.execute(()->{
            try{
                boolean testing=call.getBoolean("test",false);
                OkHttpClient selected=testing?client(call):active;
                OkHttpClient route=selected.newBuilder()
                    .callTimeout(testing||call.getBoolean("probe",false)?5:12,TimeUnit.SECONDS).build();
                String url=call.getString("url","");
                if(!url.startsWith("https://"))throw new IllegalArgumentException();
                Request.Builder builder=new Request.Builder().url(url);
                org.json.JSONObject headers=call.getData().optJSONObject("headers");
                if(headers==null)headers=new org.json.JSONObject();
                for(Iterator<String> it=headers.keys();it.hasNext();){
                    String name=it.next();
                    builder.header(name,headers.getString(name));
                }
                String method=call.getString("method","GET");
                boolean probe=call.getBoolean("probe",false);
                if(probe)builder.header("Range","bytes=0-511");
                if("POST".equals(method))builder.post(RequestBody.create(MediaType.parse(
                    headers.optString("content-type","application/x-www-form-urlencoded")),call.getString("data","")));
                if("HEAD".equals(method))builder.head();
                Call job=route.newCall(builder.build());
                slot.set(job);
                if(!id.isEmpty()&&pending.get(id)!=slot)job.cancel();
                try(Response response=job.execute()){
                    JSObject result=new JSObject();
                    result.put("status",response.code());
                    if(probe){
                        String type=response.header("Content-Type","");
                        result.put("playable",response.isSuccessful()&&response.body()!=null
                            &&!type.startsWith("text/")&&!type.contains("json")&&response.body().source().request(1));
                    }else result.put("data",response.body()==null?"":response.body().string());
                    call.resolve(result);
                }
            }catch(Exception e){call.reject("Нет соединения с музыкальным сервисом",e);}
            finally{if(!id.isEmpty())pending.remove(id,slot);}
        });
    }
}
