using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class ChronosWindow : Form {
    private readonly WebView2 view = new WebView2();
    private Process service;
    private Uri origin;
    private readonly string archive = Environment.GetEnvironmentVariable("CHRONOS_DATA") ??
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Chronos Empires");

    public ChronosWindow() {
        Text = "Chronos: Empires of History";
        BackColor = Color.FromArgb(22,33,37);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(760,540);
        ClientSize = new Size(Math.Min(1600,Screen.PrimaryScreen.WorkingArea.Width-40),Math.Min(900,Screen.PrimaryScreen.WorkingArea.Height-60));
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Shown += async delegate { await Boot(); };
        FormClosed += delegate { StopService(); };
    }
    private async Task Boot() {
        try {
            var root = AppDomain.CurrentDomain.BaseDirectory;
            var script = Path.Combine(root,"app","server","start.mjs");
            var info = new ProcessStartInfo(Path.Combine(root,"app","runtime","node.exe"),"\""+script+"\" --native");
            info.WorkingDirectory = root;
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.RedirectStandardInput = true;
            info.RedirectStandardOutput = true;
            service = Process.Start(info);
            var read = service.StandardOutput.ReadLineAsync();
            if(await Task.WhenAny(read,Task.Delay(15000)) != read) throw new Exception("Локальный архив не ответил.");
            var link = await read;
            if(string.IsNullOrWhiteSpace(link)) throw new Exception("Не удалось открыть локальную базу данных.");
            origin = new Uri(link);
            if(origin.Scheme!="http" || origin.Host!="127.0.0.1") throw new Exception("Неверный адрес локального архива.");
            var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(archive,"WebView"));
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.NewWindowRequested += (s,e)=>{e.Handled=true;};
            core.NavigationStarting += (s,e)=>{Uri dest;if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out dest) || dest.GetLeftPart(UriPartial.Authority)!=origin.GetLeftPart(UriPartial.Authority)) e.Cancel=true;};
            core.WebMessageReceived += OnMessage;
            core.Navigate(link);
        }catch(Exception ex){
            if(!IsDisposed)MessageBox.Show(this,"Не удалось открыть Chronos. Проверьте наличие Microsoft Edge WebView2 Runtime.\n\n"+ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Error);
            Close();
        }
    }
    private void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(new Uri(e.Source).GetLeftPart(UriPartial.Authority)!=origin.GetLeftPart(UriPartial.Authority))return;
        try{
            var data = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(e.TryGetWebMessageAsString());
            if((string)data["action"]=="exit"){Close();return;}
            if((string)data["action"]!="settings")return;
            var prefs=(Dictionary<string,object>)data["data"];
            bool full=(bool)prefs["fullscreen"];
            var bounds=Screen.FromControl(this).WorkingArea;
            var size=((string)prefs["resolution"]).Split('×');
            WindowState=FormWindowState.Normal;
            FormBorderStyle=full?FormBorderStyle.None:FormBorderStyle.Sizable;
            if(full){Bounds=Screen.FromControl(this).Bounds;WindowState=FormWindowState.Maximized;}
            else{int wide=int.Parse(size[0]),high=int.Parse(size[1]);ClientSize=new Size(Math.Min(wide,bounds.Width-22),Math.Min(high,bounds.Height-48));CenterToScreen();}
        }catch(ArgumentException){}catch(FormatException){}
    }
    private void StopService(){
        if(service==null)return;
        try{service.StandardInput.Close();if(!service.WaitForExit(2000))service.Kill();}catch(InvalidOperationException){}
        service.Dispose();
    }
    [STAThread]
    public static void Main(){
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new ChronosWindow());
    }
}

