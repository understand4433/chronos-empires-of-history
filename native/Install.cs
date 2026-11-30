using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
internal static class Installer {
    [STAThread] public static void Main(string[] args){
        var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Chronos Empires","0.4.0");
        bool verify=args.Length==2 && args[0]=="--test-install";
        if(verify)root=Path.GetFullPath(args[1]);
        if(!verify && MessageBox.Show("Установить Chronos: Empires of History в папку\n"+root+"?","Chronos · Установка",MessageBoxButtons.OKCancel,MessageBoxIcon.Question)!=DialogResult.OK)return;
        try{
            Directory.CreateDirectory(root);
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Chronos.zip"))
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
                foreach(var entry in zip.Entries){
                    var path=Path.GetFullPath(Path.Combine(root,entry.FullName));
                    if(!path.StartsWith(root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Некорректный путь в архиве");
                    if(entry.Name.Length==0){Directory.CreateDirectory(path);continue;}
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
                    try{using(var input=entry.Open())using(var output=File.Create(temp))input.CopyTo(output);
                        if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
                    }finally{if(File.Exists(temp))File.Delete(temp);}
                }
            }
            var type=Type.GetTypeFromProgID("WScript.Shell");dynamic shell=Activator.CreateInstance(type);
            var shortcutRoot=verify?Path.Combine(root,"test-start-menu"):Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            Directory.CreateDirectory(shortcutRoot);
            var shortcut=Path.Combine(shortcutRoot,"Chronos - Empires of History.lnk");
            dynamic link=shell.CreateShortcut(shortcut);link.TargetPath=Path.Combine(root,"Chronos.exe");link.WorkingDirectory=root;link.Save();
            if(verify){dynamic saved=shell.CreateShortcut(shortcut);if(!String.Equals((string)saved.TargetPath,Path.Combine(root,"Chronos.exe"),StringComparison.OrdinalIgnoreCase))throw new IOException("Неверная цель ярлыка");return;}
            if(MessageBox.Show("Игра установлена. Запустить сейчас?","Chronos",MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)Process.Start(Path.Combine(root,"Chronos.exe"));
        }catch(Exception ex){if(!verify)MessageBox.Show(ex.Message,"Ошибка установки",MessageBoxButtons.OK,MessageBoxIcon.Error);Environment.ExitCode=1;}
    }
}

