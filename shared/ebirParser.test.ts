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
