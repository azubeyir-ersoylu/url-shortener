import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALPHABET, generateCode, isValidCodeFormat } from '../src/utils/code.js';
import { validateTargetUrl } from '../src/utils/url.js';
import { escapeHtml } from '../src/middleware/errorHandler.js';

describe('utils', () => {
  it('generateCode returns 7 base62 characters and varies', () => {
    const codes = new Set();
    for (let i = 0; i < 1000; i++) {
      const code = generateCode();
      assert.equal(code.length, 7);
      for (const ch of code) assert.ok(ALPHABET.includes(ch));
      codes.add(code);
    }
    assert.equal(codes.size, 1000);
  });

  it('isValidCodeFormat enforces letters, digits, - and _, 3–30 chars', () => {
    assert.ok(isValidCodeFormat('abc'));
    assert.ok(isValidCodeFormat('A-b_9'));
    assert.ok(isValidCodeFormat('x'.repeat(30)));
    assert.ok(!isValidCodeFormat('ab'));
    assert.ok(!isValidCodeFormat('x'.repeat(31)));
    assert.ok(!isValidCodeFormat('style.css'));
    assert.ok(!isValidCodeFormat(undefined));
  });

  it('validateTargetUrl normalizes valid http(s) URLs', () => {
    assert.equal(
      validateTargetUrl('  HTTPS://Example.COM/path  ', 'http://localhost:3000'),
      'https://example.com/path',
    );
  });

  it('validateTargetUrl blocks the own host regardless of port or case', () => {
    assert.throws(
      () => validateTargetUrl('http://LOCALHOST:8080/x', 'http://localhost:3000'),
      { code: 'INVALID_URL' },
    );
  });

  it('escapeHtml escapes the five HTML special characters', () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
