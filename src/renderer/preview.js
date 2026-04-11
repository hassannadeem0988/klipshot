console.log('[Preview] Script starting to load');

let currentCapture = null;
let annotationCanvas = null;
let annotationCtx = null;
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let currentTool = null;
let toolSettings = {
  size: 3,
  opacity: 100,
  color: '#FF0000'
};

// Wait for DOM to be fully loaded
document.addEventListener('DOMContentLoaded', () => {
  console.log('[Preview] DOM loaded');
  console.log('[Preview] window.electron available:', !!window.electron);
  setupEventListeners();
  setupAnnotationTools();
});

function setupEventListeners() {
  const closeBtn = document.getElementById('closeBtn');
  const newCaptureBtn = document.getElementById('newCaptureBtn');
  const copyBtn = document.getElementById('copyBtn');
  const saveBtn = document.getElementById('saveBtn');

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      window.close();
    });
  }

  if (newCaptureBtn) {
    newCaptureBtn.addEventListener('click', () => {
      console.log('[Preview] New capture requested, type:', currentCapture?.type);
      // Close preview and trigger new capture of the same type
      window.electron.send('new-capture-requested', currentCapture?.type || 'region');
      window.close();
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (currentCapture) {
        try {
          // Get the final image with annotations
          const finalImage = getFinalImage();
          await window.electron.invoke('copy-to-clipboard', {
            ...currentCapture,
            dataUrl: finalImage
          });
          updateStatus('Copied to clipboard');
        } catch (err) {
          updateStatus('Copy failed');
        }
      }
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      if (currentCapture) {
        try {
          // Get folder selection
          const folderResult = await window.electron.invoke('select-folder');
          if (!folderResult || !folderResult.success) {
            return;
          }
          
          // Get the final image with annotations
          const finalImage = getFinalImage();
          const result = await window.electron.invoke('save-capture-to-folder', {
            capture: {
              ...currentCapture,
              dataUrl: finalImage
            },
            folderPath: folderResult.path
          });
          
          if (result.success) {
            updateStatus('✓ Saved to ' + result.filePath);
          } else {
            updateStatus('✗ Save failed');
          }
        } catch (err) {
          updateStatus('✗ Save failed');
        }
      }
    });
  }

  // Keyboard shortcuts for Preview Window
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 's') {
      e.preventDefault();
      console.log('[Preview] Ctrl+S pressed - Save');
      saveBtn?.click();
    } else if (e.ctrlKey && e.key === 'n') {
      e.preventDefault();
      console.log('[Preview] Ctrl+N pressed - New Capture');
      newCaptureBtn?.click();
    } else if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      console.log('[Preview] Ctrl+C pressed - Copy');
      copyBtn?.click();
    } else if (e.key === 'p' || e.key === 'P') {
      document.getElementById('penTool')?.click();
    } else if (e.key === 'h' || e.key === 'H') {
      document.getElementById('highlighterTool')?.click();
    } else if (e.key === 'e' || e.key === 'E') {
      document.getElementById('eraserTool')?.click();
    } else if (e.key === 't' || e.key === 'T') {
      document.getElementById('textTool')?.click();
    }
  });

  // Listen for capture data from main process
  console.log('[Preview] Setting up load-capture listener');
  window.electron.on('load-capture', (captureData) => {
    console.log('[Preview] Received capture data');
    loadCapture(captureData);
  });
}

function setupAnnotationTools() {
  // Tool buttons
  const penTool = document.getElementById('penTool');
  const highlighterTool = document.getElementById('highlighterTool');
  const eraserTool = document.getElementById('eraserTool');
  const textTool = document.getElementById('textTool');

  penTool?.addEventListener('click', () => selectTool('pen'));
  highlighterTool?.addEventListener('click', () => selectTool('highlighter'));
  eraserTool?.addEventListener('click', () => selectTool('eraser'));
  textTool?.addEventListener('click', () => selectTool('text'));

  // Tool settings
  const sizeSlider = document.getElementById('sizeSlider');
  const sizeValue = document.getElementById('sizeValue');
  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const colorPicker = document.getElementById('colorPicker');

  sizeSlider?.addEventListener('input', (e) => {
    toolSettings.size = parseInt(e.target.value);
    sizeValue.textContent = toolSettings.size;
  });

  opacitySlider?.addEventListener('input', (e) => {
    toolSettings.opacity = parseInt(e.target.value);
    opacityValue.textContent = toolSettings.opacity;
  });

  colorPicker?.addEventListener('input', (e) => {
    toolSettings.color = e.target.value;
  });
}

