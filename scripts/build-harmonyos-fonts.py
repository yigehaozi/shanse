#!/usr/bin/env python3
"""
Build self-hosted WOFF2 font subsets for HarmonyOS Sans (English/Latin)
and frequency-sliced HarmonyOS Sans SC (Simplified Chinese) for Shanse.

Outputs:
  - public/fonts/harmonyos/*.woff2
  - src/styles/fonts-harmonyos.css
"""

from __future__ import annotations

import glob
import os
import shutil
import sqlite3
from collections import Counter
from pathlib import Path
from typing import Iterable

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = Path(os.environ.get("HARMONYOS_FONT_DIR", str(Path.home() / "Library" / "Fonts")))
OUT_DIR = ROOT / "public" / "fonts" / "harmonyos"
SANS_CSS_OUT = OUT_DIR / "sans.css"
SC_CSS_OUT = OUT_DIR / "sc.css"

# English/Latin faces: (filename, css_weight, css_style, slug)
LATIN_FACES = [
    ("HarmonyOS_Sans_Regular.ttf", "400", "normal", "sans-400"),
    ("HarmonyOS_Sans_Medium.ttf", "500", "normal", "sans-500"),
    ("HarmonyOS_Sans_Semibold.ttf", "600", "normal", "sans-600"),
    ("HarmonyOS_Sans_Bold.ttf", "700 900", "normal", "sans-700"),
    ("HarmonyOS_SansItalic_Regular.ttf", "400 500", "italic", "sans-400i"),
    ("HarmonyOS_SansItalic_Bold.ttf", "600 900", "italic", "sans-700i"),
]

# Simplified Chinese faces: 3 well-spaced weights (Regular 400, Medium 500-600, Bold 700-900)
# Avoids double-downloading separate 500 and 600 CJK packs while preserving crisp visual hierarchy.
SC_FACES = [
    ("HarmonyOS_SansSC_Regular.ttf", "100 400", "sc-400"),
    ("HarmonyOS_SansSC_Medium.ttf", "500 600", "sc-500"),
    ("HarmonyOS_SansSC_Bold.ttf", "700 900", "sc-700"),
]

# Modern Simplified Chinese extra characters outside 1980 GB2312 (common names, tech, web, food)
MODERN_SC_EXTRAS = (
    "玥宸梓珺睿轩昊烨熙喆堃囧怼撸氪飒哒喵嗨萌喔诶嗯啰佢冇嘅煲炖涮烤卤馋逛宅"
    "肝酋梗磕嗑尬爽炸燃绝卷躺摆润癫疯绷赢输宝崽瓜锤酱君桑琪琳瑶萱璇婧婷娜雅"
    "彤菲岚黛韵恬嫣婉悠瑾瑜琬琰瑛琪琳琦瑄璟璃璀璨玮珏珲珑琥珀珈珞珩珰琪霖"
    "沐洛洵涵润泽瀚灏汐澄澈漪澜沧溟渊淼淇淞淳淼泓滢澍潇潆漭潾澥濡濠濯濩"
    "昱晗晟晏晖晓晨曦曜昕昀昊旻昃昴昶晁晃晋晌晦晚晤晦皙晴晶智暄暇晖暌暑暖"
    "睿哲启智博硕峻崇嵩巍屹岚岫岑岱岳岷峥嵘峤峰峻峭崂崎崐崔崖崭嵘嵎嵋嵌嵫"
    "筱筠笙笛笠笥符第笺笸笼笾筀筅笔筇等筋筌笋筏筐筑筒答策筠筱筹签简箫篁篯"
    "菁萱葵蒂蒙蓉蓓蓝蓟蓬蔚蔡蔬蔷蔓蕊蕴蕾薄薇薛薪薏薮藏藐藕藤药藩藻藿蘑蘖"
    "熠煜熔熙熏熵燃炽炫炯炳炼烁烂烃烊烘烤烦烧烩烫烬热烯烹烽焙焚焦焰然煌煎"
    "骁骏骐骑骗骚骤骥骄骅骆骇骈骊骋验骏骐骑骒骓骔骕骖骗骘骙骚骛骜骝骞骟"
    "翎翔翘翠翡翦翩翰翱翼耀翊翌翕翛翟翠翡翥翦翩翮翰翱翳翻翼曜翺"
    "骁鲲鹏鸿鹤鹰鹭鹦鹉鸾凤鸣鸢鸥鸦鸭鸿鸽鹅鹄鹃鹈鹕鹏雕鹊鹑莺鹤鹙鹦鹧鹫"
    "矽硅硒砷硼碘碳氮氧氟氖钠镁铝硅磷硫氯氩钾钙钛铬锰铁钴镍铜锌镓锗砷硒溴"
    "氪铷锶锆铌钼锝钌铑钯银镉铟锡锑碲碘氙铯钡镧铈镨钕钷钐铕钆铽镝钬铒铥镱"
    "镥铪钽钨铼锇铱铂金汞铊铅铋钋砹氡钫镭锕钍镤铀镎钚镅锔锫锎锿镄钔锘铹"
    "羟羧羰酰酯醚酮醛胺腈吡啶嘧啶喹啉吲哚呋喃噻吩咪唑噁唑噻唑哌嗪吗啉"
    "啰嗦呗嘛咯哒咧咔嚓咣哐噹咚噗嗤哼嗯唔咦哟哇哦哎呀唉嗨嘿噢喔诶"
    "怼撸氪飒萌宅尬梗嗑躺卷润绷寄典孝急乐麻赢输稳炸裂爆赞酷炫拽牛掰"
    "邨㗎喺咁啲咗嘢嘅唔冇佢哋喺度咩嘢靓仔靓女打卡种草拔草安利测评开箱复盘"
    "赋能抓手闭环颗粒度对齐拉通沉淀链路赛道生态矩阵架构重构灰度回滚压测熔断"
    "限流降级兜底幂等异步并发协程并发锁事务索引分片缓存穿透雪崩击穿预热"
)

