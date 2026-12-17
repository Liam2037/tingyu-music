// Tingyu Music installer bootstrapper.
//
// The NSIS payload needs a writable TEMP directory. Some managed desktop
// environments (and a few locked-down Windows setups) hand child processes a
// TEMP with restrictive ACLs, which makes NSIS abort with "Error writing
// temporary file". This launcher extracts the NSIS payload into its own
// writable directory, points the child's TEMP/TMP there, forwards all
// arguments, waits for the installer, and cleans up afterwards.
//
// During an in-app update the updater sets TINGYU_UPDATE_WAIT_PID and
// TINGYU_UPDATE_RESTART_EXE. The launcher then waits for the old app process
// to exit before silently installing (so no file is locked), and starts the
// freshly installed executable again after a successful install.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("听屿音乐安装程序")]
[assembly: AssemblyDescription("听屿音乐 — NAS 无损音乐播放器安装程序")]
[assembly: AssemblyProduct("听屿音乐")]
[assembly: AssemblyCompany("Tingyu Music")]
[assembly: AssemblyCopyright("© 2026 Tingyu Music")]
[assembly: AssemblyVersion("{{VERSION4}}")]
[assembly: AssemblyFileVersion("{{VERSION4}}")]
[assembly: AssemblyInformationalVersion("{{VERSION}}")]

namespace TingyuMusic.SetupLauncher
{
    internal static class Program
    {
        private const string PayloadResource = "TingyuMusic.SetupPayload.exe";

