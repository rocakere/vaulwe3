export const NEW_ANCHOR = '8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR';
export const NEW_SHA = 'a34e2056225c0a8527b7129c2744dd450d2788977274a2403f6256029633bb04';
export const BANNED_TEXT = [
  '127.0.0.1',
  'localhost',
  'RPC unreachable',
  'RPC 暂不可达',
  'RPC 500',
  'RPC 403',
  'RPC 错误',
  'missing env',
  'fairbackers.com',
  'Fs9heSEr49F2LBB3AenptQc2aZguucsxzrteVmAzhyLi',
  'QZbJJkCKxK3esfVmkuSfctMNimkBvhSJ7tDUcLjqewUTwxn4q8s4afvwLwVJDnNNyc1fcMuX5pE6BzqR6jkPke2',
  '55f4ac5f997d4b49f9543af62a030f2de4f8213241858d907b0aadef43e9c284',
  '739,280',
];

export async function guardPrintPage(page, out, { audit = false } = {}) {
  const { text, visibleLinks } = await page.evaluate(() => ({
    text: document.body.innerText || '',
    visibleLinks: [...document.querySelectorAll('a[href]')]
      .filter((a) => a.getClientRects().length > 0)
      .map((a) => ({ raw: a.getAttribute('href') || '', abs: a.href || '' })),
  }));
  const hits = BANNED_TEXT.filter((s) => text.includes(s));
  if (hits.length) throw new Error(`${out} page text contains banned strings: ${JSON.stringify(hits)}`);
  const badLinks = visibleLinks.filter((l) => /127\.0\.0\.1|localhost/i.test(l.abs));
  if (badLinks.length) throw new Error(`${out} has visible links resolving to localhost: ${JSON.stringify(badLinks.slice(0, 5))}`);

  if (audit) {
    const required = [
      NEW_ANCHOR,
      'a34e2056…bb04',
      '488,007,635',
      '1,183,576',
      '877b3fdaebaae2f00e939a0db28ba39a4d40897dd869b816fe0efbbea9c5ce80',
      '55ce0729d428a883136876d23902fac4395f771d',
      '33RaxxTcPpXtfnH3bErUdqSgBaQ1gQ8yiaAWT7yFt1uPd8Nh9KZmiMcCBT7MBUShg5XBwNTaSA6UziFwuzEmtbhY',
      '5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF',
      'VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq',
    ];
    const missing = required.filter((s) => !text.includes(s));
    if (missing.length) throw new Error(`${out} audit page missing required evidence strings: ${JSON.stringify(missing)}`);
    const repoLinks = visibleLinks.filter((l) => l.abs.startsWith('https://github.com/rocakere/vaul'));
    if (!repoLinks.length) throw new Error(`${out} audit page missing absolute vaul GitHub link`);
  }
  console.log(out, 'pre-print guard ok | chars:', text.length, '| visibleLinks:', visibleLinks.length);
}
