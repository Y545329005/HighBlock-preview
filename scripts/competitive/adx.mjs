#!/usr/bin/env node
/**
 * adx — Android probe CLI for competitive-app research.
 *
 * Three primitives, one command each, single-line JSON out:
 *   read  : tree / text / wait
 *   act   : tap / type / swipe / back / home / start
 *   prove : shot / cast / flow
 *
 * Lifecycle: boot / down / status / doctor / install / pkgs
 *
 * Design rules (do not break):
 *  - never tap by pixel guess: resolve selectors against the UI hierarchy
 *  - never depend on the caller's shell profile: resolve SDK/JDK here
 *  - every command prints one JSON object on stdout, exit code 0/1
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const AVD = process.env.ADX_AVD || 'probe'
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')
const SDK_CANDIDATES = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  '/opt/homebrew/share/android-commandlinetools',
  path.join(os.homedir(), 'Library/Android/sdk'),
].filter(Boolean)

const SDK = SDK_CANDIDATES.find((p) => fs.existsSync(path.join(p, 'platform-tools', 'adb')))
if (!SDK) die({ error: 'no android sdk', searched: SDK_CANDIDATES, fix: 'run scripts/competitive/setup.sh' })

const ADB = path.join(SDK, 'platform-tools', 'adb')
const EMU = path.join(SDK, 'emulator', 'emulator')
const JAVA_CANDIDATES = [
  process.env.JAVA_HOME,
  '/opt/homebrew/opt/openjdk@17',
  '/opt/homebrew/opt/openjdk',
].filter(Boolean)
const JAVA_HOME = JAVA_CANDIDATES.find((p) => fs.existsSync(path.join(p, 'bin', 'java')))

const ENV = {
  ...process.env,
  ...(JAVA_HOME ? { JAVA_HOME } : {}),
  PATH: `${path.join(SDK, 'platform-tools')}:${path.join(SDK, 'emulator')}:${JAVA_HOME ? path.join(JAVA_HOME, 'bin') : ''}:${process.env.PATH}`,
}

const DEFAULT_OUT = path.join(REPO, 'docs/competitive/_raw')
const SERIAL = process.env.ADX_SERIAL || 'emulator-5554'
// ADB target for everything that is not emulator control. Two devices (probe +
// a USB phone) is the normal state while exporting a competitor APK.
let DEV = null

// ---------------------------------------------------------------- primitives

// flow runs sub-commands; while it does, they must not print (one JSON per call)
let QUIET = false
function die(obj) {
  if (QUIET) throw new Error(obj.error + (obj.selector ? ` (${obj.selector})` : ''))
  process.stdout.write(JSON.stringify({ ok: false, ...obj }) + '\n')
  process.exit(1)
}
function out(obj) {
  if (QUIET) return
  process.stdout.write(JSON.stringify({ ok: true, ...obj }) + '\n')
}
function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    env: ENV,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  })
}
function adb(args, opts = {}) {
  const withSerial = DEV && args[0] !== '-s' ? ['-s', DEV, ...args] : args
  return run(ADB, withSerial, opts)
}
function sh(cmd) {
  return adb(['shell', cmd])
}
function trySh(cmd) {
  try {
    return sh(cmd).trim()
  } catch {
    return ''
  }
}
function devices() {
  return adb(['devices'])
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l.endsWith('device'))
    .map((l) => l.split(/\s+/)[0])
}
function booted(serial = SERIAL) {
  try {
    return adb(['-s', serial, 'shell', 'getprop', 'sys.boot_completed']).trim() === '1'
  } catch {
    return false
  }
}
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// ---------------------------------------------------------------- tree model

function parseAttrs(s) {
  const attrs = {}
  const re = /([a-zA-Z0-9_:.-]+)="([^"]*)"/g
  let m
  while ((m = re.exec(s))) {
    attrs[m[1]] = m[2]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
  }
  return attrs
}
function parseBounds(s) {
  const m = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(s || '')
  return m ? [+m[1], +m[2], +m[3], +m[4]] : null
}
function parseTree(xml) {
  const nodes = []
  const stack = []
  const re = /<node\b([^>]*?)(\/?)>|<\/node>/g
  let m
  while ((m = re.exec(xml))) {
    if (m[0].startsWith('</')) {
      stack.pop()
      continue
    }
    const a = parseAttrs(m[1])
    const n = {
      i: nodes.length,
      depth: stack.length,
      parent: stack.length ? stack[stack.length - 1].i : -1,
      text: a.text || '',
      desc: a['content-desc'] || '',
      id: a['resource-id'] || '',
      cls: a.class || '',
      pkg: a['package'] || '',
      bounds: parseBounds(a.bounds),
      clickable: a.clickable === 'true',
      scrollable: a.scrollable === 'true',
      enabled: a.enabled !== 'false',
      focused: a.focused === 'true',
    }
    nodes.push(n)
    if (!m[2]) stack.push(n)
  }
  return nodes
}
function dumpTree() {
  // dump to a file: /dev/tty mixes the "dumped to" banner into stdout on some builds
  sh('uiautomator dump --compressed /sdcard/adx.xml >/dev/null 2>&1')
  const xml = adb(['exec-out', 'cat', '/sdcard/adx.xml'])
  if (!xml.includes('<hierarchy')) die({ error: 'ui dump failed', hint: 'FLAG_SECURE? try: text' })
  return parseTree(xml)
}
function visible(nodes) {
  return nodes.filter(
    (n) => n.text || n.desc || n.clickable || n.scrollable,
  )
}
function compact(n) {
  const o = { i: n.i }
  if (n.text) o.t = n.text
  if (n.desc) o.d = n.desc
  if (n.id) o.id = n.id.split('/').pop()
  o.c = n.cls.split('.').pop()
  if (n.bounds) o.b = n.bounds
  if (n.clickable) o.tap = 1
  if (n.scrollable) o.scroll = 1
  return o
}
function describe(nodes) {
  return visible(nodes)
    .map((n) => `[${n.i}] ${n.text || n.desc || '(no label)'} · ${n.cls.split('.').pop()}${n.clickable ? ' · tap' : ''} ${n.bounds ? `${n.bounds[0]},${n.bounds[1]} ${n.bounds[2] - n.bounds[0]}x${n.bounds[3] - n.bounds[1]}` : ''}`)
    .join('\n')
}

// selector: #12 | id=foo | text=foo | desc=foo | plain text
function resolve(nodes, sel) {
  let cands = []
  let mm
  if ((mm = /^#(\d+)$/.exec(sel))) {
    const n = nodes[+mm[1]]
    if (n) cands = [n]
  } else if (sel.startsWith('id=')) {
    const v = sel.slice(3)
    cands = nodes.filter((n) => n.id.endsWith(v) || n.id.includes(v))
  } else if (sel.startsWith('text=')) {
    const v = sel.slice(5).toLowerCase()
    cands = nodes.filter((n) => n.text.toLowerCase().includes(v) || n.desc.toLowerCase().includes(v))
  } else if (sel.startsWith('desc=')) {
    const v = sel.slice(5).toLowerCase()
    cands = nodes.filter((n) => n.desc.toLowerCase().includes(v))
  } else {
    const v = sel.toLowerCase()
    cands = nodes.filter((n) => n.text.toLowerCase() === v || n.desc.toLowerCase() === v)
    if (!cands.length) cands = nodes.filter((n) => n.text.toLowerCase().includes(v) || n.desc.toLowerCase().includes(v))
  }
  if (!cands.length) return null
  const area = (n) => (n.bounds ? (n.bounds[2] - n.bounds[0]) * (n.bounds[3] - n.bounds[1]) : 1e12)
  cands.sort((a, b) => (b.clickable ? 1 : 0) - (a.clickable ? 1 : 0) || area(a) - area(b))
  return cands[0]
}
function clickableTarget(nodes, n) {
  let cur = n
  for (let guard = 0; cur && guard < 12; guard++) {
    if (cur.clickable && cur.bounds) return cur
    if (cur.parent < 0) break
    cur = nodes[cur.parent]
  }
  return n
}

function shotsDir(flagOut) {
  const dir = path.resolve(flagOut || DEFAULT_OUT)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}
function stamp() {
  const d = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

// ---------------------------------------------------------------- commands

const CMD = {}

CMD.status = () => {
  out({ serial: SERIAL, booted: booted(), devices: devices(), avd: AVD, sdk: SDK })
}

CMD.doctor = () => {
  const t0 = Date.now()
  const checks = []
  const add = (name, fn) => {
    const s = Date.now()
    try {
      const detail = fn()
      checks.push({ check: name, status: 'PASS', detail: String(detail).slice(0, 200), ms: Date.now() - s })
    } catch (e) {
      checks.push({ check: name, status: 'FAIL', detail: String(e.message || e).split('\n')[0].slice(0, 200), ms: Date.now() - s })
    }
  }
  add('sdk', () => SDK)
  add('java', () => {
    const v = run(path.join(JAVA_HOME, 'bin', 'java'), ['-version'], { stdio: ['ignore', 'pipe', 'pipe'] })
    return (v || '').split('\n')[0] || 'ok'
  })
  add('adb', () => adb(['version']).split('\n')[0])
  add('emulator.bin', () => (fs.existsSync(EMU) ? EMU : (() => { throw new Error('missing ' + EMU) })()))
  add('system.image', () => {
    const dir = path.join(SDK, 'system-images/android-35/google_apis/arm64-v8a')
    if (!fs.existsSync(dir)) throw new Error('missing ' + dir)
    return dir
  })
  add('avd', () => {
    const p = path.join(os.homedir(), '.android/avd', `${AVD}.avd`)
    if (!fs.existsSync(p)) throw new Error(`no AVD ${AVD} (created by setup.sh)`)
    return p
  })
  add('device', () => devices().join(',') || (() => { throw new Error('no running emulator — run: adx boot') })())
  add('uidump', () => `${dumpTree().length} nodes`)
  add('screencap', () => {
    const buf = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { env: ENV, maxBuffer: 64 << 20 })
    if (buf.length < 2000) throw new Error(`screenshot too small (${buf.length}B) — FLAG_SECURE?`)
    return `${(buf.length / 1024).toFixed(0)}KB`
  })
  const pass = checks.every((c) => c.status === 'PASS')
  out({ pass, totalMs: Date.now() - t0, checks })
  if (!pass) process.exit(1)
}

CMD.boot = (args, opt) => {
  const t0 = Date.now()
  const running = devices().includes(SERIAL)
  if (running && booted()) return out({ serial: SERIAL, already: true, bootMs: 0 })
  if (!running) {
    const logDir = shotsDir(opt.out)
    const logFd = fs.openSync(path.join(logDir, 'emulator.log'), 'a')
    const args = [
      '-avd', AVD,
      '-no-audio', '-no-boot-anim', '-no-metrics',
      '-gpu', opt.window ? 'auto' : 'swiftshader_indirect',
      '-memory', '2048',
      '-netdelay', 'none', '-netspeed', 'full',
    ]
    // headless by default: 8GB host, and screencap works fine without a window.
    // --window is for the one case that needs a human at the screen (typing real
    // credentials for a logged-in collection).
    if (!opt.window) args.unshift('-no-window')
    // deterministic by default: never restore a previous session's snapshot
    // (stale login state / onboarding-dismissed flags would poison a comparison run)
    if (!opt.fast) args.push('-no-snapshot-load')
    if (opt.cold) args.push('-wipe-data')
    const child = spawn(EMU, args, { env: ENV, detached: true, stdio: ['ignore', logFd, logFd] })
    child.unref()
    // wait for the device to appear, then for the framework to finish booting
    const deadline = Date.now() + 240000
    while (Date.now() < deadline) {
      if (devices().includes(SERIAL)) break
      sleep(1000)
    }
    if (!devices().includes(SERIAL)) die({ error: 'emulator did not register within 240s', log: path.join(logDir, 'emulator.log') })
  }
  const deadline = Date.now() + 240000
  while (Date.now() < deadline && !booted()) sleep(1000)
  if (!booted()) die({ error: 'boot_completed never set' })
  sh('input keyevent 82') // dismiss keyguard
  out({ serial: SERIAL, bootMs: Date.now() - t0 })
}

CMD.down = () => {
  try {
    adb(['-s', SERIAL, 'emu', 'kill'])
  } catch {}
  const deadline = Date.now() + 30000
  while (Date.now() < deadline && devices().length) sleep(500)
  out({ devices: devices() })
}

CMD.install = (args) => {
  const target = args[0]
  if (!target) die({ error: 'usage: adx install <file.apk | dir-of-splits>' })
  if (!DEV) DEV = devices().includes(SERIAL) ? SERIAL : null
  const abs = path.resolve(target)
  const isDir = fs.existsSync(abs) && fs.statSync(abs).isDirectory()
  const apks = isDir ? fs.readdirSync(abs).filter((f) => f.endsWith('.apk')).map((f) => path.join(abs, f)) : [abs]
  if (!apks.length) die({ error: 'no .apk found', dir: abs })
  const before = new Set(thirdParty())
  if (apks.length > 1) adb(['install-multiple', '-r', '-g', ...apks])
  else adb(['install', '-r', '-g', apks[0]])
  const after = thirdParty()
  const fresh = after.filter((p) => !before.has(p))
  const meta = apks.length === 1 ? apkinfoSafe(apks[0]) : null
  out({
    apk: apks.length === 1 ? path.basename(apks[0]) : `${apks.length} splits`,
    declared: meta?.package || null,
    versionName: meta?.versionName || null,
    versionCode: meta?.versionCode || null,
    newPackages: fresh,
    thirdPartyTotal: after.length,
  })
}
// pull every split of an installed package off a USB phone (the usual way to
// obtain a competitor APK: HK licensed brokers publish to stores only)
CMD.export = (args, opt) => {
  const pkg = args[0]
  if (!pkg) die({ error: 'usage: adx export <package> [--serial=<phone>] [--out=dir]' })
  if (!DEV) {
    const others = devices().filter((d) => d !== SERIAL)
    if (others.length === 1) DEV = others[0]
    else if (others.length > 1) die({ error: 'several devices, pass --serial', devices: others })
    else die({ error: 'no phone on USB — plug it in with USB debugging on', devices: devices() })
  }
  const paths = trySh(`pm path ${pkg}`)
    .split('\n')
    .map((l) => l.replace(/^package:/, '').trim())
    .filter(Boolean)
  if (!paths.length) die({ error: 'package not installed on the connected device', pkg })
  const dir = path.join(shotsDir(opt.out), `apk-${pkg}`)
  fs.mkdirSync(dir, { recursive: true })
  const files = []
  for (const remote of paths) {
    const name = path.basename(remote)
    const local = path.join(dir, name)
    try {
      adb(['pull', remote, local], { stdio: ['ignore', 'ignore', 'ignore'] })
    } catch {
      // /data/app is traversable but some OEM builds block pull; cat still works
      const buf = execFileSync(ADB, ['exec-out', 'cat', remote], { env: ENV, maxBuffer: 512 << 20 })
      fs.writeFileSync(local, buf)
    }
    files.push({ name, mb: +(fs.statSync(local).size / 1048576).toFixed(1) })
  }
  const meta = files.some((f) => f.name === 'base.apk') ? apkinfoSafe(path.join(dir, 'base.apk')) : null
  out({ pkg, dir, files, declared: meta?.package || null, versionName: meta?.versionName || null })
}
function apkinfoSafe(file) {
  try {
    return apkinfo(file)
  } catch {
    return null
  }
}
// apkanalyzer ships with the cmdline-tools cask; fall back to the pm diff
function apkPackageId(file) {
  try {
    return apkinfo(file).package
  } catch {
    return null
  }
}
function aapt2() {
  const dir = path.join(SDK, 'build-tools')
  if (!fs.existsSync(dir)) return null
  const versions = fs.readdirSync(dir).filter((v) => fs.existsSync(path.join(dir, v, 'aapt2'))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  )
  return versions.length ? path.join(dir, versions[versions.length - 1], 'aapt2') : null
}
function apkinfo(file) {
  const bin = aapt2()
  if (!bin) throw new Error('no aapt2 (install build-tools)')
  const badging = run(bin, ['dump', 'badging', file], { stdio: ['ignore', 'pipe', 'ignore'] })
  const grab = (re) => (badging.match(re) || [])[1] || null
  return {
    apk: path.basename(file),
    package: grab(/package: name='([^']+)'/),
    versionName: grab(/versionName='([^']*)'/),
    versionCode: grab(/versionCode='([^']*)'/),
    label: grab(/application-label:'([^']*)'/),
    minSdk: grab(/sdkVersion:'([^']*)'/),
    targetSdk: grab(/targetSdkVersion:'([^']*)'/),
  }
}
CMD.apkinfo = (args) => {
  const apk = args[0]
  if (!apk) die({ error: 'usage: adx apkinfo <file.apk>' })
  try {
    out(apkinfo(path.resolve(apk)))
  } catch (e) {
    die({ error: String(e.message || e) })
  }
}
function thirdParty() {
  return sh('pm list packages -3').split('\n').map((l) => l.replace('package:', '').trim()).filter(Boolean)
}
CMD.pkgs = () => out({ thirdParty: thirdParty() })

CMD.start = (args) => {
  const pkg = args[0]
  if (!pkg) die({ error: 'usage: adx start <package>' })
  sh(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`)
  sleep(1500)
  const focus = trySh('dumpsys window 2>/dev/null | grep -m1 mCurrentFocus 2>/dev/null') || trySh('dumpsys activity activities 2>/dev/null | grep -m1 mResumedActivity 2>/dev/null')
  out({ pkg, focus })
}
CMD.stop = (args) => {
  sh(`am force-stop ${args[0]}`)
  out({ pkg: args[0] })
}
CMD.uninstall = (args) => {
  const pkg = args[0]
  if (!pkg) die({ error: 'usage: adx uninstall <package>' })
  adb(['uninstall', pkg])
  out({ pkg, remaining: thirdParty() })
}

CMD.tree = (args, opt) => {
  const nodes = dumpTree()
  const list = opt.all ? nodes : visible(nodes)
  if (opt.text) return out({ count: list.length, text: describe(nodes) })
  out({ count: list.length, nodes: list.map(compact) })
}

CMD.text = (args, opt) => CMD.tree(args, { ...opt, text: true })

CMD.wait = (args, opt) => {
  const sel = args[0]
  const timeout = +(opt.timeout || 15000)
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const nodes = dumpTree()
    const n = resolve(nodes, sel)
    if (n) return out({ found: sel, node: compact(n), waitedMs: timeout - (deadline - Date.now()) })
    sleep(400)
  }
  die({ error: 'timeout', selector: sel, timeout })
}

CMD.tap = (args) => {
  const sel = args.join(' ')
  if (!sel) die({ error: 'usage: adx tap "<text|#index|id=x>"' })
  const nodes = dumpTree()
  const hit = resolve(nodes, sel)
  if (!hit || !hit.bounds) die({ error: 'selector not found', selector: sel, visible: describe(nodes).slice(0, 1200) })
  const target = clickableTarget(nodes, hit)
  const [x1, y1, x2, y2] = target.bounds
  const x = Math.round((x1 + x2) / 2)
  const y = Math.round((y1 + y2) / 2)
  sh(`input tap ${x} ${y}`)
  out({ tapped: sel, node: compact(hit), at: [x, y], via: target === hit ? 'self' : `ancestor#${target.i}` })
}

CMD.type = (args, opt) => {
  const text = args.join(' ')
  const esc = text.replace(/ /g, '%s').replace(/([\\'"`$&|<>()*;])/g, '\\$1')
  sh(`input text "${esc}"`)
  if (opt.enter) sh('input keyevent 66')
  out({ typed: text })
}
CMD.swipe = (args, opt) => {
  const dir = args[0] || 'up'
  const box = (opt.box || '540,1600,540,600').split(',').map(Number)
  const map = {
    up: [box[0], box[1], box[2], box[3]],
    down: [box[0], box[3], box[2], box[1]],
    left: [1000, 1200, 200, 1200],
    right: [200, 1200, 1000, 1200],
  }
  const d = map[dir] || map.up
  sh(`input swipe ${d.join(' ')} ${opt.ms || 300}`)
  out({ swipe: dir, from: [d[0], d[1]], to: [d[2], d[3]] })
}
CMD.back = () => { sh('input keyevent 4'); out({ back: true }) }
CMD.home = () => { sh('input keyevent 3'); out({ home: true }) }

CMD.shot = (args, opt) => {
  const dir = shotsDir(opt.out)
  const name = args[0] || `shot-${stamp()}`
  const file = path.join(dir, name.endsWith('.png') ? name : `${name}.png`)
  const buf = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { env: ENV, maxBuffer: 64 << 20 })
  fs.writeFileSync(file, buf)
  out({ file, kb: +(buf.length / 1024).toFixed(0) })
}

CMD.cast = (args, opt) => {
  const secs = +(args[0] || 20)
  const dir = shotsDir(opt.out)
  const name = (args[1] || `cast-${stamp()}`).replace(/\.mp4$/, '')
  const remote = `/sdcard/${name}.mp4`
  sh(`screenrecord --time-limit ${secs} --bit-rate 4000000 ${remote}`)
  const local = path.join(dir, `${name}.mp4`)
  adb(['pull', remote, local], { stdio: ['ignore', 'ignore', 'ignore'] })
  sh(`rm -f ${remote}`)
  out({ file: local, seconds: secs, mb: +(fs.statSync(local).size / 1048576).toFixed(1) })
}

CMD.flow = (args, opt) => {
  const file = args[0]
  if (!file) die({ error: 'usage: adx flow <steps.json>' })
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'))
  const dir = shotsDir(opt.out || spec.out)
  const log = []
  const t0 = Date.now()
  QUIET = true
  for (const [k, step] of spec.steps.entries()) {
    const s = Date.now()
    try {
      if (step.tap) CMD.tap([step.tap])
      else if (step.type) CMD.type([step.type], step)
      else if (step.back) CMD.back()
      else if (step.home) CMD.home()
      else if (step.swipe) CMD.swipe([step.swipe], step)
      else if (step.wait) CMD.wait([step.wait], step)
      else if (step.sleep) sleep(step.sleep)
      else if (step.start) CMD.start([step.start])
      else if (step.shot) captureShot(dir, step.shot)
      else if (step.tree) dumpTreeTo(dir, step.tree)
      log.push({ step: k, do: Object.keys(step)[0], ok: true, ms: Date.now() - s })
    } catch (e) {
      log.push({ step: k, do: Object.keys(step)[0], ok: false, error: String(e.message || e).split('\n')[0] })
      fs.writeFileSync(path.join(dir, 'flow.log.json'), JSON.stringify({ spec: file, log, failedAt: k }, null, 2))
      process.stdout.write(JSON.stringify({ ok: false, failedAt: k, log }) + '\n')
      process.exit(1)
    }
  }
  fs.writeFileSync(path.join(dir, 'flow.log.json'), JSON.stringify({ spec: file, ms: Date.now() - t0, log }, null, 2))
  QUIET = false
  out({ steps: log.length, ms: Date.now() - t0, dir, log })
}

// flow writes are silent (no stdout) so the single-JSON contract holds
function captureShot(dir, name) {
  const file = path.join(dir, name.endsWith('.png') ? name : `${name}.png`)
  const buf = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { env: ENV, maxBuffer: 64 << 20 })
  fs.writeFileSync(file, buf)
  return file
}
function dumpTreeTo(dir, name) {
  const nodes = visible(dumpTree())
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(nodes.map(compact), null, 2))
  return nodes.length
}

// ---------------------------------------------------------------- dispatch

function main() {
  const argv = process.argv.slice(2)
  const opt = {}
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=')
      opt[k] = v === undefined ? true : v
    } else pos.push(a)
  }
  const [cmd, ...rest] = pos
  if (opt.serial) DEV = String(opt.serial)
  if (!cmd || cmd === 'help' || opt.help) {
    return out({
      commands: {
        lifecycle: ['boot [--cold]', 'down', 'status', 'doctor'],
        apps: ['install <apk|dir>', 'apkinfo <apk>', 'export <pkg> [--serial=]', 'pkgs', 'start <pkg>', 'stop <pkg>', 'uninstall <pkg>'],
        read: ['tree [--all] [--text]', 'text', 'wait <sel> [--timeout=ms]'],
        act: ['tap "<sel>"', 'type "<text>" [--enter]', 'swipe up|down|left|right [--ms=300] [--box=x1,y1,x2,y2]', 'back', 'home'],
        prove: ['shot <name>', 'cast <secs> <name>', 'flow <steps.json>'],
      },
      selectors: ['#12 by index', 'id=xxx', 'text=xxx', 'desc=xxx', 'plain text'],
      flags: ['--out=dir', '--cold', '--enter', '--all', '--text'],
    })
  }
  const fn = CMD[cmd]
  if (!fn) die({ error: `unknown command: ${cmd}` })
  try {
    fn(rest, opt)
  } catch (e) {
    die({ error: String(e.message || e).split('\n')[0], cmd })
  }
}
main()
