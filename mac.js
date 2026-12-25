// JavaScript for Automation (JXA). The only output is a numeric status.
function isLast(label) {
  return /^(?:Message ([1-9][0-9]*) of \1|Сообщение ([1-9][0-9]*) из \2):/.test(label)
}

function findTarget(root, ax) {
  const queue = [root]
  let toolbar = null
  let target = null
  for (let i = 0; i < queue.length; i++) {
    // Fail closed on excessively large or cyclic trees.
    if (i >= 8000) return { code: 6 }
    const node = queue[i]
    const role = ax.role(node)
    if (role === 'AXToolbar' || role === 'AXGroup') {
      const label = ax.label(node)
      if (label === 'Your messages' || label === 'Ваши сообщения') {
        if (toolbar) return { code: 3 }
        toolbar = node
        continue
      }
    }
    // Skip transcript text, text fields and non-container controls.
    if (!/^(AXStaticText|AXTextField|AXTextArea|AXButton|AXImage|AXLink|AXMenuBar)$/.test(role)) {
      for (const child of ax.children(node)) queue.push(child)
    }
  }
  if (!toolbar) return { code: 2 }

  const markers = ax.children(toolbar).slice()
  for (let i = 0; i < markers.length; i++) {
    if (i >= 512) return { code: 6 }
    const node = markers[i]
    const role = ax.role(node)
    if (role === 'AXButton' || role === 'AXPopUpButton' || role === 'AXMenuButton') {
      if (!isLast(ax.label(node))) continue
      if (target) return { code: 3 }
      target = node
    } else if (role === 'AXGroup') {
      for (const child of ax.children(node)) markers.push(child)
    }
  }
  return target ? { code: 0, target: target } : { code: 4 }
}

function loadAX() {
  ObjC.import('AppKit')
  ObjC.import('ApplicationServices')
  ObjC.bindFunction('AXIsProcessTrusted', ['bool', []])
  ObjC.bindFunction('AXUIElementCreateApplication', ['id', ['unsigned int']])
  ObjC.bindFunction('AXUIElementCopyAttributeValue', ['int', ['id', 'id', 'id*']])
  ObjC.bindFunction('AXUIElementSetAttributeValue', ['int', ['id', 'id', 'id']])
  ObjC.bindFunction('AXUIElementPerformAction', ['int', ['id', 'id']])
  ObjC.bindFunction('CFEqual', ['bool', ['id', 'id']])
}

function attr(node, key) {
  const out = Ref()
  if ($.AXUIElementCopyAttributeValue(node, key, out) !== 0) return null
  return out[0]
}

function scalar(node, key) {
  const value = attr(node, key)
  return value === null ? null : ObjC.unwrap(value)
}

const nativeAX = {
  role: node => scalar(node, 'AXRole'),
  label: node => scalar(node, 'AXDescription') || scalar(node, 'AXTitle') || scalar(node, 'AXLabel') || '',
  children: node => {
    const value = attr(node, 'AXChildren')
    return value === null ? [] : ObjC.unwrap(value)
  }
}

function run(argv) {
  loadAX()
  if (argv[0] === '--test') {
    // Smoke-test the system bridge without requiring UI permissions or pressing anything.
    const element = $.AXUIElementCreateApplication($.NSProcessInfo.processInfo.processIdentifier)
    attr(element, 'AXRole')
    $.AXIsProcessTrusted()
    if (!$.CFEqual(element, element)) throw new Error('AX bridge unavailable')
    const button = { role: 'AXButton', label: 'Message 2 of 2: test' }
    const root = { role: 'AXToolbar', label: 'Your messages', children: [button] }
    const mock = { role: n => n.role, label: n => n.label, children: n => n.children || [] }
    return findTarget(root, mock).target === button ? '0' : '6'
  }
  if (argv.length && argv[0] !== '--probe') return '6'
  const front = $.NSWorkspace.sharedWorkspace.frontmostApplication
  if (ObjC.unwrap(front.localizedName) !== 'Orca' && ObjC.unwrap(front.bundleURL.lastPathComponent) !== 'Orca.app') return '1'
  if (!$.AXIsProcessTrusted()) return '7'
  const pid = front.processIdentifier
  const app = $.AXUIElementCreateApplication(pid)
  // Electron may defer exposing web content until an accessibility client requests it.
  $.AXUIElementSetAttributeValue(app, 'AXManualAccessibility', $(true))
  const win = attr(app, 'AXFocusedWindow')
  if (!win) return '6'
  let result = findTarget(win, nativeAX)
  if (result.code === 2) {
    delay(0.15)
    result = findTarget(win, nativeAX)
  }
  if (result.code) return String(result.code)
  const button = result.target
  if (!scalar(button, 'AXEnabled') || !isLast(nativeAX.label(button))) return '5'
  const current = attr(app, 'AXFocusedWindow')
  if ($.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier !== pid ||
      !current || !$.CFEqual(win, current)) return '1'
  if (argv[0] === '--probe') return '0'
  return $.AXUIElementPerformAction(button, 'AXPress') === 0 ? '0' : '5'
}
