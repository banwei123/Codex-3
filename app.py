import base64
from io import BytesIO
from pathlib import Path
from typing import Dict, List

from flask import Flask, jsonify, render_template, request
from PIL import Image
from zipfile import ZIP_DEFLATED, ZipFile

app = Flask(__name__, static_folder="static", template_folder="templates")


def map_quality(selection: str, custom_value: int | None) -> int:
    presets: Dict[str, int] = {"high": 85, "medium": 65, "low": 45}
    if selection == "custom" and custom_value is not None:
        return max(1, min(custom_value, 100))
    return presets.get(selection, 65)


def compress_image(file_storage, quality: int) -> tuple[Dict, bytes]:
    raw = file_storage.read()
    original_size = len(raw)
    original_image = Image.open(BytesIO(raw))
    format_upper = original_image.format.upper() if original_image.format else "JPEG"

    output_buffer = BytesIO()
    save_kwargs: Dict = {"optimize": True}

    if format_upper in {"JPG", "JPEG"}:
        converted = original_image.convert("RGB")
        save_kwargs["quality"] = quality
        converted.save(output_buffer, format="JPEG", **save_kwargs)
        mime_type = "image/jpeg"
        extension = ".jpg"
    elif format_upper == "PNG":
        save_kwargs.update({"compress_level": max(0, min(9, 9 - round(quality / 11)))})
        original_image.save(output_buffer, format="PNG", **save_kwargs)
        mime_type = "image/png"
        extension = ".png"
    elif format_upper == "WEBP":
        save_kwargs.update({"quality": quality, "method": 6})
        original_image.save(output_buffer, format="WEBP", **save_kwargs)
        mime_type = "image/webp"
        extension = ".webp"
    else:
        converted = original_image.convert("RGB")
        save_kwargs["quality"] = quality
        converted.save(output_buffer, format="JPEG", **save_kwargs)
        mime_type = "image/jpeg"
        extension = ".jpg"

    compressed_bytes = output_buffer.getvalue()
    compressed_size = len(compressed_bytes)

    info = {
        "filename": Path(file_storage.filename).stem + extension,
        "originalName": file_storage.filename,
        "originalSize": original_size,
        "compressedSize": compressed_size,
        "width": original_image.width,
        "height": original_image.height,
        "mimeType": mime_type,
        "data": base64.b64encode(compressed_bytes).decode("utf-8"),
    }

    return info, compressed_bytes


@app.route("/")
def index():
    return render_template("index.html")


@app.post("/api/compress")
def compress():
    files = request.files.getlist("images")
    if not files:
        return jsonify({"error": "请选择至少一张图片"}), 400

    quality_choice = request.form.get("quality", "medium")
    custom_value = request.form.get("customQuality")
    quality_value = map_quality(quality_choice, int(custom_value) if custom_value else None)

    results: List[Dict] = []
    zip_buffer = BytesIO()

    with ZipFile(zip_buffer, "w", ZIP_DEFLATED) as zip_file:
        for file_storage in files:
            if not file_storage.filename:
                continue
            file_storage.stream.seek(0)
            info, binary = compress_image(file_storage, quality_value)
            results.append(info)
            zip_file.writestr(info["filename"], binary)

    if not results:
        return jsonify({"error": "请选择至少一张图片"}), 400

    zip_buffer.seek(0)
    zip_base64 = base64.b64encode(zip_buffer.read()).decode("utf-8")

    return jsonify({"results": results, "zip": zip_base64})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
