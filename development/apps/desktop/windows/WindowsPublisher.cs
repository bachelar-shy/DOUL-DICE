using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace Doul.Dice;

internal static class WindowsPublisher
{
    private static readonly Guid VerifyV2 = new("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");
    private const uint NoUi = 2, WholeChain = 1, FileChoice = 1, Verify = 1, Close = 2;
    private const uint RevocationExcludeRoot = 0x80, DisableWeakHashes = 0x2000;

    internal static bool IsTrusted(FileStream file, byte[] publisher, Version version)
    {
        if (publisher.Length != 32) return false;

        Microsoft.Win32.SafeHandles.SafeFileHandle? handle = null;
        var handleAdded = false;
        var infoPtr = IntPtr.Zero;
        var infoMarshaled = false;
        var verifyCompleted = false;
        var data = default(TrustData);
        var action = VerifyV2;
        try
        {
            handle = file.SafeFileHandle;
            if (handle.IsInvalid || handle.IsClosed) return false;
            handle.DangerousAddRef(ref handleAdded);
            var info = new TrustFile
            {
                Size = (uint)Marshal.SizeOf<TrustFile>(), Name = file.Name,
                Handle = handle.DangerousGetHandle()
            };
            infoPtr = Marshal.AllocHGlobal(Marshal.SizeOf<TrustFile>());
            Marshal.StructureToPtr(info, infoPtr, false);
            infoMarshaled = true;
            data = new TrustData
            {
                Size = (uint)Marshal.SizeOf<TrustData>(), UiChoice = NoUi, RevocationChecks = WholeChain,
                UnionChoice = FileChoice, File = infoPtr, StateAction = Verify,
                Flags = RevocationExcludeRoot | DisableWeakHashes
            };

            var status = WinVerifyTrust(new IntPtr(-1), ref action, ref data);
            verifyCompleted = true;
            if (status != 0 || data.State == IntPtr.Zero) return false;
            var provider = WTHelperProvDataFromStateData(data.State);
            if (provider == IntPtr.Zero) return false;
            var signer = WTHelperGetProvSignerFromChain(provider, 0, false, 0);
            if (signer == IntPtr.Zero) return false;
            var certData = WTHelperGetProvCertFromChain(signer, 0);
            if (certData == IntPtr.Zero) return false;
            var cert = Marshal.PtrToStructure<ProviderCert>(certData);
            if (cert.Context == IntPtr.Zero) return false;
            using var certificate = new X509Certificate2(cert.Context);
            if (!CryptographicOperations.FixedTimeEquals(certificate.GetCertHash(HashAlgorithmName.SHA256), publisher))
                return false;
            var metadata = FileVersionInfo.GetVersionInfo(file.Name);
            return metadata.FileMajorPart == version.Major && metadata.FileMinorPart == version.Minor &&
                metadata.FileBuildPart == version.Build && metadata.FilePrivatePart == 0;
        }
        catch (ObjectDisposedException)
        {
            return false;
        }
        finally
        {
            if (verifyCompleted)
            {
                data.StateAction = Close;
                WinVerifyTrust(new IntPtr(-1), ref action, ref data);
            }
            if (infoMarshaled) Marshal.DestroyStructure<TrustFile>(infoPtr);
            if (infoPtr != IntPtr.Zero) Marshal.FreeHGlobal(infoPtr);
            if (handleAdded) handle!.DangerousRelease();
        }
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct TrustFile
    {
        internal uint Size;
        [MarshalAs(UnmanagedType.LPWStr)] internal string Name;
        internal IntPtr Handle;
        internal IntPtr KnownSubject;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct TrustData
    {
        internal uint Size;
        internal IntPtr PolicyCallbackData, SipClientData;
        internal uint UiChoice, RevocationChecks, UnionChoice;
        internal IntPtr File;
        internal uint StateAction;
        internal IntPtr State, UrlReference;
        internal uint Flags, UiContext;
        internal IntPtr SignatureSettings;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProviderCert
    {
        internal uint Size;
        internal IntPtr Context;
    }

    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern int WinVerifyTrust(IntPtr window, ref Guid action, ref TrustData data);

    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperProvDataFromStateData(IntPtr state);

    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperGetProvSignerFromChain(IntPtr provider, uint index,
        [MarshalAs(UnmanagedType.Bool)] bool counterSigner, uint counterSignerIndex);

    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperGetProvCertFromChain(IntPtr signer, uint index);
}
