using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using WinUIA;

internal static class LastQuestion
{
    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr handle, out int pid);

    // Orca keeps the final marker even when it samples a long chat.
    // The accessible name includes the prompt after the colon. Never log it.
    private static readonly Regex LastMarker = new Regex(
        @"^(?:Сообщение ([1-9][0-9]*) из \1|Message ([1-9][0-9]*) of \2):");

    private static bool IsOrca(IntPtr window)
    {
        int pid;
        if (window == IntPtr.Zero || GetWindowThreadProcessId(window, out pid) == 0) return false;
        using (var app = Process.GetProcessById(pid))
            return String.Equals(app.ProcessName, "Orca", StringComparison.OrdinalIgnoreCase);
    }

    private static int Activate(bool probe, Action invoke, Action expand)
    {
        var action = invoke ?? expand;
        if (action == null) return 5;
        if (!probe) action();
        return 0;
    }

    private static bool TestActivation()
    {
        int calls = 0;
        Action invoke = () => calls += 1;
        Action expand = () => calls += 10;
        return Activate(true, null, expand) == 0 && calls == 0 &&
               Activate(false, invoke, expand) == 0 && calls == 1 &&
               Activate(false, null, expand) == 0 && calls == 11 &&
               Activate(false, null, null) == 5 && calls == 11;
    }

    private static int Jump(bool probe)
    {
        var window = GetForegroundWindow();
        if (!IsOrca(window)) return 1;
        const int ControlType = 30003, Name = 30005, Offscreen = 30022;
        const int Button = 50000, Toolbar = 50021, Invoke = 10000, ExpandCollapse = 10005;
        const TreeScope descendants = TreeScope.TreeScope_Descendants;
        IUIAutomation uia = new CUIAutomation();
        var root = uia.ElementFromHandle(window);
        var labels = uia.CreateOrCondition(uia.CreatePropertyCondition(Name, "Ваши сообщения"),
                                           uia.CreatePropertyCondition(Name, "Your messages"));
        var visibleToolbar = uia.CreateAndCondition(uia.CreatePropertyCondition(ControlType, Toolbar),
                                                   uia.CreatePropertyCondition(Offscreen, false));
        var rails = root.FindAll(descendants, uia.CreateAndCondition(visibleToolbar, labels));
        if (rails.Length == 0) return 2;
        if (rails.Length != 1) return 3;

        var buttons = rails.GetElement(0).FindAll(descendants, uia.CreatePropertyCondition(ControlType, Button));
        IUIAutomationElement target = null;
        for (int i = 0; i < buttons.Length; i++)
        {
            var button = buttons.GetElement(i);
            if (button.CurrentIsOffscreen != 0 || !LastMarker.IsMatch(button.CurrentName)) continue;
            if (target != null) return 3;
            target = button;
        }
        if (target == null) return 4;
        if (target.CurrentIsEnabled == 0) return 5;

        // The current rail marker has aria-expanded=false. Chromium exposes
        // Expand instead of Invoke here. Legacy DoDefaultAction can silently
        // do nothing when Orca already considers the last turn current.
        var invoke = target.GetCurrentPattern(Invoke) as IUIAutomationInvokePattern;
        Action expand = null;
        if (invoke == null)
        {
            var pattern = target.GetCurrentPattern(ExpandCollapse) as IUIAutomationExpandCollapsePattern;
            if (pattern != null && pattern.CurrentExpandCollapseState == ExpandCollapseState.ExpandCollapseState_Collapsed)
                expand = pattern.Expand;
        }
        if (GetForegroundWindow() != window || !IsOrca(window)) return 1;
        return Activate(probe, invoke == null ? null : new Action(invoke.Invoke), expand);
    }

    [MTAThread]
    private static int Main(string[] args)
    {
        try
        {
            if (args.Length == 0) return Jump(false);
            if (args.Length == 1 && args[0] == "--probe") return Jump(true);
            if (args.Length == 1 && args[0] == "--test")
                return TestActivation() && LastMarker.IsMatch("Сообщение 12 из 12: вопрос") &&
                    LastMarker.IsMatch("Message 1 of 1: hello") &&
                    !LastMarker.IsMatch("Сообщение 2 из 12: вопрос") &&
                    !LastMarker.IsMatch("Message 1 of 10: Message 10 of 10: x") &&
                    !LastMarker.IsMatch("Other Message 1 of 1: hello") ? 0 : 7;
            return 8;
        }
        catch (Exception) { return 6; }
    }
}
