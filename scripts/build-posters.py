"""Build the 36 classic Chinese record-cover tiles used by the live poster wall.

The covers are fetched from the public NetEase Cloud Music album catalogue and
used here as a non-commercial visual demo for Tingyu's empty-state backdrop.
All cover art and photography remain the property of their respective record
labels / rights holders; replace these files with licensed artwork before any
commercial redistribution. User-added photos stay local and never come here.

Run:
    python scripts/build-posters.py

Outputs:
    src/renderer/assets/posters/poster-01..36.webp
    promo/landing/assets/posters/poster-01..36.webp
    scripts/posters-manifest.json  (attribution / source index)
"""
from __future__ import annotations

import json
import shutil
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".testdata" / "cn-albums"
APP_OUT = ROOT / "src" / "renderer" / "assets" / "posters"
WEB_OUT = ROOT / "promo" / "landing" / "assets" / "posters"
MANIFEST = ROOT / "scripts" / "posters-manifest.json"

# (title, artist, year, netease album id, local cache file used during authoring, pic URL)
ALBUMS = [
    ("淡淡幽情", "邓丽君", "1983", 23083, "a01.jpg", "https://p2.music.126.net/8YEMLo0K1rDpdrbopn8hfg==/109951169245083586.jpg"),
    ("之乎者也", "罗大佑", "1982", 10855, "a02.jpg", "https://p1.music.126.net/GR6OSPO_tYmk_U9g0OhR_A==/109951172346449536.jpg"),
    ("搭错车", "苏芮", "1983", 28644, "a03.jpg", "https://p1.music.126.net/4MxWiXf7EAaBWL_UrzeLcQ==/109951170216848503.jpg"),
    ("生命中的精灵", "李宗盛", "1986", 10811, "extra_lee.jpg", "https://p1.music.126.net/ztYLTveilp7mxzXxyJoWGw==/109951172448957984.jpg"),
    ("狼的专辑", "齐秦", "1985", 14319, "a05.jpg", "https://p1.music.126.net/fJMOYLonFEAI_7WbCzzllA==/109951166863534922.jpg"),
    ("一场游戏一场梦", "王杰", "1987", 15964, "a06.jpg", "https://p1.music.126.net/cHOZJgBznifZfTT9NwlaWA==/109951170602036713.jpg"),
    ("偏偏喜欢你", "陈百强", "1983", 6519, "a07.jpg", "https://p1.music.126.net/YJnzBsRGbX_JKc3uLIILYA==/109951169052554355.jpg"),
    ("爱的根源", "谭咏麟", "1984", 489703, "a08.jpg", "https://p1.music.126.net/B6tPgW618yASmCe5Xu9U6Q==/109951172051691842.jpg"),
    ("烈焰红唇", "梅艳芳", "1987", 27443, "a09.jpg", "https://p1.music.126.net/Is0Am6G25gwSbAX-jTWwKw==/109951168750949117.jpg"),
    ("永远是你的朋友", "陈慧娴", "1989", 21544, "a10.jpg", "https://p2.music.126.net/eWM3mr_cwIXjntyNWHYipw==/109951169338456472.jpg"),
    ("秘密警察", "Beyond", "1988", 34272, "a11.jpg", "https://p1.music.126.net/U_vEs4nVAdMO0yJtRgk3_Q==/109951171866773869.jpg"),
    ("爱", "小虎队", "1991", 38429, "extra_tigers.jpg", "https://p2.music.126.net/JxLzpM6FFUzaK287cnAZGA==/109951172006855343.jpg"),
    ("新长征路上的摇滚", "崔健", "1989", 6311, "a13.jpg", "https://p1.music.126.net/lMEmMiiyItFKrPg610JvOA==/109951167411733685.jpg"),
    ("梦回唐朝", "唐朝乐队", "1992", 37806, "a14.jpg", "https://p1.music.126.net/LXcGUC-VTNuizrvuks_pig==/109951170216839320.jpg"),
    ("黑豹", "黑豹乐队", "1991", 35273, "a15.jpg", "https://p1.music.126.net/IYmWoRF9sLry9dkzYeFXPQ==/54975581405042.jpg"),
    ("黑梦", "窦唯", "1994", 7608, "a16.jpg", "https://p1.music.126.net/R0wMPraoQqedutLeQz2okA==/109951163269912492.jpg"),
    ("天空", "王菲", "1994", 29764, "a17.jpg", "https://p2.music.126.net/LUHt0CiTQabgEnh0kPmz5w==/109951174230972607.jpg"),
    ("吻别", "张学友", "1993", 19243, "a18.jpg", "https://p1.music.126.net/qGTa0B81OLZBgHjFKCcOiw==/109951172128628495.jpg"),
    ("爱上一个不回家的人", "林忆莲", "1990", 25688, "a19.jpg", "https://p2.music.126.net/jAnEGp8Is6NidtoiYWbjLw==/109951170708698221.jpg"),
    ("白天不懂夜的黑", "那英", "1995", 27854, "a20.jpg", "https://p2.music.126.net/Khimy92yfGhFc35fKV3nCg==/109951167343214444.jpg"),
    ("渴望", "毛阿敏", "1991", 27450, "a21.jpg", "https://p1.music.126.net/-ZvVj9YNhDuv_sUulKmJBg==/109951170034524359.jpg"),
    ("让我欢喜让我忧", "周华健", "1991", 19050, "a23.jpg", "https://p2.music.126.net/lPTxG0WlUb2T57DqAGXAZA==/109951165611286331.jpg"),
    ("大海", "张雨生", "1992", 19049, "a24.jpg", "https://p1.music.126.net/5mZ92HTkHK3Ba9VXwVqN9Q==/109951165517460254.jpg"),
    ("私房歌", "郑智化", "1992", 19238, "a25.jpg", "https://p1.music.126.net/PwTxaxmsUZTjwOGbxcOfow==/109951168694933635.jpg"),
    ("心事", "张信哲", "1993", 19000, "a26.jpg", "https://p1.music.126.net/BQJpRnjvrwCzl83Mgjz9RA==/109951172136041942.jpg"),
    ("心太软", "任贤齐", "1996", 14449, "a27.jpg", "https://p2.music.126.net/BV2GEtR9lXPfXFnUK_uG7g==/109951165611289263.jpg"),
    ("风含情水含笑", "杨钰莹", "1993", 31434, "a28.jpg", "https://p1.music.126.net/d4zWU7ccEshkz7NxJsa_MA==/109951163105539332.jpg"),
    ("跨越四海的歌声", "费翔", "1986", 8190, "a29.jpg", "https://p2.music.126.net/0M0FqXJCT8z4rFrth_FKSg==/109951168084312698.jpg"),
    ("潇洒走一回", "叶倩文", "1991", 31538, "a30.jpg", "https://p2.music.126.net/uM5ffEWK7a5wrkpM-gQUdg==/26388279082037.jpg"),
    ("此情可待", "蔡琴", "1984", 21477, "a31.jpg", "https://p2.music.126.net/3pJEUwT8Cn541BOPop4McQ==/109951173628460576.jpg"),
    ("跟你说 听你说", "陈淑桦", "1989", 21461, "a32.jpg", "https://p2.music.126.net/AxbP-okvGOTlCUY5bBtf6Q==/109951171989663281.jpg"),
    ("冬季到台北来看雨", "孟庭苇", "1992", 27485, "a33.jpg", "https://p1.music.126.net/qjXOxWozce-bGZyiIeQScQ==/109951166782953392.jpg"),
    ("我想有个家", "潘美辰", "1990", 27953, "a34.jpg", "https://p2.music.126.net/ffdBJllw0ugffwT_-1HHqg==/57174604650129.jpg"),
    ("其实你不懂我的心", "童安格", "1989", 15224, "a35.jpg", "https://p1.music.126.net/adpk3YWadGHzcFz9Rd_EeA==/109951164843924659.jpg"),
    ("让我一次爱个够", "庾澄庆", "1989", 17972, "a36.jpg", "https://p2.music.126.net/25JhItLcePxnrNHYRd6V7g==/109951167430266156.jpg"),
    ("请把我的情感带回家", "郭富城", "1990", 8739, "a42.jpg", "https://p2.music.126.net/MhiZPbbKxE3t4jv3bYU0Vw==/109951165674643768.jpg"),
]


