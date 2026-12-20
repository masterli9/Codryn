// Experimental fixture launcher, not a production sandbox.
// API reference: https://learn.microsoft.com/windows/win32/secauthz/implementing-an-appcontainer
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;

public static class R5AppContainerProbe {
    [StructLayout(LayoutKind.Sequential)] struct Security { public int Length; public IntPtr Descriptor; public int Inherit; }
    [StructLayout(LayoutKind.Sequential)] struct Caps { public IntPtr Sid, Capabilities; public uint Count, Reserved; }
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct Startup {
        public int cb; public string reserved, desktop, title; public uint x,y,cx,cy,columns,rows,fill,flags;
        public short show, reservedBytes; public IntPtr reservedPointer, input, output, error;
    }
    [StructLayout(LayoutKind.Sequential)] struct StartupEx { public Startup Info; public IntPtr Attributes; }
    [StructLayout(LayoutKind.Sequential)] struct ProcessInfo { public IntPtr Process,Thread; public uint Pid,Tid; }
    [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
        public long ProcessTime,JobTime; public uint Flags; public UIntPtr Min,Max; public uint Active;
        public UIntPtr Affinity; public uint Priority,Scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong A,B,C,D,E,F; }
    [StructLayout(LayoutKind.Sequential)] struct Limits { public BasicLimits Basic; public IoCounters Io; public UIntPtr ProcessMemory,JobMemory,PeakProcess,PeakJob; }
    [StructLayout(LayoutKind.Sequential)] struct Accounting { public long A,B,C,D; public uint Faults,Total,Active,Terminated; }
    public sealed class Result { public int ExitCode; public bool AppContainer,ProfileSidMatches,TimedOut,AllStopped; public uint TotalProcesses; }

