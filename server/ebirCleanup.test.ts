/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  executeEbirCleanup,
  extractTinsFromText,
  filenameMatchesTin,
  findMatchingEbirFiles,
  removeTaxpayerEntriesFromSharedXml,
} from './ebirCleanup.ts';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rjsp-bir-cleanup-'));
}

test('filenameMatchesTin matches exact 9-digit TIN with optional branch and hyphens', () => {
  assert.equal(filenameMatchesTin('12345678900000-1701Q-03312026.xml', '123456789'), true);
  assert.equal(filenameMatchesTin('123-456-789_profile.xml', '123456789'), true);
  assert.equal(filenameMatchesTin('98765432100000-1701Q-03312026.xml', '123456789'), false);
  assert.equal(filenameMatchesTin('123456789999999999.xml', '123456789'), false);
});

test('extractTinsFromText parses TIN tags and ignores all-zero placeholders', () => {
  const xml = `
    <form>
      <txtTIN>123-456-789</txtTIN>
      <otherTin>000-000-000</otherTin>
      <TIN>987654321</TIN>
    </form>
  `;
  assert.deepEqual(extractTinsFromText(xml), ['123456789', '987654321']);
});

test('removeTaxpayerEntriesFromSharedXml removes only matching taxpayer profile block', () => {
  const shared = `<?xml version="1.0" encoding="UTF-8"?>
<profiles>
  <profile>
    <txtTIN>123-456-789</txtTIN>
    <name>Deleted Taxpayer</name>
  </profile>
  <profile>
    <txtTIN>987-654-321</txtTIN>
    <name>Kept Taxpayer</name>
  </profile>
</profiles>`;

  const res = removeTaxpayerEntriesFromSharedXml(shared, '123456789');
  assert.equal(res.isSharedContainer, true);
  assert.equal(res.removedCount, 1);
  assert.equal(res.remainingEntries, 1);
  assert.equal(res.updatedContent.includes('Deleted Taxpayer'), false);
  assert.equal(res.updatedContent.includes('Kept Taxpayer'), true);
});

test('findMatchingEbirFiles and executeEbirCleanup perform real disk deletion without touching other taxpayers', () => {
  const tmp = makeTempDir();
  try {
    const rdoCopy = path.join(tmp, 'IAF_RDO_Copy');
    const profilesDir = path.join(tmp, 'profiles');
    fs.mkdirSync(rdoCopy, { recursive: true });
    fs.mkdirSync(profilesDir, { recursive: true });

    const targetReturn = path.join(rdoCopy, '12345678900000-1701Q-03312026.xml');
    const otherReturn = path.join(rdoCopy, '98765432100000-1701Q-03312026.xml');
    const targetProfileFile = path.join(profilesDir, '123-456-789.xml');
    const sharedProfilesXml = path.join(profilesDir, 'ebir_profiles.xml');

    fs.writeFileSync(targetReturn, '<return><txtTIN>123-456-789</txtTIN><form>1701Q</form></return>');
    fs.writeFileSync(otherReturn, '<return><txtTIN>987-654-321</txtTIN><form>1701Q</form></return>');
    fs.writeFileSync(targetProfileFile, '<profile><tin>123456789</tin><name>Alice</name></profile>');
    fs.writeFileSync(
      sharedProfilesXml,
      `<profiles><profile><tin>123-456-789</tin><name>Alice</name></profile><profile><tin>987-654-321</tin><name>Bob</name></profile></profiles>`
    );

    const found = findMatchingEbirFiles({
      tin: '123-456-789',
      ebirDirectory: tmp,
      candidateDirectories: [],
      recordedSourcePaths: [],
      protectedTins: new Set(['987654321']),
    });

    assert.equal(found.ebirDirectoryExists, true);
    assert.equal(found.files.length, 3);
    assert.equal(found.files.some((f) => f.path === otherReturn), false);

    const cleanup = executeEbirCleanup(found.files, '123-456-789');
    assert.equal(cleanup.ebirFilesDeleted, 2);
    assert.equal(cleanup.ebirEntriesRemoved, 1);
    assert.equal(cleanup.failedPaths.length, 0);

    // Real filesystem assertions
    assert.equal(fs.existsSync(targetReturn), false);
    assert.equal(fs.existsSync(targetProfileFile), false);
    assert.equal(fs.existsSync(otherReturn), true);
    assert.equal(fs.existsSync(sharedProfilesXml), true);

    const updatedShared = fs.readFileSync(sharedProfilesXml, 'utf8');
    assert.equal(updatedShared.includes('Alice'), false);
    assert.equal(updatedShared.includes('Bob'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('findMatchingEbirFiles honestly reports missing directory', () => {
  const missing = path.join(os.tmpdir(), 'rjsp-bir-does-not-exist-99999');
  const found = findMatchingEbirFiles({
    tin: '123-456-789',
    ebirDirectory: missing,
    candidateDirectories: [],
    recordedSourcePaths: [],
    protectedTins: new Set(),
  });
  assert.equal(found.ebirDirectoryExists, false);
  assert.equal(found.files.length, 0);
});