# High-frequency general Simplified Chinese characters (top ~500 everyday chars) to guarantee
# fast convergence even for user-authored posts beyond site UI chrome.
COMMON_ZH_TOP = (
    "的一是不了人我在有他这为之大来以个中上们到说国和地也子时道出而要于就下得可"
    "你年生自会那后能对着事其里所去行过家十用发天如然作方成者多日都三小军二无同"
    "么经法当起与好看学进种将还分此心前面又定见只主没公从知现本动长实两高明问"
    "很把开使外但意些体情样机通体点表部因由已并理力民正话重头应点相向等回新老"
    "最间手电给水先再被话全真走感第每各比做把内次活声目想意条山色白黑红蓝绿黄"
    "风花雪月春秋冬夏东南西北左右前后上下大小多少长短高低轻重快慢新旧好坏美丑"
    "读写听说看思记算画唱跳跑飞游吃喝睡醒笑哭爱恨喜怒哀乐悲欢离合生死存亡"
    "网码页站文图音视链圈评赞赏签卡号名录档页条块格框线边角底光影深浅明暗"
)


def format_unicode_range(codepoints: Iterable[int]) -> str:
    cps = sorted(set(codepoints))
    if not cps:
        return ""
    ranges: list[str] = []
    start = prev = cps[0]
    for cp in cps[1:]:
        if cp == prev + 1:
            prev = cp
        else:
            ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
            start = prev = cp
    ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
    return ", ".join(ranges)


def subset_to_woff2(font_path: Path, unicodes: set[int], out_path: Path, is_latin: bool) -> tuple[int, set[int]]:
    font = TTFont(str(font_path))
    avail = set(font.getBestCmap().keys())
    actual = unicodes & avail
    if not actual:
        return 0, set()

    opts = Options()
    opts.flavor = "woff2"
    opts.glyph_names = False
    opts.hinting = False
    opts.notdef_outline = True
    opts.layout_features = ["kern", "liga", "ccmp", "locl", "tnum", "pnum"] if is_latin else ["kern", "ccmp", "locl"]
    opts.drop_tables += ["vhea", "vmtx", "DSIG", "gasp"]

    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=actual)
    subsetter.subset(font)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(out_path))
    return out_path.stat().st_size, actual


