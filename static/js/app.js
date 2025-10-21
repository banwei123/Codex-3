const fileInput = document.getElementById('file-input');
const dropArea = document.getElementById('drop-area');
const uploadForm = document.getElementById('upload-form');
const qualitySelect = document.getElementById('quality-select');
const customQuality = document.getElementById('custom-quality');
const qualityRange = document.getElementById('quality-range');
const qualityValue = document.getElementById('quality-value');
const resultsSection = document.getElementById('results');
const resultsList = document.getElementById('results-list');
const resultTemplate = document.getElementById('result-template');
const downloadAllBtn = document.getElementById('download-all');
const compressBtn = document.getElementById('compress-btn');

let zipPayload = null;

const formatBytes = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
};

const handleFiles = (files) => {
  const dt = new DataTransfer();
  Array.from(files)
    .slice(0, 20)
    .forEach((file) => dt.items.add(file));
  fileInput.files = dt.files;
};

const toggleCustomQuality = () => {
  const show = qualitySelect.value === 'custom';
  customQuality.classList.toggle('hidden', !show);
};

toggleCustomQuality();
qualitySelect.addEventListener('change', toggleCustomQuality);

dropArea.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropArea.classList.add('dragover');
});

dropArea.addEventListener('dragleave', () => {
  dropArea.classList.remove('dragover');
});

dropArea.addEventListener('drop', (event) => {
  event.preventDefault();
  dropArea.classList.remove('dragover');
  if (event.dataTransfer?.files) {
    handleFiles(event.dataTransfer.files);
  }
});

fileInput.addEventListener('change', (event) => {
  if (event.target.files) {
    handleFiles(event.target.files);
  }
});

qualityRange.addEventListener('input', () => {
  qualityValue.textContent = `${qualityRange.value}%`;
});

const renderResult = (result, originalFile) => {
  const clone = resultTemplate.content.cloneNode(true);
  const title = clone.querySelector('.result-card__title');
  const statsList = clone.querySelector('.result-card__stats');
  const downloadBtn = clone.querySelector('.result-card__download');
  const originalImg = clone.querySelector('.preview-image--original');
  const compressedImg = clone.querySelector('.preview-image--compressed');

  title.textContent = result.originalName;

  const reduction = Math.max(0, 1 - result.compressedSize / result.originalSize);
  const ratio = (reduction * 100).toFixed(1);
  statsList.innerHTML = `
    <li><span class="badge">尺寸</span> ${result.width} × ${result.height}</li>
    <li><span class="badge">原始大小</span> ${formatBytes(result.originalSize)}</li>
    <li><span class="badge badge--success">压缩后</span> ${formatBytes(result.compressedSize)}（减少 ${ratio}%）</li>
  `;

  const originalUrl = URL.createObjectURL(originalFile);
  originalImg.src = originalUrl;
  originalImg.onload = () => URL.revokeObjectURL(originalUrl);

  const compressedBlob = base64ToBlob(result.data, result.mimeType);
  const compressedUrl = URL.createObjectURL(compressedBlob);
  compressedImg.src = compressedUrl;
  compressedImg.onload = () => URL.revokeObjectURL(compressedUrl);

  downloadBtn.addEventListener('click', () => {
    triggerDownload(compressedBlob, result.filename);
  });

  clone.firstElementChild.classList.add('fade-in');
  resultsList.appendChild(clone);
};

const base64ToBlob = (base64, mimeType) => {
  const byteCharacters = atob(base64);
  const byteArrays = [];
  const sliceSize = 1024;
  for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
    const slice = byteCharacters.slice(offset, offset + sliceSize);
    const byteNumbers = new Array(slice.length);
    for (let i = 0; i < slice.length; i += 1) {
      byteNumbers[i] = slice.charCodeAt(i);
    }
    byteArrays.push(new Uint8Array(byteNumbers));
  }
  return new Blob(byteArrays, { type: mimeType });
};

const triggerDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const resetResults = () => {
  resultsList.innerHTML = '';
  resultsSection.classList.add('hidden');
  downloadAllBtn.disabled = true;
  zipPayload = null;
};

uploadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!fileInput.files.length) {
    alert('请选择至少一张图片');
    return;
  }

  const formData = new FormData();
  Array.from(fileInput.files).forEach((file) => {
    formData.append('images', file);
  });
  formData.append('quality', qualitySelect.value);
  if (qualitySelect.value === 'custom') {
    formData.append('customQuality', qualityRange.value);
  }

  compressBtn.disabled = true;
  compressBtn.textContent = '压缩中...';
  resetResults();

  try {
    const response = await fetch('/api/compress', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || '压缩失败，请稍后重试');
    }

    const data = await response.json();
    zipPayload = data.zip;

    resultsSection.classList.remove('hidden');
    resultsList.innerHTML = '';

    data.results.forEach((result, index) => {
      renderResult(result, fileInput.files[index]);
    });

    downloadAllBtn.disabled = false;
  } catch (error) {
    alert(error.message);
  } finally {
    compressBtn.disabled = false;
    compressBtn.textContent = '开始压缩';
  }
});

downloadAllBtn.addEventListener('click', () => {
  if (!zipPayload) return;
  const zipBlob = base64ToBlob(zipPayload, 'application/zip');
  triggerDownload(zipBlob, 'compressed-images.zip');
});
