import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {get as httpsGet} from 'node:https';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const base = new URL(process.env.PAGES_BASE_URL || 'https://davidamiel.github.io/decisum/');
// GitHub Pages may return a project URL without a trailing slash.
if (!base.pathname.endsWith('/')) base.pathname += '/';
const expectedCommit = process.env.GITHUB_SHA;
assert.match(expectedCommit || '', /^[a-f0-9]{40}$/);
const attempts = [];
const built = process.env.NINEFOLD_BUILD_DIR &&
  JSON.parse(readFileSync(join(process.env.NINEFOLD_BUILD_DIR, 'deployment-manifest.json'), 'utf8'));
async function verify(attempt = 1) {
  try {
    const get = async name => {
      const url = new URL(name, base);
      url.searchParams.set('verify', expectedCommit + '-' + Date.now());
      // Compare the packaged gzip bytes even if a CDN adds Content-Encoding.
      if (name.endsWith('.gz') && url.protocol === 'https:') {
        return new Promise((resolve, reject) => {
          const request = httpsGet(url, {
            headers: {'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache'},
            signal: AbortSignal.timeout(30000)
          }, res => {
            if (res.statusCode !== 200) {
              res.resume();
              return reject(new Error(name + ' HTTP status ' + res.statusCode));
            }
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('error', reject);
            res.on('end', () => resolve(Buffer.concat(chunks)));
          });
          request.on('error', reject);
        });
      }
      const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(20000)});
      assert.equal(response.status, 200, name + ' HTTP status');
      return Buffer.from(await response.arrayBuffer());
    };
    const manifest = JSON.parse((await get('deployment-manifest.json')).toString('utf8'));
    assert.equal(manifest.commit, expectedCommit, 'published build commit');
    if (built) {
      assert.deepEqual(manifest.sha256, built.sha256, 'published file list and hashes');
      assert.equal(manifest.contentVersion, built.contentVersion, 'published content version');
    }
    const files = Object.fromEntries(await Promise.all(
      Object.keys(manifest.sha256).map(async name => {
        const digest = crypto.createHash('sha256').update(await get(name)).digest('hex');
        assert.equal(digest, manifest.sha256[name], name + ' live SHA256');
        return [name, digest];
      })
    ));
    assert.equal(JSON.parse(await get('data/content-base-version.json')).version, manifest.contentVersion);
    console.log('Verified content version',manifest.contentVersion);
    attempts.push({attempt, status: 'verified', commit: manifest.commit, sha256: files});
    return true;
  } catch (error) {
    attempts.push({attempt, status: 'not-yet-verified', message: error.message});
    if (attempt === 12) return false;
    await new Promise(resolve => setTimeout(resolve, 10000));
    return verify(attempt + 1);
  }
}
const verified = await verify();
const result = {base: base.href, expectedCommit, verified, attempts, checkedAt: new Date().toISOString()};
console.log('PAGES_LIVE_VERIFICATION ' + JSON.stringify(result));
assert.ok(verified, 'Live deployment identity did not match the built commit and file hashes.');
