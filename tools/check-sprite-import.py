#!/usr/bin/env python3
"""Exercise the Graphics file picker with private, generated ZIPs. No firmware pictures are needed."""
import io
import struct
import sys
import zipfile
import zlib

from playwright.sync_api import sync_playwright


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


# An original one-pixel PNG. The importer tests only local storage and collection selection.
PNG = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", 1, 1, 8, 6, 0, 0, 0))
       + chunk(b"IDAT", zlib.compress(bytes(5))) + chunk(b"IEND", b""))


def archive(paths, invalid_last=False):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as out:
        for i, path in enumerate(paths):
            out.writestr("Paradise-Sprite-Browser/" + path, b"broken picture" if invalid_last and i == len(paths) - 1 else PNG)
    return {"name": "local-fixture.zip", "mimeType": "application/zip", "buffer": buf.getvalue()}


def main():
    port = sys.argv[1] if len(sys.argv) > 1 else "8766"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 382, "height": 580}, service_workers="block")
        page.goto("http://localhost:" + port + "/#fun/sim")
        page.evaluate("simHub.load()")
        picker = page.locator(".ts-file-input")
        remove = page.locator('[data-action="sim-pack-clear"]')
        note = page.locator(".ts-pack-note")
        assert remove.is_hidden(), "Empty Graphics panel offers to remove a pack"
        paths = page.evaluate("Array.from(simArt.neededFiles('water').values())")
        jade = page.evaluate("Array.from(simArt.neededFiles('jade').values())")

        picker.set_input_files(archive(paths))
        page.wait_for_function("document.querySelector('.ts-pack-note').textContent.includes('ready for')")
        report = note.inner_text()
        assert all(name in report for name in ("Pink Land", "Blue Water", "Purple Sky")), report
        assert "Jade Forest" not in report and "My Lab" not in report, report
        assert page.evaluate("simArt.packCount() === 1 && simArt.missing('water') === 0")
        assert remove.is_visible()
        switch = page.locator('[data-action="sim-pack-use"]')
        switch.click()
        page.wait_for_function("!simArt.usingPack() && simArt.packReady('water') && !simArt.has('water')")
        assert "pack kept" in page.locator(".ts-pack-state").inner_text()
        page.reload()
        page.evaluate("simHub.load()")
        assert page.evaluate("!simArt.usingPack() && simArt.packReady('water')")
        page.locator(".ts-pack").evaluate("el => el.open = true")
        switch.click()
        page.wait_for_function("simArt.has('water') && simArt.missing('water') === 0")

        # A late bad entry formerly overwrote 120 existing keys and changed the in-memory count.
        picker.set_input_files(archive(jade[:130], invalid_last=True))
        page.wait_for_function("document.querySelector('.ts-pack-note').textContent.includes('readable PNG')")
        assert page.evaluate("simArt.stored") == len(paths), "A failed ZIP left part of the new collection loaded"

        # Fail a storage write after one PNG has been queued. An aborted write must keep the old collection.
        page.evaluate("""() => {
          const put = IDBObjectStore.prototype.put;
          let calls = 0;
          IDBObjectStore.prototype.put = function(...args) {
            if (this.name === 'png' && ++calls === 2) {
              IDBObjectStore.prototype.put = put;
              throw new DOMException('Fixture storage is full.', 'QuotaExceededError');
            }
            return put.apply(this, args);
          };
        }""")
        picker.set_input_files(archive(jade[:3]))
        page.wait_for_function("document.querySelector('.ts-pack-note').textContent.includes('Fixture storage is full')")
        page.reload()
        page.evaluate("simHub.load()")
        assert page.evaluate("simArt.stored") == len(paths), "Failed replacement changed the pack on disk"
        assert page.evaluate("simArt.has('water') && !simArt.has('jade')")
        page.locator(".ts-pack summary").evaluate("s => { s.parentElement.open = true; }")
        remove.click()
        page.wait_for_function("simArt.stored === 0 && document.querySelector('[data-action=sim-pack-clear]').hidden")
        page.reload()
        page.evaluate("simHub.load()")
        assert page.evaluate("simArt.stored === 0 && simArt.packCount() === 0")
        browser.close()
    print("sprite ZIP import, shell availability, retained graphics switch, interrupted replacement and removal: problems: 0")


if __name__ == "__main__":
    main()
