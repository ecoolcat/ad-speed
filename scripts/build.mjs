#!/usr/bin/env node
/**
 * Build store-ready packages for Firefox (AMO), Chrome, and Edge.
 *
 * One version, three packages: package.json is the single source of truth and
 * manifest.json must match it. Every staged manifest is written with that same
 * version, so AMO, Chrome, and Edge can never drift apart.
 *
 * Output:
 *   dist/firefox/  + dist/ad-speed-firefox-<version>.zip
 *   dist/chrome/   + dist/ad-speed-chrome-<version>.zip
 *   dist/edge/     + dist/ad-speed-edge-<version>.zip
 *
 * The ZIPs have manifest.json at the archive root, as all three stores expect.
 */

import { createHash } from 'node:crypto';
import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(root, 'dist');

const RUNTIME_FILES = [
  'content.js',
  'LICENSE',
  'popup/popup.html',
  'popup/popup.css',
  'popup/popup.js',
  'icons/icon-48.png',
  'icons/icon-96.png',
  'icons/icon-128.png'
];

const TARGETS = [
  { id: 'firefox', label: 'Firefox / AMO', chromium: false },
  { id: 'chrome', label: 'Chrome Web Store', chromium: true },
  { id: 'edge', label: 'Microsoft Edge Add-ons', chromium: true }
];

const ZIP_DATE = new Date(Date.UTC(2026, 0, 1));

function fail(message) {
  console.error('build: ' + message);
  process.exit(1);
}

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const sourceManifest = JSON.parse(
  await readFile(path.join(root, 'manifest.json'), 'utf8')
);

const version = pkg.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`package.json version "${version}" is not a three-part version`);
}
if (sourceManifest.version !== version) {
  fail(
    `version mismatch: package.json is ${version}, manifest.json is ` +
      `${sourceManifest.version}. Bump both before building.`
  );
}
if (sourceManifest.manifest_version !== 3) {
  fail('manifest.json must be Manifest V3');
}

/* -------------------------------------------------------------------------- */
/* Minimal deterministic ZIP writer (deflate, no external zip dependency)     */
/* -------------------------------------------------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosTimestamp(date) {
  return {
    time:
      (date.getUTCHours() << 11) |
      (date.getUTCMinutes() << 5) |
      Math.floor(date.getUTCSeconds() / 2),
    date:
      ((date.getUTCFullYear() - 1980) << 9) |
      ((date.getUTCMonth() + 1) << 5) |
      date.getUTCDate()
  };
}

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(path.join(directory, entry.name), relative)));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files;
}

// Ignore the developer's umask for release artifacts: stores read the ZIP
// bytes, but the on-disk packages should still be group/world readable.
async function normalizeTree(directory) {
  await chmod(directory, 0o755);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await normalizeTree(target);
    } else if (entry.isFile()) {
      await chmod(target, 0o644);
    }
  }
}

async function createZip(sourceDir, zipPath) {
  const files = (await listFiles(sourceDir)).sort();
  const { time, date } = dosTimestamp(ZIP_DATE);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const relative of files) {
    const data = await readFile(path.join(sourceDir, relative));
    const compressed = deflateRawSync(data, { level: 9 });
    const name = Buffer.from(relative, 'utf8');
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 file name
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4); // made by Unix, ZIP 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);

    localParts.push(local, name, compressed);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  const archive = Buffer.concat([...localParts, centralDirectory, end]);
  await writeFile(zipPath, archive);

  return {
    files: files.length,
    bytes: archive.length,
    sha256: createHash('sha256').update(archive).digest('hex')
  };
}

/* -------------------------------------------------------------------------- */
/* Staging                                                                    */
/* -------------------------------------------------------------------------- */

async function stageTarget(target) {
  const stageDir = path.join(distRoot, target.id);
  await rm(stageDir, { recursive: true, force: true });
  await mkdir(stageDir, { recursive: true });

  for (const relative of RUNTIME_FILES) {
    const destination = path.join(stageDir, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, relative), destination);
  }

  const manifest = structuredClone(sourceManifest);
  if (target.chromium) {
    // Firefox-only keys are rejected or warned about by Chromium stores.
    delete manifest.browser_specific_settings;
    delete manifest.gecko_android;
  }
  manifest.version = version;

  if (manifest.browser_specific_settings && target.chromium) {
    fail('Chromium manifest still contains browser_specific_settings');
  }

  await writeFile(
    path.join(stageDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );
  await normalizeTree(stageDir);

  return manifest;
}

await rm(distRoot, { recursive: true, force: true });
await mkdir(distRoot, { recursive: true });
await chmod(distRoot, 0o755);

const rows = [];
const checksumLines = [];
for (const target of TARGETS) {
  const manifest = await stageTarget(target);
  if (manifest.version !== version) {
    fail(`${target.id} manifest version ${manifest.version} != ${version}`);
  }

  const zipPath = path.join(
    distRoot,
    `ad-speed-${target.id}-${version}.zip`
  );
  const result = await createZip(path.join(distRoot, target.id), zipPath);
  await chmod(zipPath, 0o644);
  checksumLines.push(
    `${result.sha256}  ${path.basename(zipPath)}`
  );
  rows.push({
    store: target.label,
    version: manifest.version,
    files: result.files,
    size: (result.bytes / 1024).toFixed(1) + ' KiB',
    sha256: result.sha256,
    zip: path.relative(root, zipPath)
  });
}

console.log(`\nAll packages use version ${version}.\n`);
console.table(
  rows.map(({ store, version: packageVersion, files, size, sha256, zip }) => ({
    Store: store,
    Version: packageVersion,
    Files: files,
    Size: size,
    SHA256: sha256.slice(0, 16) + '…',
    Package: zip
  }))
);
console.log('\nUnpacked directories: dist/firefox, dist/chrome, dist/edge');
await writeFile(
  path.join(distRoot, 'SHA256SUMS'),
  checksumLines.join('\n') + '\n'
);
await chmod(path.join(distRoot, 'SHA256SUMS'), 0o644);
console.log('Checksums: dist/SHA256SUMS\n');
