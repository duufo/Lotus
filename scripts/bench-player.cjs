const { chromium } = require("playwright-core"),
  http = require("node:http"),
  path = require("node:path"),
  fs = require("node:fs");
const { buildSync } = require(process.cwd() + "/node_modules/esbuild");
// Run from the project root on Windows with Chrome and playwright-core.
const target = process.argv[2];
// Model the old link-only response vs. a relay handle. Both modes use synthetic PCM.
const simulation = process.argv[3];
const firstRun = simulation==="first";
const remote = firstRun || simulation === "link-only" || simulation === "relay";
const mock = remote ? "async prefetchStream(t){const r=await this.resolveStream(t);return " + (simulation!=="link-only"?"r":"null") + "}," : "";
if (!target || !target.endsWith(".json") || fs.existsSync(target))
  throw Error("Provide a new .json output path");
const bundle = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {usePlayer} from './src/hooks/usePlayer';
import {playIntent} from './src/hooks/playIntent';
if(${firstRun})window.__TAURI_INTERNALS__={};
const tracks=Array.from({length:6},(_,i)=>({id:'local:'+i,source:'local',artist:'bench',title:String(i),duration:8}));
window.api={async resolveStream(track,priority,quality,retry,signal){
const r=await fetch('/info/'+track.id.split(':')[1],{signal});if(!r.ok)throw Error('http '+r.status);return r.json()},${mock}logAudioError:console.error};
const ctx=new AudioContext({sampleRate:48000});
const base=window.Audio;
window.Audio=class extends base{
 constructor(){
 super();const src=ctx.createMediaElementSource(this),meter=ctx.createScriptProcessor(256,1,1);
 src.connect(meter);meter.connect(ctx.destination);
 this.addEventListener('playing',()=>{window.started=this});
 meter.onaudioprocess=e=>{
 if(!window.pending||window.started!==this)return;
 const data=e.inputBuffer.getChannelData(0);let peak=0;for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
 if(Math.abs(peak-0.8*(window.pending.id+1)*.08)<.009){
 window.done=performance.now()-window.pending.t;window.pending=null;
 }
 };
 }}
function App(){
 const p=usePlayer(t=>{},console.error,{quickStart:${firstRun},autoplay:true,crossfade:false,gapless:true,priority:'soundcloud',quality:'high',normalizeVolume:false,eqBass:0,eqVocal:0,eqTreble:0});
 window.player=p;
 return <button {...playIntent(tracks[0])} id="go" onClick={()=>{ctx.resume();window.started=null;window.done=null;for(const id of window.ids){window.pending={id,t:performance.now()};void p.playTrack(tracks[id],tracks,id)}}}>Play</button>
}
createRoot(document.getElementById('root')).render(<App/>);
`,
  },
  define: { "process.env.NODE_ENV": '"production"' },
  bundle: true,
  write: false,
}).outputFiles[0].contents;
const waves = Array.from({ length: 6 }, (_, i) => {
  const length = 48000 * 8 * 2,
    b = Buffer.alloc(44 + length);
  b.write("RIFF");
  b.writeUInt32LE(length + 36, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24);
  b.writeUInt32LE(96000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(length, 40);
  for (let j = 0; j < length / 2; j++)
    b.writeInt16LE(
      Math.round(32767 * 0.08 * (i + 1) * Math.sin((j * Math.PI) / 48)),
      44 + j * 2,
    );
  return b;
});
let counters;
const server = http.createServer((req, res) => {
  const url = req.url;
  res.setHeader("Cache-Control", "no-store");
  if (url === "/") {
    res.setHeader("Content-Type", "text/html");
    return res.end('<div id="root"></div><script src="/hook.js"></script>');
  }
  if (url === "/hook.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(bundle);
  }
  const id = Number(url.split("/").pop());
  if (!waves[id]) {
    res.writeHead(404);
    return res.end();
  }
  if (url.startsWith("/info/")) {
    counters.info++;
    return res.end(
      JSON.stringify({
        url: "http://127.0.0.1:" + server.address().port + "/audio/" + id,
        via: remote ? "Relay" : "Local",
        cached: !remote,
        cors: true,
        alternates: [],
      }),
    );
  }
  counters.audio++;
  const b = waves[id],
    range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
  const start = Number(range?.[1] || 0),
    end = Math.min(b.length - 1, Number(range?.[2] || b.length - 1));
  res.writeHead(range ? 206 : 200, {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Content-Length": end - start + 1,
    ...(range
      ? { "Content-Range": "bytes " + start + "-" + end + "/" + b.length }
      : {}),
  });
  res.end(b.subarray(start, end + 1));
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const proc = await browser.newBrowserCDPSession();
  const cpu = async () =>
    (await proc.send("SystemInfo.getProcessInfo")).processInfo.reduce(
      (s, x) => s + x.cpuTime,
      0,
    );
  try {
    const rows = [];
    for (const slow of (firstRun?[true]:[false,true]))
      for (let n = 0; n < (firstRun ? 12 : remote ? 3 : 5); n++) {
        counters = { info: 0, audio: 0 };
        const p = await browser.newPage();
        p.on("pageerror", (e) => console.log(e.message));
        const cdp = await p.context().newCDPSession(p);
        await cdp.send("Performance.enable");
        await cdp.send("Network.enable");
        await p.goto("http://127.0.0.1:" + server.address().port);
        await p.waitForSelector("#go");
        if (slow)
          await cdp.send("Network.emulateNetworkConditions", {
            offline: false,
            latency: 120,
            downloadThroughput: 375000,
            uploadThroughput: 125000,
            connectionType: "cellular3g",
          });
        const t = Date.now(),
          before = await cpu(),
          row = { slow };
        let peak = 0;
        if(firstRun){
          row.hoverMs=[0,400,1200,2200][n%4];
          if(row.hoverMs){
            await p.hover("#go");
            await p.waitForTimeout(row.hoverMs);
          }
        }
        for (const [k, ids] of Object.entries(firstRun?{first:[0]}:{
          cold: [0],
          next: [1],
          repeat: [0],
          burst: [2, 3, 4, 5],
        })) {
          await p.evaluate((ids) => {
            window.ids = ids;
            document.querySelector("#go").click();
          }, ids);
          await p.waitForFunction(() => window.done > 0, null, {
            timeout: 8500,
          });
          row[k] = Math.round(await p.evaluate(() => window.done));
          await p.waitForTimeout(firstRun ? 100 : remote ? 1300 : 600);
          peak = Math.max(
            peak,
            (await cdp.send("Performance.getMetrics")).metrics.find(
              (m) => m.name === "JSHeapUsedSize",
            ).value,
          );
        }
        row.cpuMs = Math.round(((await cpu()) - before) * 1000);
        row.wall = Date.now() - t;
        row.heap = +(peak / 1048576).toFixed(2);
        const ids = (await proc.send("SystemInfo.getProcessInfo")).processInfo
          .filter((x) => x.type === "renderer")
          .map((x) => x.id);
        if (!ids.length) throw Error("Chrome renderer not found");
        const memory = require("node:child_process").execFileSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "(Get-Process -Id " +
              ids.join(",") +
              " | Measure-Object WorkingSet64 -Sum).Sum",
          ],
          { windowsHide: true, encoding: "utf8" },
        );
        row.ram = Number(memory) / 1048576;
        Object.assign(row, counters);
        rows.push(row);
        console.log(JSON.stringify(row));
        await p.close();
        fs.writeFileSync(target, JSON.stringify(rows));
      }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
