/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TaxpayerProfile } from '../shared/types.ts';
import {
  removeTaxpayerFromStructuredFile,
  scanAndAdaptEbirProfiles,
  writeProfileInAdaptedFormat,
} from './ebirProfileFormat.ts';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rjsp-bir-fmt-'));
}

function sampleTaxpayer(overrides: Partial<TaxpayerProfile> = {}): TaxpayerProfile {
  return {
    id: 1,
    fullName: 'Maria Clara Santos',
    tradeName: 'Santos Studio',
    tin: '444-555-666',
    branchCode: '00000',
    rdoCode: '047',
    rdoName: 'East Makati',
    classification: 'Individual - Self-Employed / Professional',
    taxRegime: '8_percent',
    vatStatus: 'Non-VAT (8% Option)',
    lineOfBusiness: 'Graphic Design',
    psicCode: '74100',
    registrationDate: '2024-01-10',
    streetAddress: '123 Ayala Ave',
    barangay: 'Bel-Air',
    cityMunicipality: 'Makati',
    province: 'Metro Manila',
    zipCode: '1209',
    email: 'maria@example.com',
    contactNumber: '09171234567',
    requiredForms: ['1701Q'],
    ebirDirectory: '',
    autoSyncEnabled: true,
    matchTinOnSync: true,
    updatedAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('scanAndAdaptEbirProfiles detects custom shared XML format and appends new profile in exact same schema', () => {
  const tmp = makeTempDir();
  try {
    const profilesDir = path.join(tmp, 'profiles');
    fs.mkdirSync(profilesDir, { recursive: true });
    const file = path.join(profilesDir, 'taxpayer_profiles.xml');
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<TaxpayerList>',
      '  <TaxpayerEntry>',
      '    <txtTIN>111-222-333</txtTIN>',
      '    <txtBranch>00000</txtBranch>',
      '    <txtTPName>Juan Dela Cruz</txtTPName>',
      '    <txtRDO>009</txtRDO>',
      '  </TaxpayerEntry>',
      '  <TaxpayerEntry>',
      '    <txtTIN>999-888-777</txtTIN>',
      '    <txtBranch>00001</txtBranch>',
      '    <txtTPName>Ana Reyes</txtTPName>',
      '    <txtRDO>038</txtRDO>',
      '  </TaxpayerEntry>',
      '</TaxpayerList>',
      '',
    ].join('\r\n');
    fs.writeFileSync(file, xml, 'utf8');

    const scanned = scanAndAdaptEbirProfiles([tmp]);
    assert.equal(scanned.format.detected, true);
    assert.equal(scanned.format.format, 'xml_shared');
    assert.equal(scanned.format.containerTag, 'TaxpayerList');
    assert.equal(scanned.format.entryTag, 'TaxpayerEntry');
    assert.equal(scanned.format.lineEnding, '\r\n');
    assert.equal(scanned.format.tinStyle, 'hyphenated');
    assert.equal(scanned.format.fieldMap.tin, 'txtTIN');
    assert.equal(scanned.format.fieldMap.fullName, 'txtTPName');
    assert.equal(scanned.profiles.length, 2);

    const writeRes = writeProfileInAdaptedFormat(sampleTaxpayer(), scanned.format);
    assert.equal(writeRes.ok, true);
    if (writeRes.ok) assert.equal(writeRes.action, 'appended');

    const after = fs.readFileSync(file, 'utf8');
    assert.equal(after.includes('<txtTIN>444-555-666</txtTIN>'), true);
    assert.equal(after.includes('<txtTPName>Maria Clara Santos</txtTPName>'), true);
    assert.equal(after.includes('<txtRDO>047</txtRDO>'), true);
    assert.equal(after.includes('Juan Dela Cruz'), true);
    assert.equal(after.includes('\r\n'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanAndAdaptEbirProfiles detects JSON and removes only target TIN', () => {
  const tmp = makeTempDir();
  try {
    const file = path.join(tmp, 'profiles.json');
    fs.writeFileSync(
      file,
      JSON.stringify(
        [
          { tin: '123456789', fullName: 'First Person', rdo: '009' },
          { tin: '987654321', fullName: 'Second Person', rdo: '047' },
        ],
        null,
        2
      )
    );

    const scanned = scanAndAdaptEbirProfiles([tmp]);
    assert.equal(scanned.format.detected, true);
    assert.equal(scanned.format.format, 'json');
    assert.equal(scanned.format.tinStyle, 'compact');
    assert.equal(scanned.profiles.length, 2);

    const removed = removeTaxpayerFromStructuredFile(file, '123456789');
    assert.equal(removed.handled, true);
    assert.equal(removed.removedCount, 1);
    assert.equal(removed.remainingEntries, 1);
    assert.equal(removed.updatedContent.includes('First Person'), false);
    assert.equal(removed.updatedContent.includes('Second Person'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanAndAdaptEbirProfiles detects pipe-delimited profile table', () => {
  const tmp = makeTempDir();
  try {
    const file = path.join(tmp, 'taxpayer_profiles.txt');
    fs.writeFileSync(
      file,
      ['TIN|BranchCode|TaxpayerName|RDOCode', '123-456-789|00000|Jose Rizal|039', '555-444-333|00000|Apolinario Mabini|047'].join('\n')
    );

    const scanned = scanAndAdaptEbirProfiles([tmp]);
    assert.equal(scanned.format.detected, true);
    assert.equal(scanned.format.format, 'delimited');
    assert.equal(scanned.format.delimiter, '|');
    assert.equal(scanned.profiles.length, 2);
    assert.equal(scanned.profiles[0].fullName, 'Jose Rizal');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanAndAdaptEbirProfiles reads and writes separate last/first/middle name tags in Last Name, First Name, Middle Name format', () => {
  const tmp = makeTempDir();
  try {
    const file = path.join(tmp, 'profiles.xml');
    fs.writeFileSync(
      file,
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<Profiles>',
        '  <Profile>',
        '    <txtTIN>111-222-333</txtTIN>',
        '    <txtLName>Reyes</txtLName>',
        '    <txtFName>Ana</txtFName>',
        '    <txtMName>Lopez</txtMName>',
        '    <txtRDO>009</txtRDO>',
        '  </Profile>',
        '</Profiles>',
      ].join('\n'),
      'utf8'
    );

    const scanned = scanAndAdaptEbirProfiles([tmp]);
    assert.equal(scanned.format.detected, true);
    assert.equal(scanned.profiles[0].fullName, 'Reyes, Ana, Lopez');

    const writeRes = writeProfileInAdaptedFormat(
      sampleTaxpayer({ fullName: 'Santos, Maria, Clara' }),
      scanned.format
    );
    assert.equal(writeRes.ok, true);
    const updated = fs.readFileSync(file, 'utf8');
    assert.equal(updated.includes('<txtLName>Santos</txtLName>'), true);
    assert.equal(updated.includes('<txtFName>Maria</txtFName>'), true);
    assert.equal(updated.includes('<txtMName>Clara</txtMName>'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
