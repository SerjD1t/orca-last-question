import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const file = name => fileURLToPath(new URL(name, import.meta.url))
const problems = {
  1: 'Bring the Orca chat window to the front and try again.',
  2: 'Open a chat and widen it until the Your messages rail appears.',
  3: 'Multiple message rails or targets are visible. Expand one chat and try again.',
  4: 'No last message marker found. Use the English or Russian Orca interface.',
  5: 'Orca could not activate the last message marker. Close overlays and try again.',
  6: 'The chat window changed or is unavailable. Try again.',
  7: 'Allow Orca in System Settings → Privacy & Security → Accessibility, then reopen Orca.',
  8: 'This shortcut supports desktop Orca on Windows and macOS.',
  9: 'The Windows helper could not be built. Check .NET Framework 4.x and local execution permissions.'
}

function execute(program, args, { cwd, timeout = 6000, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      cwd, windowsHide: true, timeout,
      stdio: ['ignore', capture ? 'pipe' : 'ignore', 'ignore']
    })
    let stdout = ''
    if (capture) child.stdout.on('data', data => { stdout += data })
    child.once('error', reject)
    child.once('close', code => resolve({ code, output: stdout.trim() }))
  })
}

// Build only from the installed sources, outside the immutable plugin directory.
// Never execute a binary left in a shared or predictable cache by an earlier run.
let directory
async function windowsHelper() {
  if (directory) return join(directory, 'LastQuestion.exe')
  const cwd = await mkdtemp(join(tmpdir(), 'orca-last-question-'))
  try {
    const compiler = join(process.env.SystemRoot || process.env.WINDIR,
      'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
    const flags = ['/nologo', '/codepage:65001', '/optimize+', '/warnaserror+']
    const steps = [
      [compiler, [...flags, '/out:ImportTypes.exe', file('ImportTypes.cs')]],
      [join(cwd, 'ImportTypes.exe'), []],
      [compiler, [...flags, '/target:winexe', '/link:WinUIA.dll', '/out:LastQuestion.exe', file('LastQuestion.cs')]]
    ]
    for (const [program, args] of steps) {
      const result = await execute(program, args, { cwd, timeout: 10000 })
      if (result.code !== 0) throw new Error('Windows helper build failed')
    }
    directory = cwd
    return join(cwd, 'LastQuestion.exe')
  } catch (error) {
    await rm(cwd, { force: true, recursive: true })
    throw error
  }
}

export async function jump(mode = '') {
  if (mode && mode !== '--probe' && mode !== '--test') throw new Error('Invalid mode')
  const args = mode ? [mode] : []
  if (process.platform === 'win32') {
    const helper = await windowsHelper().catch(() => null)
    if (!helper) return 9
    return (await execute(helper, args)).code ?? 6
  }
  if (process.platform === 'darwin') {
    const result = await execute('/usr/bin/osascript',
      ['-l', 'JavaScript', file('mac.js'), ...args], { capture: true })
    return result.code === 0 && /^[0-7]$/.test(result.output) ? Number(result.output) : 6
  }
  return 8
}

let pending
export function createHandler(orca, run) {
  return async () => {
    if (pending) return
    pending = Promise.resolve().then(() => run()).catch(() => 6)
    try {
      const code = await pending
      if (code !== 0) await orca.host.call('notifications.show', {
        title: 'Last Question for Orca', body: problems[code] ?? problems[6]
      })
    } finally {
      pending = undefined
    }
  }
}

export default function activate(orca) {
  orca.commands.register('jump', createHandler(orca, jump))
}

export async function deactivate() {
  await pending
  if (directory) {
    const cwd = directory
    directory = undefined
    await rm(cwd, { recursive: true, force: true, maxRetries: 2 })
  }
}