function selectTool(tool) {
  currentTool = tool;
  
  // Update button states
  document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
  const toolBtn = document.getElementById(tool + 'Tool');
  if (toolBtn) toolBtn.classList.add('active');
  
  // Update canvas cursor
  if (annotationCanvas) {
    if (tool === 'text') {
      annotationCanvas.style.cursor = 'text';
    } else if (tool === 'eraser') {
      annotationCanvas.style.cursor = 'grab';
    } else {
      annotationCanvas.style.cursor = 'crosshair';
    }
  }
}

function loadCapture(captureData) {
  if (!captureData || !captureData.dataUrl) {
    console.error('[Preview] Invalid capture data');
    return;
  }

  currentCapture = captureData;
  console.log('[Preview] Loading capture:', captureData.width, 'x', captureData.height);

  const previewImage = document.getElementById('previewImage');
  const dimensionsEl = document.getElementById('dimensions');
  const formatEl = document.getElementById('format');

  if (previewImage) {
    previewImage.onload = () => {
      console.log('[Preview] Image loaded successfully');
      setupAnnotationCanvas();
    };
    previewImage.src = captureData.dataUrl;
  }

  if (dimensionsEl) {
    dimensionsEl.textContent = `${captureData.width} x ${captureData.height}`;
  }

  if (formatEl) {
    formatEl.textContent = (captureData.format || 'PNG').toUpperCase();
  }
}

function setupAnnotationCanvas() {
  const previewImage = document.getElementById('previewImage');
  annotationCanvas = document.getElementById('annotationCanvas');
  
  if (!previewImage || !annotationCanvas) return;

  // Set canvas size to match image
  const rect = previewImage.getBoundingClientRect();
  annotationCanvas.width = previewImage.naturalWidth;
  annotationCanvas.height = previewImage.naturalHeight;
  annotationCanvas.style.width = rect.width + 'px';
  annotationCanvas.style.height = rect.height + 'px';

  annotationCtx = annotationCanvas.getContext('2d');
  annotationCtx.lineCap = 'round';
  annotationCtx.lineJoin = 'round';

  // Mouse events for drawing
  annotationCanvas.addEventListener('mousedown', startDrawing);
  annotationCanvas.addEventListener('mousemove', draw);
  annotationCanvas.addEventListener('mouseup', stopDrawing);
  annotationCanvas.addEventListener('mouseout', stopDrawing);
}

function startDrawing(e) {
  if (!currentTool || currentTool === 'crop') return;
  
  isDrawing = true;
  const rect = annotationCanvas.getBoundingClientRect();
  const scaleX = annotationCanvas.width / rect.width;
  const scaleY = annotationCanvas.height / rect.height;
  
  lastX = (e.clientX - rect.left) * scaleX;
  lastY = (e.clientY - rect.top) * scaleY;

  if (currentTool === 'text') {
    addText(lastX, lastY);
    isDrawing = false;
  }
}

function draw(e) {
  if (!isDrawing || !currentTool) return;

  const rect = annotationCanvas.getBoundingClientRect();
  const scaleX = annotationCanvas.width / rect.width;
  const scaleY = annotationCanvas.height / rect.height;
  
  const currentX = (e.clientX - rect.left) * scaleX;
  const currentY = (e.clientY - rect.top) * scaleY;

  annotationCtx.beginPath();
  annotationCtx.moveTo(lastX, lastY);
  annotationCtx.lineTo(currentX, currentY);

  if (currentTool === 'pen') {
    annotationCtx.strokeStyle = toolSettings.color;
    annotationCtx.globalAlpha = toolSettings.opacity / 100;
    annotationCtx.lineWidth = toolSettings.size;
    annotationCtx.globalCompositeOperation = 'source-over';
  } else if (currentTool === 'highlighter') {
    annotationCtx.strokeStyle = toolSettings.color;
    annotationCtx.globalAlpha = 0.3;
    annotationCtx.lineWidth = toolSettings.size * 3;
    annotationCtx.globalCompositeOperation = 'source-over';
  } else if (currentTool === 'eraser') {
    annotationCtx.globalCompositeOperation = 'destination-out';
    annotationCtx.lineWidth = toolSettings.size * 2;
  }

  annotationCtx.stroke();
  annotationCtx.globalAlpha = 1;

  lastX = currentX;
  lastY = currentY;
}

function stopDrawing() {
  isDrawing = false;
}

