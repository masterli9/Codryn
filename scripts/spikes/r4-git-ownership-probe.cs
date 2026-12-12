using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace R4GitOwnershipProbe
{
    public static class Native
    {
        const uint CREATE_SUSPENDED = 0x00000004;
        const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
        const uint JOB_OBJECT_LIMIT_ACTIVE_PROCESS = 0x00000008;
        const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000;
        const uint PROC_THREAD_ATTRIBUTE_JOB_LIST = 0x0002000D;
        const uint PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY = 0x0002000E;
        const uint PROCESS_CREATION_CHILD_PROCESS_RESTRICTED = 0x00000001;
        const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
        const uint SYNCHRONIZE = 0x00100000;
        const uint WAIT_OBJECT_0 = 0;
        const uint INFINITE = 0xFFFFFFFF;
        const uint STARTF_USESTDHANDLES = 0x00000100;
        const uint HANDLE_FLAG_INHERIT = 0x00000001;

        [StructLayout(LayoutKind.Sequential)]
        struct STARTUPINFO
        {
            public uint cb; public string lpReserved; public string lpDesktop; public string lpTitle;
            public uint dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public ushort wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }
        [StructLayout(LayoutKind.Sequential)]
        struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public uint dwProcessId, dwThreadId; }
        [StructLayout(LayoutKind.Sequential)]
        struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; public int bInheritHandle; }
        [StructLayout(LayoutKind.Sequential)]
        struct IO_COUNTERS { public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount, ReadTransferCount, WriteTransferCount, OtherTransferCount; }
        [StructLayout(LayoutKind.Sequential)]
        struct BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass, SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct EXTENDED_LIMIT_INFORMATION
        {
            public BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
        }

        [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
        static extern IntPtr CreateJobObjectW(IntPtr attributes, string name);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool SetInformationJobObject(IntPtr job, int infoClass, IntPtr info, uint length);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool DeleteProcThreadAttributeList(IntPtr list);
        [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
        static extern bool CreateProcessW(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string cwd, ref STARTUPINFOEX startup, out PROCESS_INFORMATION info);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern uint ResumeThread(IntPtr thread);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool GetExitCodeProcess(IntPtr process, out uint exitCode);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool GetProcessTimes(IntPtr process, out long creation, out long exit, out long kernel, out long user);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern IntPtr GetCurrentProcess();
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern IntPtr GetStdHandle(int standardHandle);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool CreatePipe(out IntPtr readPipe, out IntPtr writePipe, ref SECURITY_ATTRIBUTES attributes, uint size);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool WriteFile(IntPtr file, byte[] buffer, uint count, out uint written, IntPtr overlapped);
        [DllImport("kernel32.dll", SetLastError=true)]
        static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        static Exception Win32(string operation) { return new Win32Exception(Marshal.GetLastWin32Error(), operation); }
        static void Check(bool ok, string operation) { if (!ok) throw Win32(operation); }
        static string Q(string value) { return "\"" + value.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }

        public static int RunGitCommand(string gitPath, string cwd, string arguments, string stdinBase64)
        {
            IntPtr job = IntPtr.Zero, list = IntPtr.Zero, jobValue = IntPtr.Zero, policyValue = IntPtr.Zero;
            IntPtr inputRead = IntPtr.Zero, inputWrite = IntPtr.Zero;
            PROCESS_INFORMATION pi = new PROCESS_INFORMATION();
            try
            {
                job = CreateJobObjectW(IntPtr.Zero, null);
                if (job == IntPtr.Zero) throw Win32("CreateJobObjectW(git command)");
                EXTENDED_LIMIT_INFORMATION limits = new EXTENDED_LIMIT_INFORMATION();
                limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
                limits.BasicLimitInformation.ActiveProcessLimit = 1;
                IntPtr limitsPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION)));
                try { Marshal.StructureToPtr(limits, limitsPtr, false); Check(SetInformationJobObject(job, 9, limitsPtr, (uint)Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION))), "SetInformationJobObject(git command)"); }
                finally { Marshal.FreeHGlobal(limitsPtr); }

                IntPtr size = IntPtr.Zero;
                InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size);
                list = Marshal.AllocHGlobal(size);
                Check(InitializeProcThreadAttributeList(list, 2, 0, ref size), "InitializeProcThreadAttributeList(git command)");
                jobValue = Marshal.AllocHGlobal(IntPtr.Size);
                Marshal.WriteIntPtr(jobValue, job);
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_JOB_LIST), jobValue, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(GIT_JOB_LIST)");
                policyValue = Marshal.AllocHGlobal(sizeof(uint));
                Marshal.WriteInt32(policyValue, unchecked((int)PROCESS_CREATION_CHILD_PROCESS_RESTRICTED));
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY), policyValue, new IntPtr(sizeof(uint)), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(GIT_CHILD_PROCESS_POLICY)");

                SECURITY_ATTRIBUTES pipeAttributes = new SECURITY_ATTRIBUTES();
                pipeAttributes.nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES));
                pipeAttributes.bInheritHandle = 1;
                Check(CreatePipe(out inputRead, out inputWrite, ref pipeAttributes, 0), "CreatePipe(git stdin)");
                Check(SetHandleInformation(inputWrite, HANDLE_FLAG_INHERIT, 0), "SetHandleInformation(git stdin)");

                string command = Q(gitPath) + " " + arguments;
                STARTUPINFOEX startup = new STARTUPINFOEX();
                startup.StartupInfo.cb = (uint)Marshal.SizeOf(typeof(STARTUPINFOEX));
                startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
                startup.StartupInfo.hStdInput = inputRead;
                startup.StartupInfo.hStdOutput = GetStdHandle(-11);
                startup.StartupInfo.hStdError = GetStdHandle(-12);
                startup.lpAttributeList = list;
                Check(CreateProcessW(gitPath, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero, true,
                    CREATE_SUSPENDED | EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, cwd, ref startup, out pi), "CreateProcessW(git command)");
                Check(CloseHandle(inputRead), "CloseHandle(git stdin read parent)"); inputRead = IntPtr.Zero;
                byte[] stdin = Convert.FromBase64String(stdinBase64 ?? "");
                if (stdin.Length > 0)
                {
                    uint written;
                    Check(WriteFile(inputWrite, stdin, (uint)stdin.Length, out written, IntPtr.Zero), "WriteFile(git stdin)");
                    if (written != stdin.Length) throw new IOException("Git stdin was only partially written");
                }
                Check(CloseHandle(inputWrite), "CloseHandle(git stdin write)"); inputWrite = IntPtr.Zero;
                long creation, exit, kernel, user;
                Check(GetProcessTimes(pi.hProcess, out creation, out exit, out kernel, out user), "GetProcessTimes(git command)");
                Console.WriteLine("READY " + pi.dwProcessId + " " + creation);
                Console.Out.Flush();
                string go = Console.ReadLine();
                if (go != "GO") throw new InvalidOperationException("Git command was not granted GO");
                Check(ResumeThread(pi.hThread) != 0xFFFFFFFF, "ResumeThread(git command)");
                Console.WriteLine("GO"); Console.Out.Flush();
                uint wait = WaitForSingleObject(pi.hProcess, INFINITE);
                if (wait != WAIT_OBJECT_0) throw Win32("WaitForSingleObject(git command)");
                uint code; Check(GetExitCodeProcess(pi.hProcess, out code), "GetExitCodeProcess(git command)");
                Console.WriteLine("EXIT " + code); Console.Out.Flush();
                return (int)code;
            }
            finally
            {
                if (inputRead != IntPtr.Zero) CloseHandle(inputRead);
                if (inputWrite != IntPtr.Zero) CloseHandle(inputWrite);
                if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
                if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
                if (list != IntPtr.Zero) { DeleteProcThreadAttributeList(list); Marshal.FreeHGlobal(list); }
                if (jobValue != IntPtr.Zero) Marshal.FreeHGlobal(jobValue);
                if (policyValue != IntPtr.Zero) Marshal.FreeHGlobal(policyValue);
                if (job != IntPtr.Zero) CloseHandle(job);
            }
        }

        public static int RunSuspendedGit(string gitPath, string cwd, string marker)
        {
            IntPtr job = IntPtr.Zero, list = IntPtr.Zero, jobValue = IntPtr.Zero, policyValue = IntPtr.Zero;
            PROCESS_INFORMATION pi = new PROCESS_INFORMATION();
            try
            {
                job = CreateJobObjectW(IntPtr.Zero, null);
                if (job == IntPtr.Zero) throw Win32("CreateJobObjectW(git)");
                EXTENDED_LIMIT_INFORMATION limits = new EXTENDED_LIMIT_INFORMATION();
                limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
                limits.BasicLimitInformation.ActiveProcessLimit = 1;
                IntPtr limitsPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION)));
                try { Marshal.StructureToPtr(limits, limitsPtr, false); Check(SetInformationJobObject(job, 9, limitsPtr, (uint)Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION))), "SetInformationJobObject(git)"); }
                finally { Marshal.FreeHGlobal(limitsPtr); }

                IntPtr size = IntPtr.Zero;
                InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size);
                list = Marshal.AllocHGlobal(size);
                Check(InitializeProcThreadAttributeList(list, 2, 0, ref size), "InitializeProcThreadAttributeList(git)");
                jobValue = Marshal.AllocHGlobal(IntPtr.Size);
                Marshal.WriteIntPtr(jobValue, job);
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_JOB_LIST), jobValue, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(GIT_JOB_LIST)");
                policyValue = Marshal.AllocHGlobal(sizeof(uint));
                Marshal.WriteInt32(policyValue, unchecked((int)PROCESS_CREATION_CHILD_PROCESS_RESTRICTED));
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY), policyValue, new IntPtr(sizeof(uint)), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(GIT_CHILD_PROCESS_POLICY)");

                string command = Q(gitPath) + " -c checkout.workers=1 status --porcelain";
                STARTUPINFOEX startup = new STARTUPINFOEX();
                startup.StartupInfo.cb = (uint)Marshal.SizeOf(typeof(STARTUPINFOEX));
                startup.lpAttributeList = list;
                Check(CreateProcessW(gitPath, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero, false,
                    CREATE_SUSPENDED | EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, cwd, ref startup, out pi), "CreateProcessW(git)");
                long creation, exit, kernel, user;
                Check(GetProcessTimes(pi.hProcess, out creation, out exit, out kernel, out user), "GetProcessTimes(git)");
                Console.WriteLine("READY " + pi.dwProcessId + " " + creation);
                Console.Out.Flush();
                string go = Console.ReadLine();
                if (go == "GO")
                {
                    Check(ResumeThread(pi.hThread) != 0xFFFFFFFF, "ResumeThread(git)");
                    Console.WriteLine("GO");
                    Console.Out.Flush();
                    uint wait = WaitForSingleObject(pi.hProcess, INFINITE);
                    if (wait != WAIT_OBJECT_0) throw Win32("WaitForSingleObject(git)");
                    uint code; Check(GetExitCodeProcess(pi.hProcess, out code), "GetExitCodeProcess(git)");
                    Console.WriteLine("EXIT " + code);
                    Console.Out.Flush();
                }
                if (!String.IsNullOrEmpty(marker)) File.WriteAllText(marker, "created-suspended");
                return 0;
            }
            finally
            {
                if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
                if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
                if (list != IntPtr.Zero) { DeleteProcThreadAttributeList(list); Marshal.FreeHGlobal(list); }
                if (jobValue != IntPtr.Zero) Marshal.FreeHGlobal(jobValue);
                if (policyValue != IntPtr.Zero) Marshal.FreeHGlobal(policyValue);
                if (job != IntPtr.Zero) CloseHandle(job);
            }
        }

        public static int RunWorker(string marker, string descendantAllowed, string descendantRejected)
        {
            IntPtr job = IntPtr.Zero, list = IntPtr.Zero, jobValue = IntPtr.Zero, policyValue = IntPtr.Zero;
            PROCESS_INFORMATION pi = new PROCESS_INFORMATION();
            try
            {
                job = CreateJobObjectW(IntPtr.Zero, null);
                if (job == IntPtr.Zero) throw Win32("CreateJobObjectW");
                EXTENDED_LIMIT_INFORMATION limits = new EXTENDED_LIMIT_INFORMATION();
                limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
                limits.BasicLimitInformation.ActiveProcessLimit = 1;
                IntPtr limitsPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION)));
                try { Marshal.StructureToPtr(limits, limitsPtr, false); Check(SetInformationJobObject(job, 9, limitsPtr, (uint)Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION))), "SetInformationJobObject"); }
                finally { Marshal.FreeHGlobal(limitsPtr); }

                IntPtr size = IntPtr.Zero;
                InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref size);
                list = Marshal.AllocHGlobal(size);
                Check(InitializeProcThreadAttributeList(list, 2, 0, ref size), "InitializeProcThreadAttributeList");
                jobValue = Marshal.AllocHGlobal(IntPtr.Size);
                Marshal.WriteIntPtr(jobValue, job);
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_JOB_LIST), jobValue, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(JOB_LIST)");
                policyValue = Marshal.AllocHGlobal(sizeof(uint));
                Marshal.WriteInt32(policyValue, unchecked((int)PROCESS_CREATION_CHILD_PROCESS_RESTRICTED));
                Check(UpdateProcThreadAttribute(list, 0, new IntPtr(PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY), policyValue, new IntPtr(sizeof(uint)), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(CHILD_PROCESS_POLICY)");

                string childScript =
                    "$ErrorActionPreference='Stop'; " +
                    "try { $p=Start-Process -FilePath $env:ComSpec -ArgumentList '/c','exit 23' -PassThru -Wait -ErrorAction Stop; [IO.File]::WriteAllText('" + descendantAllowed.Replace("'", "''") + "','allowed') } " +
                    "catch { [IO.File]::WriteAllText('" + descendantRejected.Replace("'", "''") + "', $_.Exception.Message) }; " +
                    "[IO.File]::WriteAllText('" + marker.Replace("'", "''") + "','entered'); " +
                    "while($true){ [Threading.Thread]::Sleep(100) }";
                string ps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), @"System32\WindowsPowerShell\v1.0\powershell.exe");
                string command = Q(ps) + " -NoLogo -NoProfile -NonInteractive -Command " + Q(childScript);
                STARTUPINFOEX startup = new STARTUPINFOEX();
                startup.StartupInfo.cb = (uint)Marshal.SizeOf(typeof(STARTUPINFOEX));
                startup.lpAttributeList = list;
                Check(CreateProcessW(ps, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero, false,
                    CREATE_SUSPENDED | EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, null, ref startup, out pi), "CreateProcessW");
                long creation, exit, kernel, user;
                Check(GetProcessTimes(pi.hProcess, out creation, out exit, out kernel, out user), "GetProcessTimes");
                Console.WriteLine("READY " + pi.dwProcessId + " " + creation);
                Console.Out.Flush();
                string go = Console.ReadLine();
                if (go == "GO")
                {
                    Check(ResumeThread(pi.hThread) != 0xFFFFFFFF, "ResumeThread");
                    Console.WriteLine("GO");
                    Console.Out.Flush();
                    uint wait = WaitForSingleObject(pi.hProcess, INFINITE);
                    if (wait != WAIT_OBJECT_0) throw Win32("WaitForSingleObject(worker child)");
                    uint code; Check(GetExitCodeProcess(pi.hProcess, out code), "GetExitCodeProcess");
                    Console.WriteLine("EXIT " + code);
                    Console.Out.Flush();
                }
                return 0;
            }
            finally
            {
                if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
                if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
                if (list != IntPtr.Zero) { DeleteProcThreadAttributeList(list); Marshal.FreeHGlobal(list); }
                if (jobValue != IntPtr.Zero) Marshal.FreeHGlobal(jobValue);
                if (policyValue != IntPtr.Zero) Marshal.FreeHGlobal(policyValue);
                if (job != IntPtr.Zero) CloseHandle(job);
            }
        }

        public static int RunHost(string dll, string marker, string descendantAllowed, string descendantRejected)
        {
            IntPtr job = IntPtr.Zero;
            PROCESS_INFORMATION worker = new PROCESS_INFORMATION();
            try
            {
                job = CreateJobObjectW(IntPtr.Zero, null);
                if (job == IntPtr.Zero) throw Win32("CreateJobObjectW(host)");
                EXTENDED_LIMIT_INFORMATION limits = new EXTENDED_LIMIT_INFORMATION();
                limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                IntPtr limitsPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION)));
                try { Marshal.StructureToPtr(limits, limitsPtr, false); Check(SetInformationJobObject(job, 9, limitsPtr, (uint)Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION))), "SetInformationJobObject(host)"); }
                finally { Marshal.FreeHGlobal(limitsPtr); }
                Check(AssignProcessToJobObject(job, GetCurrentProcess()), "AssignProcessToJobObject(host)");
                string ps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), @"System32\WindowsPowerShell\v1.0\powershell.exe");
                string inner = "Add-Type -Path '" + dll.Replace("'", "''") + "'; [R4GitOwnershipProbe.Native]::RunWorker('" +
                    marker.Replace("'", "''") + "', '" + descendantAllowed.Replace("'", "''") + "', '" + descendantRejected.Replace("'", "''") + "')";
                string command = Q(ps) + " -NoLogo -NoProfile -NonInteractive -Command " + Q(inner);
                STARTUPINFOEX startup = new STARTUPINFOEX();
                startup.StartupInfo.cb = (uint)Marshal.SizeOf(typeof(STARTUPINFO));
                startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
                startup.StartupInfo.hStdInput = GetStdHandle(-10);
                startup.StartupInfo.hStdOutput = GetStdHandle(-11);
                startup.StartupInfo.hStdError = GetStdHandle(-12);
                Check(CreateProcessW(ps, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero, true,
                    0, IntPtr.Zero, null, ref startup, out worker), "CreateProcessW(worker)");
                long creation, exit, kernel, user;
                Check(GetProcessTimes(worker.hProcess, out creation, out exit, out kernel, out user), "GetProcessTimes(worker)");
                Console.WriteLine("WORKER " + worker.dwProcessId + " " + creation);
                Console.WriteLine("HOST_READY " + System.Diagnostics.Process.GetCurrentProcess().Id);
                Console.Out.Flush();
                uint wait = WaitForSingleObject(worker.hProcess, INFINITE);
                if (wait != WAIT_OBJECT_0) throw Win32("WaitForSingleObject(worker)");
                return 0;
            }
            finally
            {
                if (worker.hThread != IntPtr.Zero) CloseHandle(worker.hThread);
                if (worker.hProcess != IntPtr.Zero) CloseHandle(worker.hProcess);
                if (job != IntPtr.Zero) CloseHandle(job);
            }
        }

        public static int WaitForPid(int pid)
        {
            IntPtr process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, false, (uint)pid);
            if (process == IntPtr.Zero) throw Win32("OpenProcess(observer)");
            try
            {
                long creation, exit, kernel, user;
                Check(GetProcessTimes(process, out creation, out exit, out kernel, out user), "GetProcessTimes(observer)");
                Console.WriteLine("WAITING " + pid + " " + creation);
                Console.Out.Flush();
                uint wait = WaitForSingleObject(process, INFINITE);
                if (wait != WAIT_OBJECT_0) throw Win32("WaitForSingleObject(observer)");
                Console.WriteLine("SIGNALED");
                Console.Out.Flush();
                return 0;
            }
            finally { CloseHandle(process); }
        }
    }
}
