/**
 * OCRScanner - Recipe Pantry Premium v2.0
 */
class OCRScanner {
    constructor() {
        this.stream = null;
        this.videoElement = null;
        this.currentFacingMode = 'environment';
    }

    async openModal() {
        const modal = document.getElementById('ocrModal');
        if (!modal) {
            const fallbackInput = document.getElementById('ocrGalleryInput') || document.getElementById('fileInput');
            if (fallbackInput) fallbackInput.click();
            return;
        }

        modal.classList.add('open');
        this.videoElement = document.getElementById('videoFeed');

        const cameraState = document.getElementById('ocrCameraState');
        const resultState = document.getElementById('ocrResultState');
        const loadingState = document.getElementById('ocrLoading');
        
        if (cameraState) {
            cameraState.style.display = 'flex';
            const videoFeed = document.getElementById('videoFeed');
            if (videoFeed) videoFeed.style.display = 'block';
        }
        if (resultState) resultState.style.display = 'none';
        if (loadingState) loadingState.style.display = 'none';
        
        const overlay = document.getElementById('ocrOverlay');
        if (overlay) overlay.classList.add('active');

        // Si se accede por HTTP en IP local, redirigir a HTTPS puerto 3443 para desbloquear la cámara WebRTC
        if ((!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) && 
            location.protocol === 'http:' && 
            location.hostname !== 'localhost' && 
            location.hostname !== '127.0.0.1') {
            const targetHttpsUrl = 'https://' + window.location.hostname + ':3443' + window.location.pathname + window.location.search;
            console.log('🔒 Redirigiendo a HTTPS para activar la cámara en vivo:', targetHttpsUrl);
            window.location.href = targetHttpsUrl;
            return;
        }

        // Iniciar cámara en vivo WebRTC
        try {
            await this.startCamera();
        } catch (camErr) {
            console.warn("Error al iniciar cámara:", camErr);
        }
    }

    async close() {
        const modal = document.getElementById('ocrModal');
        if (modal) modal.classList.remove('open');
        this.stopCamera();
        this.resetModal();
        if (window.updateOcrHeaderState) window.updateOcrHeaderState();
    }

    resetModal() {
        this.stopCamera();
        const preview = document.getElementById('capturePreview');
        const loadingState = document.getElementById('ocrLoading');
        const captureSection = document.getElementById('ocrCaptureSection');
        if (captureSection) captureSection.style.display = 'block';
        
        const resultArea = document.getElementById('ocrResultInStep1');
        if (resultArea) resultArea.style.display = 'none';

        const tipsSection = document.getElementById('ocrTipsSection');
        if (tipsSection) tipsSection.style.display = 'block';

        if (preview) { preview.style.display = 'none'; preview.src = ''; }
        
        // v360: Reset processing previews
        const pr = document.getElementById('ocrProcessingPreview');
        if (pr) pr.src = '';
        const prm = document.getElementById('ocrProcessingPreviewModal');
        if (prm) prm.src = '';

        // Reset progress bar and text
        const percentTexts = [document.getElementById('ocrPercent'), document.getElementById('ocrPercentModal')];
        const progressTexts = [document.getElementById('processingStatus'), document.getElementById('processingStatusModal')];
        const progressBars = [document.getElementById('progressBar'), document.getElementById('progressBarModal')];

        progressTexts.forEach(el => { if (el) el.textContent = 'Iniciando OCR...'; });
        progressBars.forEach(el => { if (el) el.style.width = '0%'; });
        percentTexts.forEach(el => { if (el) el.textContent = '0%'; });

        // Reset blob animation and checkmark to initial state
        const m3Blobs = [document.getElementById('m3Blob'), document.getElementById('m3BlobModal')];
        const m3Checkmarks = [document.getElementById('m3Checkmark'), document.getElementById('m3CheckmarkModal')];
        const glassOverlays = [document.getElementById('ocrGlassOverlay'), document.getElementById('ocrGlassOverlayModal')];
        
        m3Blobs.forEach(el => {
            if (el) el.classList.remove('success');
        });
        m3Checkmarks.forEach(el => {
            if (el) el.style.opacity = '0';
        });
        glassOverlays.forEach(el => {
            if (el) el.style.opacity = '1';
        });

        // Hide loading state and show camera
        if (loadingState) loadingState.style.display = 'none';
        const cameraState = document.getElementById('ocrCameraState');
        const resultState = document.getElementById('ocrResultState');
        if (cameraState) cameraState.style.display = 'flex';
        if (resultState) resultState.style.display = 'none';

        this.startCamera();
    }