function addText(x, y) {
  // Create a proper input dialog
  const dialog = document.createElement('div');
  dialog.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:10000;';
  
  const dialogBox = document.createElement('div');
  dialogBox.style.cssText = 'background:#0F0F1E;border-radius:12px;padding:24px;min-width:400px;border:1px solid #1E1E3A;';
  
  dialogBox.innerHTML = `
    <h3 style="color:#F0F0FF;margin:0 0 16px 0;font-size:16px;">Add Text</h3>
    <input type="text" id="textInput" placeholder="Enter text..." style="width:100%;padding:10px;background:#080812;border:1px solid #1E1E3A;border-radius:6px;color:#F0F0FF;font-size:14px;margin-bottom:16px;" />
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button id="cancelText" style="padding:8px 16px;background:transparent;border:1px solid #1E1E3A;color:#F0F0FF;border-radius:6px;cursor:pointer;">Cancel</button>
      <button id="addText" style="padding:8px 16px;background:#4A3AE8;border:none;color:white;border-radius:6px;cursor:pointer;">Add</button>
    </div>
  `;
  
  dialog.appendChild(dialogBox);
  document.body.appendChild(dialog);
  
  const input = document.getElementById('textInput');
  input.focus();
  
  document.getElementById('cancelText').addEventListener('click', () => {
    document.body.removeChild(dialog);
  });
  
  document.getElementById('addText').addEventListener('click', () => {
    const text = input.value.trim();
    if (text) {
      // Create draggable text element
      createDraggableText(text, x, y);
    }
    document.body.removeChild(dialog);
  });
  
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('addText').click();
    } else if (e.key === 'Escape') {
      document.getElementById('cancelText').click();
    }
  });
}

function createDraggableText(text, x, y) {
  const rect = annotationCanvas.getBoundingClientRect();
  const scaleX = annotationCanvas.width / rect.width;
  const scaleY = annotationCanvas.height / rect.height;
  
  // Create text element
  const textEl = document.createElement('div');
  textEl.className = 'draggable-text';
  textEl.textContent = text;
  textEl.style.cssText = `
    position: absolute;
    left: ${x / scaleX}px;
    top: ${y / scaleY}px;
    color: ${toolSettings.color};
    font-size: ${toolSettings.size * 8}px;
    font-family: Arial;
    cursor: move;
    user-select: none;
    opacity: ${toolSettings.opacity / 100};
    z-index: 1000;
    padding: 4px;
    border: 2px dashed transparent;
    transition: border-color 0.2s;
  `;
  
  // Add to canvas container
  const container = document.getElementById('canvasContainer');
  container.appendChild(textEl);
  
  // Make draggable
  let isDragging = false;
  let startX, startY, initialLeft, initialTop;
  
  textEl.addEventListener('mouseenter', () => {
    textEl.style.borderColor = '#4A3AE8';
  });
  
  textEl.addEventListener('mouseleave', () => {
    if (!isDragging) {
      textEl.style.borderColor = 'transparent';
    }
  });
  
  textEl.addEventListener('mousedown', (e) => {
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    initialLeft = textEl.offsetLeft;
    initialTop = textEl.offsetTop;
    textEl.style.borderColor = '#4A3AE8';
    e.stopPropagation();
  });
  
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    textEl.style.left = (initialLeft + dx) + 'px';
    textEl.style.top = (initialTop + dy) + 'px';
  });
  
  document.addEventListener('mouseup', () => {
    if (isDragging) {
      isDragging = false;
      textEl.style.borderColor = 'transparent';
      
      // Render text to canvas at final position
      const finalX = textEl.offsetLeft * scaleX;
      const finalY = (textEl.offsetTop + textEl.offsetHeight / 2) * scaleY;
      
      annotationCtx.font = `${toolSettings.size * 8}px Arial`;
      annotationCtx.fillStyle = toolSettings.color;
      annotationCtx.globalAlpha = toolSettings.opacity / 100;
      annotationCtx.fillText(text, finalX, finalY);
      annotationCtx.globalAlpha = 1;
      
      // Remove draggable element
      container.removeChild(textEl);
    }
  });
  
  // Double-click to finalize
  textEl.addEventListener('dblclick', () => {
    const finalX = textEl.offsetLeft * scaleX;
    const finalY = (textEl.offsetTop + textEl.offsetHeight / 2) * scaleY;
    
    annotationCtx.font = `${toolSettings.size * 8}px Arial`;
    annotationCtx.fillStyle = toolSettings.color;
    annotationCtx.globalAlpha = toolSettings.opacity / 100;
    annotationCtx.fillText(text, finalX, finalY);
    annotationCtx.globalAlpha = 1;
    
    container.removeChild(textEl);
  });
}

function getFinalImage() {
  // Create a temporary canvas to merge image and annotations
  const tempCanvas = document.createElement('canvas');
  const previewImage = document.getElementById('previewImage');
  
  tempCanvas.width = previewImage.naturalWidth;
  tempCanvas.height = previewImage.naturalHeight;
  
  const tempCtx = tempCanvas.getContext('2d');
  
  // Draw original image
  tempCtx.drawImage(previewImage, 0, 0);
  
  // Draw annotations on top
  if (annotationCanvas) {
    tempCtx.drawImage(annotationCanvas, 0, 0);
  }
  
  return tempCanvas.toDataURL('image/png');
}

function updateStatus(message) {
  console.log('[Preview]', message);
  // Could add a status bar element if needed
}
