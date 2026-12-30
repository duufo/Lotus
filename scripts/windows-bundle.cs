using System;
using System.IO;
using System.Drawing;
using System.Collections.Generic;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyVersion("2.1.0.0")]
[assembly: AssemblyFileVersion("2.1.0.0")]
[assembly: AssemblyInformationalVersion("2.1.0")]
[assembly: AssemblyProduct("Lotus")]
class LotusBundle {
    [System.Runtime.InteropServices.DllImport("shell32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    static extern void SHChangeNotify(int change,uint flags,string path,IntPtr other);
    const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LotusCloud.Local";
    static string Link(Environment.SpecialFolder folder) {
        return Path.Combine(Environment.GetFolderPath(folder),"Lotus.lnk");
    }
    static Stream Resource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
    static bool Confirm(string message) {
        return MessageBox.Show(message,"Lotus 2.1.0",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes;
    }
    [STAThread] static int Main() {
        Application.EnableVisualStyles();
        try {
#if REMOVE
            string root=AppDomain.CurrentDomain.BaseDirectory;
            if(!Confirm("Удалить Lotus? Профиль и медиатека сохранятся.")) return 0;
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            foreach(var folder in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}) {
                string link=Link(folder);
                if(File.Exists(link) && shell.CreateShortcut(link).TargetPath==Path.Combine(root,"Lotus.exe")) File.Delete(link);
            }
            using(var reader=new StreamReader(Resource("files"))) {
                string file;
                while((file=reader.ReadLine())!=null) File.Delete(Path.Combine(root,file));
            }
            Registry.CurrentUser.DeleteSubKeyTree(Key,false);
            MessageBox.Show("Lotus удалён. Оставшийся файл Uninstall.exe можно удалить.","Lotus");
#else
#if SETUP
            string initial=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Lotus");
            using(var old=Registry.CurrentUser.OpenSubKey(Key)){
                string icon=old==null?null:old.GetValue("DisplayIcon") as string;
                if(File.Exists(icon)) initial=Path.GetDirectoryName(icon);
            }
            string destination;
            bool desktopShortcut;
            using(var ui=new Form{Text="Установка Lotus 2.1.0",ClientSize=new Size(604,392),Font=new Font("Segoe UI",9),StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog}){
                ui.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                var page=new Panel{BackColor=Color.White,Size=new Size(604,330)};
                var ribbon=new Panel{BackColor=Color.FromArgb(15,15,20),Size=new Size(148,330)};
                ribbon.Controls.Add(new PictureBox{Location=new Point(28,92),Size=new Size(92,92),Image=new Icon(ui.Icon,128,128).ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom});
                ribbon.Controls.Add(new Label{Text="Lotus",TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Segoe UI",15,FontStyle.Bold),ForeColor=Color.White,Bounds=new Rectangle(0,191,148,34)});
                ribbon.Controls.Add(new Label{Text="2.1.0    /    x64",TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.Silver,Bounds=new Rectangle(0,227,148,24)});
                var title=new Label{Font=new Font("Segoe UI",15,FontStyle.Bold),Bounds=new Rectangle(173,26,408,68)};
                var body=new Label{Bounds=new Rectangle(175,96,405,88),Font=new Font("Segoe UI",10)};
                var folder=new TextBox{Text=initial,ReadOnly=true,Bounds=new Rectangle(175,185,305,27)};
                var browse=new Button{Text="Обзор…",Bounds=new Rectangle(488,182,88,29)};
                var shortcutOption=new CheckBox{Text="Создать ярлык на рабочем столе",Checked=true,Bounds=new Rectangle(175,232,396,28)};
                var next=new Button{Bounds=new Rectangle(364,347,118,29)};
                var back=new Button{Text="< Назад",Bounds=new Rectangle(266,347,92,29)};
                var cancel=new Button{Text="Отмена",Bounds=new Rectangle(490,347,94,29),DialogResult=DialogResult.Cancel};
                bool choosing=false;
                Action display=()=>{
                    bool update=File.Exists(Path.Combine(folder.Text,"LotusCloud.exe")) || File.Exists(Path.Combine(folder.Text,"Lotus.exe"));
                    title.Text=choosing?"Выбор папки установки":"Мастер установки\r\nLotus 2.1.0";
                    body.Text=choosing?(update?"В этой папке уже установлен Lotus. Мастер обновит приложение и сохранит вашу медиатеку.":"Выберите папку программы. Для установки потребуется около 450 МБ свободного места."):"Мастер установит Lotus для текущего пользователя Windows.\r\n\r\nПеред продолжением закройте плеер, в том числе в области уведомлений.";
                    body.Height=choosing?82:176;
                    folder.Visible=browse.Visible=shortcutOption.Visible=back.Enabled=choosing;
                    next.Text=choosing?(update?"Обновить":"Установить"):"Далее >";
                };
                browse.Click+=(sender,e)=>{using(var dialog=new FolderBrowserDialog{SelectedPath=folder.Text}){
                    if(dialog.ShowDialog()==DialogResult.OK){
                        folder.Text=String.Equals(Path.GetFileName(dialog.SelectedPath),"Lotus",StringComparison.OrdinalIgnoreCase)?dialog.SelectedPath:Path.Combine(dialog.SelectedPath,"Lotus");
                        display();
                    }
                }};
                back.Click+=(sender,e)=>{choosing=false;display();};
                next.Click+=(sender,e)=>{
                    if(!choosing){choosing=true;display();return;}
                    if(Process.GetProcessesByName("Lotus").Length>0 || Process.GetProcessesByName("LotusCloud").Length>0){
                       MessageBox.Show(ui,"Закройте Lotus и повторите попытку.","Приложение запущено",MessageBoxButtons.OK,MessageBoxIcon.Information);
                       return;
                    }
                    ui.DialogResult=DialogResult.OK;
                };
                page.Controls.AddRange(new Control[]{ribbon,title,body,folder,browse,shortcutOption});
                ui.Controls.AddRange(new Control[]{page,back,next,cancel});
                ui.AcceptButton=next;ui.CancelButton=cancel;display();
                if(ui.ShowDialog()!=DialogResult.OK)return 0;
                destination=Path.GetFullPath(folder.Text.Trim()).TrimEnd(Path.DirectorySeparatorChar);
                desktopShortcut=shortcutOption.Checked;
            }
            if(destination.Length<4 || !Path.IsPathRooted(destination)) throw new IOException("Выберите папку программы.");
            if(Directory.Exists(destination) && Directory.GetFileSystemEntries(destination).Length>0 &&
               !((File.Exists(Path.Combine(destination,"Lotus.exe")) || File.Exists(Path.Combine(destination,"LotusCloud.exe"))) && File.Exists(Path.Combine(destination,"resources","app.asar"))))
                throw new IOException("Выберите пустую папку или папку установленного Lotus.");
            string root=destination+".stage-"+Guid.NewGuid().ToString("N");
#else
            string root=Path.Combine(Path.GetTempPath(),"Lotus-"+Guid.NewGuid().ToString("N"));
            try {
#endif
            using(var progress=new Form{Text="Lotus 2.1.0",Width=390,Height=94,StartPosition=FormStartPosition.CenterScreen,ControlBox=false,FormBorderStyle=FormBorderStyle.FixedDialog})
            using(var zip=new ZipArchive(Resource("payload"),ZipArchiveMode.Read)){
                var bar=new ProgressBar{Dock=DockStyle.Fill,Maximum=zip.Entries.Count};
                progress.Controls.Add(bar);progress.Show();
                Directory.CreateDirectory(root);
                foreach(var entry in zip.Entries) {
                    var path=Path.GetFullPath(Path.Combine(root,entry.FullName));
                    if(!path.StartsWith(root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException();
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    if(entry.Name.Length>0) entry.ExtractToFile(path);
                    bar.Value++; Application.DoEvents();
                }
            }
            string exe=Path.Combine(root,"Lotus.exe");
#if SETUP
            string uninstall=Path.Combine(root,"Uninstall.exe");
            using(var src=Resource("remove")) using(var dst=File.Create(uninstall)) src.CopyTo(dst);
            Directory.CreateDirectory(destination);
            var saved=new Stack<string>();
            var installed=new Stack<string>();
            var backup=root+".old";
            try {
                foreach(var file in Directory.GetFiles(root,"*",SearchOption.AllDirectories)){
                    var rel=file.Substring(root.Length+1);
                    var target=Path.Combine(destination,rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    if(File.Exists(target)){
                        var oldFile=Path.Combine(backup,rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(oldFile));
                        File.Move(target,oldFile);
                        saved.Push(rel);
                    }
                    File.Move(file,target);
                    installed.Push(target);
                }
            } catch {
                foreach(var file in installed)File.Delete(file);
                foreach(var rel in saved)File.Move(Path.Combine(backup,rel),Path.Combine(destination,rel));
                throw new IOException("Закройте Lotus, включая значок в трее, и повторите установку.");
            } finally {Directory.Delete(root,true);}
            if(Directory.Exists(backup))Directory.Delete(backup,true);
            root=destination;
            exe=Path.Combine(root,"Lotus.exe");
            uninstall=Path.Combine(root,"Uninstall.exe");
            using(var key=Registry.CurrentUser.CreateSubKey(Key)){
                key.SetValue("InstallLocation",root);key.SetValue("Publisher","Lotus");
                key.SetValue("DisplayName","Lotus");key.SetValue("DisplayVersion","2.1.0");
                key.SetValue("DisplayIcon",exe);key.SetValue("UninstallString","\""+uninstall+"\"");
            }
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            foreach(var folder in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}){
                if(!desktopShortcut && folder==Environment.SpecialFolder.DesktopDirectory)continue;
                string legacyLink=Path.Combine(Environment.GetFolderPath(folder),"LotusCloud.lnk");
                if(File.Exists(legacyLink) && shell.CreateShortcut(legacyLink).TargetPath==Path.Combine(root,"LotusCloud.exe")){
                    dynamic previous=shell.CreateShortcut(legacyLink);
                    previous.TargetPath=exe;previous.WorkingDirectory=root;previous.Save();
                    if(!File.Exists(Link(folder)))File.Move(legacyLink,Link(folder));
                }
                dynamic shortcut=shell.CreateShortcut(Link(folder));
                shortcut.TargetPath=exe;shortcut.WorkingDirectory=root;shortcut.IconLocation=Path.Combine(root,"Lotus-ASCII.ico")+",0";shortcut.Save();
                SHChangeNotify(0x2000,5,Link(folder),IntPtr.Zero);
            }
            using(var done=new Form{Text="Установка Lotus",ClientSize=new Size(450,185),Font=new Font("Segoe UI",10),FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,StartPosition=FormStartPosition.CenterScreen}){
                done.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                var launch=new CheckBox{Text="Запустить Lotus",Checked=true,Bounds=new Rectangle(26,74,360,32)};
                var finish=new Button{Text="Готово",DialogResult=DialogResult.OK,Bounds=new Rectangle(318,128,100,32)};
                done.Controls.AddRange(new Control[]{new Label{Text="Lotus 2.1.0 установлен",Font=new Font("Segoe UI",15,FontStyle.Bold),Bounds=new Rectangle(22,22,410,40)},launch,finish});
                done.AcceptButton=finish;
                if(done.ShowDialog()!=DialogResult.OK||!launch.Checked)return 0;
            }
#endif
            using(var player=Process.Start(new ProcessStartInfo(exe){WorkingDirectory=root,UseShellExecute=false})){
#if !SETUP
                player.WaitForExit();return player.ExitCode;
#endif
            }
#if !SETUP
            } finally {try {if(Directory.Exists(root)) Directory.Delete(root,true);}catch(IOException){}}
#endif
#endif
#if SETUP || REMOVE
            return 0;
#endif
        } catch(Exception e){MessageBox.Show(e.Message,"Lotus",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
