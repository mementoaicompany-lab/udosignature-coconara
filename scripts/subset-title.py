"""Optional refresh after adding Korean copy. Requires fonttools[woff] only for this step.

The deploy build itself has no third-party dependencies. Keep the original font
intact so subsequent site edits can use Hangul syllables outside the subset.
"""
from pathlib import Path
from html import unescape
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
fonts = root / "assets/fonts"
font = TTFont(fonts / "BlackHanSans-Regular.woff2", recalcTimestamp=False)
patterns = ("src/*.html", "*.py", "*.json", "content/*.json", "assets/*.js", "assets/*.css", "docs/**/*.html")
text = "".join(unescape(p.read_text()) for pattern in patterns for p in root.glob(pattern))
keep = set(text + "①②③④·…―–—’‘“”✓℃") | {chr(n) for n in range(32, 127)}
present = set(font.getBestCmap()) & {ord(c) for c in keep}
options = subset.Options()
options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 13, 14, 16, 17]
selection = subset.Subsetter(options=options)
selection.populate(unicodes=present)
selection.subset(font)
renamed = {1:"CocoTitle", 2:"Regular", 3:"CocoTitle-Regular",
           4:"CocoTitle Regular", 6:"CocoTitle-Regular", 16:"CocoTitle", 17:"Regular"}
for name in font["name"].names:
    if name.nameID in renamed:
        name.string = renamed[name.nameID].encode(name.getEncoding())
dest = fonts / "CocoTitle-Regular.woff2"
font.flavor = "woff2"
font.save(dest)
check = TTFont(dest)
assert present == set(check.getBestCmap())
assert "Black Han Sans Project" in check["name"].getDebugName(0)
print(len(present), "characters in", dest.name, dest.stat().st_size, "bytes")
