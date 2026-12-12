param([switch]$Mutation)
$ErrorActionPreference = 'Stop'
try {
  if ($Mutation) {
    $creation = (Get-Process -Id $PID).StartTime.ToFileTimeUtc().ToString()
    [Console]::Out.WriteLine((@{ pid = $PID; creationFileTime = $creation } | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  }
  $encoded = [Console]::In.ReadLine()
  if (!$encoded -or $encoded.Length -gt 16384) { throw 'request_missing' }
  $request = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encoded)) | ConvertFrom-Json
  if (($request.action -in @('publish', 'cleanup', 'prepare-index', 'cleanup-index', 'populate-index', 'populate-empty-index', 'prepare-ref', 'cleanup-ref')) -ne $Mutation.IsPresent) { throw 'mutation_handshake_required' }
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;

public static class CodrynGitLocks
{
    const uint ReadAttributes = 0x80, AddFile = 0x2, AddSubdirectory = 0x4, Delete = 0x10000, Synchronize = 0x100000;
    const uint GenericRead = 0x80000000, GenericWrite = 0x40000000;
    const uint ShareRead = 1, ShareWrite = 2, ShareDelete = 4, WinOpenExisting = 3, OpenExisting = 1, CreateNew = 2;
    const uint Directory = 0x10, ReparsePoint = 0x400, OpenDirectoryFlags = 0x02200000;
    const uint NativeDirectory = 1, NativeWriteThrough = 2, NativeNonDirectory = 0x40;
    const uint NativeSynchronous = 0x20, NativeOpenReparsePoint = 0x00200000;
    const int FileIdInfo = 18, FileRenameInformationEx = 65, FileDispositionInformation = 13;
    const int NameNotFound = unchecked((int)0xc0000034), NameCollision = unchecked((int)0xc0000035);
    static readonly Regex Token = new Regex(@"\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z");

    [StructLayout(LayoutKind.Sequential)]
    struct IoStatusBlock { public IntPtr Status; public IntPtr Information; }

    [StructLayout(LayoutKind.Sequential)]
    struct UnicodeString { public ushort Length; public ushort MaximumLength; public IntPtr Buffer; }

    [StructLayout(LayoutKind.Sequential)]
    struct ObjectAttributes
    {
        public int Length;
        public IntPtr RootDirectory;
        public IntPtr ObjectName;
        public uint Attributes;
        public IntPtr SecurityDescriptor;
        public IntPtr SecurityQualityOfService;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct FileId { public ulong Volume; public ulong IdLow; public ulong IdHigh; }

    [StructLayout(LayoutKind.Sequential)]
    struct FileInfo
    {
        public uint Attributes;
        public uint CreatedLow; public uint CreatedHigh;
        public uint AccessLow; public uint AccessHigh;
        public uint WriteLow; public uint WriteHigh;
        public uint Volume; public uint SizeHigh; public uint SizeLow;
        public uint Links;
        public uint IndexHigh; public uint IndexLow;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security,
        uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern uint GetDriveType(string root);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint GetFileType(SafeFileHandle file);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetFileInformationByHandle(SafeFileHandle file, out FileInfo info);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetFileInformationByHandleEx(SafeFileHandle file, int informationClass, out FileId id, uint size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ReadFile(SafeFileHandle file, byte[] bytes, uint count, out uint transferred, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool WriteFile(SafeFileHandle file, byte[] bytes, uint count, out uint transferred, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetFileTime(SafeFileHandle file, IntPtr creation,
        ref System.Runtime.InteropServices.ComTypes.FILETIME access, ref System.Runtime.InteropServices.ComTypes.FILETIME write);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FlushFileBuffers(SafeFileHandle file);
    [DllImport("ntdll.dll")]
    static extern int NtCreateFile(out SafeFileHandle handle, uint access, ref ObjectAttributes attrs,
        out IoStatusBlock ios, IntPtr allocationSize, uint attributes, uint share, uint disposition,
        uint options, IntPtr ea, uint eaLength);
    [DllImport("ntdll.dll")]
    static extern int NtSetInformationFile(SafeFileHandle handle, out IoStatusBlock ios, byte[] information,
        uint length, int informationClass);
    [DllImport("ntdll.dll")]
    static extern int RtlNtStatusToDosError(int status);

    static Exception NativeError(int status) { return new Win32Exception(RtlNtStatusToDosError(status)); }
    static Exception LastError() { return new Win32Exception(Marshal.GetLastWin32Error()); }

    static SafeFileHandle OpenRelative(SafeFileHandle directory, string name, uint access, uint share,
        uint disposition, uint options)
    {
        if (String.IsNullOrEmpty(name) || name == "." || name == ".." || name.EndsWith(".") || name.EndsWith(" ")
            || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
            throw new IOException("invalid_name");

        var text = Marshal.StringToHGlobalUni(name);
        var unicodePointer = IntPtr.Zero;
        try {
            var textLength = checked((ushort)(name.Length * 2));
            var unicode = new UnicodeString { Length = textLength, MaximumLength = checked((ushort)(textLength + 2)), Buffer = text };
            unicodePointer = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(UnicodeString)));
            Marshal.StructureToPtr(unicode, unicodePointer, false);
            var attributes = new ObjectAttributes {
                Length = Marshal.SizeOf(typeof(ObjectAttributes)),
                RootDirectory = directory.DangerousGetHandle(), ObjectName = unicodePointer, Attributes = 0x40
            };
            SafeFileHandle file;
            IoStatusBlock ios;
            var status = NtCreateFile(out file, access | Synchronize, ref attributes, out ios, IntPtr.Zero,
                0, share, disposition, options | NativeSynchronous | NativeOpenReparsePoint, IntPtr.Zero, 0);
            if (status >= 0 && !file.IsInvalid) return file;
            if (file != null) file.Dispose();
            if (status == NameNotFound && disposition == OpenExisting) return null;
            throw NativeError(status);
        } finally {
            if (unicodePointer != IntPtr.Zero) Marshal.FreeHGlobal(unicodePointer);
            Marshal.FreeHGlobal(text);
        }
    }

    static FileInfo ReadInfo(SafeFileHandle file)
    {
        if (GetFileType(file) != 1) throw new IOException("not_disk");
        FileInfo info;
        if (!GetFileInformationByHandle(file, out info)) throw LastError();
        if ((info.Attributes & ReparsePoint) != 0) throw new IOException("reparse");
        return info;
    }

    static string ReadIdentity(SafeFileHandle file, FileInfo info)
    {
        FileId identity;
        if (!GetFileInformationByHandleEx(file, FileIdInfo, out identity, (uint)Marshal.SizeOf(typeof(FileId))))
            throw LastError();
        if (identity.IdHigh == 0 && identity.IdLow == 0) throw new IOException("no_file_id");
        ulong created = ((ulong)info.CreatedHigh << 32) | info.CreatedLow;
        return identity.Volume.ToString("x16") + ":" + identity.IdLow.ToString("x16") + ":"
            + identity.IdHigh.ToString("x16") + ":" + created.ToString("x16");
    }

    sealed class DirectoryChain : IDisposable
    {
        readonly List<SafeFileHandle> handles = new List<SafeFileHandle>();
        public SafeFileHandle Handle { get { return handles[handles.Count - 1]; } }
        public string Identity { get { return ReadIdentity(Handle, ReadInfo(Handle)); } }

        public DirectoryChain(string path, bool write)
        {
            if (IntPtr.Size != 8 || path == null || !Regex.IsMatch(path, @"\A[A-Za-z]:\\[^:]+\z")
                || !String.Equals(path, Path.GetFullPath(path), StringComparison.OrdinalIgnoreCase))
                throw new IOException("invalid_directory");
            var root = Path.GetPathRoot(path);
            if (GetDriveType(root) != 3) throw new IOException("unsupported_volume");

            try {
                var handle = CreateFile(root, ReadAttributes, ShareRead | ShareWrite, IntPtr.Zero,
                    WinOpenExisting, OpenDirectoryFlags, IntPtr.Zero);
                if (handle.IsInvalid) { var error = LastError(); handle.Dispose(); throw error; }
                handles.Add(handle);
                RequireDirectory(handle);
                var segments = path.Substring(root.Length).Split('\\');
                for (int i = 0; i < segments.Length; i++) {
                    var access = ReadAttributes | (write && i == segments.Length - 1 ? AddFile | AddSubdirectory : 0);
                    handle = OpenRelative(Handle, segments[i], access, ShareRead | ShareWrite, OpenExisting, NativeDirectory);
                    if (handle == null) throw new IOException("directory_missing");
                    handles.Add(handle);
                    RequireDirectory(handle);
                }
            } catch { Dispose(); throw; }
        }

        static void RequireDirectory(SafeFileHandle handle)
        {
            if ((ReadInfo(handle).Attributes & Directory) == 0) throw new IOException("not_directory");
        }

        public void Dispose()
        {
            for (int i = handles.Count - 1; i >= 0; i--) handles[i].Dispose();
        }
    }

    static void CheckName(string name, string token)
    {
        if ((name != "HEAD.lock" && name != "index.lock") || token == null || !Token.IsMatch(token))
            throw new IOException("invalid_lock");
    }

    static string Temporary(string token) { return "codryn-lock-" + token; }

    static string Marker(string name, string token) { return name + "\n" + token; }

    static bool IsOwned(SafeFileHandle candidate, string marker, string expectedIdentity)
    {
        var info = ReadInfo(candidate);
        if ((info.Attributes & Directory) != 0 || info.Links != 1 || info.SizeHigh != 0 || info.SizeLow != marker.Length
            || ReadIdentity(candidate, info) != expectedIdentity) return false;
        var bytes = new byte[marker.Length];
        uint read;
        return ReadFile(candidate, bytes, (uint)bytes.Length, out read, IntPtr.Zero)
            && read == bytes.Length && Encoding.ASCII.GetString(bytes) == marker;
    }

    static void DeleteByHandle(SafeFileHandle handle)
    {
        IoStatusBlock io;
        var status = NtSetInformationFile(handle, out io, new byte[] { 1 }, 1, FileDispositionInformation);
        if (status < 0) throw NativeError(status);
    }

    static void CheckRef(string name, string commit)
    {
        if (name == null || !Regex.IsMatch(name, @"\Acodryn-ref-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z")
            || commit == null || !Regex.IsMatch(commit, @"\A(?:[a-f0-9]{40}|[a-f0-9]{64})\z")) throw new IOException("invalid_ref");
    }

    public static object PrepareRef(string commonDir, string name, string commit)
    {
        CheckRef(name, commit);
        using (var parent = new DirectoryChain(commonDir, true))
        using (var directory = OpenRelative(parent.Handle, name, ReadAttributes | AddFile | Delete, ShareRead, CreateNew, NativeDirectory | NativeWriteThrough)) {
            var opened = new List<SafeFileHandle>();
            try {
                var dirInfo = ReadInfo(directory);
                if ((dirInfo.Attributes & Directory) == 0) throw new IOException("not_directory");
                var names = new string[] { "commondir", "HEAD" };
                var values = new string[] { "..\n", commit + "\n" };
                var ids = new string[2];
                for (int i = 0; i < 2; i++) {
                    var file = OpenRelative(directory, names[i], GenericWrite | Delete | ReadAttributes, ShareRead, CreateNew, NativeNonDirectory | NativeWriteThrough);
                    opened.Add(file);
                    var info = ReadInfo(file);
                    if ((info.Attributes & Directory) != 0 || info.Links != 1) throw new IOException("not_private");
                    var bytes = Encoding.ASCII.GetBytes(values[i]);
                    uint written;
                    if (!WriteFile(file, bytes, (uint)bytes.Length, out written, IntPtr.Zero)
                        || written != bytes.Length || !FlushFileBuffers(file)) throw LastError();
                    ids[i] = ReadIdentity(file, info);
                }
                return new { commonDir = commonDir, name = name, commit = commit, parentId = parent.Identity,
                    directoryId = ReadIdentity(directory, dirInfo), commonId = ids[0], headId = ids[1] };
            } catch {
                foreach (var file in opened) { try { DeleteByHandle(file); } catch { } }
                foreach (var file in opened) file.Dispose();
                opened.Clear();
                try { DeleteByHandle(directory); } catch { }
                throw;
            } finally { foreach (var file in opened) file.Dispose(); }
        }
    }

    public static string CleanupRef(string commonDir, string name, string commit, string parentId, string directoryId, string commonId, string headId)
    {
        CheckRef(name, commit);
        try {
            using (var parent = new DirectoryChain(commonDir, false)) {
                if (parent.Identity != parentId) return "manual";
                using (var directory = OpenRelative(parent.Handle, name, ReadAttributes | Delete, ShareRead, OpenExisting, NativeDirectory)) {
                    if (directory == null) return "absent";
                    var info = ReadInfo(directory);
                    if ((info.Attributes & Directory) == 0 || ReadIdentity(directory, info) != directoryId) return "manual";
                    var head = CleanupOne(directory, "HEAD", commit + "\n", headId);
                    var common = CleanupOne(directory, "commondir", "..\n", commonId);
                    if (head == "manual" || common == "manual") return "manual";
                    DeleteByHandle(directory);
                }
                using (var remaining = OpenRelative(parent.Handle, name, ReadAttributes, ShareRead | ShareWrite | ShareDelete, OpenExisting, NativeDirectory))
                    return remaining == null ? "removed" : "manual";
            }
        } catch { return "manual"; }
    }

    static void CheckIndexName(string name)
    {
        if (name == null || !Regex.IsMatch(name, @"\Acodryn-index-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z"))
            throw new IOException("invalid_index");
    }

    public static object PrepareIndex(string gitDir, string name)
    {
        CheckIndexName(name);
        using (var directory = new DirectoryChain(gitDir, true))
        using (var file = OpenRelative(directory.Handle, name, GenericWrite | Delete | ReadAttributes, ShareRead, CreateNew, NativeNonDirectory | NativeWriteThrough)) {
            try {
                var info = ReadInfo(file);
                if ((info.Attributes & Directory) != 0 || info.Links != 1 || !FlushFileBuffers(file)) throw new IOException("not_private");
                return new { gitDir = gitDir, name = name, directoryId = directory.Identity, fileId = ReadIdentity(file, info) };
            } catch {
                try { DeleteByHandle(file); } catch { }
                throw;
            }
        }
    }

    public static string PopulateIndex(string gitDir, string name, string directoryId, string fileId, string expectedHash)
    {
        CheckIndexName(name);
        if (expectedHash == null || !Regex.IsMatch(expectedHash, @"\A[a-f0-9]{64}\z")) throw new IOException("invalid_hash");
        using (var directory = new DirectoryChain(gitDir, false)) {
            if (directory.Identity != directoryId) throw new IOException("directory_changed");
            using (var source = OpenRelative(directory.Handle, "index", GenericRead, ShareRead, OpenExisting, NativeNonDirectory)) {
                if (source == null) throw new IOException("source_missing");
                var sourceInfo = ReadInfo(source);
                if ((sourceInfo.Attributes & Directory) != 0 || sourceInfo.SizeHigh != 0 || sourceInfo.SizeLow > 32 * 1024 * 1024)
                    throw new IOException("source_invalid");
                var bytes = new byte[sourceInfo.SizeLow];
                uint read;
                if (!ReadFile(source, bytes, (uint)bytes.Length, out read, IntPtr.Zero) || read != bytes.Length) throw LastError();
                string hash;
                using (var sha = System.Security.Cryptography.SHA256.Create())
                    hash = BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
                if (hash != expectedHash) throw new IOException("source_changed");
                using (var target = OpenRelative(directory.Handle, name, GenericWrite | ReadAttributes, ShareRead, OpenExisting, NativeNonDirectory)) {
                    if (target == null) throw new IOException("target_missing");
                    var info = ReadInfo(target);
                    if ((info.Attributes & Directory) != 0 || info.Links != 1 || info.SizeHigh != 0 || info.SizeLow != 0
                        || ReadIdentity(target, info) != fileId) throw new IOException("target_changed");
                    uint written;
                    if (!WriteFile(target, bytes, (uint)bytes.Length, out written, IntPtr.Zero) || written != bytes.Length)
                        throw LastError();
                    var access = new System.Runtime.InteropServices.ComTypes.FILETIME { dwLowDateTime = unchecked((int)sourceInfo.AccessLow), dwHighDateTime = unchecked((int)sourceInfo.AccessHigh) };
                    var write = new System.Runtime.InteropServices.ComTypes.FILETIME { dwLowDateTime = unchecked((int)sourceInfo.WriteLow), dwHighDateTime = unchecked((int)sourceInfo.WriteHigh) };
                    if (!SetFileTime(target, IntPtr.Zero, ref access, ref write) || !FlushFileBuffers(target)) throw LastError();
                }
            }
        }
        return "populated";
    }

    public static string PopulateEmptyIndex(string gitDir, string name, string directoryId, string fileId, string algorithm)
    {
        CheckIndexName(name);
        if (algorithm != "sha1" && algorithm != "sha256") throw new IOException("invalid_hash_algorithm");
        using (var directory = new DirectoryChain(gitDir, false)) {
            if (directory.Identity != directoryId) throw new IOException("directory_changed");
            using (var existing = OpenRelative(directory.Handle, "index", ReadAttributes, ShareRead, OpenExisting, NativeNonDirectory))
                if (existing != null) throw new IOException("index_created");
            using (var target = OpenRelative(directory.Handle, name, GenericWrite | ReadAttributes, ShareRead, OpenExisting, NativeNonDirectory)) {
                if (target == null) throw new IOException("target_missing");
                var info = ReadInfo(target);
                if ((info.Attributes & Directory) != 0 || info.Links != 1 || info.SizeHigh != 0 || info.SizeLow != 0
                    || ReadIdentity(target, info) != fileId) throw new IOException("target_changed");
                var header = new byte[] { 68, 73, 82, 67, 0, 0, 0, 2, 0, 0, 0, 0 };
                byte[] checksum;
                using (System.Security.Cryptography.HashAlgorithm hash = algorithm == "sha1"
                    ? (System.Security.Cryptography.HashAlgorithm)System.Security.Cryptography.SHA1.Create()
                    : System.Security.Cryptography.SHA256.Create()) checksum = hash.ComputeHash(header);
                var bytes = new byte[header.Length + checksum.Length];
                Buffer.BlockCopy(header, 0, bytes, 0, header.Length);
                Buffer.BlockCopy(checksum, 0, bytes, header.Length, checksum.Length);
                uint written;
                if (!WriteFile(target, bytes, (uint)bytes.Length, out written, IntPtr.Zero)
                    || written != bytes.Length || !FlushFileBuffers(target)) throw LastError();
            }
        }
        return "populated";
    }

    public static string CleanupIndex(string gitDir, string name, string directoryId, string fileId)
    {
        CheckIndexName(name);
        try {
            using (var directory = new DirectoryChain(gitDir, false)) {
                if (directory.Identity != directoryId) return "manual";
                using (var file = OpenRelative(directory.Handle, name, Delete | ReadAttributes, ShareRead, OpenExisting, NativeNonDirectory)) {
                    if (file == null) return "absent";
                    var info = ReadInfo(file);
                    if ((info.Attributes & Directory) != 0 || info.Links != 1 || ReadIdentity(file, info) != fileId) return "manual";
                    DeleteByHandle(file);
                }
                using (var remaining = OpenRelative(directory.Handle, name, ReadAttributes, ShareRead | ShareWrite | ShareDelete, OpenExisting, NativeNonDirectory))
                    return remaining == null ? "removed" : "manual";
            }
        } catch { return "manual"; }
    }

    public static object[] Prepare(string gitDir, string[] names, string[] tokens)
    {
        if (names.Length < 1 || names.Length > 2 || names.Length != tokens.Length) throw new IOException("invalid_count");
        for (int i = 0; i < names.Length; i++) CheckName(names[i], tokens[i]);
        using (var directory = new DirectoryChain(gitDir, true)) {
            var opened = new List<SafeFileHandle>();
            var result = new object[names.Length];
            try {
                for (int i = 0; i < names.Length; i++) {
                    var file = OpenRelative(directory.Handle, Temporary(tokens[i]), GenericWrite | Delete | ReadAttributes,
                        ShareRead, CreateNew, NativeNonDirectory | NativeWriteThrough);
                    opened.Add(file);
                    var info = ReadInfo(file);
                    if ((info.Attributes & Directory) != 0 || info.Links != 1) throw new IOException("not_private");
                    var bytes = Encoding.ASCII.GetBytes(Marker(names[i], tokens[i]));
                    uint written;
                    if (!WriteFile(file, bytes, (uint)bytes.Length, out written, IntPtr.Zero)
                        || written != bytes.Length || !FlushFileBuffers(file)) throw LastError();
                    result[i] = new {
                        gitDir = gitDir, name = names[i], token = tokens[i],
                        directoryId = directory.Identity, fileId = ReadIdentity(file, info)
                    };
                }
                return result;
            } catch {
                foreach (var file in opened) {
                    try { DeleteByHandle(file); } catch { /* Leave an unproven name in place. */ }
                }
                throw;
            } finally { foreach (var file in opened) file.Dispose(); }
        }
    }

    public static object Publish(string gitDir, string name, string token, string directoryId, string fileId)
    {
        CheckName(name, token);
        using (var directory = new DirectoryChain(gitDir, true)) {
            if (directory.Identity != directoryId) throw new IOException("directory_changed");
            using (var source = OpenRelative(directory.Handle, Temporary(token), GenericRead | Delete, ShareRead,
                OpenExisting, NativeNonDirectory)) {
                if (source == null || !IsOwned(source, Marker(name, token), fileId)) throw new IOException("source_changed");
                var leaf = Encoding.Unicode.GetBytes(name);
                var rename = new byte[(20 + leaf.Length + 7) & ~7];
                // Flags at offset zero stay clear. An occupied destination cannot be replaced.
                Buffer.BlockCopy(BitConverter.GetBytes(directory.Handle.DangerousGetHandle().ToInt64()), 0, rename, 8, 8);
                Buffer.BlockCopy(BitConverter.GetBytes(leaf.Length), 0, rename, 16, 4);
                Buffer.BlockCopy(leaf, 0, rename, 20, leaf.Length);
                IoStatusBlock io;
                var status = NtSetInformationFile(source, out io, rename, (uint)rename.Length, FileRenameInformationEx);
                if (status == NameCollision) return "occupied";
                if (status < 0) throw NativeError(status);
                return new { status = "published", fileId = ReadIdentity(source, ReadInfo(source)) };
            }
        }
    }

    static string CleanupOne(SafeFileHandle directory, string name, string marker, string fileId)
    {
        try {
            using (var file = OpenRelative(directory, name, GenericRead | Delete, ShareRead, OpenExisting, NativeNonDirectory)) {
                if (file == null) return "absent";
                if (!IsOwned(file, marker, fileId)) return "manual";
                DeleteByHandle(file);
            }

            // Existing readers may keep the name delete-pending after our handle closes.
            // Only a definite "name not found" allows the caller to discard its evidence.
            using (var remaining = OpenRelative(directory, name, ReadAttributes, ShareRead | ShareWrite | ShareDelete,
                OpenExisting, NativeNonDirectory)) return remaining == null ? "removed" : "manual";
        } catch { return "manual"; }
    }

    public static string Cleanup(string gitDir, string name, string token, string directoryId, string fileId)
    {
        CheckName(name, token);
        using (var directory = new DirectoryChain(gitDir, false)) {
            if (directory.Identity != directoryId) return "manual";
            var marker = Marker(name, token);
            var target = CleanupOne(directory.Handle, name, marker, fileId);
            var temporary = CleanupOne(directory.Handle, Temporary(token), marker, fileId);
            if (target == "manual" || temporary == "manual") return "manual";
            return target == "removed" || temporary == "removed" ? "removed" : "absent";
        }
    }
}
'@
  if ($request.action -eq 'prepare-ref') {
    $result = [CodrynGitLocks]::PrepareRef([string]$request.commonDir, [string]$request.name, [string]$request.commit)
  } elseif ($request.action -eq 'cleanup-ref') {
    $item = $request.evidence
    $result = [CodrynGitLocks]::CleanupRef([string]$item.commonDir, [string]$item.name, [string]$item.commit, [string]$item.parentId, [string]$item.directoryId, [string]$item.commonId, [string]$item.headId)
  } elseif ($request.action -eq 'prepare-index') {
    $result = [CodrynGitLocks]::PrepareIndex([string]$request.gitDir, [string]$request.name)
  } elseif ($request.action -eq 'populate-empty-index') {
    $item = $request.evidence
    $result = [CodrynGitLocks]::PopulateEmptyIndex([string]$item.gitDir, [string]$item.name, [string]$item.directoryId, [string]$item.fileId, [string]$request.algorithm)
  } elseif ($request.action -eq 'populate-index') {
    $item = $request.evidence
    $result = [CodrynGitLocks]::PopulateIndex([string]$item.gitDir, [string]$item.name, [string]$item.directoryId, [string]$item.fileId, [string]$request.hash)
  } elseif ($request.action -eq 'cleanup-index') {
    $item = $request.evidence
    $result = [CodrynGitLocks]::CleanupIndex([string]$item.gitDir, [string]$item.name, [string]$item.directoryId, [string]$item.fileId)
  } elseif ($request.action -eq 'prepare') {
    $result = [CodrynGitLocks]::Prepare([string]$request.gitDir, [string[]]$request.locks.name, [string[]]$request.locks.token)
  } else {
    $item = $request.evidence
    if ($request.action -eq 'publish') {
      $result = [CodrynGitLocks]::Publish([string]$item.gitDir, [string]$item.name, [string]$item.token, [string]$item.directoryId, [string]$item.fileId)
    } elseif ($request.action -eq 'cleanup') {
      $result = [CodrynGitLocks]::Cleanup([string]$item.gitDir, [string]$item.name, [string]$item.token, [string]$item.directoryId, [string]$item.fileId)
    } else { throw 'invalid_action' }
  }
  [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $result -Compress -Depth 3))))
} catch {
  [Console]::Error.WriteLine('git_lock_worker_failed')
  exit 1
}
