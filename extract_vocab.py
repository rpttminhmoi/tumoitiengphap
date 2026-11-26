import os
import zipfile
import re
import json
import xml.etree.ElementTree as ET

def extract_vocabulary(docx_path="tumoi.docx"):
    if not os.path.exists(docx_path):
        parent_path = os.path.join("..", docx_path)
        if os.path.exists(parent_path):
            docx_path = parent_path
    with zipfile.ZipFile(docx_path) as z:
        tree = ET.fromstring(z.read("word/document.xml"))
        paragraphs = [
            "".join([t.text for t in p.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t") if t.text]).strip()
            for p in tree.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p")
        ]

    subheaders = {
        'Tính từ tính cách:': 'Tính từ tính cách',
        'Màu sắc (Couleurs):': 'Màu sắc (Couleurs)',
        'Phương tiện di chuyển:': 'Phương tiện di chuyển',
        'Đơn vị & Đo lường:': 'Đơn vị & Đo lường',
        'Thứ trong tuần:': 'Thứ trong tuần',
        '12 Tháng trong năm (1 à 12):': '12 Tháng trong năm',
        'Mùa:': 'Mùa trong năm',
        'Phương hướng & Vị trí:': 'Phương hướng & Vị trí',
        'Phong tục Tết & Lễ hội:': 'Phong tục Tết & Lễ hội',
        'Động từ Nhóm 1 (-er):': 'Động từ Nhóm 1 (-er)',
        'Động từ Nhóm 2 (-ir):': 'Động từ Nhóm 2 (-ir)',
        'Động từ Phản thân (Verbes pronominaux):': 'Động từ Phản thân',
        'Động từ Nhóm 3 (Bất quy tắc) & Vô nhân xưng:': 'Động từ Nhóm 3 & Vô nhân xưng',
        'Giới từ:': 'Giới từ',
        'Liên từ & Phó từ nối:': 'Liên từ & Phó từ nối'
    }

    cur_cat_num = 1
    cur_cat_name = ""
    cur_subcat = ""
    categories_dict = {}
    vocab_items = []
    item_id = 1

    for p in paragraphs:
        if not p or p.startswith("---"):
            continue

        # Match Category Header: e.g. "1. Chào hỏi, Giao tiếp cơ bản & Xã giao"
        m_cat = re.match(r"^(\d+)\.\s+(.*)$", p)
        if m_cat:
            cur_cat_num = int(m_cat.group(1))
            cur_cat_name = p.strip()
            cur_subcat = ""
            if cur_cat_num not in categories_dict:
                categories_dict[cur_cat_num] = {
                    "id": cur_cat_num,
                    "name": cur_cat_name,
                    "title": m_cat.group(2).strip(),
                    "count": 0
                }
            continue

        clean_p = p.strip().lstrip("* ").rstrip("* ").strip()

        # Check if subheader
        is_sub = False
        for sh, sh_title in subheaders.items():
            if clean_p == sh or clean_p == sh.rstrip(":"):
                cur_subcat = sh_title
                is_sub = True
                break
        if is_sub:
            continue

        # Special lists handling: Days of the week
        if "lundi, mardi" in clean_p:
            days = [
                ("lundi", "thứ Hai (thứ 2)"),
                ("mardi", "thứ Ba (thứ 3)"),
                ("mercredi", "thứ Tư (thứ 4)"),
                ("jeudi", "thứ Năm (thứ 5)"),
                ("vendredi", "thứ Sáu (thứ 6)"),
                ("samedi", "thứ Bảy (thứ 7)"),
                ("dimanche", "Chủ nhật")
            ]
            for fr, vi in days:
                vocab_items.append(create_vocab_item(item_id, cur_cat_num, cur_cat_name, cur_subcat or "Thứ trong tuần", fr, vi))
                item_id += 1
            continue

        # Special lists handling: Months
        if "janvier, février" in clean_p:
            months = [
                ("janvier", "tháng 1"),
                ("février", "tháng 2"),
                ("mars", "tháng 3"),
                ("avril", "tháng 4"),
                ("mai", "tháng 5"),
                ("juin", "tháng 6"),
                ("juillet", "tháng 7"),
                ("août", "tháng 8"),
                ("septembre", "tháng 9"),
                ("octobre", "tháng 10"),
                ("novembre", "tháng 11"),
                ("décembre", "tháng 12")
            ]
            for fr, vi in months:
                vocab_items.append(create_vocab_item(item_id, cur_cat_num, cur_cat_name, cur_subcat or "12 Tháng trong năm", fr, vi))
                item_id += 1
            continue

        if clean_p.startswith("Đại từ chủ ngữ:"):
            vocab_items.append(create_vocab_item(
                item_id, cur_cat_num, cur_cat_name, "Đại từ",
                "je, tu, il, elle, on, nous, vous, ils, elles",
                "Đại từ chủ ngữ (tôi, bạn, anh ấy, cô ấy, chúng ta, các bạn, họ)"
            ))
            item_id += 1
            continue

        if clean_p.startswith("Đại từ nhấn mạnh"):
            vocab_items.append(create_vocab_item(
                item_id, cur_cat_num, cur_cat_name, "Đại từ",
                "moi, toi, lui, elle, nous, vous, eux, elles, soi",
                "Đại từ nhấn mạnh (Pronoms toniques)"
            ))
            item_id += 1
            continue

        if clean_p.startswith("Phó từ đại từ thay thế nơi chốn:"):
            vocab_items.append(create_vocab_item(
                item_id, cur_cat_num, cur_cat_name, "Đại từ",
                "y",
                "Phó từ đại từ thay thế nơi chốn (ở đó, tại đó)"
            ))
            item_id += 1
            continue

        if clean_p.startswith("les accents:"):
            vocab_items.append(create_vocab_item(
                item_id, cur_cat_num, cur_cat_name, "Ngữ âm & Dấu",
                "accent aigu (é), accent grave (è), accent circonflexe (î), tréma (ï), cédille (ç)",
                "Các loại dấu trong tiếng Pháp"
            ))
            item_id += 1
            continue

        # Standard entry "fr : vi"
        if ":" in clean_p:
            parts = clean_p.split(":", 1)
            fr = parts[0].strip().rstrip("*").strip()
            vi = parts[1].strip().rstrip("*").strip()
            vocab_items.append(create_vocab_item(item_id, cur_cat_num, cur_cat_name, cur_subcat, fr, vi))
            item_id += 1

    # Update categories count
    for item in vocab_items:
        categories_dict[item["category_id"]]["count"] += 1

    categories_list = [categories_dict[k] for k in sorted(categories_dict.keys())]

    return {
        "categories": categories_list,
        "vocabulary": vocab_items
    }

def create_vocab_item(item_id, cat_id, cat_name, subcat, fr, vi):
    # Detect part of speech / gender
    pos = "general"
    pos_label = ""
    hint = ""

    # Check for hint in vietnamese or french (like participe passé or forms)
    m_hint = re.search(r"\((participe passé:.*?)\)", vi)
    if not m_hint:
        m_hint = re.search(r"\((participe passé:.*?)\)", fr)
    if m_hint:
        hint = m_hint.group(1).strip()

    fr_lower = fr.lower()
    if cat_id == 11 or "động từ" in (subcat or "").lower() or "verbe" in (subcat or "").lower():
        pos = "verb"
        pos_label = "Verbe (Động từ)"
    elif fr_lower.startswith("un ") or "(m.)" in fr_lower or " (m)" in fr_lower:
        pos = "noun_m"
        pos_label = "Nom masc. (Giống đực)"
    elif fr_lower.startswith("une ") or "(f.)" in fr_lower or " (f)" in fr_lower:
        pos = "noun_f"
        pos_label = "Nom fém. (Giống cái)"
    elif fr_lower.startswith("un(e)") or fr_lower.startswith("un / une") or "un / une" in fr_lower:
        pos = "noun_mf"
        pos_label = "Nom (Đực / Cái)"
    elif fr_lower.startswith("des ") or "(pl.)" in fr_lower or "pluriel" in fr_lower or "(m. pl.)" in fr_lower or "(f. pl.)" in fr_lower:
        pos = "noun_pl"
        pos_label = "Nom pluriel (Số nhiều)"
    elif "tính từ" in (subcat or "").lower() or cat_id == 4 and "couleur" in (subcat or "").lower():
        pos = "adj"
        pos_label = "Adjectif (Tính từ)"
    elif "giới từ" in (subcat or "").lower() or cat_id == 12:
        pos = "grammar"
        pos_label = "Ngữ pháp / Liên từ"
    elif cat_id == 1:
        pos = "expression"
        pos_label = "Giao tiếp & Xã giao"
    elif cat_id == 13:
        pos = "instruction"
        pos_label = "Chỉ dẫn / Ngữ pháp"
    else:
        pos = "vocab"
        pos_label = "Từ vựng"

    # Clean text for speech synthesis
    clean_speech = re.sub(r"\(.*?\)", "", fr).strip()
    if "/" in clean_speech:
        clean_speech = clean_speech.split("/")[0].strip()
    clean_speech = re.sub(r"[^a-zA-ZàâäéèêëîïôöùûüçœæÀÂÄÉÈÊËÎÏÔÖÙÛÜÇŒÆ\s\'-]", "", clean_speech).strip()
    if not clean_speech:
        clean_speech = fr.split()[0] if fr.split() else fr

    return {
        "id": f"v_{item_id:03d}",
        "num": item_id,
        "category_id": cat_id,
        "category_name": cat_name,
        "subcategory": subcat or "Chung",
        "french": fr,
        "vietnamese": vi,
        "speech_text": clean_speech,
        "pos": pos,
        "pos_label": pos_label,
        "hint": hint
    }

if __name__ == "__main__":
    data = extract_vocabulary("tumoi.docx")
    
    # Save as JSON
    with open("vocab_data.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    # Save as JS so index.html can load it offline/locally without fetch/CORS problems
    js_content = "/* Auto-generated vocabulary data from tumoi.docx */\n"
    js_content += f"window.VOCAB_DATA = {json.dumps(data, ensure_ascii=False, indent=2)};\n"
    with open("vocab_data.js", "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"Extraction successful!")
    print(f"Total categories: {len(data['categories'])}")
    print(f"Total words: {len(data['vocabulary'])}")
