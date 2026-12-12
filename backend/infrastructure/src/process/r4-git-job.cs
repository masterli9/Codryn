using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

public static class R4GitMutationJob
{
    public static string LastStage = "none";
    public static bool ProcessCreated = false;
    public static bool PreparedSent = false;
    const uint CREATE_SUSPENDED = 0x00000004, CREATE_UNICODE_ENVIRONMENT = 0x00000400, EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
    const uint STARTF_USESTDHANDLES = 0x00000100, HANDLE_FLAG_INHERIT = 1;
    const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000, JOB_OBJECT_LIMIT_ACTIVE_PROCESS = 0x00000008;
    const uint JOB_OBJECT_EXTENDED_LIMIT_INFORMATION = 9, WAIT_OBJECT_0 = 0, WAIT_TIMEOUT = 258;
    const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000, SYNCHRONIZE = 0x00100000, TH32CS_SNAPPROCESS = 2;
    const int PROC_THREAD_ATTRIBUTE_HANDLE_LIST = 0x00020002, PROC_THREAD_ATTRIBUTE_JOB_LIST = 0x0002000D, PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY = 0x0002000E;
    const int ERROR_NO_MORE_FILES = 18;
    static readonly object OutputLock = new object();
    sealed class OutputState { public int Total; public bool Capped; }