def ensure_source(item, index):
    title, artist, year, album_id, cache_name, pic = item
    cached = CACHE / cache_name
    if cached.exists() and cached.stat().st_size > 10_000:
        return cached
    dest = CACHE / f"fetch-{index:02d}.img"
    if dest.exists() and dest.stat().st_size > 10_000:
        return dest
    req = urllib.request.Request(pic + "?param=600y600", headers={"User-Agent": "Mozilla/5.0", "Referer": "https://music.163.com/"})
    CACHE.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(req, timeout=45) as response:
        dest.write_bytes(response.read())
    return dest


def main():
    APP_OUT.mkdir(parents=True, exist_ok=True)
    WEB_OUT.mkdir(parents=True, exist_ok=True)
    for folder in (APP_OUT, WEB_OUT):
        for old in folder.glob("poster-*.webp"):
            old.unlink()
    manifest = []
    total = 0
    for idx, item in enumerate(ALBUMS, 1):
        title, artist, year, album_id, cache_name, pic = item
        src = ensure_source(item, idx)
        with Image.open(src) as image:
            image = image.convert("RGB")
            # Keep the full square sleeve where possible. A handful of scans are
            # slightly rectangular, so centre-crop instead of stretching them.
            square = min(image.width, image.height)
            left = (image.width - square) // 2
            top = (image.height - square) // 2
            image = image.crop((left, top, left + square, top + square)).resize((500, 500), Image.Resampling.LANCZOS)
        target = APP_OUT / f"poster-{idx:02d}.webp"
        image.save(target, "WEBP", quality=86, method=6)
        shutil.copyfile(target, WEB_OUT / target.name)
        total += target.stat().st_size
        manifest.append({
            "id": f"p{idx:02d}", "file": target.name, "title": title, "artist": artist, "year": year,
            "source": f"https://music.163.com/album?id={album_id}", "coverUrl": pic,
            "note": "唱片封面版权归原唱片公司及权利人所有；仅作演示背景，公开或商业使用请取得授权或替换为已授权素材。",
        })
    MANIFEST.write_text(json.dumps({
        "count": len(ALBUMS),
        "range": "1982-1996 华语经典唱片封面",
        "sourceNote": "封面来自网易云音乐公开专辑资料。版权归原唱片公司及权利人所有；本项目仅作演示背景展示，不代表与任何歌手、唱片公司存在合作或背书关系。",
        "albums": manifest,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"built {len(ALBUMS)} classic Chinese album-cover tiles -> {APP_OUT} ({total / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
