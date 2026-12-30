package com.lotuscloud.app;

import android.os.SystemClock;
import androidx.media3.common.C;
import androidx.media3.exoplayer.audio.TeeAudioProcessor;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

// Analyse a read-only copy of decoded PCM. No microphone or second audio stream.
final class Spectrum implements TeeAudioProcessor.AudioBufferSink {
    static volatile boolean enabled;
    private static final int N=1024, BANDS=24;
    private final double[] window=new double[N], samples=new double[N], coeff=new double[BANDS];
    private int stride;
    private long next;
    Spectrum(){
        for(int i=0;i<N;i++)window[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));
    }
    @Override public void flush(int rate,int channels,int encoding){
        stride=encoding==C.ENCODING_PCM_16BIT?channels*2:0;
        for(int k=0;k<BANDS;k++){
            double hz=Math.min(rate*.45,60*Math.pow(200,k/(BANDS-1.0)));
            coeff[k]=2*Math.cos(2*Math.PI*hz/rate);
        }
    }
    @Override public void handleBuffer(ByteBuffer data){
        if(!enabled||stride<=0||data.remaining()<stride*64)return;
        long now=SystemClock.elapsedRealtime();
        if(now<next)return;
        next=now+42;
        ByteBuffer pcm=data.duplicate().order(ByteOrder.LITTLE_ENDIAN);
        int n=Math.min(N,pcm.remaining()/stride);
        for(int i=0;i<n;i++){
            int pos=pcm.position()+i*stride;
            double sum=0;
            for(int j=0;j<stride;j+=2)sum+=pcm.getShort(pos+j);
            samples[i]=sum/(16384*stride)*window[i*(N-1)/(n-1)];
        }
        org.json.JSONArray levels=new org.json.JSONArray();
        for(double c:coeff){
            double a=0,b=0;
            for(int i=0;i<n;i++){double v=samples[i]+c*a-b;b=a;a=v;}
            double amplitude=Math.sqrt(Math.max(0,a*a+b*b-c*a*b))/n;
            levels.put((int)Math.min(255,255*Math.log1p(amplitude*500)/4.3));
        }
        LotusAudio.spectrum(levels);
    }
}