    [StructLayout(LayoutKind.Sequential)] struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; public int bInheritHandle; }
    [StructLayout(LayoutKind.Sequential)] struct STARTUPINFO { public int cb; public string lpReserved, lpDesktop, lpTitle; public int dwX,dwY,dwXSize,dwYSize,dwXCountChars,dwYCountChars,dwFillAttribute,dwFlags; public short wShowWindow,cbReserved2; public IntPtr lpReserved2,hStdInput,hStdOutput,hStdError; }
    [StructLayout(LayoutKind.Sequential)] struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr AttributeList; }
    [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr hProcess,hThread; public uint dwProcessId,dwThreadId; }
    [StructLayout(LayoutKind.Sequential)] struct BASIC_LIMIT { public long PerProcessUserTimeLimit,PerJobUserTimeLimit; public uint LimitFlags; public UIntPtr MinimumWorkingSetSize,MaximumWorkingSetSize; public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass,SchedulingClass; }
    [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong ReadOperationCount,WriteOperationCount,OtherOperationCount,ReadTransferCount,WriteTransferCount,OtherTransferCount; }
    [StructLayout(LayoutKind.Sequential)] struct EXT_LIMIT { public BASIC_LIMIT BasicLimitInformation; public IO_COUNTERS IoInfo; public UIntPtr ProcessMemoryLimit,JobMemoryLimit,PeakProcessMemoryUsed,PeakJobMemoryUsed; }
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct PROCESSENTRY32 { public uint dwSize,cntUsage,th32ProcessID; public IntPtr th32DefaultHeapID; public uint th32ModuleID,cntThreads,th32ParentProcessID; public int pcPriClassBase; public uint dwFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=260)] public string szExeFile; }
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool CreatePipe(out IntPtr read, out IntPtr write, ref SECURITY_ATTRIBUTES attrs, uint size);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetHandleInformation(IntPtr handle,uint mask,uint flags);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attrs,string name);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,uint cls,IntPtr info,uint len);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr procAttrs,IntPtr threadAttrs,bool inherit,uint flags,IntPtr env,string cwd,IntPtr si,out PROCESS_INFORMATION pi);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr attribute,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
    [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint ms);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags,uint pid);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool Process32First(IntPtr snap,ref PROCESSENTRY32 entry);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool Process32Next(IntPtr snap,ref PROCESSENTRY32 entry);
    [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessTimes(IntPtr process,out long creation,out long exit,out long kernel,out long user);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool ReadFile(IntPtr h,byte[] buffer,uint count,out uint read,IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool WriteFile(IntPtr h,byte[] buffer,uint count,out uint written,IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetFileSizeEx(IntPtr h,out long size);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern IntPtr CreateFile(string name,uint access,uint share,IntPtr security,uint creation,uint flags,IntPtr template);
    const uint GENERIC_READ=0x80000000, OPEN_EXISTING=3, FILE_ATTRIBUTE_NORMAL=0x80;

    static string Quote(string value) {
        if (value.Length>32767 || value.IndexOf('\0')>=0) throw new InvalidOperationException("invalid_argument");
        var b=new StringBuilder("\""); int slashes=0;
        foreach(char c in value) { if(c=='\\'){slashes++;continue;} if(c=='\"'){b.Append('\\',slashes*2+1).Append(c);slashes=0;continue;} b.Append('\\',slashes).Append(c);slashes=0; }
        b.Append('\\',slashes*2).Append('"'); return b.ToString();
    }
    static void Send(string json) { lock(OutputLock) { Console.Out.WriteLine(json); Console.Out.Flush(); } }
    public static string ReadRequest() {
        var request = new StringBuilder();
        while (request.Length <= 64 * 1024) {
            var next = Console.In.Read();
            if (next == '\n') return request.ToString();
            if (next < 0 || request.Length == 64 * 1024) break;
            request.Append((char)next);
        }
        throw new InvalidOperationException("invalid_request");
    }
    static string ReadLine() { return Console.In.ReadLine(); }
    static void Output(string stream,byte[] bytes,int count) { if(count==0)return; var copy=new byte[count];Array.Copy(bytes,copy,count); Send("{\"type\":\"output\",\"stream\":\""+stream+"\",\"data\":\""+Convert.ToBase64String(copy)+"\"}"); }
    static void Drain(IntPtr handle,string stream,int max,OutputState state) {
        var buffer=new byte[8192];
        try { while(true) { uint n; if(!ReadFile(handle,buffer,(uint)buffer.Length,out n,IntPtr.Zero)||n==0)break;
            int keep; lock(state){keep=Math.Max(0,Math.Min((int)n,max-state.Total));if(keep>0)state.Total+=keep;if(keep<(int)n)state.Capped=true;} if(keep>0)Output(stream,buffer,keep);
        }} catch {}
    }
    static string EnvBlock(Dictionary<string,string> env, string index) {
        var all=new SortedDictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(System.Collections.DictionaryEntry e in Environment.GetEnvironmentVariables()) { var k=(string)e.Key; if(k.Equals("SystemRoot",StringComparison.OrdinalIgnoreCase)||k.Equals("SystemDrive",StringComparison.OrdinalIgnoreCase)||k.Equals("WINDIR",StringComparison.OrdinalIgnoreCase)||k.Equals("TEMP",StringComparison.OrdinalIgnoreCase)||k.Equals("TMP",StringComparison.OrdinalIgnoreCase)||k.Equals("PATH",StringComparison.OrdinalIgnoreCase)) all[k]=(string)e.Value; }
        foreach(var p in env) { if(!(p.Key.Equals("PATH",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("SYSTEMROOT",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("SYSTEMDRIVE",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("WINDIR",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("TEMP",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("TMP",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("COMSPEC",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("PATHEXT",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("HOME",StringComparison.OrdinalIgnoreCase)||p.Key.Equals("USERPROFILE",StringComparison.OrdinalIgnoreCase)))throw new InvalidOperationException("unsafe_environment"); all[p.Key]=p.Value; }
        // Match the fixed configuration of the read-only Git probes, regardless of the parent environment.
        all["GIT_CONFIG_NOSYSTEM"]="1"; all["GIT_OPTIONAL_LOCKS"]="0"; all["GIT_TERMINAL_PROMPT"]="0";
        all["GIT_NO_LAZY_FETCH"]="1"; all["GIT_LITERAL_PATHSPECS"]="1"; all["GIT_NO_REPLACE_OBJECTS"]="1";
        all["GIT_PAGER"]="cat"; all["LC_ALL"]="C";
        if(!string.IsNullOrEmpty(index)) {
            if(!System.Text.RegularExpressions.Regex.IsMatch(index, @"\A[A-Za-z]:\\[^:\x00-\x1f]*\\codryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z"))
                throw new InvalidOperationException("unsafe_index");
            all["GIT_INDEX_FILE"]=index;
        }
        var b=new StringBuilder();foreach(var p in all)b.Append(p.Key).Append('=').Append(p.Value).Append('\0');return b.Append('\0').ToString();
    }
    public static object Inspect(int pid,string expected,string mode) {
        IntPtr h=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION|SYNCHRONIZE,false,(uint)pid);
        if(h!=IntPtr.Zero) { try { long c,e,k,u;if(!GetProcessTimes(h,out c,out e,out k,out u))return new {type="inspection",status="unknown"}; if(mode=="identity")return new {type="inspection",creationFileTime=c.ToString()}; if(c.ToString()!=expected)return new {type="inspection",status="reused"}; uint wait=WaitForSingleObject(h,0);return new {type="inspection",status=wait==WAIT_OBJECT_0?"stopped":wait==WAIT_TIMEOUT?"running":"unknown"}; } finally {CloseHandle(h);} }
        if(mode=="identity")return new {type="inspection",status="unknown"};
        IntPtr snap=CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0); if(snap==new IntPtr(-1))return new {type="inspection",status="unknown"};
        try { var entry=new PROCESSENTRY32();entry.dwSize=(uint)Marshal.SizeOf(typeof(PROCESSENTRY32));bool ok=Process32First(snap,ref entry);if(!ok)return new {type="inspection",status=Marshal.GetLastWin32Error()==ERROR_NO_MORE_FILES?"stopped":"unknown"};
            do { if(entry.th32ProcessID==(uint)pid)return new {type="inspection",status="unknown"};ok=Process32Next(snap,ref entry); } while(ok);
            return Marshal.GetLastWin32Error()==ERROR_NO_MORE_FILES?(object)new {type="inspection",status="stopped"}:new {type="inspection",status="unknown"};
        } finally {CloseHandle(snap);}
    }
    public static void RunMutation(string executable,string expectedHash,string[] args,string cwd,Dictionary<string,string> env,string index,string stdinBase64,int timeoutMs,int maxOutputBytes) { RunProtectedProcess(executable,expectedHash,args,cwd,env,index,stdinBase64,timeoutMs,maxOutputBytes,false); }
    public static void RunControlledProbe(string executable,string expectedHash,string[] args,string cwd,Dictionary<string,string> env,string stdinBase64,int timeoutMs,int maxOutputBytes) { RunProtectedProcess(executable,expectedHash,args,cwd,env,null,stdinBase64,timeoutMs,maxOutputBytes,true); }
    static void RunProtectedProcess(string executable,string expectedHash,string[] args,string cwd,Dictionary<string,string> env,string index,string stdinBase64,int timeoutMs,int maxOutputBytes,bool testProbe) {
        ProcessCreated=false;PreparedSent=false;
        LastStage="validate";
        if(args==null||args.Length<1||args.Length>128||timeoutMs<1||timeoutMs>120000||maxOutputBytes<1||maxOutputBytes>4194304)throw new InvalidOperationException("invalid_limits");
        byte[] input=Convert.FromBase64String(stdinBase64??"");
        if(input.Length>16*1024+1)throw new InvalidOperationException("invalid_limits");
        string layout=Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(executable)));
        if(!testProbe&&(!Path.GetFileName(executable).Equals("git.exe",StringComparison.OrdinalIgnoreCase)||!(layout.Equals("ucrt64",StringComparison.OrdinalIgnoreCase)||layout.Equals("mingw64",StringComparison.OrdinalIgnoreCase))))throw new InvalidOperationException("invalid_install");
        var file=CreateFile(executable,GENERIC_READ,1,IntPtr.Zero,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,IntPtr.Zero);
        if(file==IntPtr.Zero||file==new IntPtr(-1))throw new InvalidOperationException("binary_open_failed");
        IntPtr job=IntPtr.Zero; PROCESS_INFORMATION pi=new PROCESS_INFORMATION(); IntPtr inRead=IntPtr.Zero,inWrite=IntPtr.Zero,outRead=IntPtr.Zero,outWrite=IntPtr.Zero,errRead=IntPtr.Zero,errWrite=IntPtr.Zero;
        bool confirmed=false; string stopReason="completed"; var sw=Stopwatch.StartNew(); var outputState=new OutputState();
        try {
            LastStage="hash_binary";using(var sha=SHA256.Create()){ using(var fs=new FileStream(new SafeFileHandle(file,false),FileAccess.Read)){var got=BitConverter.ToString(sha.ComputeHash(fs)).Replace("-","").ToLowerInvariant();if(got!=expectedHash.ToLowerInvariant())throw new InvalidOperationException("binary_identity_changed");fs.Position=0;}}
            LastStage="create_pipes";
            var sa=new SECURITY_ATTRIBUTES();sa.nLength=Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES));sa.bInheritHandle=1;
            if(!CreatePipe(out inRead,out inWrite,ref sa,0)||!CreatePipe(out outRead,out outWrite,ref sa,0)||!CreatePipe(out errRead,out errWrite,ref sa,0))throw new Win32Exception(Marshal.GetLastWin32Error());
            SetHandleInformation(inWrite,HANDLE_FLAG_INHERIT,0);SetHandleInformation(outRead,HANDLE_FLAG_INHERIT,0);SetHandleInformation(errRead,HANDLE_FLAG_INHERIT,0);
            LastStage="create_job";job=CreateJobObject(IntPtr.Zero,null);if(job==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
            var lim=new EXT_LIMIT();lim.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE|JOB_OBJECT_LIMIT_ACTIVE_PROCESS;lim.BasicLimitInformation.ActiveProcessLimit=1;
            IntPtr mem=Marshal.AllocHGlobal(Marshal.SizeOf(typeof(EXT_LIMIT)));try{Marshal.StructureToPtr(lim,mem,false);if(!SetInformationJobObject(job,JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,mem,(uint)Marshal.SizeOf(typeof(EXT_LIMIT))))throw new Win32Exception(Marshal.GetLastWin32Error());}finally{Marshal.FreeHGlobal(mem);}
            var cmd=new StringBuilder(Quote(executable));foreach(var a in args)cmd.Append(' ').Append(Quote(a));var exsi=new STARTUPINFOEX();exsi.StartupInfo.cb=Marshal.SizeOf(typeof(STARTUPINFOEX));exsi.StartupInfo.dwFlags=(int)STARTF_USESTDHANDLES;exsi.StartupInfo.hStdInput=inRead;exsi.StartupInfo.hStdOutput=outWrite;exsi.StartupInfo.hStdError=errWrite;
            IntPtr attributeBytes=IntPtr.Zero, attributeList=IntPtr.Zero, startupPtr=IntPtr.Zero, childPolicy=Marshal.AllocHGlobal(sizeof(uint)), handleList=Marshal.AllocHGlobal(IntPtr.Size*3), jobList=Marshal.AllocHGlobal(IntPtr.Size);
            LastStage="child_policy";try {
                InitializeProcThreadAttributeList(IntPtr.Zero,3,0,ref attributeBytes); if(attributeBytes==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
                attributeList=Marshal.AllocHGlobal(attributeBytes);if(!InitializeProcThreadAttributeList(attributeList,3,0,ref attributeBytes))throw new Win32Exception(Marshal.GetLastWin32Error());
                Marshal.WriteInt32(childPolicy,1);
                Marshal.WriteIntPtr(handleList,0,inRead);Marshal.WriteIntPtr(handleList,IntPtr.Size,outWrite);Marshal.WriteIntPtr(handleList,IntPtr.Size*2,errWrite);
                if(!UpdateProcThreadAttribute(attributeList,0,new IntPtr(PROC_THREAD_ATTRIBUTE_HANDLE_LIST),handleList,new IntPtr(IntPtr.Size*3),IntPtr.Zero,IntPtr.Zero))throw new Win32Exception(Marshal.GetLastWin32Error());
                Marshal.WriteIntPtr(jobList,job);
                if(!UpdateProcThreadAttribute(attributeList,0,new IntPtr(PROC_THREAD_ATTRIBUTE_JOB_LIST),jobList,new IntPtr(IntPtr.Size),IntPtr.Zero,IntPtr.Zero))throw new Win32Exception(Marshal.GetLastWin32Error());
                if(!UpdateProcThreadAttribute(attributeList,0,new IntPtr(PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY),childPolicy,new IntPtr(sizeof(uint)),IntPtr.Zero,IntPtr.Zero))throw new Win32Exception(Marshal.GetLastWin32Error());
                exsi.AttributeList=attributeList;
                string block=EnvBlock(env,index);IntPtr ep=Marshal.StringToHGlobalUni(block);startupPtr=Marshal.AllocHGlobal(Marshal.SizeOf(typeof(STARTUPINFOEX)));Marshal.StructureToPtr(exsi,startupPtr,false);
                LastStage="create_process";try { if(!CreateProcess(executable,cmd,IntPtr.Zero,IntPtr.Zero,true,CREATE_SUSPENDED|CREATE_UNICODE_ENVIRONMENT|EXTENDED_STARTUPINFO_PRESENT,ep,cwd,startupPtr,out pi))throw new Win32Exception(Marshal.GetLastWin32Error());ProcessCreated=true; } finally {Marshal.FreeHGlobal(ep);}
            } finally { if(startupPtr!=IntPtr.Zero)Marshal.FreeHGlobal(startupPtr);if(attributeList!=IntPtr.Zero){DeleteProcThreadAttributeList(attributeList);Marshal.FreeHGlobal(attributeList);}Marshal.FreeHGlobal(childPolicy);Marshal.FreeHGlobal(handleList);Marshal.FreeHGlobal(jobList); }
            CloseHandle(inRead);inRead=IntPtr.Zero;CloseHandle(outWrite);outWrite=IntPtr.Zero;CloseHandle(errWrite);errWrite=IntPtr.Zero;
            long creation,ex,ker,user; if(!GetProcessTimes(pi.hProcess,out creation,out ex,out ker,out user))throw new Win32Exception(Marshal.GetLastWin32Error());
            Send("{\"type\":\"prepared\",\"pid\":"+pi.dwProcessId+",\"creationFileTime\":\""+creation+"\"}");PreparedSent=true;
            string command=ReadLine(); if(command!="start") { stopReason=command==null||command=="cancel"?"cancelled":"protocol_error";TerminateJobObject(job,2); WaitForSingleObject(pi.hProcess,5000); confirmed=WaitForSingleObject(pi.hProcess,0)==WAIT_OBJECT_0; Send("{\"type\":\"result\",\"exitCode\":null,\"terminationConfirmed\":"+(confirmed?"true":"false")+",\"truncated\":false,\"stopReason\":\""+stopReason+"\",\"durationMs\":"+sw.ElapsedMilliseconds+"}");return; }
            if(ResumeThread(pi.hThread)==0xffffffff) {TerminateJobObject(job,3);WaitForSingleObject(pi.hProcess,5000);confirmed=WaitForSingleObject(pi.hProcess,0)==WAIT_OBJECT_0;Send("{\"type\":\"result\",\"exitCode\":null,\"terminationConfirmed\":"+(confirmed?"true":"false")+",\"truncated\":false,\"durationMs\":"+sw.ElapsedMilliseconds+"}");return;}
            var outThread=new Thread(()=>Drain(outRead,"stdout",maxOutputBytes,outputState));var errThread=new Thread(()=>Drain(errRead,"stderr",maxOutputBytes,outputState));outThread.IsBackground=true;errThread.IsBackground=true;outThread.Start();errThread.Start();
            bool inputFailed=false;
            bool inputDelivered=input.Length==0;
            Thread inputThread=null;
            if(input.Length==0){CloseHandle(inWrite);inWrite=IntPtr.Zero;}
            else {
                IntPtr inputHandle=inWrite;
                inputThread=new Thread(()=>{
                    try {
                        var buffer=new byte[4096];
                        int offset=0;
                        while(offset<input.Length) {
                            int count=Math.Min(buffer.Length,input.Length-offset);
                            Buffer.BlockCopy(input,offset,buffer,0,count);
                            uint written;
                            if(!WriteFile(inputHandle,buffer,(uint)count,out written,IntPtr.Zero)||written==0) {
                                Volatile.Write(ref inputFailed,true);
                                break;
                            }
                            offset+=(int)written;
                        }
                        inputDelivered=offset==input.Length;
                    } catch { Volatile.Write(ref inputFailed,true); }
                    finally { CloseHandle(inputHandle); }
                });
                inputThread.IsBackground=true;
                inputThread.Start();
                inWrite=IntPtr.Zero;
            }
            string control=null;var controlReady=new ManualResetEvent(false);var controlThread=new Thread(()=>{control=Console.In.ReadLine();controlReady.Set();});controlThread.IsBackground=true;controlThread.Start();
            var deadline=DateTime.UtcNow.AddMilliseconds(timeoutMs);uint wait;
            while((wait=WaitForSingleObject(pi.hProcess,50))==WAIT_TIMEOUT) { if(controlReady.WaitOne(0)&&(control==null||control=="cancel")){stopReason="cancelled";TerminateJobObject(job,4);break;} if(controlReady.WaitOne(0)&&control!="start"){stopReason="protocol_error";TerminateJobObject(job,5);break;} if(DateTime.UtcNow>=deadline){stopReason="timed_out";TerminateJobObject(job,6);break;} if(outputState.Capped){stopReason="output_limit";TerminateJobObject(job,7);break;} if(Volatile.Read(ref inputFailed)){stopReason="input_failed";TerminateJobObject(job,8);break;} }
            if(wait!=WAIT_OBJECT_0)WaitForSingleObject(pi.hProcess,5000);
            confirmed=WaitForSingleObject(pi.hProcess,0)==WAIT_OBJECT_0;
            if(confirmed&&stopReason=="completed"&&inputThread!=null&&(!inputThread.Join(2000)||!inputDelivered))stopReason="input_failed";
            outThread.Join(2000);errThread.Join(2000);uint code=1;GetExitCodeProcess(pi.hProcess,out code);
            Send("{\"type\":\"result\",\"exitCode\":"+(confirmed?code.ToString():"null")+",\"terminationConfirmed\":"+(confirmed?"true":"false")+",\"truncated\":"+(outputState.Capped?"true":"false")+",\"stopReason\":\""+stopReason+"\",\"durationMs\":"+sw.ElapsedMilliseconds+"}");
        } finally {
            if(ProcessCreated&&!PreparedSent&&pi.hProcess!=IntPtr.Zero) { if(job!=IntPtr.Zero)TerminateJobObject(job,9);if(WaitForSingleObject(pi.hProcess,5000)==WAIT_OBJECT_0) { long c,e,k,u;if(GetProcessTimes(pi.hProcess,out c,out e,out k,out u))Send("{\"type\":\"not_started\",\"pid\":"+pi.dwProcessId+",\"creationFileTime\":\""+c+"\",\"terminationConfirmed\":true}"); } }
            if(!confirmed&&job!=IntPtr.Zero)TerminateJobObject(job,7);
            if(job!=IntPtr.Zero)CloseHandle(job);if(pi.hThread!=IntPtr.Zero)CloseHandle(pi.hThread);if(pi.hProcess!=IntPtr.Zero)CloseHandle(pi.hProcess);
            foreach(IntPtr h in new[]{inRead,inWrite,outRead,outWrite,errRead,errWrite})if(h!=IntPtr.Zero&&h!=new IntPtr(-1))CloseHandle(h);CloseHandle(file);
        }
    }
}
