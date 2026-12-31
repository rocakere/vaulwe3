import re, sys
from pypdf import PdfReader

ROOT = r'D:\fair\web\public'
FILES = ['audit.pdf', 'audit-en.pdf', 'whitepaper.pdf', 'whitepaper-en.pdf']
BANNED = [
    '127.0.0.1', 'localhost', 'RPC unreachable', 'RPC 暂不可达', 'RPC 500', 'RPC 403',
    'missing env', '主网实际写入 slot 482,686,853',
    'latest mainnet executable write was at slot 482,686,853', 'upgrade_tx fKHaT7',
    'hpIm66jvWThwUkOX6a01JryWVoVibNvVW4PDNMKe2o4',
    '42815b1dfcc37813d1b982bfe70af89c449994100b472753862a0850fa41f513',
    'cUamVQt74qrCFee7dkTKYsl-LN5PKdCSUmQcUnkFqg8',
    '5491d31ad787a5b72f4b1afeec3c42cd9a749a8ce80620bff6ade751169f88e8',
    'fairbackers.com',
    'Fs9heSEr49F2LBB3AenptQc2aZguucsxzrteVmAzhyLi',
]
AUDIT_REQUIRED = [
    '8wrR3jDHrqMP61QPRGC9YwwtL9Kq8nQc3FLwMYQNevFR',
    'a34e2056…bb04',
    '488,007,635',
    '1,183,576',
    '877b3fdaebaae2f00e939a0db28ba39a4d40897dd869b816fe0efbbea9c5ce80',
    '55ce0729d428a883136876d23902fac4395f771d',
    '33RaxxTcPpXtfnH3bErUdqSgBaQ1gQ8yiaAWT7yFt1uPd8Nh9KZmiMcCBT7MBUShg5XBwNTaSA6UziFwuzEmtbhY',
    '5wYu1gsT2L5fRF9YFTtuPQwc8ySvBrgABcRqw4ZUXNzF',
    'VAULww9TpG5YBAbCSCFfE7AKdQDh5AsynKb6PaDpLgq',
]

fails = 0
for name in FILES:
    path = ROOT + '\\' + name
    reader = PdfReader(path)
    text = '\n'.join((p.extract_text() or '') for p in reader.pages)
    flat = re.sub(r'\s+', '', text)
    urls = []
    for p in reader.pages:
        annots = p.get('/Annots') or []
        for a in annots:
            try:
                act = a.get_object().get('/A')
                if act and '/URI' in act:
                    urls.append(str(act['/URI']))
            except Exception:
                pass
    hits = []
    for b in BANNED:
        if b in text or re.sub(r'\s+', '', b) in flat:
            hits.append(b)
    bad_urls = [u for u in urls if re.search(r'(?:127\.0\.0\.1|localhost)', u, re.I)]
    print(f'{name}: pages={len(reader.pages)} chars={len(text)} links={len(urls)} banned_hits={hits} bad_urls={bad_urls[:3]}')
    if hits or bad_urls:
        fails += 1
    if name.startswith('audit'):
        miss = [s for s in AUDIT_REQUIRED if s not in text and re.sub(r'\s+', '', s) not in flat]
        repo_urls = [u for u in urls if u.startswith('https://github.com/rocakere/vaul')]
        print(f'  audit_required_missing={miss} repo_abs_links={len(repo_urls)}')
        if miss or not repo_urls:
            fails += 1

if fails:
    print(f'FAIL  {fails} PDF check(s) failed')
    sys.exit(1)
print('PASS  4 public PDFs clean')