def collect_site_cjk_frequencies() -> Counter[int]:
    counts: Counter[int] = Counter()
    for pattern in ["src/**/*.ts", "src/**/*.tsx", "src/**/*.css", "server/**/*.mjs", "index.html", "admin/index.html"]:
        for p in glob.glob(str(ROOT / pattern), recursive=True):
            try:
                txt = Path(p).read_text(encoding="utf-8", errors="ignore")
                for ch in txt:
                    cp = ord(ch)
                    if 0x4E00 <= cp <= 0x9FFF:
                        counts[cp] += 1
            except OSError:
                pass

    db_path = ROOT / "data" / "guestbook.sqlite"
    if db_path.exists():
        try:
            con = sqlite3.connect(str(db_path))
            cur = con.cursor()
            for (tbl,) in cur.execute("SELECT name FROM sqlite_master WHERE type='table'"):
                try:
                    for row in cur.execute(f'SELECT * FROM "{tbl}"'):
                        for val in row:
                            if isinstance(val, str):
                                for ch in val:
                                    cp = ord(ch)
                                    if 0x4E00 <= cp <= 0x9FFF:
                                        counts[cp] += 2
                except sqlite3.Error:
                    pass
            con.close()
        except sqlite3.Error:
            pass

    # Boost top everyday Simplified Chinese chars so slice 00/01 converge quickly on new content too
    for idx, ch in enumerate(COMMON_ZH_TOP):
        cp = ord(ch)
        if 0x4E00 <= cp <= 0x9FFF:
            counts[cp] += max(5, 40 - idx // 12)

    return counts


def collect_gb2312_levels() -> tuple[list[int], list[int]]:
    l1: list[int] = []
    l2: list[int] = []
    seen: set[int] = set()
    for b1 in range(0xB0, 0xD8):
        for b2 in range(0xA1, 0xFF):
            try:
                ch = bytes([b1, b2]).decode("gb2312")
                if len(ch) == 1:
                    cp = ord(ch)
                    if 0x4E00 <= cp <= 0x9FFF and cp not in seen:
                        seen.add(cp)
                        l1.append(cp)
            except UnicodeDecodeError:
                pass
    for b1 in range(0xD8, 0xF8):
        for b2 in range(0xA1, 0xFF):
            try:
                ch = bytes([b1, b2]).decode("gb2312")
                if len(ch) == 1:
                    cp = ord(ch)
                    if 0x4E00 <= cp <= 0x9FFF and cp not in seen:
                        seen.add(cp)
                        l2.append(cp)
            except UnicodeDecodeError:
                pass
    return l1, l2


def build_sc_slices(avail_sc: set[int]) -> list[set[int]]:
    # CJK punctuation, fullwidth forms & symbols (never overlapping English ASCII 0x0020-0x007E)
    cjk_punct = (
        set(range(0x3000, 0x3040))  # CJK Symbols and Punctuation (。、「」『』【】《》…)
        | set(range(0xFF01, 0xFF61))  # Fullwidth ASCII punctuation (，。！？：；（）…)
        | set(range(0xFFE0, 0xFFE7))  # Fullwidth currency/symbols (￥…)
        | set(range(0xFE30, 0xFE50))  # CJK Compatibility Forms
        | {0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x00B7}
    ) & avail_sc

    site_freq = collect_site_cjk_frequencies()
    gb_l1, gb_l2 = collect_gb2312_levels()
    extras = [ord(ch) for ch in MODERN_SC_EXTRAS if 0x4E00 <= ord(ch) <= 0x9FFF]

    # Build frequency-ordered list of all target Simplified Chinese ideographs
    ordered: list[int] = []
    seen: set[int] = set()

    def push(cp: int):
        if cp in avail_sc and cp not in seen and cp not in cjk_punct:
            seen.add(cp)
            ordered.append(cp)

    for cp, _ in site_freq.most_common():
        push(cp)
    for cp in gb_l1:
        push(cp)
    for cp in extras:
        push(cp)
    for cp in gb_l2:
        push(cp)

    # Slice 00: all CJK punctuation + top 130 site/everyday Chinese characters (~34 KB)
    slices: list[set[int]] = []
    first_chunk_cjk = ordered[:130]
    slices.append(cjk_punct | set(first_chunk_cjk))

    # Slices 01..15: high-frequency site & everyday Simplified Chinese in fine ~125-char chunks (~30 KB each)
    # Keeps Bold/Medium heading transfers super lean while converging fast on body prose.
    hot_end = min(len(ordered), 130 + 15 * 125)
    hot_rest = ordered[130:hot_end]
    for i in range(0, len(hot_rest), 125):
        slices.append(set(hot_rest[i : i + 125]))

    # Remaining GB2312 + modern SC tail: sort by Unicode codepoint so unicode-range compresses cleanly
    cold_tail = sorted(ordered[hot_end:])
    for i in range(0, len(cold_tail), 255):
        slices.append(set(cold_tail[i : i + 255]))

    return slices


def main() -> None:
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Clean up legacy ASCII-only stub fonts & any old bundled CSS
    for legacy in ["public/fonts/harmonyos-sc-400.woff2", "public/fonts/harmonyos-sc-700.woff2", "src/styles/fonts-harmonyos.css"]:
        legacy_path = ROOT / legacy
        if legacy_path.exists():
            legacy_path.unlink()

    sans_css_lines: list[str] = [
        "/* Self-hosted Huawei HarmonyOS Sans (English / Latin) — generated by scripts/build-harmonyos-fonts.py */",
    ]
    sc_css_lines: list[str] = [
        "/* Self-hosted Huawei HarmonyOS Sans SC (Simplified Chinese) — generated by scripts/build-harmonyos-fonts.py */",
    ]

    # 1. Build English / Latin HarmonyOS Sans (2 clean slices: ascii + latin-ext)
    ascii_set = (
        set(range(0x0020, 0x007F))
        | {
            0x00A0, 0x00A9, 0x00AE, 0x00B0, 0x00B7, 0x00D7, 0x00F7,
            0x2013, 0x2014, 0x2015, 0x2018, 0x2019, 0x201C, 0x201D,
            0x2022, 0x2026, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192,
            0x2193, 0x2197, 0x2212,
        }
    )
    latin_ext_pool = (
        set(range(0x00A1, 0x0250))
        | set(range(0x1E00, 0x1F00))
        | set(range(0x2000, 0x2300))
    ) - ascii_set

    total_latin_bytes = 0
    for filename, weight, style, slug in LATIN_FACES:
        src = FONT_DIR / filename
        if not src.exists():
            raise FileNotFoundError(f"Missing font file: {src}")

        for sub_name, cp_set in [("ascii", ascii_set), ("ext", latin_ext_pool)]:
            out_file = OUT_DIR / f"{slug}-{sub_name}.woff2"
            size, actual = subset_to_woff2(src, cp_set, out_file, is_latin=True)
            if not actual:
                continue
            total_latin_bytes += size
            ur = format_unicode_range(actual)
            sans_css_lines.append(
                f"@font-face{{font-family:'HarmonyOS Sans';font-style:{style};font-weight:{weight};"
                f"font-display:swap;src:url('/fonts/harmonyos/{out_file.name}') format('woff2');unicode-range:{ur};}}"
            )

    # 2. Build Simplified Chinese HarmonyOS Sans SC (frequency-sliced WOFF2)
    ref_sc = TTFont(str(FONT_DIR / SC_FACES[0][0]))
    avail_sc = set(ref_sc.getBestCmap().keys())
    sc_slices = build_sc_slices(avail_sc)

    total_sc_bytes = 0
    total_sc_glyphs = sum(len(s) for s in sc_slices)
    print(f"Building {len(sc_slices)} SC slices covering {total_sc_glyphs} Simplified Chinese + CJK punctuation codepoints...")

    for filename, weight, slug in SC_FACES:
        src = FONT_DIR / filename
        if not src.exists():
            raise FileNotFoundError(f"Missing font file: {src}")
        weight_bytes = 0
        for idx, cp_set in enumerate(sc_slices):
            out_file = OUT_DIR / f"{slug}-{idx:02d}.woff2"
            size, actual = subset_to_woff2(src, cp_set, out_file, is_latin=False)
            if not actual:
                continue
            weight_bytes += size
            total_sc_bytes += size
            ur = format_unicode_range(actual)
            sc_css_lines.append(
                f"@font-face{{font-family:'HarmonyOS Sans SC';font-style:normal;font-weight:{weight};"
                f"font-display:swap;src:url('/fonts/harmonyos/{out_file.name}') format('woff2');unicode-range:{ur};}}"
            )
        print(f"  {slug}: {len(sc_slices)} slices, {weight_bytes / 1024:.1f} KB")

    SANS_CSS_OUT.write_text("\n".join(sans_css_lines) + "\n", encoding="utf-8")
    SC_CSS_OUT.write_text("\n".join(sc_css_lines) + "\n", encoding="utf-8")

    print("\nDone!")
    print(f"  HarmonyOS Sans (English/Latin): {total_latin_bytes / 1024:.1f} KB total across {len(LATIN_FACES)} faces")
    print(f"  HarmonyOS Sans SC (Simplified Chinese): {total_sc_bytes / (1024 * 1024):.2f} MB total across {len(SC_FACES)} weights ({len(sc_slices)} slices/weight)")
    print(f"  sans.css: {SANS_CSS_OUT.stat().st_size / 1024:.1f} KB | sc.css: {SC_CSS_OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
