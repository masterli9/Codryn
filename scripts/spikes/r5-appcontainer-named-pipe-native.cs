// Disposable one-shot Win32 diagnostic; no retry and no Node modification.
using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class R5NamedPipe {
    [DllImport("kernel32.dll", EntryPoint="CreateNamedPipeA", CharSet=CharSet.Ansi, ExactSpelling=true, SetLastError=true)]
    static extern IntPtr CreateNamedPipe(string name,uint access,uint mode,uint instances,uint output,uint input,uint timeout,IntPtr security);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr process,uint access,out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr token,int info,IntPtr value,uint length,out uint required);
    static string Once(string name) {
        // stdin server endpoint: DUPLEX | OVERLAPPED | WRITE_DAC | FIRST_INSTANCE.
        IntPtr handle=CreateNamedPipe(name,0x400C0003,0,1,65536,65536,0,IntPtr.Zero);
        int error=Marshal.GetLastWin32Error(); // immediately, before any other native API
        bool success=handle!=new IntPtr(-1);
        bool closed=!success || CloseHandle(handle);
        return "{\"success\":"+(success?"true":"false")+",\"code\":"+(success?0:error)+",\"closed\":"+(closed?"true":"false")+"}";
    }
    static bool TokenMatches(bool sandbox) {
        IntPtr token=IntPtr.Zero, data=IntPtr.Zero;
        try {
            if(!OpenProcessToken(Process.GetCurrentProcess().Handle,8,out token))return false;
            data=Marshal.AllocHGlobal(4); uint size;
            if(!GetTokenInformation(token,29,data,4,out size))return false;
            if((Marshal.ReadInt32(data)==1)!=sandbox)return false;
            if(!sandbox)return true;
            Marshal.FreeHGlobal(data); data=IntPtr.Zero;
            GetTokenInformation(token,31,IntPtr.Zero,0,out size);
            if(size<IntPtr.Size || size>65536)return false;
            data=Marshal.AllocHGlobal((int)size);
            if(!GetTokenInformation(token,31,data,size,out size))return false;
            IntPtr sid=Marshal.ReadIntPtr(data);
            return sid!=IntPtr.Zero && new SecurityIdentifier(sid).Value==File.ReadAllText("probe-sid.txt").Trim();
        } finally { if(data!=IntPtr.Zero)Marshal.FreeHGlobal(data); if(token!=IntPtr.Zero)CloseHandle(token); }
    }
    public static int Main(string[] args) {
        if(args.Length!=1 || (args[0]!="host" && args[0]!="sandbox"))return 2;
        try {
            bool matches=TokenMatches(args[0]=="sandbox");
            if(!matches)return 3;
            // Same numeric suffix shape as libuv, fresh process and independent namespace.
            string suffix=DateTime.UtcNow.Ticks.ToString()+"-"+Process.GetCurrentProcess().Id.ToString();
            string uv=Once(@"\\?\pipe\uv\"+suffix);
            string local=Once(@"\\.\pipe\LOCAL\uv\"+suffix);
            File.WriteAllText("named-pipe-"+args[0]+".json","{\"tokenMatches\":true,\"uv\":"+uv+",\"local\":"+local+"}");
            return 0;
        } catch { return 4; }
    }
}
