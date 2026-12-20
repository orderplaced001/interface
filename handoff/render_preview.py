"""Собирает статическое превью пакета передачи из Jinja-шаблонов.

Запуск из корня репозитория:
    python handoff/render_preview.py            # шаблоны + статика
    python handoff/render_preview.py --static-only  # только статика (для переноса в сервер)
"""
import json
import re
import shutil
import sys
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "preview"

KINDS = {"fixed", "model", "tariff", "own"}
DATA = {"many", "few"}


def thousands(n):
    return f"{int(round(float(n))):,}".replace(",", "\u00a0")


def rub(n):
    return thousands(n) + "\u00a0₽"


def years_text(n):
    n = int(n)
    a, b = n % 10, n % 100
    word = "год" if a == 1 and b != 11 else "года" if 2 <= a <= 4 and not 10 <= b < 20 else "лет"
    return f"{n} {word}"


def _range(raw):
    """Диапазон {value, low, high} из конечных чисел, иначе ValueError."""
    out = {}
    for key in ("value", "low", "high"):
        v = raw.get(key)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or v != v or v in (float("inf"), float("-inf")):
            raise ValueError(f"поле {key} должно быть конечным числом")
        out[key] = v
    return out


def adapt(raw):
    """Проверяет ответ расчёта и приводит его к контракту шаблонов (snake_case).

    При ошибке бросает ValueError: вызывающий код рендерит state-error.html.
    Необязательные некорректные элементы списка статей отбрасываются не здесь: все статьи обязательны.
    """
    if not isinstance(raw, dict):
        raise ValueError("ответ расчёта должен быть объектом")
    if raw.get("confidence") not in DATA:
        raise ValueError("confidence: ожидается many или few")
    lines = []
    for item in raw.get("lines") or []:
        if item.get("kind") not in KINDS:
            raise ValueError("kind статьи вне списка")
        line = {"key": str(item["key"]), "title": str(item["title"]), "kind": item["kind"],
                "memo": bool(item.get("memo", False)), "data": item.get("data"), **_range(item)}
        if line["kind"] == "model" and line["data"] not in DATA:
            raise ValueError("для оценки модели нужна метка надёжности")
        lines.append(line)
    if not lines:
        raise ValueError("нет ни одной статьи расходов")
    return {
        "model_id": str(raw["model"]), "model_name": str(raw["modelName"]),
        "km": raw["km"], "years": raw["years"], "confidence": raw["confidence"],
        "lines": lines, "total": _range(raw["total"]), "per_month": _range(raw["perMonth"]),
    }


def copy_static(out):
    css = out / "static" / "css"
    css.mkdir(parents=True, exist_ok=True)
    (out / "static" / "fonts").mkdir(parents=True, exist_ok=True)
    ds = ROOT / "design" / "practice-4"
    shutil.copy(ds / "tokens.css", css / "tokens.css")
    comp = (ds / "components.css").read_text(encoding="utf-8")
    comp = comp.replace("../../site/assets/", "../fonts/")
    (css / "components.css").write_text(comp, encoding="utf-8")
    layout = (ROOT / "site" / "styles.css").read_text(encoding="utf-8")
    layout = re.sub(r"@import[^;]+;\n?", "", layout)
    (css / "layout.css").write_text(layout, encoding="utf-8")
    for f in ("inter-regular.woff2", "inter-semibold.woff2"):
        shutil.copy(ROOT / "site" / "assets" / f, out / "static" / "fonts" / f)
    shutil.copytree(HERE / "static" / "js", out / "static" / "js", dirs_exist_ok=True)
    shutil.copytree(HERE / "static" / "icons", out / "static" / "icons", dirs_exist_ok=True)


def main():
    static_only = "--static-only" in sys.argv
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    copy_static(OUT)
    if static_only:
        print("Статика собрана:", OUT / "static")
        return

    data = json.loads((HERE / "sample_results.json").read_text(encoding="utf-8"))
    samples = [adapt(r) for r in data["samples"]]
    env = Environment(loader=FileSystemLoader(HERE / "templates"), autoescape=select_autoescape(["html"]))
    env.filters.update(rub=rub, thousands=thousands, years_text=years_text)
    common = {"static_url": "static", "upload_url": "index.html", "analyze_url": "result.html",
              "states_url": "states.html", "models": data["models"],
              "limits": {"km": [1000, 60000], "years": [1, 7]}, "samples": samples}
    pages = {"index.html": ("pages/calculator.html", {}),
             "result.html": ("pages/result.html", {"result": samples[0]}),
             "states.html": ("pages/states.html", {})}
    for name, (tpl, extra) in pages.items():
        (OUT / name).write_text(env.get_template(tpl).render(**common, **extra), encoding="utf-8")
    print("Превью собрано:", OUT)


if __name__ == "__main__":
    main()
