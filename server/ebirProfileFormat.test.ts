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

test('scanAndAdaptEbirProfiles detects official eBIRForms profile XML (<div>key=valkey=</div>) in profile folder and writes updates cleanly', () => {
  const tmp = makeTempDir();
  try {
    const profileDir = path.join(tmp, 'profile');
    const rdoCopyDir = path.join(tmp, 'IAF_RDO_Copy');
    fs.mkdirSync(profileDir, { recursive: true });
    fs.mkdirSync(rdoCopyDir, { recursive: true });

    const sampleXml =
      "<?xml version='1.0'?>        <div>fn=PARIAN%2C%20RODOLFO%20PISTOfn=</div>        <div>tin1=913tin1=</div>        <div>tin2=586tin2=</div>        <div>tin3=598tin3=</div>        <div>tin4=00000tin4=</div>        <div>rdo=009rdo=</div>        <div>lob=*lob=</div>        <div>regAddr=%23086%20JES%20WINES%2C%20KM.5%2C%20LA%20TRINIDAD%2C%20BENGUETregAddr=</div>        <div>zip=2601zip=</div>        <div>telNo=09850733181telNo=</div>        <div>email=rjsp.backup@gmail.comemail=</div>        <div>confirmtin1=913confirmtin1=</div>        <div>confirmtin2=586confirmtin2=</div>        <div>confirmtin3=598confirmtin3=</div>        <div>confirmtin4=00000confirmtin4=</div>        <div>confirmemail=rjsp.backup@gmail.comconfirmemail=</div>        <div>formType=1701Qv2018formType=</div>                All Rights Reserved BIR 2014.";

    const profileFile = path.join(profileDir, '91358659800000.xml');
    fs.writeFileSync(profileFile, sampleXml, 'utf8');

    // Also works even if user pointed directory to IAF_RDO_Copy instead of root
    const scanned = scanAndAdaptEbirProfiles([rdoCopyDir]);
    assert.equal(scanned.format.detected, true);
    assert.equal(scanned.format.format, 'ebir_div_xml');
    assert.equal(scanned.profiles.length, 1);

    const rec = scanned.profiles[0];
    assert.equal(rec.fullName, 'PARIAN, RODOLFO PISTO');
    assert.equal(rec.tin, '913-586-598');
    assert.equal(rec.branchCode, '00000');
    assert.equal(rec.rdoCode, '009');
    assert.equal(rec.lineOfBusiness, '');
    assert.equal(rec.streetAddress, '#086 JES WINES, KM.5, LA TRINIDAD, BENGUET');
    assert.equal(rec.zipCode, '2601');
    assert.equal(rec.contactNumber, '09850733181');
    assert.equal(rec.email, 'rjsp.backup@gmail.com');

    const writeRes = writeProfileInAdaptedFormat(
      sampleTaxpayer({
        fullName: 'PARIAN, RODOLFO PISTO',
        tin: '913-586-598',
        branchCode: '00000',
        rdoCode: '009',
        streetAddress: '#086 JES WINES',
        barangay: 'KM.5',
        cityMunicipality: 'LA TRINIDAD',
        province: 'BENGUET',
        zipCode: '2601',
        contactNumber: '09850733181',
        email: 'rjsp.backup@gmail.com',
      }),
      scanned.format
    );
    assert.equal(writeRes.ok, true);
    if (writeRes.ok) {
      assert.equal(writeRes.action, 'updated');
      assert.equal(writeRes.path, profileFile);
    }

    const updatedRaw = fs.readFileSync(profileFile, 'utf8');
    assert.equal(updatedRaw.includes('<div>tin1=913tin1=</div>'), true);
    assert.equal(updatedRaw.includes('<div>formType=1701Qv2018formType=</div>'), true);
    assert.equal(updatedRaw.includes('All Rights Reserved BIR 2014.'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('SQLite DB keeps zero Untitled Profile rows on init and delete, and updateProfile handles undefined patch fields safely', async () => {
  const tmp = makeTempDir();
  const prevDir = process.env.RJSP_BIR_DATA_DIR;
  process.env.RJSP_BIR_DATA_DIR = tmp;
  let dbMod: Awaited<typeof import('./db.ts')> | null = null;
  try {
    dbMod = await import('./db.ts');
    assert.equal(dbMod.listProfiles().length, 0);
    assert.equal(dbMod.getActiveProfileId(), 0);
    assert.equal(dbMod.getProfile().id, 0);

    // Updating only ebirDirectory before creating a profile persists directory without creating an untitled row
    const dirOnly = dbMod.updateProfile({ ebirDirectory: tmp, tradeName: undefined });
    assert.equal(dirOnly.id, 0);
    assert.equal(dirOnly.ebirDirectory, tmp);
    assert.equal(dbMod.listProfiles().length, 0);

    // Creating and updating a real profile with undefined optional fields never throws TypeError on .trim()
    const created = dbMod.createProfile({
      fullName: 'PARIAN, RODOLFO PISTO',
      tin: '913-586-598',
      tradeName: 'JES WINES',
    });
    assert.equal(dbMod.listProfiles().length, 1);

    const updated = dbMod.updateProfile(
      {
        tradeName: undefined,
        lineOfBusiness: undefined,
        ebirDirectory: tmp,
      },
      created.id
    );
    assert.equal(updated.tradeName, 'JES WINES');
    assert.equal(updated.ebirDirectory, tmp);

    // Deleting the last profile removes it completely without recreating a blank Untitled Profile row
    const del = dbMod.deleteProfile(created.id);
    assert.ok(del);
    assert.equal(del.isResetToBlank, false);
    assert.equal(dbMod.listProfiles().length, 0);
    assert.equal(dbMod.getActiveProfileId(), 0);
  } finally {
    dbMod?.closeDb();
    if (prevDir === undefined) delete process.env.RJSP_BIR_DATA_DIR;
    else process.env.RJSP_BIR_DATA_DIR = prevDir;
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows file lock on temp dir cleanup
    }
  }
});


