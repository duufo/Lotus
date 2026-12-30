use tauri::{AppHandle,Manager,WebviewUrl,WebviewWindowBuilder,PhysicalSize,PhysicalPosition};

#[cfg(windows)]
pub fn remove_outline(window:&tauri::WebviewWindow){
    #[link(name="dwmapi")]
    extern "system" { fn DwmSetWindowAttribute(hwnd:*mut std::ffi::c_void, attr:u32, value:*const u32, size:u32)->i32; }
    if let Ok(hwnd)=window.hwnd(){
        // DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE (Windows 11).
        unsafe {
            DwmSetWindowAttribute(hwnd.0 as _,34,&0xfffffffe,4);
            // DWMWA_WINDOW_CORNER_PREFERENCE / DWMWCP_ROUND
            DwmSetWindowAttribute(hwnd.0 as _,33,&2,4);
        }
    }
}

#[tauri::command]
pub async fn overlay_window(app:AppHandle, action:String, w:f64,h:f64,x:f64,y:f64)->Result<(),String>{
    let run=|| -> tauri::Result<()> {
        if action=="dismiss"{if let Some(win)=app.get_webview_window("tray"){win.hide()?}return Ok(())}
        if action=="tray"{return popup(&app,x,y)}
        if action=="exit"{super::request_exit(&app);return Ok(())}
        if action=="restore" {super::show(&app);return Ok(())}
        let existing=app.get_webview_window("overlay");
        if action=="off" {
            if let Some(win)=existing{win.hide()?}
            return Ok(())
        }
        let Some(main)=app.get_webview_window("main") else {return Ok(())};
        let Some(m)=main.current_monitor()?.or(main.primary_monitor()?) else {return Ok(())};
        let area=m.work_area();
        let scale=m.scale_factor();
        let width=(w.clamp(36.,800.)*scale).round().min(area.size.width as f64) as u32;
        let height=(h.clamp(35.,680.)*scale).round().min(area.size.height as f64) as u32;
        let anchor=|v:f64,space:u32|{let a=space as f64;let pad=(12.*scale).min(a/2.);(pad+v.clamp(0.,1.)*(a-pad*2.)).round() as i32};
        let position=PhysicalPosition::new(area.position.x+anchor(x,area.size.width-width),area.position.y+anchor(y,area.size.height-height));
        let win=match existing{
            Some(win)=>win,
            None if action=="on"=>WebviewWindowBuilder::new(&app,"overlay",WebviewUrl::App("index.html#overlay".into()))
              .title("Lotus Mini").visible(false).focused(false).always_on_top(true).skip_taskbar(true)
              .decorations(false).shadow(false).transparent(true).resizable(false).inner_size(w,h).build()?,
            None=>return Ok(())
        };
        win.set_position(position)?;
        win.set_size(PhysicalSize::new(width,height))?;
        if action=="on" && (main.is_minimized()? || !main.is_visible()?){win.show()?}
        Ok(())
    };
    run().map_err(|e|e.to_string())
}

pub fn popup(app:&AppHandle,x:f64,y:f64)->tauri::Result<()>{
 let Some(m)=app.monitor_from_point(x,y)?.or(app.primary_monitor()?) else{return Ok(())};
 let a=m.work_area();
 let scale=m.scale_factor();
 let coord=|p:f64,min:i32,extent:u32,size:f64| (p-size*scale/2.).clamp(min as f64+6.,(min as f64+extent as f64-size*scale-6.).max(min as f64+6.)) as i32;
 const WIDTH:f64=270.;
 const HEIGHT:f64=246.;
 let win=match app.get_webview_window("tray"){
 Some(win)=>win,
 None=>WebviewWindowBuilder::new(app,"tray",WebviewUrl::App("index.html#tray".into())).title("Lotus Tray")
 .visible(false).always_on_top(true).skip_taskbar(true).decorations(false).shadow(false).transparent(true).resizable(false).inner_size(WIDTH,HEIGHT).build()?
 };
 win.set_position(PhysicalPosition::new(coord(x,a.position.x,a.size.width,WIDTH),coord(y,a.position.y,a.size.height,HEIGHT)))?;
 win.show()?;
 win.set_focus()
}
