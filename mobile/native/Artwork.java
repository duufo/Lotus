package com.lotuscloud.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import android.os.Handler;
import android.util.Base64;
import android.util.LruCache;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import okhttp3.Call;
import okhttp3.Request;
import okhttp3.Response;

// Owned by Playback. Only the main thread may change the visible bitmap.
final class Artwork {
    private static final int LIMIT=6*1024*1024;
    private static final int EDGE=256;
    // The plugin and service share a process. Never put base64 images in Binder parcels.
    private static final LruCache<String,String> inline=new LruCache<>(LIMIT*2){
        @Override protected int sizeOf(String key,String value){return value.length();}
    };
    static void attach(Intent intent,String source){
        if(source.startsWith("data:image/") && source.length()<=LIMIT*4/3+128){
            String key=UUID.randomUUID().toString();
            inline.put(key,source);
            intent.putExtra("inlineArt",key);
        }else if(source.length()<=8192 && (source.startsWith("https://")||source.startsWith("http://"))){
            intent.putExtra("coverUrl",source);
        }
    }

    private final Handler main;
    private final Runnable changed;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final LruCache<String,Bitmap> recent=new LruCache<>(8);
    private volatile int generation;
    private Call pending;
    private boolean embeddedQueued;
    Bitmap bitmap;

    Artwork(Handler main,Runnable changed){this.main=main;this.changed=changed;}

    private void reset(){
        generation++;
        if(pending!=null)pending.cancel();
        pending=null;
        embeddedQueued=false;
        bitmap=null;
    }
    void close(){
        reset();
        worker.shutdownNow();
        recent.evictAll();
    }
    void load(Intent intent){
        reset();
        int token=generation;
        String key=intent.getStringExtra("inlineArt");
        String url=intent.getStringExtra("coverUrl");
        if(key!=null){
            String data=inline.remove(key);
            if(data!=null)worker.execute(()->{
                if(token!=generation)return;
                int start=data.indexOf(";base64,");
                if(start<0)return;
                try{decode(token,Base64.decode(data.substring(start+8),Base64.DEFAULT),null,true);}
                catch(IllegalArgumentException ignored){}
            });
        }else if(url!=null){
            bitmap=recent.get(url);
            if(bitmap!=null)return;
            try{
                Request request=new Request.Builder().url(url).header("Accept","image/*").build();
                Call call=MusicNetwork.active.newCall(request);
                call.timeout().timeout(12,TimeUnit.SECONDS);
                pending=call;
                worker.execute(()->download(token,url,call));
            }catch(IllegalArgumentException ignored){}
        }
    }
    private void download(int token,String url,Call call){
        if(token!=generation)return;
        try(Response r=call.execute()){
            if(!r.isSuccessful()||r.body()==null||r.body().contentLength()>LIMIT)return;
            InputStream in=r.body().byteStream();
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            byte[] chunk=new byte[16384];
            for(int n;(n=in.read(chunk))!=-1;){
                if(token!=generation||bytes.size()+n>LIMIT)return;
                bytes.write(chunk,0,n);
            }
            decode(token,bytes.toByteArray(),url,true);
        }catch(java.io.IOException|RuntimeException ignored){/* Artwork must never interrupt playback. */}
    }
    void embedded(byte[] data){
        if(data==null||data.length>LIMIT||embeddedQueued||bitmap!=null)return;
        embeddedQueued=true;
        int token=generation;
        worker.execute(()->decode(token,data,null,false));
    }
    private void decode(int token,byte[] bytes,String url,boolean primary){
        if(token!=generation||bytes.length>LIMIT)return;
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        int size=Math.max(opts.outWidth,opts.outHeight);
        if(opts.outWidth<=0||opts.outHeight<=0||size>32768)return;
        opts.inJustDecodeBounds=false;
        opts.inSampleSize=1;
        while(size/opts.inSampleSize>EDGE*2)opts.inSampleSize*=2;
        Bitmap raw=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if(raw==null||token!=generation)return;
        int side=Math.min(raw.getWidth(),raw.getHeight());
        Bitmap crop=Bitmap.createBitmap(raw,(raw.getWidth()-side)/2,(raw.getHeight()-side)/2,side,side);
        Bitmap square=Bitmap.createScaledBitmap(crop,EDGE,EDGE,true);
        main.post(()->{
            if(token!=generation||(!primary&&bitmap!=null))return;
            if(url!=null)recent.put(url,square);
            bitmap=square;
            changed.run();
        });
    }
}
