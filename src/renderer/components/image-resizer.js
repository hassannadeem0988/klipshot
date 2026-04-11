const ImageResizer = {
  state: {
    originalImage: null,
    originalFile: null,
    processedBlob: null,
    aspectRatio: 1,
    isProcessing: false,
    previewObjectUrl: null,
    batchFiles: [],
    batchResults: [],
    rotation: 0,
    flipH: false,
    flipV: false,
    avifSupported: true
  },

  elements: {},

  FORMAT_CONFIG: {
    'image/jpeg': { name: 'JPG', minQuality: 0.02, maxQuality: 0.98, supportsQuality: true },
    'image/png': { name: 'PNG', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'image/webp': { name: 'WEBP', minQuality: 0.01, maxQuality: 0.98, supportsQuality: true },
    'image/avif': { name: 'AVIF', minQuality: 0.01, maxQuality: 0.98, supportsQuality: true },
    'image/gif': { name: 'GIF', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'image/tiff': { name: 'TIFF', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'image/bmp': { name: 'BMP', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'image/heic': { name: 'HEIC', minQuality: 0.5, maxQuality: 0.98, supportsQuality: true },
    'image/heif': { name: 'HEIF', minQuality: 0.5, maxQuality: 0.98, supportsQuality: true },
    'image/svg+xml': { name: 'SVG', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'image/x-icon': { name: 'ICO', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'application/pdf': { name: 'PDF', minQuality: 0.92, maxQuality: 0.98, supportsQuality: true },
    'application/postscript': { name: 'EPS', minQuality: 1, maxQuality: 1, supportsQuality: false },
    'application/illustrator': { name: 'AI', minQuality: 1, maxQuality: 1, supportsQuality: false }
  },

  init(container) {
    this.container = container;
    this.render();
    this.cacheElements();
    this.bindEvents();
    this.checkAvifSupport();
    this.elements.btnConvert.disabled = true;
    this.elements.btnDownload.disabled = true;
  },

  render() {
    this.container.innerHTML = `
      <div class="resizer-container">
        <div class="resizer-header">
          <h2>Image Resizer</h2>
          <button class="btn-back" id="btnBack">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            Back
          </button>
        </div>

        <div class="upload-area" id="uploadArea">
          <div class="upload-content" id="uploadContent">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <p>Drag & drop images here</p>
            <p class="upload-subtext">or</p>
            <button class="btn-select" id="btnSelectFile">Select Image</button>
            <p class="upload-formats">PNG, JPG, WEBP, AVIF, BMP</p>
          </div>
          <div class="preview-container" id="previewContainer">
            <img id="previewImage" class="preview-img" alt="Preview">
            <button class="btn-remove" id="btnRemove">&times;</button>
          </div>
          <input type="file" id="fileInput" accept="image/*" multiple style="display: none;">
        </div>

        <div class="file-info" id="fileInfo"></div>

        <div class="batch-section" id="batchSection" style="display: none;">
          <div class="batch-header">
            <span>Batch: <span id="batchCount">0</span> files</span>
            <div class="batch-actions">
              <button class="btn-small" id="btnClearBatch">Clear</button>
              <button class="btn-small btn-primary" id="btnProcessBatch">Convert All</button>
            </div>
          </div>
          <div class="batch-list" id="batchList"></div>
          <div class="batch-progress" id="batchProgressWrap" style="display: none;">
            <div class="progress-bar">
              <div class="progress-fill" id="batchProgressFill"></div>
            </div>
            <span class="progress-label" id="batchProgressLabel">Processing...</span>
          </div>
        </div>

        <div class="resizer-controls" id="resizerControls">
          <div class="control-group">
            <label class="control-label">Target Size</label>
            <div class="size-input-row">
              <input type="number" class="size-input" id="targetSize" placeholder="Size" min="0" step="0.1">
              <select class="size-unit" id="sizeUnit">
                <option value="KB">KB</option>
                <option value="MB">MB</option>
              </select>
            </div>
            <div class="size-helper" id="sizeHelper">Enter target size or leave empty for original</div>
          </div>

          <div class="control-group">
            <label class="control-label">Dimensions</label>
            <div class="dimensions-row">
              <input type="number" class="dim-input" id="widthInput" placeholder="Width" min="1">
              <button class="aspect-toggle" id="aspectToggle" title="Lock Aspect Ratio">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
              </button>
              <input type="number" class="dim-input" id="heightInput" placeholder="Height" min="1">
            </div>
          </div>

          <div class="control-group">
            <label class="control-label">Quick Scale</label>
            <div class="scale-presets">
              <button class="preset-btn" data-scale="0.25">25%</button>
              <button class="preset-btn" data-scale="0.5">50%</button>
              <button class="preset-btn" data-scale="0.75">75%</button>
              <button class="preset-btn" data-scale="1">100%</button>
              <button class="preset-btn" data-scale="1.5">150%</button>
              <button class="preset-btn" data-scale="2">200%</button>
            </div>
          </div>

          <div class="control-group">
            <label class="control-label">DPI</label>
            <select class="option-select" id="dpiSelect">
              <option value="72">72 DPI (Web)</option>
              <option value="96" selected>96 DPI (Screen)</option>
              <option value="150">150 DPI (Print)</option>
              <option value="300">300 DPI (High-Res)</option>
            </select>
          </div>

          <div class="control-group">
            <label class="control-label">Output Format</label>
            <input type="text" class="format-search" id="formatSearch" placeholder="Search formats...">
            <select class="option-select" id="outputFormat" size="8">
              <optgroup label="Popular Formats">
                <option value="image/png">PNG - Lossless, transparent backgrounds</option>
                <option value="image/jpeg">JPEG/JPG - Best for photos, smallest size</option>
                <option value="image/webp">WebP - Modern, 25-30% smaller than JPEG</option>
                <option value="image/avif">AVIF - Next-gen, better than WebP</option>
              </optgroup>
              <optgroup label="Web & Animation">
                <option value="image/gif">GIF - Simple animations, 256 colors</option>
                <option value="image/svg+xml">SVG - Scalable vector graphics</option>
              </optgroup>
              <optgroup label="Professional">
                <option value="image/tiff">TIFF - High-res printing, lossless</option>
                <option value="image/bmp">BMP - Windows bitmap, uncompressed</option>
                <option value="image/x-icon">ICO - Windows icons</option>
              </optgroup>
              <optgroup label="Mobile & Apple">
                <option value="image/heic">HEIC - Apple high-efficiency format</option>
                <option value="image/heif">HEIF - High efficiency image format</option>
              </optgroup>
              <optgroup label="Document & Vector">
                <option value="application/pdf">PDF - Portable document format</option>
                <option value="application/postscript">EPS - Encapsulated PostScript</option>
                <option value="application/illustrator">AI - Adobe Illustrator</option>
              </optgroup>
            </select>
            <div class="avif-warning" id="avifWarning" style="display: none;">
              Format not supported in this browser. Try PNG or WEBP instead.
            </div>
          </div>

          <div class="control-group">
            <label class="control-label">Quality</label>
            <input type="range" class="quality-slider" id="qualitySlider" min="1" max="100" value="92">
            <div class="quality-presets">
              <button class="preset-btn quality-preset" data-quality="50">Low</button>
              <button class="preset-btn quality-preset" data-quality="75">Medium</button>
              <button class="preset-btn quality-preset active" data-quality="92">High</button>
              <button class="preset-btn quality-preset" data-quality="100">Lossless</button>
            </div>
          </div>

          <div class="control-group">
            <label class="control-label">
              <input type="checkbox" id="stripExif">
              Strip EXIF Data
            </label>
          </div>

          <div class="transform-actions">
            <button class="btn-transform" id="btnRotateLeft" title="Rotate Left">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="1 4 1 10 7 10"/>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
              </svg>
            </button>
            <button class="btn-transform" id="btnRotateRight" title="Rotate Right">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="23 4 23 10 17 10"/>
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
              </svg>
            </button>
            <button class="btn-transform" id="btnFlipH" title="Flip Horizontal">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3"/>
                <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3"/>
                <line x1="12" y1="2" x2="12" y2="22" stroke-dasharray="2 2"/>
              </svg>
            </button>
            <button class="btn-transform" id="btnFlipV" title="Flip Vertical">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 8V5a2 2 0 0 1 2-2h14c1.1 0 2 .9 2 2v3"/>
                <path d="M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>
                <line x1="2" y1="12" x2="22" y2="12" stroke-dasharray="2 2"/>
              </svg>
            </button>
            <button class="btn-transform" id="btnCrop" title="Crop">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6.13 1L6 16a2 2 0 0 0 2 2h15"/>
                <path d="M1 6.13L16 6a2 2 0 0 1 2 2v15"/>
              </svg>
            </button>
          </div>

          <div class="status-message" id="statusMessage"></div>

          <div class="action-buttons">
            <button class="btn-convert" id="btnConvert">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="16 16 12 12 8 16"/>
                <line x1="12" y1="12" x2="12" y2="21"/>
                <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
              </svg>
              Convert
            </button>
            <button class="btn-download" id="btnDownload">Download</button>
            <button class="btn-copy" id="btnCopyClipboard">Copy to Clipboard</button>
            <button class="btn-reset" id="btnReset">Reset All</button>
          </div>
        </div>

        <div class="crop-modal" id="cropModal" style="display: none;">
          <div class="crop-content">
            <div class="crop-header">
              <h3>Crop Image</h3>
              <button class="crop-close" id="btnCropClose">&times;</button>
            </div>
            <div class="crop-canvas-wrap">
              <canvas id="cropCanvas"></canvas>
              <div class="crop-overlay" id="cropOverlay">
                <div class="crop-selection" id="cropSelection">
                  <div class="crop-handle" data-handle="nw"></div>
                  <div class="crop-handle" data-handle="ne"></div>
                  <div class="crop-handle" data-handle="sw"></div>
                  <div class="crop-handle" data-handle="se"></div>
                  <div class="crop-handle" data-handle="n"></div>
                  <div class="crop-handle" data-handle="s"></div>
                  <div class="crop-handle" data-handle="e"></div>
                  <div class="crop-handle" data-handle="w"></div>
                </div>
              </div>
            </div>
            <div class="crop-footer">
              <span class="crop-dimensions" id="cropDimensions">0 × 0</span>
              <div class="crop-actions">
                <button class="btn-small" id="btnCropReset">Reset</button>
                <button class="btn-small btn-primary" id="btnCropApply">Apply Crop</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  cacheElements() {
    this.elements = {
      uploadArea: this.container.querySelector('#uploadArea'),
      uploadContent: this.container.querySelector('#uploadContent'),
      previewContainer: this.container.querySelector('#previewContainer'),
      previewImage: this.container.querySelector('#previewImage'),
      fileInput: this.container.querySelector('#fileInput'),
      btnSelectFile: this.container.querySelector('#btnSelectFile'),
      btnRemove: this.container.querySelector('#btnRemove'),
      btnBack: this.container.querySelector('#btnBack'),
      fileInfo: this.container.querySelector('#fileInfo'),
      batchSection: this.container.querySelector('#batchSection'),
      batchList: this.container.querySelector('#batchList'),
      batchCount: this.container.querySelector('#batchCount'),
      btnClearBatch: this.container.querySelector('#btnClearBatch'),
      btnProcessBatch: this.container.querySelector('#btnProcessBatch'),
      batchProgressWrap: this.container.querySelector('#batchProgressWrap'),
      batchProgressFill: this.container.querySelector('#batchProgressFill'),
      batchProgressLabel: this.container.querySelector('#batchProgressLabel'),
      targetSize: this.container.querySelector('#targetSize'),
      sizeUnit: this.container.querySelector('#sizeUnit'),
      sizeHelper: this.container.querySelector('#sizeHelper'),
      widthInput: this.container.querySelector('#widthInput'),
      heightInput: this.container.querySelector('#heightInput'),
      aspectToggle: this.container.querySelector('#aspectToggle'),
      outputFormat: this.container.querySelector('#outputFormat'),
      formatSearch: this.container.querySelector('#formatSearch'),
      avifWarning: this.container.querySelector('#avifWarning'),
      qualitySlider: this.container.querySelector('#qualitySlider'),
      stripExif: this.container.querySelector('#stripExif'),
      btnConvert: this.container.querySelector('#btnConvert'),
      btnDownload: this.container.querySelector('#btnDownload'),
      btnCopyClipboard: this.container.querySelector('#btnCopyClipboard'),
      btnReset: this.container.querySelector('#btnReset'),
      statusMessage: this.container.querySelector('#statusMessage'),
      btnRotateLeft: this.container.querySelector('#btnRotateLeft'),
      btnRotateRight: this.container.querySelector('#btnRotateRight'),
      btnFlipH: this.container.querySelector('#btnFlipH'),
      btnFlipV: this.container.querySelector('#btnFlipV'),
      btnCrop: this.container.querySelector('#btnCrop'),
      cropModal: this.container.querySelector('#cropModal'),
      cropCanvas: this.container.querySelector('#cropCanvas'),
      cropOverlay: this.container.querySelector('#cropOverlay'),
      cropSelection: this.container.querySelector('#cropSelection'),
      cropDimensions: this.container.querySelector('#cropDimensions'),
      btnCropClose: this.container.querySelector('#btnCropClose'),
      btnCropApply: this.container.querySelector('#btnCropApply'),
      btnCropReset: this.container.querySelector('#btnCropReset'),
      dpiSelect: this.container.querySelector('#dpiSelect')
    };
  },

  bindEvents() {
    this.elements.fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) this.handleFileSelect(e.target.files);
    });

    this.elements.btnSelectFile.addEventListener('click', (e) => {
      e.stopPropagation();
      this.elements.fileInput.click();
    });

    this.elements.uploadArea.addEventListener('click', () => {
      if (!this.state.originalImage) this.elements.fileInput.click();
    });

    this.elements.btnRemove.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handleRemoveImage();
    });

    this.elements.btnBack.addEventListener('click', () => {
      window.navigateToMain();
    });

    this.elements.uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.elements.uploadArea.classList.add('drag-over');
    });

    this.elements.uploadArea.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.elements.uploadArea.classList.remove('drag-over');
    });

    this.elements.uploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.elements.uploadArea.classList.remove('drag-over');
      const files = e.dataTransfer.files;
      if (files.length > 0) this.handleFileSelect(files);
    });

    this.elements.widthInput.addEventListener('input', () => this.handleDimensionChange('width'));
    this.elements.heightInput.addEventListener('input', () => this.handleDimensionChange('height'));

    this.elements.btnConvert.addEventListener('click', () => this.handleConvert());
    this.elements.btnDownload.addEventListener('click', () => this.handleDownload());
    this.elements.btnCopyClipboard.addEventListener('click', () => this.handleCopyClipboard());
    this.elements.btnReset.addEventListener('click', () => this.handleReset());

    this.elements.targetSize.addEventListener('input', () => {
      const v = parseFloat(this.elements.targetSize.value);
      if (v && v > 0) this.hideStatus();
    });

    this.elements.sizeUnit.addEventListener('change', () => {
      this.elements.sizeHelper.textContent = this.elements.sizeUnit.value === 'MB'
        ? 'Minimum: 0.001 MB'
        : 'Minimum: 1 KB';
    });

    this.container.querySelectorAll('.scale-preset .preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.state.originalImage) return;
        const scale = parseFloat(btn.dataset.scale);
        this.elements.widthInput.value = Math.round(this.state.originalImage.naturalWidth * scale);
        this.elements.heightInput.value = Math.round(this.state.originalImage.naturalHeight * scale);
        this.hideStatus();
      });
    });

    this.container.querySelectorAll('.quality-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        this.container.querySelectorAll('.quality-preset').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.elements.qualitySlider.value = parseInt(btn.dataset.quality);
      });
    });

    this.elements.btnRotateLeft.addEventListener('click', () => {
      if (!this.state.originalImage) return;
      this.state.rotation = (this.state.rotation - 90 + 360) % 360;
      if (this.state.rotation % 180 !== 0) {
        const tmp = this.elements.widthInput.value;
        this.elements.widthInput.value = this.elements.heightInput.value;
        this.elements.heightInput.value = tmp;
        this.state.aspectRatio = 1 / this.state.aspectRatio;
      }
      this.showStatus(`Rotated ${this.state.rotation}°`, 'success');
    });

    this.elements.btnRotateRight.addEventListener('click', () => {
      if (!this.state.originalImage) return;
      this.state.rotation = (this.state.rotation + 90) % 360;
      if (this.state.rotation % 180 !== 0) {
        const tmp = this.elements.widthInput.value;
        this.elements.widthInput.value = this.elements.heightInput.value;
        this.elements.heightInput.value = tmp;
        this.state.aspectRatio = 1 / this.state.aspectRatio;
      }
      this.showStatus(`Rotated ${this.state.rotation}°`, 'success');
    });

    this.elements.btnFlipH.addEventListener('click', () => {
      if (!this.state.originalImage) return;
      this.state.flipH = !this.state.flipH;
      this.showStatus(this.state.flipH ? 'Flipped horizontal' : 'Flip horizontal undone', 'success');
    });

    this.elements.btnFlipV.addEventListener('click', () => {
      if (!this.state.originalImage) return;
      this.state.flipV = !this.state.flipV;
      this.showStatus(this.state.flipV ? 'Flipped vertical' : 'Flip vertical undone', 'success');
    });

    this.elements.btnCrop.addEventListener('click', () => this.initCropModal());
    this.elements.btnCropClose.addEventListener('click', () => {
      this.elements.cropModal.style.display = 'none';
    });
    this.elements.btnCropApply.addEventListener('click', () => this.applyCrop());
    this.elements.btnCropReset.addEventListener('click', () => this.resetCropSelection());

    this.elements.btnClearBatch.addEventListener('click', () => {
      this.state.batchFiles = [];
      this.state.batchResults = [];
      this.elements.batchSection.style.display = 'none';
      this.handleRemoveImage();
    });

    this.elements.btnProcessBatch.addEventListener('click', () => this.handleProcessBatch());

    // Format search functionality
    this.elements.formatSearch.addEventListener('input', (e) => {
      const searchTerm = e.target.value.toLowerCase();
      const options = this.elements.outputFormat.querySelectorAll('option');
      const optgroups = this.elements.outputFormat.querySelectorAll('optgroup');
      
      // Show/hide options based on search
      options.forEach(option => {
        const text = option.textContent.toLowerCase();
        const matches = text.includes(searchTerm);
        option.style.display = matches ? '' : 'none';
      });
      
      // Show/hide optgroups if all children are hidden
      optgroups.forEach(group => {
        const visibleOptions = Array.from(group.querySelectorAll('option')).filter(opt => opt.style.display !== 'none');
        group.style.display = visibleOptions.length > 0 ? '' : 'none';
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'Enter' && !this.elements.btnConvert.disabled) {
          e.preventDefault();
          this.handleConvert();
        } else if (e.key === 's' && !this.elements.btnDownload.disabled) {
          e.preventDefault();
          this.handleDownload();
        } else if (e.key === 'c' && !this.elements.btnDownload.disabled && document.activeElement.tagName !== 'INPUT') {
          e.preventDefault();
          this.handleCopyClipboard();
        }
      }
      if (e.key === 'r' && !e.ctrlKey && !e.metaKey && document.activeElement.tagName !== 'INPUT') {
        this.resetTransforms();
      }
    });
  },

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  getTargetSizeInBytes() {
    const value = parseFloat(this.elements.targetSize.value);
    const unit = this.elements.sizeUnit.value;
    if (!value || value <= 0) return this.state.originalFile ? this.state.originalFile.size : 1024 * 1024;
    return unit === 'MB' ? value * 1024 * 1024 : value * 1024;
  },

  getFormatExtension(mimeType) {
    const extensions = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/avif': 'avif',
      'image/gif': 'gif',
      'image/tiff': 'tiff',
      'image/bmp': 'bmp',
      'image/heic': 'heic',
      'image/heif': 'heif',
      'image/svg+xml': 'svg',
      'image/x-icon': 'ico',
      'application/pdf': 'pdf',
      'application/postscript': 'eps',
      'application/illustrator': 'ai'
    };
    return extensions[mimeType] || 'jpg';
  },

  showStatus(message, type = 'success') {
    this.elements.statusMessage.textContent = message;
    this.elements.statusMessage.className = `status-message show ${type}`;
  },

  hideStatus() {
    this.elements.statusMessage.className = 'status-message';
  },

  setLoading(loading) {
    this.state.isProcessing = loading;
    this.elements.btnConvert.classList.toggle('loading', loading);
    this.elements.btnConvert.disabled = loading || !this.state.originalImage;
  },

  validateInputs() {
    const targetSize = parseFloat(this.elements.targetSize.value);
    const unit = this.elements.sizeUnit.value;
    if (!targetSize || isNaN(targetSize)) return true;
    if (targetSize <= 0) {
      this.showStatus('Target size must be positive', 'error');
      return false;
    }
    const targetBytes = unit === 'MB' ? targetSize * 1024 * 1024 : targetSize * 1024;
    if (targetBytes < 1024) {
      this.showStatus('Minimum target: 1 KB', 'error');
      return false;
    }
    return true;
  },

  loadImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  applyTransforms(img) {
    const isRotated = this.state.rotation % 180 !== 0;
    const w = isRotated ? img.naturalHeight : img.naturalWidth;
    const h = isRotated ? img.naturalWidth : img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.translate(w / 2, h / 2);
    ctx.rotate(this.state.rotation * Math.PI / 180);
    ctx.scale(this.state.flipH ? -1 : 1, this.state.flipV ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    return canvas;
  },

  resizeImage(img, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  },

  canvasToBlob(canvas, format, quality) {
    return new Promise((resolve) => {
      if (format === 'application/pdf') {
        this.canvasToPDF(canvas, quality).then(blob => resolve(blob));
      } else {
        canvas.toBlob((blob) => resolve(blob), format, quality);
      }
    });
  },

  canvasToPDF(canvas, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((jpegBlob) => {
        if (!jpegBlob) { resolve(null); return; }
        const reader = new FileReader();
        reader.onload = () => {
          const jpegData = new Uint8Array(reader.result);
          const pdf = this.buildMinimalPDF(jpegData, canvas.width, canvas.height);
          resolve(new Blob([pdf], { type: 'application/pdf' }));
        };
        reader.onerror = () => resolve(null);
        reader.readAsArrayBuffer(jpegBlob);
      }, 'image/jpeg', quality);
    });
  },

  buildMinimalPDF(jpegData, imgWidth, imgHeight) {
    const ptWidth = (imgWidth * 72) / 96;
    const ptHeight = (imgHeight * 72) / 96;
    const streamContent = `q ${ptWidth.toFixed(2)} 0 0 ${ptHeight.toFixed(2)} 0 0 cm /Im0 Do Q`;

    const header = '%PDF-1.4\n';
    const catalog = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
    const pages = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
    const page = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptWidth.toFixed(2)} ${ptHeight.toFixed(2)}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>\nendobj\n`;
    const contentStream = `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
    const imageHeader = `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegData.length} >>\nstream\n`;
    const imageFooter = '\nendstream\nendobj\n';

    const offsets = [];
    offsets.push(header.length);
    offsets.push(offsets[0] + catalog.length);
    offsets.push(offsets[1] + pages.length);
    offsets.push(offsets[2] + page.length);
    offsets.push(offsets[3] + contentStream.length);
    offsets.push(offsets[4] + imageHeader.length);

    const xrefOffset = offsets[5] + jpegData.length + imageFooter.length;
    const xref = `xref\n0 6\n0000000000 65535 f \n${String(offsets[0]).padStart(10, '0')} 00000 n \n${String(offsets[1]).padStart(10, '0')} 00000 n \n${String(offsets[2]).padStart(10, '0')} 00000 n \n${String(offsets[3]).padStart(10, '0')} 00000 n \n${String(offsets[4]).padStart(10, '0')} 00000 n \n`;
    const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    const result = new Uint8Array(xrefOffset + xref.length + trailer.length);
    let pos = 0;

    function write(str) {
      for (let i = 0; i < str.length; i++) result[pos++] = str.charCodeAt(i);
    }

    write(header);
    write(catalog);
    write(pages);
    write(page);
    write(contentStream);
    write(imageHeader);

    for (let i = 0; i < jpegData.length; i++) {
      result[pos++] = jpegData[i];
    }

    write(imageFooter);
    write(xref);
    write(trailer);

    return result;
  },

  async smartCompress(img, targetBytes, format, userWidth, userHeight) {
    const config = this.FORMAT_CONFIG[format];
    const originalWidth = img.naturalWidth;
    const originalHeight = img.naturalHeight;
    const aspectRatio = originalWidth / originalHeight;

    let width = userWidth || originalWidth;
    let height = userHeight || originalHeight;

    if (userWidth && !userHeight) {
      height = Math.round(userWidth / aspectRatio);
    } else if (userHeight && !userWidth) {
      width = Math.round(userHeight * aspectRatio);
    }

    width = Math.max(1, Math.round(width));
    height = Math.max(1, Math.round(height));

    let sourceCanvas;
    if (this.state.rotation !== 0 || this.state.flipH || this.state.flipV) {
      sourceCanvas = this.applyTransforms(img);
    } else {
      sourceCanvas = img;
    }

    let canvas = this.resizeImage(sourceCanvas, width, height);
    let quality = config.maxQuality;
    let blob = await this.canvasToBlob(canvas, format, quality);

    if (blob.size > targetBytes && config.supportsQuality) {
      let minQ = config.minQuality;
      let maxQ = config.maxQuality;
      for (let i = 0; i < 15; i++) {
        quality = (minQ + maxQ) / 2;
        const testBlob = await this.canvasToBlob(canvas, format, quality);
        if (testBlob.size > targetBytes) {
          maxQ = quality;
        } else {
          minQ = quality;
          blob = testBlob;
          if (testBlob.size <= targetBytes * 1.05) break;
        }
      }
    }

    return this.createResult(blob, width, height, true, quality, config.name);
  },

  createResult(blob, width, height, achieved, quality, formatName) {
    const qualityPercent = Math.round(quality * 100);
    const sizeStr = this.formatFileSize(blob.size);
    const dimStr = `${width} x ${height}`;
    const targetBytes = this.getTargetSizeInBytes();
    let message;

    if (achieved && blob.size < targetBytes * 0.9 && qualityPercent >= 95) {
      message = `Max Quality | ${sizeStr} | ${dimStr} | ${formatName}`;
      if (formatName !== 'PNG') message += ` | Q:${qualityPercent}%`;
    } else if (achieved) {
      message = `Success! | ${sizeStr} | ${dimStr} | ${formatName}`;
      if (formatName !== 'PNG') message += ` | Q:${qualityPercent}%`;
    } else {
      message = `Closest: ${sizeStr} | ${dimStr} | ${formatName}`;
      if (formatName === 'PNG') message += ' | Try JPG!';
      else message += ` | Q:${qualityPercent}%`;
    }

    return { blob, width, height, achieved, quality: qualityPercent, message };
  },

  async processSingleImage(file, format, targetBytes, userWidth, userHeight) {
    const img = await this.loadImage(file);
    return await this.smartCompress(img, targetBytes, format, userWidth, userHeight);
  },

  async handleFileSelect(files) {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      this.showStatus('Please select valid image files', 'error');
      return;
    }

    if (imageFiles.length === 1) {
      const file = imageFiles[0];
      try {
        this.state.originalFile = file;
        this.state.originalImage = await this.loadImage(file);
        this.state.aspectRatio = this.state.originalImage.naturalWidth / this.state.originalImage.naturalHeight;
        this.state.processedBlob = null;
        this.state.rotation = 0;
        this.state.flipH = false;
        this.state.flipV = false;

        if (this.state.previewObjectUrl) URL.revokeObjectURL(this.state.previewObjectUrl);
        this.state.previewObjectUrl = URL.createObjectURL(file);
        this.elements.previewImage.src = this.state.previewObjectUrl;
        this.elements.uploadContent.style.display = 'none';
        this.elements.previewContainer.classList.add('active');
        this.elements.widthInput.value = this.state.originalImage.naturalWidth;
        this.elements.heightInput.value = this.state.originalImage.naturalHeight;
        this.elements.widthInput.placeholder = this.state.originalImage.naturalWidth;
        this.elements.heightInput.placeholder = this.state.originalImage.naturalHeight;

        const fileSizeKB = Math.round(file.size / 1024);
        const fileSizeMB = file.size / (1024 * 1024);
        if (fileSizeMB >= 1) {
          this.elements.targetSize.value = Math.round(fileSizeMB * 10) / 10;
          this.elements.sizeUnit.value = 'MB';
        } else {
          this.elements.targetSize.value = fileSizeKB;
          this.elements.sizeUnit.value = 'KB';
        }

        this.elements.sizeHelper.textContent = `Original: ${this.formatFileSize(file.size)}`;
        this.elements.fileInfo.textContent = `${file.name} • ${this.formatFileSize(file.size)} • ${this.state.originalImage.naturalWidth} × ${this.state.originalImage.naturalHeight}`;
        this.elements.btnConvert.disabled = false;
        this.elements.btnDownload.disabled = true;
        this.hideStatus();
      } catch (error) {
        console.error('Error loading image:', error);
        this.showStatus('Failed to load image. Please try another file.', 'error');
      }
    } else {
      this.state.batchFiles = imageFiles;
      this.state.batchResults = imageFiles.map(() => ({ status: 'pending', blob: null }));
      this.renderBatchList();
      this.elements.batchSection.style.display = 'block';

      const firstFile = imageFiles[0];
      this.state.originalFile = firstFile;
      this.state.originalImage = await this.loadImage(firstFile);
      this.state.aspectRatio = this.state.originalImage.naturalWidth / this.state.originalImage.naturalHeight;
      this.state.processedBlob = null;
      this.state.rotation = 0;
      this.state.flipH = false;
      this.state.flipV = false;

      if (this.state.previewObjectUrl) URL.revokeObjectURL(this.state.previewObjectUrl);
      this.state.previewObjectUrl = URL.createObjectURL(firstFile);
      this.elements.previewImage.src = this.state.previewObjectUrl;
      this.elements.uploadContent.style.display = 'none';
      this.elements.previewContainer.classList.add('active');
      this.elements.widthInput.value = this.state.originalImage.naturalWidth;
      this.elements.heightInput.value = this.state.originalImage.naturalHeight;
      this.elements.fileInfo.textContent = `${imageFiles.length} images queued • First: ${firstFile.name}`;
      this.elements.btnConvert.disabled = false;
      this.elements.btnDownload.disabled = true;
      this.hideStatus();
    }
  },

  renderBatchList() {
    this.elements.batchCount.textContent = this.state.batchFiles.length;
    this.elements.batchList.innerHTML = '';

    this.state.batchFiles.forEach((file, i) => {
      const item = document.createElement('div');
      item.className = 'batch-item';
      const result = this.state.batchResults[i];
      const statusClass = result.status;
      const statusText = result.status === 'done' ? '✓' : result.status === 'error' ? '✕' : '…';

      item.innerHTML = `
        <span class="batch-item-name">${file.name}</span>
        <span class="batch-item-size">${this.formatFileSize(file.size)}</span>
        <span class="batch-item-status ${statusClass}">${statusText}</span>
        <button class="batch-item-remove" data-index="${i}" title="Remove">&times;</button>
      `;

      item.querySelector('.batch-item-remove').addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(e.target.dataset.index);
        this.state.batchFiles.splice(idx, 1);
        this.state.batchResults.splice(idx, 1);
        if (this.state.batchFiles.length === 0) {
          this.elements.batchSection.style.display = 'none';
          this.handleRemoveImage();
        } else {
          this.renderBatchList();
        }
      });

      this.elements.batchList.appendChild(item);
    });
  },

  handleRemoveImage() {
    if (this.state.previewObjectUrl) {
      URL.revokeObjectURL(this.state.previewObjectUrl);
      this.state.previewObjectUrl = null;
    }

    this.state.originalImage = null;
    this.state.originalFile = null;
    this.state.processedBlob = null;
    this.state.aspectRatio = 1;
    this.state.rotation = 0;
    this.state.flipH = false;
    this.state.flipV = false;
    this.state.batchFiles = [];
    this.state.batchResults = [];

    this.elements.previewContainer.classList.remove('active');
    this.elements.uploadContent.style.display = 'flex';
    this.elements.fileInput.value = '';
    this.elements.fileInfo.textContent = '';
    this.elements.widthInput.value = '';
    this.elements.heightInput.value = '';
    this.elements.widthInput.placeholder = 'Width';
    this.elements.heightInput.placeholder = 'Height';
    this.elements.targetSize.value = '';
    this.elements.targetSize.placeholder = 'Size';
    this.elements.sizeUnit.value = 'KB';
    this.elements.sizeHelper.textContent = 'Enter target size or leave empty for original';
    this.elements.btnConvert.disabled = true;
    this.elements.btnDownload.disabled = true;
    this.elements.batchSection.style.display = 'none';
    this.hideStatus();
  },

  handleDimensionChange(changedField) {
    if (!this.state.aspectRatio) return;
    if (changedField === 'width') {
      const width = parseInt(this.elements.widthInput.value) || 0;
      if (width > 0) this.elements.heightInput.value = Math.round(width / this.state.aspectRatio);
    } else {
      const height = parseInt(this.elements.heightInput.value) || 0;
      if (height > 0) this.elements.widthInput.value = Math.round(height * this.state.aspectRatio);
    }
  },

  async handleConvert() {
    if (!this.state.originalImage || this.state.isProcessing) return;
    if (!this.validateInputs()) return;

    this.setLoading(true);
    this.hideStatus();

    try {
      const targetBytes = this.getTargetSizeInBytes();
      const format = this.elements.outputFormat.value;
      const userWidth = this.elements.widthInput.value ? parseInt(this.elements.widthInput.value) : null;
      const userHeight = this.elements.heightInput.value ? parseInt(this.elements.heightInput.value) : null;

      const result = await this.smartCompress(this.state.originalImage, targetBytes, format, userWidth, userHeight);
      this.state.processedBlob = result.blob;

      if (!userWidth && !userHeight) {
        this.elements.widthInput.value = result.width;
        this.elements.heightInput.value = result.height;
      }

      this.showStatus(result.message, result.achieved ? 'success' : 'warning');
      this.elements.btnDownload.disabled = false;
    } catch (error) {
      console.error('Conversion error:', error);
      this.showStatus('Conversion failed. Please try again.', 'error');
    } finally {
      this.setLoading(false);
    }
  },

  async handleProcessBatch() {
    if (this.state.batchFiles.length === 0) return;

    const format = this.elements.outputFormat.value;
    const targetBytes = this.getTargetSizeInBytes();
    const userWidth = this.elements.widthInput.value ? parseInt(this.elements.widthInput.value) : null;
    const userHeight = this.elements.heightInput.value ? parseInt(this.elements.heightInput.value) : null;

    this.elements.btnProcessBatch.disabled = true;
    this.elements.batchProgressWrap.style.display = 'block';

    const total = this.state.batchFiles.length;

    for (let i = 0; i < total; i++) {
      this.state.batchResults[i].status = 'processing';
      this.elements.batchProgressLabel.textContent = `Processing ${i + 1}/${total}`;
      this.elements.batchProgressFill.style.width = `${((i) / total) * 100}%`;

      try {
        const result = await this.processSingleImage(this.state.batchFiles[i], format, targetBytes, userWidth, userHeight);
        this.state.batchResults[i] = { status: 'done', blob: result.blob, name: this.state.batchFiles[i].name };
      } catch (e) {
        this.state.batchResults[i] = { status: 'error', blob: null, name: this.state.batchFiles[i].name };
      }

      this.renderBatchList();
      await new Promise(r => setTimeout(r, 50));
    }

    this.elements.batchProgressFill.style.width = '100%';
    const doneCount = this.state.batchResults.filter(r => r.status === 'done').length;
    this.elements.batchProgressLabel.textContent = `Done! ${doneCount}/${total} succeeded`;
    this.elements.btnProcessBatch.disabled = false;

    this.showStatus(`Batch complete: ${doneCount}/${total} processed`, doneCount === total ? 'success' : 'warning');

    if (doneCount > 0) {
      await this.downloadBatchAsZip();
    }
  },

  async downloadBatchAsZip() {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    const doneResults = this.state.batchResults.filter(r => r.status === 'done' && r.blob);
    const format = this.elements.outputFormat.value;
    const ext = this.getFormatExtension(format);

    doneResults.forEach((result, i) => {
      const baseName = result.name.replace(/\.[^/.]+$/, '');
      zip.file(`${baseName}_resized.${ext}`, result.blob);
    });

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `klipshot_batch_${Date.now()}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showStatus(`Downloaded ${doneResults.length} files as ZIP`, 'success');
  },

  handleDownload() {
    if (!this.state.processedBlob) return;

    const format = this.elements.outputFormat.value;
    const ext = this.getFormatExtension(format);
    const fileName = this.state.originalFile
      ? this.state.originalFile.name.replace(/\.[^/.]+$/, '') + '_resized.' + ext
      : 'image_resized.' + ext;

    const url = URL.createObjectURL(this.state.processedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showStatus('Downloaded: ' + fileName, 'success');
  },

  async handleCopyClipboard() {
    if (!this.state.processedBlob) return;

    try {
      const format = this.elements.outputFormat.value;
      if (format === 'application/pdf') {
        this.showStatus('Cannot copy PDF to clipboard', 'warning');
        return;
      }

      const blob = this.state.processedBlob.type === format
        ? this.state.processedBlob
        : new Blob([this.state.processedBlob], { type: format });

      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      this.showStatus('Copied to clipboard!', 'success');
    } catch (e) {
      console.error('Clipboard error:', e);
      this.showStatus('Failed to copy. Try downloading instead.', 'error');
    }
  },

  handleReset() {
    this.resetTransforms();
    this.elements.targetSize.value = '';
    this.elements.qualitySlider.value = 92;
    this.elements.outputFormat.value = 'image/png';
    this.elements.stripExif.checked = false;
    this.elements.dpiSelect.value = '96';
    this.hideStatus();
    this.showStatus('All settings reset', 'success');
  },

  resetTransforms() {
    this.state.rotation = 0;
    this.state.flipH = false;
    this.state.flipV = false;
    if (this.state.originalImage) {
      this.elements.widthInput.value = this.state.originalImage.naturalWidth;
      this.elements.heightInput.value = this.state.originalImage.naturalHeight;
    }
    this.showStatus('Transforms reset', 'success');
  },

  checkAvifSupport() {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    canvas.toBlob((blob) => {
      this.state.avifSupported = !!blob && blob.type === 'image/avif';
      if (!this.state.avifSupported) {
        this.elements.avifWarning.style.display = 'block';
      }
    }, 'image/avif');
  },

  initCropModal() {
    if (!this.state.originalImage) return;

    const canvas = this.elements.cropCanvas;
    const ctx = canvas.getContext('2d');
    const maxW = 360;
    const maxH = 360;
    const scale = Math.min(maxW / this.state.originalImage.naturalWidth, maxH / this.state.originalImage.naturalHeight);
    canvas.width = this.state.originalImage.naturalWidth * scale;
    canvas.height = this.state.originalImage.naturalHeight * scale;
    ctx.drawImage(this.state.originalImage, 0, 0, canvas.width, canvas.height);

    const sel = this.elements.cropSelection;
    sel.style.left = '10%';
    sel.style.top = '10%';
    sel.style.width = '80%';
    sel.style.height = '80%';

    this.updateCropDimensions(canvas);
    this.elements.cropModal.style.display = 'flex';
    this.initCropHandles(canvas, sel);
  },

  updateCropDimensions(canvas) {
    const sel = this.elements.cropSelection;
    const l = parseFloat(sel.style.left) / 100;
    const t = parseFloat(sel.style.top) / 100;
    const w = parseFloat(sel.style.width) / 100;
    const h = parseFloat(sel.style.height) / 100;
    const pxW = Math.round(w * canvas.width);
    const pxH = Math.round(h * canvas.height);
    this.elements.cropDimensions.textContent = `${pxW} × ${pxH}`;
  },

  initCropHandles(canvas, sel) {
    let dragging = false;
    let handle = '';
    let startX, startY, startL, startT, startW, startH;
    const overlay = this.elements.cropOverlay;
    const minSize = 20;

    const onDown = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      if (e.target.classList.contains('crop-handle')) {
        dragging = true;
        handle = e.target.dataset.handle;
        startX = clientX;
        startY = clientY;
        startL = parseFloat(sel.style.left);
        startT = parseFloat(sel.style.top);
        startW = parseFloat(sel.style.width);
        startH = parseFloat(sel.style.height);
        e.preventDefault();
      } else {
        dragging = true;
        handle = 'move';
        startX = clientX;
        startY = clientY;
        startL = parseFloat(sel.style.left);
        startT = parseFloat(sel.style.top);
        startW = parseFloat(sel.style.width);
        startH = parseFloat(sel.style.height);
      }
    };

    const onMove = (e) => {
      if (!dragging) return;
      e.preventDefault();
      const rect = overlay.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const dx = ((clientX - startX) / rect.width) * 100;
      const dy = ((clientY - startY) / rect.height) * 100;

      if (handle === 'move') {
        sel.style.left = Math.max(0, Math.min(100 - startW, startL + dx)) + '%';
        sel.style.top = Math.max(0, Math.min(100 - startH, startT + dy)) + '%';
      } else {
        let newL = startL, newT = startT, newW = startW, newH = startH;
        if (handle.includes('e')) newW = Math.max(minSize / rect.width * 100, startW + dx);
        if (handle.includes('w')) { newW = Math.max(minSize / rect.width * 100, startW - dx); newL = startL + startW - newW; }
        if (handle.includes('s')) newH = Math.max(minSize / rect.height * 100, startH + dy);
        if (handle.includes('n')) { newH = Math.max(minSize / rect.height * 100, startH - dy); newT = startT + startH - newH; }
        sel.style.left = Math.max(0, newL) + '%';
        sel.style.top = Math.max(0, newT) + '%';
        sel.style.width = newW + '%';
        sel.style.height = newH + '%';
      }
      this.updateCropDimensions(canvas);
    };

    const onUp = () => {
      dragging = false;
      handle = '';
    };

    overlay.removeEventListener('mousedown', onDown);
    overlay.removeEventListener('mousemove', onMove);
    overlay.removeEventListener('mouseup', onUp);
    overlay.removeEventListener('touchstart', onDown);
    overlay.removeEventListener('touchmove', onMove);
    overlay.removeEventListener('touchend', onUp);
    overlay.addEventListener('mousedown', onDown);
    overlay.addEventListener('mousemove', onMove);
    overlay.addEventListener('mouseup', onUp);
    overlay.addEventListener('touchstart', onDown, { passive: false });
    overlay.addEventListener('touchmove', onMove, { passive: false });
    overlay.addEventListener('touchend', onUp);
  },

  applyCrop() {
    if (!this.state.originalImage) return;

    const canvas = this.elements.cropCanvas;
    const sel = this.elements.cropSelection;
    const l = parseFloat(sel.style.left) / 100;
    const t = parseFloat(sel.style.top) / 100;
    const w = parseFloat(sel.style.width) / 100;
    const h = parseFloat(sel.style.height) / 100;
    const sx = Math.round(l * canvas.width);
    const sy = Math.round(t * canvas.height);
    const sw = Math.round(w * canvas.width);
    const sh = Math.round(h * canvas.height);

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = sw;
    cropCanvas.height = sh;
    const ctx = cropCanvas.getContext('2d');
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const img = new Image();
    img.onload = () => {
      this.state.originalImage = img;
      this.state.aspectRatio = img.naturalWidth / img.naturalHeight;
      this.elements.widthInput.value = img.naturalWidth;
      this.elements.heightInput.value = img.naturalHeight;
      this.elements.cropModal.style.display = 'none';
      this.showStatus('Crop applied', 'success');
    };
    img.src = cropCanvas.toDataURL();
  },

  resetCropSelection() {
    if (this.state.originalImage) {
      const canvas = this.elements.cropCanvas;
      const ctx = canvas.getContext('2d');
      const scale = Math.min(360 / this.state.originalImage.naturalWidth, 360 / this.state.originalImage.naturalHeight);
      canvas.width = this.state.originalImage.naturalWidth * scale;
      canvas.height = this.state.originalImage.naturalHeight * scale;
      ctx.drawImage(this.state.originalImage, 0, 0, canvas.width, canvas.height);
      const sel = this.elements.cropSelection;
      sel.style.left = '10%';
      sel.style.top = '10%';
      sel.style.width = '80%';
      sel.style.height = '80%';
      this.updateCropDimensions(canvas);
    }
  }
};

module.exports = ImageResizer;
