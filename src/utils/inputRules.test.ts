import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkGmail,
  checkLandmark,
  checkMobile,
  checkShopName,
  checkStreet,
  filterEmail,
  filterLandmark,
  filterMobile,
  filterName,
  filterPlate,
  filterShopName,
  filterStreet,
} from './inputRules.ts';

test('names: letters, hyphen, apostrophe only; capital first letter; no numbers', () => {
  assert.equal(filterName('juan'), 'Juan');
  assert.equal(filterName('dela cruz'), 'Dela Cruz');
  assert.equal(filterName('dela-cruz'), 'Dela-Cruz');
  assert.equal(filterName("o'brien"), "O'brien");
  assert.equal(filterName('Juan123'), 'Juan');
  assert.equal(filterName('Ma@ria!'), 'Maria');
  assert.equal(filterName('  Juan   Carlos'), 'Juan Carlos');
  assert.equal(filterName('Peña'), 'Peña');
});

test('mobile: digits and leading + only; +63 = 12 digits max, otherwise 11', () => {
  assert.equal(filterMobile('09171234567999'), '09171234567');
  assert.equal(filterMobile('+639171234567999'), '+639171234567');
  assert.equal(filterMobile('0917abc12-34 567'), '09171234567');
  assert.equal(filterMobile('+63+917'), '+63917');
  assert.equal(checkMobile('09171234567'), null);
  assert.equal(checkMobile('+639171234567'), null);
  assert.notEqual(checkMobile('0917123456'), null);
  assert.notEqual(checkMobile('+63917123456'), null);
});

test('gmail: no spaces, 254 max, must be @gmail.com', () => {
  assert.equal(filterEmail('juan dela@gmail.com'), 'juandela@gmail.com');
  assert.equal(filterEmail('a'.repeat(300)).length, 254);
  assert.equal(checkGmail('juandelacruz@gmail.com'), null);
  assert.notEqual(checkGmail('juan@yahoo.com'), null);
  assert.notEqual(checkGmail('juan@gmail.com.ph'), null);
  assert.notEqual(checkGmail('juan..cruz@gmail.com'), null);
});

test('landmark: optional, 100 max, letters/numbers/punctuation, must look real', () => {
  assert.equal(filterLandmark('Near SM <script>'), 'Near SM script');
  assert.equal(filterLandmark('x'.repeat(150)).length, 100);
  assert.equal(filterLandmark('Near   SM'), 'Near SM');
  assert.equal(checkLandmark(''), null);
  for (const ok of ['Near Ulo ng Apo', 'Beside Victory Liner', 'Corner 18th St', 'Near SM City Olongapo', "Across St. Joseph's Church"]) {
    assert.equal(checkLandmark(ok), null, ok);
  }
  assert.notEqual(checkLandmark('12345'), null);
  assert.notEqual(checkLandmark('aaaaaaa'), null);
  assert.notEqual(checkLandmark('!!!!'), null);
  assert.notEqual(checkLandmark('www.mysite.com'), null);
  assert.notEqual(checkLandmark('Call 09171234567'), null);
});

test('street: 150 max, any characters', () => {
  assert.equal(filterStreet('15 Gordon Ave., #3/B').length > 0, true);
  assert.equal(filterStreet('x'.repeat(200)).length, 150);
  assert.equal(checkStreet('15 Gordon Ave'), null);
  assert.notEqual(checkStreet(''), null);
  assert.equal(checkStreet('', false), null);
});

test('pharmacy name: letters, numbers, basic punctuation; capital first', () => {
  assert.equal(filterShopName('botika ng bayan'), 'Botika ng bayan');
  assert.equal(filterShopName('Rose Pharmacy <b>'), 'Rose Pharmacy b');
  for (const ok of ['Botika ng Bajac-Bajac', 'Gordon Family Pharmacy', "St. Jude's Drugstore", 'Mercury Drug (Olongapo)']) {
    assert.equal(checkShopName(ok), null, ok);
  }
  assert.notEqual(checkShopName('123'), null);
  assert.notEqual(checkShopName(''), null);
});

test('LTO plate: uppercase letters and numbers only, no spaces, 10 max', () => {
  assert.equal(filterPlate('ab-12345'), 'AB12345');
  assert.equal(filterPlate(' zmb 4821 '), 'ZMB4821');
  assert.equal(filterPlate('ABCDEFGHIJKLMN'), 'ABCDEFGHIJ');
});
