"""Rebuild the inner-page Latin subsets with fontTools[woff] from bundled faces."""
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


FONTS = Path(__file__).resolve().parents[1] / "theme/assets/fonts"
# Latin-1, common Western European additions and combining marks, punctuation,
# euro, trademark, arrows, comparison signs and typographic ligatures.
LATIN = "U+20-FF,U+131,U+152-153,U+178,U+2BC,U+300-36F,U+1E9E,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2260,U+2264-2265,U+FB00-FB06"
FACES = (
    ("Nyght Serif", "Lux Display", "Regular", 400, "normal"),
    ("Spectral", "Lux Text", "Regular", 400, "normal"),
    ("Nyght Serif", "Lux Display", "RegularItalic", 400, "italic"),
    ("Nyght Serif", "Lux Display", "Bold", 700, "normal"),
    ("Spectral", "Lux Text", "Italic", 400, "italic"),
    ("Spectral", "Lux Text", "Light", 300, "normal"),
    ("Spectral", "Lux Text", "SemiBold", 600, "normal"),
)


def build_face(source, output, family, alias, latin):
    font = TTFont(FONTS / source, recalcTimestamp=False)
    cmap = font.getBestCmap()
    extended = cmap.keys() - latin
    selected = cmap.keys() & latin
    metrics = {code: font["hmtx"][cmap[code]] for code in selected}
    options = subset.Options()
    options.name_IDs += [7, 8, 9, 11, 12, 13, 14, 16, 17]
    # Keep default shaping (including kern, liga and mark) and table numerals.
    options.layout_features += ["tnum", "lnum"]
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=selected)
    sub.subset(font)

    # Give derivatives distinct family names, including the CFF name index.
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            old, new = family, alias
            if record.nameID in (3, 6):
                old, new = family.replace(" ", ""), alias.replace(" ", "")
            name = record.toUnicode().replace(old, new)
            record.string = name.encode(record.getEncoding())
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = output.removesuffix(".woff2")
        cff.topDictIndex[0].FullName = font["name"].getDebugName(4)
    path = FONTS / output
    font.save(path)
    result = TTFont(path)
    chars = result.getBestCmap()
    assert chars.keys() == selected
    assert all(result["hmtx"][chars[code]] == metrics[code] for code in selected)
    assert any(f.FeatureTag == "kern" for f in result["GPOS"].table.FeatureList.FeatureRecord)
    # Nyght Serif has standard ligatures only for Cyrillic, kept in the full face.
    if family == "Spectral":
        assert any(f.FeatureTag == "liga" for f in result["GSUB"].table.FeatureList.FeatureRecord)
    print(f"{output}: {len(chars)} codepoints, {path.stat().st_size} bytes")
    return extended


def main():
    intervals = []
    latin = set()
    for part in LATIN.split(","):
        ends = [int(value, 16) for value in part[2:].split("-")]
        intervals.append((ends[0], ends[-1]))
        latin.update(range(ends[0], ends[-1] + 1))

    faces, extra = [], set()
    for family, alias, variant, weight, style in FACES:
        source = f"{family.replace(' ', '')}-{variant}.woff2"
        output = f"{alias.replace(' ', '')}-{variant}.woff2"
        extra.update(build_face(source, output, family, alias, latin))
        faces.append([family, weight, style, output, source])

    # The full face covers only the gaps that contain other original glyphs.
    # Avoid loading it for CJK text that neither source font supports.
    ranges = []
    previous = 0
    for start, end in intervals + [(0x110000, 0x110000)]:
        gap = sorted(c for c in extra if previous <= c < start)
        while gap:
            low = high = gap.pop(0)
            while gap and gap[0] - high < 256:
                high = gap.pop(0)
            ranges.append(f"U+{low:X}" + (f"-{high:X}" if low != high else ""))
        previous = end + 1
    manifest = {"latin": LATIN, "extra": ",".join(ranges), "faces": faces}
    (FONTS / "english.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