        [STAThread]
        private static int Main(string[] args)
        {
            string workDir = null;
            string restartExe = GetEnvironmentValue("TINGYU_UPDATE_RESTART_EXE");
            try
            {
                workDir = PrepareWorkDirectory();
                string payload = Path.Combine(workDir, "TingyuMusicPayload.exe");
                ExtractPayload(payload);

                if (!WaitForPreviousApp())
                {
                    MessageBox.Show(
                        "听屿音乐仍在运行，更新还没有开始。\n\n请先完全退出听屿音乐，然后重新打开软件更新，或重新运行安装包。",
                        "听屿音乐", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return 1;
                }

                ProcessStartInfo start = new ProcessStartInfo();
                start.FileName = payload;
                start.Arguments = JoinArguments(args);
                start.WorkingDirectory = workDir;
                start.UseShellExecute = false;
                // Both variables matter: GetTempPath checks TMP before TEMP.
                start.EnvironmentVariables["TEMP"] = workDir;
                start.EnvironmentVariables["TMP"] = workDir;

                Process process = Process.Start(start);
                if (process == null) throw new InvalidOperationException("无法启动安装程序。");
                process.WaitForExit();

                if (!string.IsNullOrEmpty(restartExe))
                {
                    if (process.ExitCode == 0)
                    {
                        TryRelaunch(restartExe);
                    }
                    else
                    {
                        MessageBox.Show(
                            "听屿音乐自动更新没有完成，原来的版本仍然可以使用。\n\n请重新打开听屿音乐后重试，或前往下载页手动安装最新版本。",
                            "听屿音乐", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                }
                return process.ExitCode;
            }
            catch (Exception ex)
            {
                try
                {
                    MessageBox.Show(
                        "听屿音乐安装程序无法启动。\n\n" + ex.Message + "\n\n请重新下载安装包后再试。",
                        "听屿音乐", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                catch { }
                return 1;
            }
            finally
            {
                TryCleanup(workDir);
            }
        }

        private static string GetEnvironmentValue(string name)
        {
            try { return Environment.GetEnvironmentVariable(name) ?? string.Empty; }
            catch { return string.Empty; }
        }

        // The updater launches this bootstrapper detached, then the main app
        // quits. Wait for that PID (and a short grace period for Chromium's
        // helper processes) before NSIS tries to overwrite locked files.
        private static bool WaitForPreviousApp()
        {
            string raw = GetEnvironmentValue("TINGYU_UPDATE_WAIT_PID");
            int pid;
            if (string.IsNullOrEmpty(raw) || !int.TryParse(raw, out pid) || pid <= 0) return true;
            try
            {
                Process previous = Process.GetProcessById(pid);
                if (!previous.WaitForExit(30000)) return false;
            }
            catch (ArgumentException)
            {
                // The old process already exited.
            }
            catch
            {
                return false;
            }
            Thread.Sleep(450);
            return true;
        }

        private static void TryRelaunch(string exePath)
        {
            try
            {
                if (!File.Exists(exePath)) return;
                ProcessStartInfo relaunch = new ProcessStartInfo();
                relaunch.FileName = exePath;
                relaunch.WorkingDirectory = Path.GetDirectoryName(exePath);
                relaunch.UseShellExecute = true;
                Process.Start(relaunch);
            }
            catch
            {
                try
                {
                    MessageBox.Show(
                        "听屿音乐已更新完成，但没能自动重新打开。\n\n请手动启动听屿音乐。",
                        "听屿音乐", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                catch { }
            }
        }

        private static void ExtractPayload(string payloadPath)
        {
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream(PayloadResource))
            {
                if (input == null) throw new InvalidOperationException("安装包资源不完整（找不到内部安装程序）。");
                using (FileStream output = new FileStream(payloadPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    byte[] buffer = new byte[1024 * 1024];
                    int read;
                    while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        output.Write(buffer, 0, read);
                    }
                    output.Flush();
                }
            }
        }

        private static string PrepareWorkDirectory()
        {
            string[] roots = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "TingyuMusicSetup"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonDocuments), "TingyuMusicSetup"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TingyuMusicSetup"),
            };

            string id = "run-" + Process.GetCurrentProcess().Id + "-" + DateTime.UtcNow.Ticks;
            foreach (string root in roots)
            {
                try
                {
                    if (string.IsNullOrEmpty(root)) continue;
                    Directory.CreateDirectory(root);
                    string dir = Path.Combine(root, id);
                    Directory.CreateDirectory(dir);
                    string probe = Path.Combine(dir, "write-test.tmp");
                    File.WriteAllText(probe, "ok");
                    File.Delete(probe);
                    return dir;
                }
                catch { }
            }

            // Last resort: next to the launcher itself (for portable/zip usage).
            try
            {
                string exeDir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
                if (!string.IsNullOrEmpty(exeDir))
                {
                    string dir = Path.Combine(exeDir, id);
                    Directory.CreateDirectory(dir);
                    return dir;
                }
            }
            catch { }

            throw new InvalidOperationException("找不到可写的临时目录。请确认当前用户可以对 C:\\ProgramData 或用户应用数据目录写入。");
        }

        private static void TryCleanup(string dir)
        {
            if (string.IsNullOrEmpty(dir)) return;
            for (int attempt = 0; attempt < 6; attempt++)
            {
                try
                {
                    if (Directory.Exists(dir)) Directory.Delete(dir, true);
                    try
                    {
                        string parent = Path.GetDirectoryName(dir);
                        if (!string.IsNullOrEmpty(parent) && Directory.Exists(parent) && Directory.GetFileSystemEntries(parent).Length == 0)
                        {
                            Directory.Delete(parent, false);
                        }
                    }
                    catch { }
                    return;
                }
                catch
                {
                    Thread.Sleep(350);
                }
            }
        }

        private static string JoinArguments(string[] args)
        {
            if (args == null || args.Length == 0) return string.Empty;
            StringBuilder builder = new StringBuilder();
            for (int i = 0; i < args.Length; i++)
            {
                if (i > 0) builder.Append(' ');
                builder.Append(QuoteArgument(args[i]));
            }
            return builder.ToString();
        }

        private static string QuoteArgument(string arg)
        {
            if (arg == null) return "\"\"";
            if (arg.Length > 0 && arg.IndexOfAny(new char[] { ' ', '\t', '"' }) < 0) return arg;
            StringBuilder builder = new StringBuilder();
            builder.Append('"');
            int backslashes = 0;
            foreach (char c in arg)
            {
                if (c == '\\')
                {
                    backslashes++;
                }
                else if (c == '"')
                {
                    builder.Append('\\', backslashes * 2 + 1);
                    builder.Append('"');
                    backslashes = 0;
                }
                else
                {
                    builder.Append('\\', backslashes);
                    backslashes = 0;
                    builder.Append(c);
                }
            }
            builder.Append('\\', backslashes * 2);
            builder.Append('"');
            return builder.ToString();
        }
    }
}
