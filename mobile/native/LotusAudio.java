package com.lotuscloud.app;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name="LotusAudio")
public class LotusAudio extends Plugin {
    static WeakReference<LotusAudio> current = new WeakReference<>(null);
    @Override public void load() { current = new WeakReference<>(this); }
    private static volatile androidx.core.graphics.Insets cutout=androidx.core.graphics.Insets.NONE;
    private static volatile int dockBottom;
    static void updateCutout(androidx.core.graphics.Insets next,int nextDockBottom){
        if(next.equals(cutout)&&nextDockBottom==dockBottom)return;
        dockBottom=nextDockBottom;
        cutout=next;
        LotusAudio target=current.get();
        if(target!=null)target.notifyListeners("cutout",target.cutoutData());
    }
    private JSObject cutoutData(){
        JSObject data=new JSObject();
        float density=getContext().getResources().getDisplayMetrics().density;
        data.put("top",cutout.top/density);
        data.put("bottom",cutout.bottom/density);
        data.put("dockBottom",dockBottom/density);
        data.put("left",cutout.left/density);
        data.put("right",cutout.right/density);
        return data;
    }
    @PluginMethod public void getCutout(PluginCall call){call.resolve(cutoutData());}
    @PluginMethod public void setBarTheme(PluginCall call){
        boolean light=Boolean.TRUE.equals(call.getBoolean("light"));
        getActivity().runOnUiThread(()->{
            android.view.Window window=getActivity().getWindow();
            androidx.core.view.WindowInsetsControllerCompat bars=androidx.core.view.WindowCompat.getInsetsController(window,window.getDecorView());
            bars.setAppearanceLightStatusBars(light);
            bars.setAppearanceLightNavigationBars(light);
            call.resolve();
        });
    }
    @PluginMethod public void watchSpectrum(PluginCall call){
        Spectrum.enabled=call.getBoolean("enabled",false);
        call.resolve();
    }
    @Override protected void handleOnDestroy(){Spectrum.enabled=false;super.handleOnDestroy();}
    static void spectrum(org.json.JSONArray values){
        LotusAudio target=current.get();
        if(target==null)return;
        JSObject data=new JSObject();
        data.put("values",values);
        target.notifyListeners("spectrum",data);
    }
    static void send(String id, String event, long position, long duration, int code) {
        LotusAudio target=current.get();
        if(target==null)return;
        JSObject data=new JSObject();
        data.put("id",id);data.put("event",event);data.put("code",code);
        data.put("position",position);data.put("duration",duration);
        target.notifyListeners("state",data);
    }
    @PluginMethod public void cacheAudio(PluginCall call){ MusicNetwork.cacheAudio(call,getContext()); }
    @PluginMethod public void route(PluginCall call){
        try {
            okhttp3.OkHttpClient client=MusicNetwork.client(call);
            if(!call.getBoolean("test",false)) MusicNetwork.activate(client);
            call.resolve();
        }catch(Exception e){ call.reject("Некорректный адрес прокси",e); }
    }
    @PluginMethod public void cancelRequest(PluginCall call){ MusicNetwork.cancelRequest(call); }
    @PluginMethod public void request(PluginCall call){ MusicNetwork.request(call); }
    @PluginMethod public void control(PluginCall call) {
        String command=call.getString("command","");
        Intent i=new Intent(getContext(),Playback.class).setAction(command);
        for(String key:new String[]{"id","url","title","artist"})i.putExtra(key,call.getString(key,""));
        if("load".equals(command))Artwork.attach(i,call.getString("artwork",""));
        org.json.JSONObject headers=call.getData().optJSONObject("headers");
        if(headers!=null){
            android.os.Bundle safe=new android.os.Bundle();
            for(String key:new String[]{"User-Agent","X-YouTube-Client-Name","X-YouTube-Client-Version","X-Goog-Visitor-Id"}){
                if(headers.has(key))safe.putString(key,headers.optString(key));
            }
            i.putExtra("headers",safe);
        }
        org.json.JSONArray bands=call.getData().optJSONArray("bands");
        if(bands!=null && bands.length()==10){
            float[] gains=new float[10];
            for(int j=0;j<10;j++) gains[j]=(float)Math.max(-12,Math.min(12,bands.optDouble(j,0)));
            i.putExtra("bands",gains);
        }
        i.putExtra("tempo",call.getData().optDouble("tempo",1d));
        i.putExtra("value",call.getData().optDouble("value",1d));
        i.putExtra("hls",call.getData().optBoolean("hls",false));
        i.putExtra("keep",call.getData().optBoolean("keep",true));
        i.putExtra("skipSilence",call.getData().optBoolean("skipSilence",false));
        i.putExtra("normalize",call.getData().optBoolean("normalize",false));
        try {
            if(Build.VERSION.SDK_INT>=26 && command.equals("load"))getContext().startForegroundService(i);
            else getContext().startService(i);
            call.resolve();
        } catch(Exception e){call.reject("Не удалось запустить звук",e);}
    }
}
