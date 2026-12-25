# Last Question for Orca

[![Tests](https://github.com/SerjD1t/orca-last-question/actions/workflows/test.yml/badge.svg)](https://github.com/SerjD1t/orca-last-question/actions/workflows/test.yml) · [На русском](README.ru.md)

Reading a long answer? Jump back to the message that started it with a single shortcut. The plugin selects your latest sent message in the current Orca chat, even if it has no question mark.

| Platform | Shortcut | Requirements |
| --- | --- | --- |
| Windows | **Alt + −** | 64-bit Windows with the .NET Framework 4.x compiler |
| macOS | **Option + −** | Accessibility permission for Orca |

Use the minus key next to 0 on the top row. You can also run **Chat — Jump to my last question** from the command palette or change the shortcut in Orca settings.

## Install

Requires Orca desktop 1.4.322 or later with the English or Russian interface. Run this on the computer where you read the chat.

```sh
orca plugin install SerjD1t/orca-last-question
```

Review the code and permissions. If you trust the plugin, run the approval command printed by Orca. Disable any local copy using the same shortcut first.

- **Windows** builds a small helper from the included C# source in a temporary folder on first use in a worker session. The first jump can take a moment. The worker removes this folder on normal deactivation.
- **macOS** uses the built-in JavaScript for Automation interpreter. In **System Settings → Privacy & Security → Accessibility**, enable Orca, then reopen it. [Apple's guide](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac) explains this permission. It allows control of other apps, so grant it only to software you trust.

## Using the shortcut

1. Open a native chat with one or more sent messages. Keep the **Your messages** rail visible at the right edge. Widen the chat to at least 512 pixels if necessary.
2. With Orca in front, press the shortcut. If multiple message rails are visible, expand just the chat you want.
3. If the shortcut is already taken or types a dash on your keyboard layout, reassign it in Orca's keyboard shortcuts or use the palette command.

This plugin uses Orca's [message rail](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/agents/native-chat.mdx) through Windows UI Automation or macOS Accessibility. It depends on the control labels exposed by Orca. An Orca update may change them. Terminal sessions and other interface languages are unsupported.

## Permissions and privacy

Orca runs this plugin as a trusted worker under your account. It requests notifications for errors. On command, it checks the foreground Orca window, looks for a single message rail and activates the marker numbered N of N. Accessibility labels can include message text. The plugin does not log or save those labels, send them over the network, read the clipboard or simulate mouse and keyboard input.

## Development

```sh
node --test test/jump.test.mjs
orca plugin validate .
orca plugin check .
```

The tests exercise the Windows compiler and helper on Windows, the system automation bridge on macOS, and selection logic with simulated controls. They do not grant Accessibility permission or press a button in a live chat.

For a manual check, navigate to an earlier turn in a long chat, use the shortcut, and confirm the last sent message comes into view. Repeat with two visible message rails and verify the plugin asks you to choose one.

[MIT license](LICENSE)
