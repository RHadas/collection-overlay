"""Local/CI build verification only. No upload, deployment or provider traffic."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from hashlib import sha256
import subprocess, sys
root=Path(__file__).resolve().parents[1]
extension={"index.html","config.html","viewer.js","config.js","collection-sync.js","search-core.js","tmdb-logo.svg","sc-i18n.js"}
web=extension|{"bulk-import.js","creator.html","admin.html","streamers.html","platform-admin.html","privacy.html"}
sensitive=(b"SUPABASE_SERVICE_ROLE_KEY",b"SESSION_SECRET",b"IGDB_CLIENT_SECRET",b"TWITCH_CLIENT_SECRET",b"TELEGRAM_BOT_TOKEN",b"OMDB_API_KEY",b"RAWG_API_KEY",b"TMDB_API_KEY",b"STEAM_WEB_API_KEY",b"SC_TEST_",b"MEDIA_CENTER_ADMIN_SECRET")
def check(data):
    for marker in sensitive:
        assert marker not in data, "Server-private configuration marker in client asset"
with TemporaryDirectory(prefix="sc-v9-build-") as tmp:
    a,b=Path(tmp)/"candidate-a.zip",Path(tmp)/"candidate-b.zip"
    for target in (a,b):
        subprocess.run([sys.executable,str(root/"scripts/package-extension.py"),str(target)],check=True)
    assert a.read_bytes()==b.read_bytes(),"Non-reproducible extension ZIP"
    with ZipFile(a) as z:
        assert set(z.namelist())==extension and len(z.namelist())==len(extension)
        assert not z.testzip()
        for name in z.namelist():
            assert z.read(name)==(root/name).read_bytes()
            check(z.read(name))
    subprocess.run(["node","scripts/build-public.js"],cwd=root,check=True)
    out=root/"public-build"
    assert set(p.name for p in out.iterdir())==web
    for p in out.iterdir():
        assert p.is_file() and not p.is_symlink()
        assert p.read_bytes()==(root/p.name).read_bytes()
        check(p.read_bytes())
    print("PASS: reproducible review-only extension ZIP (8 files) and web allowlist (14 files); SHA256="+sha256(a.read_bytes()).hexdigest())
