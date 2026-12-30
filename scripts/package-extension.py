"""Build the client-only Twitch Hosted Test ZIP, without backend or credentials."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import sys

ROOT = Path(__file__).resolve().parents[1]
FILES = ("index.html", "config.html", "viewer.js", "config.js", "collection-sync.js", "search-core.js", "tmdb-logo.svg", "sc-i18n.js")
out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "streamer-collection-hosted-test.zip"
out.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(out, "w") as archive:
    for name in FILES:
        info = ZipInfo(name, date_time=(2026, 12, 29, 0, 0, 0))
        info.compress_type = ZIP_DEFLATED
        archive.writestr(info, (ROOT / name).read_bytes())
with ZipFile(out) as archive:
    assert archive.testzip() is None
    assert tuple(archive.namelist()) == FILES
print(out.resolve())

