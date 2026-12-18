"""把 landing/ 生成一份可单独上传 GitHub Pages 的单文件 index.html。
用法（在 D:\\音乐APP\\promo 下）：
    python github_site_build.py
输出：github_site/index.html + github_site/og-cover.jpg
修改版本号、下载链接：编辑 landing/config.js 后重新运行本脚本，再把 github_site/index.html 上传覆盖仓库根目录的 index.html。
"""
from pathlib import Path
import re, base64, mimetypes, shutil

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "landing"
OUT = ROOT / "github_site"
PAGES_URL = "https://liam2037.github.io/tingyu-downloads/"


def main():
    OUT.mkdir(exist_ok=True)
    html = (SRC / "index.html").read_text(encoding="utf-8")
    css = (SRC / "poster-wall.css").read_text(encoding="utf-8") + "\n\n" + (SRC / "styles.css").read_text(encoding="utf-8")
    cfg = (SRC / "config.js").read_text(encoding="utf-8")
    poster_js = (SRC / "poster-wall.js").read_text(encoding="utf-8")
    js = (SRC / "app.js").read_text(encoding="utf-8")

    html = html.replace(
        '<meta property="og:image" content="assets/og-cover.jpg">',
        f'<meta property="og:image" content="{PAGES_URL}og-cover.jpg">'
    )

    def datauri(name):
        p = SRC / "assets" / name
        mime = mimetypes.guess_type(str(p))[0] or "application/octet-stream"
        if p.suffix == ".webp": mime = "image/webp"
        if p.suffix == ".png": mime = "image/png"
        if p.suffix in (".jpg", ".jpeg"): mime = "image/jpeg"
        if p.suffix == ".woff2": mime = "font/woff2"
        return "data:" + mime + ";base64," + base64.b64encode(p.read_bytes()).decode("ascii")

    # Assets can be referenced from markup, CSS, and the shared poster-wall
    # script (the 36 classic cover tiles). Embed them everywhere before
    # inlining; the uploaded page stays a single self-contained HTML file.
    names = set(re.findall(r"assets/([A-Za-z0-9_./-]+)", html + css + poster_js + js))
    for n in sorted(names):
        p = SRC / "assets" / n
        if p.exists():
            uri = datauri(n)
            html = html.replace("assets/" + n, uri)
            css = css.replace("assets/" + n, uri)
            poster_js = poster_js.replace("assets/" + n, uri)
            js = js.replace("assets/" + n, uri)
        else:
            print("WARN missing asset:", n)

    html = html.replace('  <link rel="stylesheet" href="poster-wall.css">\n  <link rel="stylesheet" href="styles.css">', '<style>\n' + css + '\n</style>')
    html = html.replace('  <script src="config.js" defer></script>\n  <script src="poster-wall.js" defer></script>\n  <script src="app.js" defer></script>\n', '')
    html = html.replace('</body>', '<script>\n' + cfg + '\n</script>\n<script>\n' + poster_js + '\n</script>\n<script>\n' + js + '\n</script>\n</body>')

    (OUT / "index.html").write_text(html, encoding="utf-8")
    shutil.copyfile(SRC / "assets" / "og-cover.jpg", OUT / "og-cover.jpg")
    print("built:", OUT / "index.html", (OUT / "index.html").stat().st_size, "bytes")
    print("og image:", OUT / "og-cover.jpg")


if __name__ == "__main__":
    main()
