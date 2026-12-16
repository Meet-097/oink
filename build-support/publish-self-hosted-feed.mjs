#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EPOCH = 'win-2026-01';
const PRODUCT = 'com.hachiwii.oink';
const KEY_ENV = 'WINDOWS_UPDATE_ED25519_PEM_WIN_2026_01';
const TTL_SECONDS = 29 * 86400 + 23 * 3600;
const MAX_RELEASES = 32;

function parseArgs(argv) {
  const args = { renewOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--renew-only') {
      args.renewOnly = true;
    } else if (k === '--release-json') {
      args.releaseJson = argv[++i];
    } else if (k === '--msi') {
      args.msi = argv[++i];
    } else if (k === '--tag') {
      args.tag = argv[++i];
    } else if (k === '--repo') {
      args.repo = argv[++i];
    } else if (k === '--site-dir') {
      args.siteDir = argv[++i];
    } else if (k === '--trust-file') {
      args.trustFile = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${k}`);
    }
  }
  if (!args.siteDir) {
    throw new Error('--site-dir is required');
  }
  if (!args.renewOnly && (!args.releaseJson || !args.msi || !args.tag || !args.repo)) {
    throw new Error('--release-json, --msi, --tag, and --repo are required unless --renew-only is set');
  }
  return args;
}

function isoUtc(unixSeconds) {
  return new Date(unixSeconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function writeAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, filePath);
}

function decodeEnvelopeIfExists(filePath, pubKey) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const envelope = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (envelope?.envelopeSchema !== 1 || typeof envelope.payload !== 'string' || !Array.isArray(envelope.signatures)) {
    throw new Error(`Invalid existing manifest envelope at ${filePath}`);
  }
  const payloadBuf = Buffer.from(envelope.payload, 'base64');
  const sigEntry = envelope.signatures.find((s) => s.keyId === EPOCH);
  if (!sigEntry) {
    throw new Error(`Missing ${EPOCH} signature in ${filePath}`);
  }
  const ok = crypto.verify(null, payloadBuf, pubKey, Buffer.from(sigEntry.ed25519, 'base64'));
  if (!ok) {
    throw new Error(`Existing manifest signature verification failed for ${filePath}`);
  }
  return JSON.parse(payloadBuf.toString('utf8'));
}

function signEnvelope(payloadObj, privKey, pubKey) {
  const payloadBuf = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const sigBuf = crypto.sign(null, payloadBuf, privKey);
  if (!crypto.verify(null, payloadBuf, pubKey, sigBuf)) {
    throw new Error('Self-verification of signed manifest envelope failed');
  }
  return Buffer.from(
    JSON.stringify({
      envelopeSchema: 1,
      payload: payloadBuf.toString('base64'),
      signatures: [
        {
          keyId: EPOCH,
          ed25519: sigBuf.toString('base64'),
        },
      ],
    }),
    'utf8',
  );
}

function toV1Release(r) {
  const parts = String(r.minimumOs || '10.0.17763').split('.');
  const minimumWindowsBuild = Number(parts[2] ?? 17763);
  return {
    build: r.build,
    version: r.version,
    tag: r.tag,
    sourceTreeSha256: r.sourceTreeSha256,
    architecture: 'x64',
    minimumWindowsBuild,
    protocolBaseline: r.protocolBaseline,
    minimumUpdaterSchema: r.minimumUpdaterSchema,
    channel: r.channel,
    severity: 'normal',
    notes: r.notes,
    package: r.package,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const trustPath = args.trustFile ? path.resolve(args.trustFile) : path.join(ROOT, 'packaging', 'update-trust.json');
  const trust = JSON.parse(fs.readFileSync(trustPath, 'utf8'));
  const winTrust = Array.isArray(trust.windows) ? trust.windows.find((w) => w.epoch === EPOCH) : null;
  if (!winTrust || !winTrust.enabled || !winTrust.public_key) {
    throw new Error(`Windows epoch ${EPOCH} is not enabled/configured in ${trustPath}`);
  }

  const pem = process.env[KEY_ENV];
  if (!pem || !pem.trim()) {
    throw new Error(`Missing signing private key environment variable: ${KEY_ENV}`);
  }

  const privKey = crypto.createPrivateKey(pem);
  const pubKey = crypto.createPublicKey(privKey);
  const derivedPubB64 = pubKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
  if (derivedPubB64 !== winTrust.public_key) {
    throw new Error(`Private key public component (${derivedPubB64}) does not match ${trustPath} (${winTrust.public_key})`);
  }

  const siteDir = path.resolve(args.siteDir);
  const v2StablePath = path.join(siteDir, 'windows', 'v2', EPOCH, 'x64', 'stable', 'manifest.json');
  const v2BetaPath = path.join(siteDir, 'windows', 'v2', EPOCH, 'x64', 'beta', 'manifest.json');
  const v1StablePath = path.join(siteDir, 'windows', 'v1', EPOCH, 'stable', 'manifest.json');

  const existingV2Stable = decodeEnvelopeIfExists(v2StablePath, pubKey);
  const existingV2Beta = decodeEnvelopeIfExists(v2BetaPath, pubKey);
  const existingV1Stable = decodeEnvelopeIfExists(v1StablePath, pubKey);

  let prevMaxSeq = 0;
  for (const doc of [existingV2Stable, existingV2Beta, existingV1Stable]) {
    if (doc && typeof doc.sequence === 'number' && doc.sequence > prevMaxSeq) {
      prevMaxSeq = doc.sequence;
    }
  }

  const releaseMap = new Map();
  for (const r of existingV2Beta?.releases ?? existingV2Stable?.releases ?? []) {
    releaseMap.set(r.build, r);
  }

  if (!args.renewOnly) {
    const releaseMeta = JSON.parse(fs.readFileSync(path.resolve(args.releaseJson), 'utf8'));
    const msiBytes = fs.readFileSync(path.resolve(args.msi));
    const msiSha256 = crypto.createHash('sha256').update(msiBytes).digest('hex');
    const msiSig = crypto.sign(null, msiBytes, privKey);
    if (!crypto.verify(null, msiBytes, pubKey, msiSig)) {
      throw new Error('MSI Ed25519 signature self-verification failed');
    }

    const assetName = releaseMeta.artifacts?.[0]?.name || path.basename(args.msi);
    const expectedSha = releaseMeta.artifacts?.[0]?.sha256;
    if (expectedSha && String(expectedSha).toLowerCase() !== msiSha256.toLowerCase()) {
      throw new Error(`MSI SHA-256 mismatch against release.json: got ${msiSha256}, expected ${expectedSha}`);
    }
    const build = Number(releaseMeta.build);
    const version = String(releaseMeta.version);
    const channel = version.includes('-') ? 'beta' : 'stable';
    const minWinBuild = Number(releaseMeta.minimumWindowsBuild || 17763);
    const protocolBaseline = Number(releaseMeta.protocol_baseline || 1);
    const sourceTreeSha256 = String(releaseMeta.source_tree_sha256);

    let notes = {
      en: `Mink ${version} (build ${build}) custom Windows release with stability fixes.`,
      'zh-Hans': `Mink ${version}（build ${build}）自维护 Windows 修复版。`,
    };
    const updateNotesPath = path.join(ROOT, '.github', 'update-notes.json');
    if (fs.existsSync(updateNotesPath)) {
      const parsed = JSON.parse(fs.readFileSync(updateNotesPath, 'utf8'));
      if (parsed?.notes && typeof parsed.notes === 'object' && Object.keys(parsed.notes).length > 0) {
        notes = parsed.notes;
      }
    }

    const newRelease = {
      build,
      version,
      tag: args.tag,
      channel,
      sourceTreeSha256,
      minimumOs: `10.0.${minWinBuild}`,
      protocolBaseline,
      minimumUpdaterSchema: 1,
      notes,
      package: {
        url: `https://github.com/${args.repo}/releases/download/${args.tag}/${assetName}`,
        length: msiBytes.length,
        sha256: msiSha256,
        keyId: EPOCH,
        ed25519: msiSig.toString('base64'),
      },
    };
    releaseMap.set(build, newRelease);
  }

  const allReleases = Array.from(releaseMap.values())
    .sort((a, b) => a.build - b.build)
    .slice(-MAX_RELEASES);

  if (allReleases.length === 0) {
    throw new Error('No releases present to publish or renew');
  }

  const stableReleases = allReleases.filter((r) => r.channel === 'stable');
  if (stableReleases.length === 0) {
    throw new Error('At least one stable release is required');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const sequence = Math.max(prevMaxSeq + 1, nowSec);
  const generatedAt = isoUtc(nowSec);
  const expiresAt = isoUtc(nowSec + TTL_SECONDS);

  const rules = [{ installed: [1, 2147483647], kind: 'normal', target: 'latest' }];

  const v2StableCatalog = {
    schema: 2,
    product: PRODUCT,
    platform: 'windows',
    keyEpoch: EPOCH,
    architecture: 'x64',
    channel: 'stable',
    sequence,
    generatedAt,
    expiresAt,
    releases: stableReleases,
    rules,
  };

  const v2BetaCatalog = {
    schema: 2,
    product: PRODUCT,
    platform: 'windows',
    keyEpoch: EPOCH,
    architecture: 'x64',
    channel: 'beta',
    sequence,
    generatedAt,
    expiresAt,
    releases: allReleases,
    rules,
  };

  const v1StableManifest = {
    schema: 1,
    product: PRODUCT,
    keyEpoch: EPOCH,
    channel: 'stable',
    sequence,
    generatedAt,
    expiresAt,
    releases: stableReleases.map(toV1Release),
  };

  writeAtomic(v2StablePath, signEnvelope(v2StableCatalog, privKey, pubKey));
  writeAtomic(v2BetaPath, signEnvelope(v2BetaCatalog, privKey, pubKey));
  writeAtomic(v1StablePath, signEnvelope(v1StableManifest, privKey, pubKey));
  writeAtomic(path.join(siteDir, '.nojekyll'), Buffer.alloc(0));

  const latest = stableReleases[stableReleases.length - 1];
  const repoSlug = trust.repository || args.repo || 'Meet-097/oink';
  const html = `<!doctype html>
<meta charset="utf-8">
<title>Mink Update Feed (${repoSlug})</title>
<h1>Mink Self-Hosted Windows Update Feed</h1>
<p>Repository: <a href="https://github.com/${repoSlug}">${repoSlug}</a></p>
<p>Latest stable build: <strong>v${latest.version} (${latest.build})</strong></p>
<ul>
  <li><a href="windows/v2/${EPOCH}/x64/stable/manifest.json">v2 stable manifest</a></li>
  <li><a href="windows/v2/${EPOCH}/x64/beta/manifest.json">v2 beta manifest</a></li>
  <li><a href="windows/v1/${EPOCH}/stable/manifest.json">v1 stable manifest</a></li>
</ul>
`;
  writeAtomic(path.join(siteDir, 'index.html'), Buffer.from(html, 'utf8'));

  console.log(
    JSON.stringify({
      sequence,
      generatedAt,
      expiresAt,
      stableCount: stableReleases.length,
      betaCount: allReleases.length,
      latestVersion: latest.version,
      latestBuild: latest.build,
    }),
  );
}

main();
