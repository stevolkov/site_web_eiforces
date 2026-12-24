param(
  [string]$Mode = "projects",
  [string]$QueryFile = "scripts\.tmp-query.sql",
  [string]$ProjectRef = "wwxrxqbiueowedrsilto"
)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class DshCredentialReader
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct CREDENTIAL
    {
        public uint Flags;
        public uint Type;
        [MarshalAs(UnmanagedType.LPWStr)] public string TargetName;
        [MarshalAs(UnmanagedType.LPWStr)] public string Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint CredentialBlobSize;
        public IntPtr CredentialBlob;
        public uint Persist;
        public uint AttributeCount;
        public IntPtr Attributes;
        [MarshalAs(UnmanagedType.LPWStr)] public string TargetAlias;
        [MarshalAs(UnmanagedType.LPWStr)] public string UserName;
    }

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredRead(string target, int type, int reservedFlag, out IntPtr credentialPtr);

    [DllImport("advapi32.dll", SetLastError = true)]
    private static extern void CredFree(IntPtr cred);

    public static string Read(string target)
    {
        IntPtr ptr;
        if (!CredRead(target, 1, 0, out ptr)) return null;
        try
        {
            var cred = Marshal.PtrToStructure<CREDENTIAL>(ptr);
            var bytes = new byte[cred.CredentialBlobSize];
            Marshal.Copy(cred.CredentialBlob, bytes, 0, bytes.Length);
            return System.Text.Encoding.UTF8.GetString(bytes);
        }
        finally
        {
            CredFree(ptr);
        }
    }
}
"@

Write-Output "Lecture du jeton..."
$token = [DshCredentialReader]::Read("Supabase CLI:supabase")
Write-Output "Jeton lu: $($token -ne $null), longueur $($token.Length)"
if ([string]::IsNullOrWhiteSpace($token)) { throw "Jeton introuvable." }
$headers = @{ Authorization = "Bearer $token" }
if ($Mode -eq "projects") {
  Write-Output "Appel projects..."
  $response = Invoke-WebRequest -Uri "https://api.supabase.com/v1/projects" -Headers $headers -TimeoutSec 30 -UseBasicParsing
  Write-Output "HTTP $($response.StatusCode)"
  Write-Output ($response.Content.Substring(0, [Math]::Min(500, $response.Content.Length)))
} else {
  Write-Output "Appel SQL..."
  $query = Get-Content -LiteralPath $QueryFile -Raw
  $body = @{ query = $query } | ConvertTo-Json -Depth 10
  $response = Invoke-WebRequest -Uri "https://api.supabase.com/v1/projects/$ProjectRef/database/query" -Method Post -Headers ($headers + @{ "Content-Type" = "application/json" }) -Body $body -TimeoutSec 30 -UseBasicParsing
  Write-Output "HTTP $($response.StatusCode)"
  Write-Output $response.Content
}