    // Legacy alias
    reset() { this.resetModal(); }

    async startCamera() {
        if (this.stream) this.stopCamera();

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            console.warn("navigator.mediaDevices.getUserMedia no está disponible en este entorno.");
            return false;
        }

        try {
            const isPortrait = window.innerHeight > window.innerWidth;

            // Perfiles de resolución progresivos para máxima compatibilidad con teléfonos
            const profiles = [
                {
                    video: { 
                        facingMode: { ideal: this.currentFacingMode },
                        width: { ideal: isPortrait ? 1080 : 1920 },
                        height: { ideal: isPortrait ? 1920 : 1080 }
                    },
                    audio: false
                },
                {
                    video: { 
                        facingMode: { ideal: this.currentFacingMode }
                    },
                    audio: false
                },
                {
                    video: { 
                        facingMode: this.currentFacingMode 
                    },
                    audio: false
                },
                {
                    video: true,
                    audio: false
                }
            ];

            let stream = null;
            for (const constraints of profiles) {
                try {
                    stream = await navigator.mediaDevices.getUserMedia(constraints);
                    if (stream) break;
                } catch (profileError) {
                    console.warn("Perfil de cámara falló, probando siguiente:", profileError.name || profileError.message);
                }
            }

            if (!stream) {
                throw new Error("No se pudo iniciar ningún perfil de video.");
            }

            this.stream = stream;

            if (this.videoElement) {
                this.videoElement.srcObject = this.stream;
                this.videoElement.setAttribute('playsinline', 'true');
                this.videoElement.setAttribute('webkit-playsinline', 'true');
                this.videoElement.setAttribute('autoplay', 'true');
                this.videoElement.muted = true;

                await new Promise((resolve) => {
                    if (this.videoElement.readyState >= 2) {
                        resolve();
                    } else {
                        this.videoElement.onloadedmetadata = () => resolve();
                        setTimeout(resolve, 800);
                    }
                });

                try {
                    await this.videoElement.play();
                    if (window.cameraController) {
                        // Detección visual de bordes activa, pero captura SOLO manual al pulsar el botón
                        window.cameraController.startScanning(this.videoElement, null);
                    }
                } catch (playError) {
                    if (playError.name !== 'AbortError') {
                        console.error('Error al reproducir video:', playError);
                    }
                }
            }
            if (typeof this.showCameraFallback === 'function') {
                this.showCameraFallback(false);
            }
            return true;
        } catch (err) {
            console.error('Error camera:', err);
            this.stream = null;
            return false;
        }
    }

    stopCamera() {
        if (window.cameraController) window.cameraController.stopScanning();
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
    }

    async switchCamera() {
        this.currentFacingMode = this.currentFacingMode === 'user' ? 'environment' : 'user';
        await this.startCamera();
    }

    /**
     * Show the "Analizando..." processing state with image preview
     */
    showProcessingState(imageDataUrl) {
        const cameraState = document.getElementById('ocrCameraState');
        const resultState = document.getElementById('ocrResultState');
        const loadingState = document.getElementById('ocrLoading');

        if (cameraState) cameraState.style.display = 'none';
        if (resultState) resultState.style.display = 'none';
        if (loadingState) loadingState.style.display = 'flex';

        // Set the image preview (Try both main page and modal IDs)
        const previews = [
            document.getElementById('ocrPreview'),
            document.getElementById('ocrProcessingPreview'),
            document.getElementById('ocrProcessingPreviewModal')
        ];
        previews.forEach(p => {
            if (p && imageDataUrl) {
                p.src = imageDataUrl;
                delete p.dataset.sourceType;
            }
        });

        // Reset progress
        const progressTexts = [document.getElementById('processingStatus'), document.getElementById('processingStatusModal')];
        const progressBars = [document.getElementById('progressBar'), document.getElementById('progressBarModal')];
        const percentTexts = [document.getElementById('ocrPercent'), document.getElementById('ocrPercentModal')];
        
        const initText = window.i18n ? window.i18n.t('ocrProcessing') : 'Iniciando OCR...';
        progressTexts.forEach(el => { if (el) el.textContent = initText; });
        progressBars.forEach(el => { if (el) el.style.width = '0%'; });
        percentTexts.forEach(el => { if (el) el.textContent = '0%'; });
    }

    /**
     * Update progress during OCR processing
     */
    updateProgress(message) {
        const p = Math.round((message.progress || 0) * 100);
        
        const percentTexts = [document.getElementById('ocrPercent'), document.getElementById('ocrPercentModal')];
        const progressTexts = [document.getElementById('processingStatus'), document.getElementById('processingStatusModal')];
        const progressBars = [document.getElementById('progressBar'), document.getElementById('progressBarModal')];
        const clipRect = document.getElementById('m3WaveClipRect');
        if (clipRect) clipRect.setAttribute('width', `${p}%`);
        
        const m3Blobs = [document.getElementById('m3Blob'), document.getElementById('m3BlobModal')];
        const m3WavyBoxes = [document.getElementById('m3WavyCircleBox'), document.getElementById('m3WavyCircleBoxModal')];
        const m3Checkmarks = [document.getElementById('m3Checkmark'), document.getElementById('m3CheckmarkModal')];
        const glassOverlays = [document.getElementById('ocrGlassOverlay'), document.getElementById('ocrGlassOverlayModal')];

        percentTexts.forEach(el => { if (el) el.textContent = `${p}%`; });

        if (message.message) {
            progressTexts.forEach(el => { if (el) el.textContent = message.message; });
        }

        progressBars.forEach(el => { if (el) el.style.width = p + '%'; });

        // Animación de Éxito al llegar a 100%
        if (p >= 100 || message.status === 'completado') {
            m3Blobs.forEach(el => { if (el) el.classList.add('success'); });
            m3WavyBoxes.forEach(el => { if (el) el.classList.add('success'); });
            m3Checkmarks.forEach(el => { if (el) el.style.opacity = '1'; });
            glassOverlays.forEach(el => { if (el) el.style.opacity = '0'; });
        }
    }


    async capture(corners = null) {
        if (!this.videoElement || !this.stream) {
            console.warn("Sin stream de video activo en vivo. Disparando cámara nativa...");
            const nativeCam = document.getElementById('ocrCameraModalInput') || document.getElementById('cameraNativeInput');
            if (nativeCam) {
                nativeCam.click();
            } else {
                const fallbackInput = document.getElementById('ocrGalleryInput') || document.getElementById('fileInput');
                if (fallbackInput) fallbackInput.click();
            }
            return;
        }
        
        if (window.cameraController) window.cameraController.stopScanning();
        
        const overlay = document.getElementById('ocrOverlay');
        
        if (overlay) {
            // Efecto de captura: Flash verde intenso
            overlay.style.backgroundColor = 'rgba(16, 185, 129, 0.2)';
            setTimeout(() => { if(overlay) overlay.style.backgroundColor = 'transparent'; }, 200);
        }
        
        if (!overlay && !window.cameraController) {
            console.warn('⚠️ No ocrOverlay found, legacy capture.');
            return this._captureLegacy();
        }

        let canvas;
        if (window.cameraController) {
            let useCorners = corners || window.cameraController.lastCorners;
            canvas = window.cameraController.processCapture(useCorners);
        } else {
            return this._captureLegacy();
        }

        const imageDataUrl = canvas.toDataURL('image/jpeg', 0.85);

        // Show Processing State
        this.stopCamera();
        this.showProcessingState(imageDataUrl);

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
        const file = new File([blob], 'scan.jpg', { type: 'image/jpeg' });

        this.stopCamera();
        this.close();

        if (typeof handleImageFile === 'function') {
            handleImageFile(file);
            return;
        }

        const selectedLang = window.selectedOcrLang || 'eng';

        try {
            const results = await window.ocrProcessor.processImage(file, m => this.updateProgress(m), { lang: selectedLang });

            if (results.success) {
                await new Promise(resolve => setTimeout(resolve, 700));
                this.showResults(results);
            } else {
                throw new Error(results.error);
            }
        } catch (error) {
            console.error('Capture error:', error);
            if (window.showSnackbar) window.showSnackbar('No se pudo analizar. Limpia la lente e intenta con luz directa.');
            this.resetModal();
        }
    }

    /**
     * Dropbox/Adobe Scan Logic: Adaptive Thresholding + Contrast Boost
     * Uses Integral Images for O(N) performance on mobile.
     */
    applyScannerEnhancement(canvas) {
        const ctx = canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        const w = canvas.width;
        const h = canvas.height;

        // Step A: Convert to Grayscale & Initial Contrast
        // v259: Aumentar contraste para hacerlo 'un poco más blanco y negro' sin blobs
        const factor = 1.5; 
        for (let i = 0; i < data.length; i += 4) {
            let g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            g = Math.min(255, Math.max(0, factor * (g - 128) + 128));
            data[i] = data[i + 1] = data[i + 2] = g; 
            data[i + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);
    }

    async _captureLegacy() {
        const video = this.videoElement;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);
        // Removed applyScannerEnhancement to guarantee original photo quality
        const imageDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        this.stopCamera();
        this.showProcessingState(imageDataUrl);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
        const file = new File([blob], 'scan.jpg', { type: 'image/jpeg' });
        const selectedLang = document.getElementById('ocrLang')?.value || 'spa';
        try {
            const results = await window.ocrProcessor.processImage(file, m => this.updateProgress(m), { lang: selectedLang });

            if (results.success) {
                await new Promise(resolve => setTimeout(resolve, 700));
                this.showResults(results);
            }
            else throw new Error(results.error);
        } catch (error) { this.resetModal(); }

    }

    showResults(results) {
        console.log("🔍 [DEBUG] OCR Results:", JSON.stringify(results, null, 2));
        window.currentOCRResults = results;
        const isMainPageMode = document.getElementById('ocrFullText') !== null;
        if (isMainPageMode) {
            this.close();
            const resultHeader = document.getElementById('ocrResultHeaderStep1');
            const resultBody = document.getElementById('ocrResultBodyStep1');
            const captureSection = document.getElementById('ocrCaptureSection');
            const tipsSection = document.getElementById('ocrTipsSection');
            if (resultHeader) resultHeader.classList.remove('hidden');
            if (resultBody) resultBody.classList.remove('hidden');
            if (captureSection) captureSection.classList.add('hidden');
            if (tipsSection) tipsSection.classList.add('hidden');
            
            // Switch active step back to step1 safely without triggering goToStep(1) resets
            document.querySelectorAll('.ocr-step').forEach(el => el.classList.remove('active'));
            const step1 = document.getElementById('step1');
            if (step1) step1.classList.add('active');



            
            // Corregido: Actualizar todos los inputs de nombre (resolver ID duplicado)
            document.querySelectorAll('[id="ocrRecipeName"]').forEach(nameInput => {
                nameInput.value = results.nombre || '';
                nameInput.dispatchEvent(new Event('input', { bubbles: true }));
                nameInput.dispatchEvent(new Event('change', { bubbles: true }));
            });
            const descInput = document.getElementById('ocrRecipeDescription');
            if (descInput) {
                descInput.value = results.descripcion || results.description || '';
                descInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (window.updateOcrHeaderState) {
                window.updateOcrHeaderState();
            }

            const pageFullText = document.getElementById('ocrFullText');
            if (pageFullText) pageFullText.value = results.texto;

            const structuredView1 = document.getElementById('ocrStructuredViewStep1');
            const rawView1 = document.getElementById('ocrRawViewStep1');
            const structuredView3 = document.getElementById('ocrStructuredViewStep3');
            const rawView3 = document.getElementById('ocrRawViewStep3');

            if (results.isStructured) {
                if (structuredView1) {
                    structuredView1.style.display = 'block';
                    structuredView1.classList.remove('hidden');
                }
                if (rawView1) rawView1.style.display = 'none';

                const renderIngs = (listId) => {
                    const list = document.getElementById(listId);
                    if (!list) return;
                    list.innerHTML = (results.ingredientes || []).map((ing, idx) => {
                        const nombre = typeof ing === 'string' ? ing : (ing.nombre || ing.name || '');
                        const cantidad = typeof ing === 'object' && ing ? (ing.cantidad || ing.quantity || '') : '';
                        const unidad = typeof ing === 'object' && ing ? (ing.unidad || ing.unit || '') : '';
                        const isExplicitHeader = typeof ing === 'object' && ing && (ing.es_subtitulo || ing.is_header || ing.is_subtitle || ing.is_section);
                        const isHeader = isExplicitHeader || (!cantidad && (window.isSubrecipeItem ? window.isSubrecipeItem(ing) : /:$/.test(nombre.trim())));

                        if (isHeader) {
                            return `
                            <div class="ocr-section-header-card" style="margin-top: 18px; margin-bottom: 6px;">
                                <div class="m3-subrecipe-pill" style="display: inline-flex; align-items: center; gap: 8px;">
                                    <span class="material-symbols-outlined subrecipe-pill-icon" style="font-size: 16px;">bookmark</span>
                                    <span contenteditable="true" data-idx="${idx}" data-type="ing" data-is-header="true" style="outline: none;">${nombre}</span>
                                </div>
                            </div>
                            `;
                        }

                        return `
                        <div class="ocr-edit-card">
                            <span style="color: var(--primary); font-size: 18px; line-height: 1; flex-shrink: 0; margin-top: 1px;">•</span>
                            <div contenteditable="true" data-idx="${idx}" data-type="ing" style="font-size: 14px; color: var(--md-on-surface); line-height: 1.4;">
                                ${cantidad ? `<strong style="color: var(--primary);">${cantidad}</strong>` : ''}
                                ${unidad ? `<span style="opacity: 0.8; font-weight: 500; margin-right: 4px;">${unidad}</span>` : ''}
                                <span>${nombre}</span>
                            </div>
                            <span class="material-symbols-outlined" style="font-size: 20px; color: var(--primary); opacity: 0.8;">check_circle</span>
                        </div>
                        `;
                    }).join('');
                };

                const renderSteps = (listId) => {
                    const list = document.getElementById(listId);
                    if (!list) return;
                    list.innerHTML = (results.pasos || []).map((paso, idx) => {
                        const instruccion = typeof paso === 'string'
                            ? paso
                            : (paso.instruccion || paso.instruction || paso.text || JSON.stringify(paso));
                        return `
                        <div class="ocr-edit-card" style="gap: 16px;">
                            <span style="background: var(--primary); color: white; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; flex-shrink: 0; margin-top: 2px;">${idx + 1}</span>
                            <div contenteditable="true" data-idx="${idx}" data-type="paso" style="margin: 0; font-size: 14px; color: var(--md-on-surface-variant); line-height: 1.6;">${instruccion}</div>
                        </div>
                        `;
                    }).join('');
                };



                const renderNotes = () => {
                    const notesContainer = document.getElementById('ocrNotesContainerStep1');
                    const notesText = document.getElementById('ocrNotesTextStep1');
                    const notesVal = (results.notas || results.notes || '').trim();
                    if (notesContainer && notesText) {
                        if (notesVal) {
                            notesText.innerText = notesVal;
                            notesContainer.classList.remove('hidden');
                            notesContainer.style.display = 'block';
                        } else {
                            notesText.innerText = '';
                            notesContainer.classList.add('hidden');
                            notesContainer.style.display = 'none';
                        }
                    }
                };

                renderIngs('ocrIngredientsListStep1');
                renderSteps('ocrStepsListStep1');
                renderNotes();

            } else {
                if (structuredView1) structuredView1.classList.add('hidden');
                if (rawView1) rawView1.classList.remove('hidden');
            }

            // Cálculo de Badge de Confianza (Part 4)
            const conf = Math.round(results.confidence || 0);
            const updateBadge = (id) => {
                const badge = document.getElementById(id);
                if (badge) {
                    badge.textContent = `${conf}%`;
                    if (id === 'confidenceBadgeStep1') {
                        badge.style.display = 'inline-flex';
                        badge.style.color = 'white';
                        badge.style.background = 'transparent';
                        badge.style.padding = '0';
                        badge.style.fontSize = '13.5px';
                        badge.style.fontWeight = '800';
                        const parentGroup = document.getElementById('ocrHeaderResultGroup');
                        if (parentGroup) {
                            parentGroup.style.background = conf >= 85 ? '#10B981' : conf >= 60 ? '#F59E0B' : '#EF4444';
                            parentGroup.style.display = 'inline-flex';
                        }
                    } else {
                        badge.style.background = conf >= 85 ? '#10B981' : conf >= 60 ? '#F59E0B' : '#EF4444';
                        badge.style.display = 'inline-flex';
                        badge.style.color = 'white';
                        badge.style.padding = '4px 12px';
                        badge.style.borderRadius = '16px';
                        badge.style.fontSize = '14px';
                        badge.style.fontWeight = '700';
                    }
                }
            };
            
            updateBadge('confidenceBadge');
            updateBadge('confidenceBadgeStep1');

            // Cargar carpetas en el selector Material 3 Expressive (Google M3 Style)
            if (typeof window.initM3FolderDropdown === 'function' && !window.ocrM3FolderDropdown) {
                window.ocrM3FolderDropdown = window.initM3FolderDropdown({
                    wrapperId: 'ocrFolderWrapper',
                    triggerId: 'ocrFolderTrigger',
                    menuId: 'ocrFolderMenu',
                    itemsContainerId: 'ocrFolderItems',
                    selectId: 'ocrFolderSelect',
                    newFolderBoxId: 'ocrNewFolderBox',
                    newFolderInputId: 'ocrNewFolderCustomInput'
                });
            }

            if (window.db && window.db.getMyFolders) {
                window.db.getMyFolders().then(folders => {
                    if (window.ocrM3FolderDropdown) {
                        window.ocrM3FolderDropdown.setFolders(folders);
                    }
                    const select = document.getElementById('ocrFolderSelect');
                    if (select) {
                        const existingVal = (window.ocrM3FolderDropdown ? window.ocrM3FolderDropdown.getValue() : select.value) || '';
                        select.innerHTML = `
                            <option value="">Sin carpeta (Principal)</option>
                            ${folders.map(f => `<option value="${f}">${f}</option>`).join('')}
                            <option value="__NEW__">Crear nueva carpeta...</option>
                        `;
                        if (existingVal) {
                            if (window.ocrM3FolderDropdown) window.ocrM3FolderDropdown.setValue(existingVal);
                            select.value = existingVal;
                        }
                    }
                }).catch(() => {});
            }

            if (resultBody) resultBody.scrollIntoView({ behavior: 'smooth' });
        } else {
            this.stopCamera();
            const cameraState = document.getElementById('ocrCameraState');
            const loadingState = document.getElementById('ocrLoading');
            const resultState = document.getElementById('ocrResultState');
            if (cameraState) cameraState.style.display = 'none';
            if (loadingState) loadingState.style.display = 'none';
            
            if (resultState) {
                resultState.style.display = 'flex';
                


            }

            const nameInput = document.getElementById('ocrRecipeNameModal');
 // Corregido ID
            if (nameInput) nameInput.value = results.nombre || 'Nueva Receta OCR';
            const descModal = document.getElementById('ocrRecipeDescModal');
            if (descModal) descModal.value = results.descripcion || results.description || '';
            const extractedText = document.getElementById('extractedTextModal'); // Corregido ID
            if (extractedText) extractedText.value = results.texto || '';
        }
    }

    async handleGallery(file) {
        if (!file) return;
        this.stopCamera();
        this.close();

        if (typeof handleImageFile === 'function') {
            handleImageFile(file);
            return;
        }

        const reader = new FileReader();
        const imageDataUrl = await new Promise((resolve) => {
            reader.onload = e => resolve(e.target.result);
            reader.readAsDataURL(file);
        });
        this.stopCamera();
        const selectedLang = window.selectedOcrLang || 'eng';
        
        // v360: Update all possible preview IDs
        const previews = [
            document.getElementById('ocrProcessingPreview'),
            document.getElementById('ocrProcessingPreviewModal')
        ];
        previews.forEach(p => {
            if (p && imageDataUrl) p.src = imageDataUrl;
        });
        
        this.showProcessingState(imageDataUrl);
        try {
            const results = await window.ocrProcessor.processImage(file, m => this.updateProgress(m), { lang: selectedLang });

            if (results.success) {
                await new Promise(resolve => setTimeout(resolve, 700));
                this.showResults(results);
            }
            else throw new Error(results.error);
        } catch (error) { this.resetModal(); }

    }

    learnCorrections() { console.log("Sistema local no requiere fase de aprendizaje."); }
}

window.ocr = new OCRScanner();
