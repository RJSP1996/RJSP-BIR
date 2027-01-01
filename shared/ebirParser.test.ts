import test from 'node:test';
import assert from 'node:assert/strict';
import { csvEscape, parseEbirXml } from './ebirParser';

test('parseEbirXml parses a valid filed 1701Q return', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Return formCode="1701Q" version="v7.9.4.2">
  <txtTIN>482-193-605</txtTIN>
  <txtBranchCode>00000</txtBranchCode>
  <txtTaxpayerName>RODNEY JAN S. PARIAN</txtTaxpayerName>
  <txtReturnPeriod>03/31/2026</txtReturnPeriod>
  <txtGrossSales>425000.00</txtGrossSales>
  <txtTaxableIncome>175000.00</txtTaxableIncome>
  <txtTaxDue>14000.00</txtTaxDue>
  <txtTaxCredits>2500.00</txtTaxCredits>
  <txtPenalties>0.00</txtPenalties>
  <txtTotalAmountPayable>11500.00</txtTotalAmountPayable>
  <EmailConfirmed>true</EmailConfirmed>
  <FilingStatus>FILED</FilingStatus>
  <DateFiled>2026-05-08</DateFiled>
  <ConfirmationNumber>eBIR-20260508-994210</ConfirmationNumber>
</Return>`;

  const result = parseEbirXml(xml, '48219360500000-1701Q-03312026.xml', '/test/file.xml', 'hash1234567890');
  assert.equal(result.isValidXml, true);
  assert.equal(result.isFiled, true);
  assert.equal(result.record?.formCode, '1701Q');
  assert.equal(result.record?.returnPeriod, 'Q1 2026');
  assert.equal(result.record?.taxableYear, 2026);
  assert.equal(result.record?.grossSales, 425000);
  assert.equal(result.record?.amountPayable, 11500);
  assert.equal(result.record?.confirmationNumber, 'eBIR-20260508-994210');
});

test('parseEbirXml strictly excludes unfiled draft XML files', () => {
  const draftXml = `<?xml version="1.0" encoding="UTF-8"?>
<Return formCode="2551Q">
  <txtTIN>482-193-605</txtTIN>
  <txtReturnPeriod>06/30/2026</txtReturnPeriod>
  <txtGrossSales>180000.00</txtGrossSales>
  <txtTaxDue>5400.00</txtTaxDue>
  <FilingStatus>DRAFT</FilingStatus>
  <EmailConfirmed>false</EmailConfirmed>
</Return>`;

  const result = parseEbirXml(draftXml, 'draft-2551Q.xml', '/test/draft.xml', 'hashdraft');
  assert.equal(result.isValidXml, true);
  assert.equal(result.isFiled, false);
  assert.equal(result.record, undefined);
});

test('parseEbirXml excludes XML with no filing proof even without explicit DRAFT tag', () => {
  const savedOnlyXml = `<?xml version="1.0" encoding="UTF-8"?>
<Return>
  <FormCode>1701Q</FormCode>
  <txtTIN>482-193-605</txtTIN>
  <txtReturnPeriod>2026-09-30</txtReturnPeriod>
  <txtTaxDue>9200.00</txtTaxDue>
</Return>`;

  const result = parseEbirXml(savedOnlyXml, '1701Q-09302026.xml', '/test/saved.xml', 'hashsaved');
  assert.equal(result.isValidXml, true);
  assert.equal(result.isFiled, false);
});

test('parseEbirXml blocks external entity declarations', () => {
  const malicious = `<?xml version="1.0"?>
<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<Return><FormCode>1701Q</FormCode><txtTaxpayerName>&xxe;</txtTaxpayerName></Return>`;

  const result = parseEbirXml(malicious, 'bad.xml', '/test/bad.xml', 'hashbad');
  assert.equal(result.isValidXml, false);
  assert.equal(result.isFiled, false);
});

test('csvEscape neutralizes formula injection and quotes commas', () => {
  assert.equal(csvEscape('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(csvEscape('+1234'), "'+1234");
  assert.equal(csvEscape('Makati, Metro Manila'), '"Makati, Metro Manila"');
  assert.equal(csvEscape('Say "Hi"'), '"Say ""Hi"""');
  assert.equal(csvEscape('Regular text'), 'Regular text');
});

test('parseEbirXml parses real eBIRForms IAF_RDO_Copy div XMLs without confusing v2018 form revision with period year', () => {
  const sampleDivXml = [
    "<?xml version='1.0'?>",
    '<div>frm1600PT:txtTIN1=004frm1600PT:txtTIN1=</div>',
    '<div>frm1600PT:txtTIN2=032frm1600PT:txtTIN2=</div>',
    '<div>frm1600PT:txtTIN3=649frm1600PT:txtTIN3=</div>',
    '<div>frm1600PT:txtTIN4=00000frm1600PT:txtTIN4=</div>',
    '<div>frm1600PT:txtTPName=KILINO%2C%20JOHNYfrm1600PT:txtTPName=</div>',
    '<div>frm1600PT:txtTotalTaxRequired=3500.00frm1600PT:txtTotalTaxRequired=</div>',
    '<div>frm1600PT:txtTaxPaid=3500.00frm1600PT:txtTaxPaid=</div>',
  ].join(' ');

  const r1600 = parseEbirXml(
    sampleDivXml,
    '00403264900000-1600PTv2018-052026#kilinojohny1979@gmail.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\00403264900000-1600PTv2018-052026#kilinojohny1979@gmail.com#.xml',
    'hash1600pt001',
    '2026-06-05'
  );
  assert.equal(r1600.isValidXml, true);
  assert.equal(r1600.isFiled, true);
  assert.equal(r1600.record?.formCode, '1600-PT');
  assert.equal(r1600.record?.formVersion, 'v2018');
  assert.equal(r1600.record?.taxableYear, 2026);
  assert.equal(r1600.record?.returnPeriod, 'May 2026');
  assert.equal(r1600.record?.periodEndDate, '2026-05-31');
  assert.equal(r1600.record?.dateFiled, '2026-06-05');
  assert.equal(r1600.record?.tin, '004-032-649');
  assert.equal(r1600.record?.branchCode, '00000');
  assert.equal(r1600.record?.taxpayerName, 'KILINO, JOHNY');
  assert.equal(r1600.record?.amountPaid, 3500);

  const rAmended = parseEbirXml(
    sampleDivXml,
    '00403264900000-1600PTv2018-052026V1#kilinojohny1979@gmail.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\00403264900000-1600PTv2018-052026V1#kilinojohny1979@gmail.com#.xml',
    'hash1600pt002'
  );
  assert.equal(rAmended.isFiled, true);
  assert.equal(rAmended.record?.returnPeriod, 'May 2026');
  assert.equal(rAmended.record?.taxableYear, 2026);
  assert.match(rAmended.record?.notes || '', /V1/);

  const genericDiv = '<?xml version="1.0"?><div>tin1=021tin1=</div><div>tin2=258tin2=</div><div>tin3=916tin3=</div><div>tin4=00000tin4=</div>';

  const r2551 = parseEbirXml(
    genericDiv,
    '02125891600000-2551Qv2018-122026Q3#cleofeorogocayso@gmail.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\02125891600000-2551Qv2018-122026Q3#cleofeorogocayso@gmail.com#.xml',
    'hash2551q'
  );
  assert.equal(r2551.isFiled, true);
  assert.equal(r2551.record?.formCode, '2551Q');
  assert.equal(r2551.record?.formVersion, 'v2018');
  assert.equal(r2551.record?.returnPeriod, 'Q3 2026');
  assert.equal(r2551.record?.taxableYear, 2026);

  const r1701 = parseEbirXml(
    genericDiv,
    '02125891600000-1701Qv2018-2026Q3#cleofeorogocayso@gmail.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\02125891600000-1701Qv2018-2026Q3#cleofeorogocayso@gmail.com#.xml',
    'hash1701q'
  );
  assert.equal(r1701.isFiled, true);
  assert.equal(r1701.record?.formCode, '1701Q');
  assert.equal(r1701.record?.formVersion, 'v2018');
  assert.equal(r1701.record?.returnPeriod, 'Q3 2026');
  assert.equal(r1701.record?.taxableYear, 2026);

  const r0619 = parseEbirXml(
    genericDiv,
    '12163976500000-0619E-082026#marcylynoway@yahoo.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\12163976500000-0619E-082026#marcylynoway@yahoo.com#.xml',
    'hash0619e'
  );
  assert.equal(r0619.isFiled, true);
  assert.equal(r0619.record?.formCode, '0619-E');
  assert.equal(r0619.record?.returnPeriod, 'Aug 2026');
  assert.equal(r0619.record?.taxableYear, 2026);

  // Explicit draft inside IAF_RDO_Copy must still be rejected
  const explicitDraft = `${genericDiv}<div>txtStatus=DRAFTtxtStatus=</div>`;
  const rDraft = parseEbirXml(
    explicitDraft,
    '02125891600000-1701Qv2018-2026Q3#cleofeorogocayso@gmail.com#.xml',
    'C:\\eBIRForms\\IAF_RDO_Copy\\draft.xml',
    'hashdraft2'
  );
  assert.equal(rDraft.isValidXml, true);
  assert.equal(rDraft.isFiled, false);
});

