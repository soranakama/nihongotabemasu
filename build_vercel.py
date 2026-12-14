#!/usr/bin/env python3
"""
Build script ringan (0 dependensi Node.js) untuk menghasilkan bundle statis Vercel:
Menggabungkan index.html + css.html + js.html -> public/index.html.
Opsional: python3 build_vercel.py --api-url "https://script.google.com/macros/s/.../exec"
"""
import argparse
import json
import os

ROOT = os.path.dirname(os.path.abspath(__file__))


def main():
    parser = argparse.ArgumentParser(description="Build public/index.html for Vercel")
    parser.add_argument("--api-url", default=os.environ.get("GAS_API_URL", ""), help="Google Apps Script Web App /exec URL")
    args = parser.parse_args()

    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(ROOT, "css.html"), encoding="utf-8") as f:
        css = f.read()
    with open(os.path.join(ROOT, "js.html"), encoding="utf-8") as f:
        js = f.read()

    api_url = args.api_url.strip()
    if api_url:
        js = js.replace("var BAKED_GAS_API_URL = '';", "var BAKED_GAS_API_URL = " + json.dumps(api_url) + ";", 1)

    out_html = html.replace("<?!= include('css'); ?>", css).replace("<?!= include('js'); ?>", js)
    assert "<?!=" not in out_html, "GAS scriptlet tag still present in built HTML!"

    pub_dir = os.path.join(ROOT, "public")
    os.makedirs(pub_dir, exist_ok=True)
    out_path = os.path.join(pub_dir, "index.html")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(out_html)

    print(f"Built {out_path} ({len(out_html):,} bytes) | baked_api={'YES' if api_url else 'NO (configurable in UI)'}")


if __name__ == "__main__":
    main()