    [DllImport("userenv.dll", CharSet=CharSet.Unicode)] static extern int CreateAppContainerProfile(string name,string display,string description,IntPtr capabilities,uint count,out IntPtr sid);
    [DllImport("userenv.dll", CharSet=CharSet.Unicode)] static extern int DeriveAppContainerSidFromAppContainerName(string name,out IntPtr sid);
    [DllImport("userenv.dll", CharSet=CharSet.Unicode)] static extern int DeleteAppContainerProfile(string name);
    [DllImport("advapi32.dll")] static extern IntPtr FreeSid(IntPtr sid);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr process,uint rights,out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr token,int info,IntPtr buffer,uint size,out uint required);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr attribute,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
    [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string app,StringBuilder command,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref StartupEx info,out ProcessInfo process);
    [DllImport("kernel32.dll", SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int info,ref Limits value,int size);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job,int info,out Accounting value,int size,IntPtr returned);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateFile(string path,uint access,uint share,ref Security security,uint creation,uint attributes,IntPtr template);

    static void Check(bool success) { if(!success) throw new Win32Exception(Marshal.GetLastWin32Error()); }
    public static string Create(string name) {
        IntPtr sid; int hr=CreateAppContainerProfile(name,name,"Codryn synthetic isolation probe",IntPtr.Zero,0,out sid);
        if(hr!=0) Marshal.ThrowExceptionForHR(hr);
        try { return new SecurityIdentifier(sid).Value; } finally { FreeSid(sid); }
    }
    public static bool Delete(string name) { return DeleteAppContainerProfile(name)==0; }
    static string Quote(string value) {
        if(value.IndexOf('\0')>=0) throw new ArgumentException("probe_argument");
        var result=new StringBuilder("\""); int slashes=0;
        foreach(char item in value) {
            if(item=='\\') { slashes++; continue; }
            result.Append('\\',item=='"'?slashes*2+1:slashes).Append(item); slashes=0;
        }
        return result.Append('\\',slashes*2).Append('"').ToString();
    }
    static bool IsAppContainer(IntPtr process) {
        IntPtr token=IntPtr.Zero, value=Marshal.AllocHGlobal(4);
        try { Check(OpenProcessToken(process,8,out token)); uint size; Check(GetTokenInformation(token,29,value,4,out size)); return Marshal.ReadInt32(value)==1; }
        finally { if(token!=IntPtr.Zero)CloseHandle(token); Marshal.FreeHGlobal(value); }
    }
    static Accounting Stats(IntPtr job) {
        Accounting value; Check(QueryInformationJobObject(job,1,out value,Marshal.SizeOf(typeof(Accounting)),IntPtr.Zero)); return value;
    }
    static bool ProfileMatches(IntPtr process,IntPtr expected) {
        IntPtr token=IntPtr.Zero, value=IntPtr.Zero;
        try {
            Check(OpenProcessToken(process,8,out token)); uint size;
            GetTokenInformation(token,31,IntPtr.Zero,0,out size);
            if(size<IntPtr.Size||size>65536)throw new InvalidOperationException("probe_token_size");
            value=Marshal.AllocHGlobal((int)size); Check(GetTokenInformation(token,31,value,size,out size));
            IntPtr actual=Marshal.ReadIntPtr(value);
            return actual!=IntPtr.Zero&&new SecurityIdentifier(actual).Equals(new SecurityIdentifier(expected));
        } finally { if(token!=IntPtr.Zero)CloseHandle(token); if(value!=IntPtr.Zero)Marshal.FreeHGlobal(value); }
    }
    public static Result Run(string name,string executable,string[] arguments,string cwd,Dictionary<string,string> environment,int timeout) {
        if(timeout<1||timeout>60000)throw new ArgumentException("probe_timeout");
        IntPtr sid=IntPtr.Zero, attributes=IntPtr.Zero, caps=IntPtr.Zero, env=IntPtr.Zero, job=IntPtr.Zero;
        IntPtr input=IntPtr.Zero, output=IntPtr.Zero, handleList=IntPtr.Zero;
        bool attributesReady=false, assigned=false; ProcessInfo process=new ProcessInfo();
        try {
            int hr=DeriveAppContainerSidFromAppContainerName(name,out sid); if(hr!=0)Marshal.ThrowExceptionForHR(hr);
            IntPtr size=IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero,2,0,ref size);
            if(size==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
            attributes=Marshal.AllocHGlobal(size); Check(InitializeProcThreadAttributeList(attributes,2,0,ref size)); attributesReady=true;
            Caps security=new Caps { Sid=sid };
            caps=Marshal.AllocHGlobal(Marshal.SizeOf(typeof(Caps))); Marshal.StructureToPtr(security,caps,false);
            Check(UpdateProcThreadAttribute(attributes,0,new IntPtr(0x20009),caps,new IntPtr(Marshal.SizeOf(typeof(Caps))),IntPtr.Zero,IntPtr.Zero));
            StartupEx startup=new StartupEx(); startup.Info.cb=Marshal.SizeOf(typeof(StartupEx)); startup.Attributes=attributes;
            Security inheritable=new Security { Length=Marshal.SizeOf(typeof(Security)), Inherit=1 };
            input=CreateFile("NUL",0x80000000,3,ref inheritable,3,0x80,IntPtr.Zero);
            output=CreateFile(System.IO.Path.Combine(cwd,"native-child.log"),0x40000000,3,ref inheritable,2,0x80,IntPtr.Zero);
            if(input==new IntPtr(-1)||output==new IntPtr(-1))throw new Win32Exception(Marshal.GetLastWin32Error());
            handleList=Marshal.AllocHGlobal(IntPtr.Size*2); Marshal.WriteIntPtr(handleList,0,input); Marshal.WriteIntPtr(handleList,IntPtr.Size,output);
            Check(UpdateProcThreadAttribute(attributes,0,new IntPtr(0x20002),handleList,new IntPtr(IntPtr.Size*2),IntPtr.Zero,IntPtr.Zero));
            startup.Info.flags=0x100; startup.Info.input=input; startup.Info.output=output; startup.Info.error=output;
            job=CreateJobObject(IntPtr.Zero,null); if(job==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
            Limits limits=new Limits(); limits.Basic.Flags=0x2000|0x8; limits.Basic.Active=16;
            Check(SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(typeof(Limits))));
            var block=new StringBuilder();
            foreach(var pair in new SortedDictionary<string,string>(environment,StringComparer.OrdinalIgnoreCase)) {
                if(pair.Key.IndexOfAny(new char[]{'\0','='})>=0||pair.Value.IndexOf('\0')>=0)throw new ArgumentException("probe_environment");
                block.Append(pair.Key).Append('=').Append(pair.Value).Append('\0');
            }
            block.Append('\0'); env=Marshal.StringToHGlobalUni(block.ToString());
            var command=new StringBuilder(Quote(executable)); foreach(string arg in arguments)command.Append(' ').Append(Quote(arg));
            Check(CreateProcess(executable,command,IntPtr.Zero,IntPtr.Zero,true,0x8000000|0x80000|0x400|0x4,env,cwd,ref startup,out process));
            Check(AssignProcessToJobObject(job,process.Process)); assigned=true;
            bool restricted=IsAppContainer(process.Process); if(!restricted)throw new InvalidOperationException("probe_token_unrestricted");
            bool matches=ProfileMatches(process.Process,sid); if(!matches)throw new InvalidOperationException("probe_profile_mismatch");
            if(ResumeThread(process.Thread)==0xffffffff)throw new Win32Exception(Marshal.GetLastWin32Error());
            uint wait=WaitForSingleObject(process.Process,(uint)timeout); bool timedOut=wait==258;
            if(wait!=0&&!timedOut)throw new Win32Exception(Marshal.GetLastWin32Error());
            if(timedOut)Check(TerminateJobObject(job,1));
            Check(WaitForSingleObject(process.Process,5000)==0);
            uint exit; Check(GetExitCodeProcess(process.Process,out exit));
            Accounting stats=Stats(job); if(stats.Active!=0)Check(TerminateJobObject(job,1));
            var stop=System.Diagnostics.Stopwatch.StartNew();
            while((stats=Stats(job)).Active!=0&&stop.ElapsedMilliseconds<5000)Thread.Sleep(10);
            return new Result { ExitCode=unchecked((int)exit),AppContainer=restricted,ProfileSidMatches=matches,TimedOut=timedOut,AllStopped=stats.Active==0,TotalProcesses=stats.Total };
        } finally {
            if(process.Process!=IntPtr.Zero) {
                if(assigned&&job!=IntPtr.Zero)TerminateJobObject(job,1); else TerminateProcess(process.Process,1);
                WaitForSingleObject(process.Process,5000); CloseHandle(process.Process);
            }
            if(process.Thread!=IntPtr.Zero)CloseHandle(process.Thread);
            if(job!=IntPtr.Zero)CloseHandle(job);
            if(input!=IntPtr.Zero&&input!=new IntPtr(-1))CloseHandle(input);
            if(output!=IntPtr.Zero&&output!=new IntPtr(-1))CloseHandle(output);
            if(handleList!=IntPtr.Zero)Marshal.FreeHGlobal(handleList);
            if(attributesReady)DeleteProcThreadAttributeList(attributes);
            if(attributes!=IntPtr.Zero)Marshal.FreeHGlobal(attributes);
            if(caps!=IntPtr.Zero)Marshal.FreeHGlobal(caps);
            if(env!=IntPtr.Zero)Marshal.FreeHGlobal(env);
            if(sid!=IntPtr.Zero)FreeSid(sid);
        }
    }
}
