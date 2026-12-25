// Build-time only. Generate COM definitions from Windows' UIAutomationCore type library.
using System;
using System.Reflection;
using System.Reflection.Emit;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

class ImportTypes : ITypeLibImporterNotifySink
{
    [DllImport("oleaut32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void LoadTypeLibEx(string path, int mode, out ITypeLib library);

    public Assembly ResolveRef(object library) { throw new NotSupportedException(); }
    public void ReportEvent(ImporterEventKind kind, int code, string message) {}

    public static void Main()
    {
        ITypeLib library;
        LoadTypeLibEx(System.IO.Path.Combine(Environment.SystemDirectory, "UIAutomationCore.dll"), 2, out library);
        const string output = "WinUIA.dll";
        AssemblyBuilder assembly = new TypeLibConverter().ConvertTypeLibToAssembly(
            library, output, TypeLibImporterFlags.None, new ImportTypes(), null, null, "WinUIA", null);
        assembly.Save(output);
    }
}
