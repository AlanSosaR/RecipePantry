// js/profile.js
// Manager para la vista de perfil de usuario - v218
console.log('👤 [File] js/profile.js loaded (v218)');

class ProfileManager {
    constructor() {
        this.form = document.getElementById('profile-form');
        this.btnSave = document.getElementById('btn-save-profile');
        this.btnDeletePrefix = document.getElementById('btn-delete-prefix');

        this.fields = {
            prefix: document.getElementById('prefix'),
            customPrefixWrapper: document.getElementById('custom-prefix-wrapper'),
            customPrefixInput: document.getElementById('custom-prefix-input'),
            first_name: document.getElementById('first_name'),
            last_name: document.getElementById('last_name'),
            email: document.getElementById('email'),
            current_password: document.getElementById('current_password'),
            new_password: document.getElementById('new_password'),
            confirm_password: document.getElementById('confirm_password')
        };

        this.userCustomPrefixes = []; // Lista de nombres de prefijos creados por el lector
        this.staticPrefixes = [
            'Chef', 'Sous Chef', 'Cocinero', 'Panadero', 
            'Bartender', 'Sommelier', 'Barista', 
            'Pastelero', 'Pizzero'
        ];

        this.init();
    }

    async init() {
        // 1. Requerir auth
        const ok = await window.authManager.requireAuth();
        if (!ok) return;

        // 2. Cargar prefijos personalizados (Desactivado)

        // 3. Cargar datos del usuario y estadísticas rápidas
        this.loadUserData();
        this.loadQuickStats();

        // 4. Event Listeners
        if (this.btnSave) {
            this.btnSave.onclick = (e) => this.handleSave(e);
        }

        const avatarContainers = [
            document.getElementById('profile-hero-avatar'),
            document.getElementById('profile-hero-avatar-mobile')
        ].filter(Boolean);
        const avatarInput = document.getElementById('avatar-upload-input');
        if (avatarContainers.length > 0 && avatarInput) {
            avatarContainers.forEach(container => {
                container.addEventListener('click', () => avatarInput.click());
            });
            avatarInput.addEventListener('change', (e) => this.handleAvatarUpload(e));
        }

        // Custom Prefix blur logic
        if (this.fields.customPrefixInput) {
            this.fields.customPrefixInput.addEventListener('blur', () => this.handleCustomPrefixBlur());
            this.fields.customPrefixInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.handleCustomPrefixBlur();
                }
            });
        }

        // 5. Traducciones iniciales
        if (window.i18n) {
            window.i18n.applyLanguage(window.i18n.getLang());
        }

        console.log('👤 ProfileManager inicializado (v215)');
    }

    handleCurrentPasswordInput(value) {
        if (this.verifyTimeout) clearTimeout(this.verifyTimeout);
        
        const statusEl = document.getElementById('current-pass-status');
        const container = document.getElementById('current-pass-container');
        if (!statusEl) return;

        if (!value) {
            statusEl.textContent = '';
            if (container) container.classList.remove('verified');
            this.currentPasswordVerified = false;
            return;
        }

        statusEl.textContent = 'Verificando...';
        statusEl.style.color = '#bbb';
        if (container) container.classList.remove('verified');

        this.verifyTimeout = setTimeout(async () => {
            const res = await window.authManager.verifyCurrentPassword(value);
            if (res.success) {
                statusEl.textContent = '✓ Contraseña verificada';
                statusEl.style.color = '#10B981';
                if (container) container.classList.add('verified');
                this.currentPasswordVerified = true;
            } else {
                statusEl.textContent = '✗ Contraseña incorrecta';
                statusEl.style.color = '#EF4444';
                if (container) container.classList.remove('verified');
                this.currentPasswordVerified = false;
            }
        }, 1000);
    }

    handleNewPasswordInput(value) {
        const statusEl = document.getElementById('new-password-status');
        const container = document.getElementById('new-pass-container');
        if (!statusEl) return;
        
        if (!value) {
            statusEl.textContent = '';
            if (container) container.classList.remove('verified');
            return;
        }

        if (value.length < 6) {
            statusEl.textContent = '✗ Mínimo 6 caracteres';
            statusEl.style.color = '#EF4444';
            if (container) container.classList.remove('verified');
        } else {
            statusEl.textContent = '✓ Longitud válida';
            statusEl.style.color = '#10B981';
            if (container) container.classList.add('verified');
        }
        
        // Re-validar confirmación si hay algo
        this.handleConfirmPasswordInput(this.fields.confirm_password.value);
    }

    handleConfirmPasswordInput(value) {
        const statusEl = document.getElementById('confirm-password-status');
        const container = document.getElementById('confirm-pass-container');
        if (!statusEl) return;
        
        const newPass = this.fields.new_password.value;
        if (!value) {
            statusEl.textContent = '';
            if (container) container.classList.remove('verified');
            return;
        }

        if (value !== newPass) {
            statusEl.textContent = '✗ Las contraseñas no coinciden';
            statusEl.style.color = '#EF4444';
            if (container) container.classList.remove('verified');
        } else if (value.length >= 6) {
            statusEl.textContent = '✓ Las contraseñas coinciden';
            statusEl.style.color = '#10B981';
            if (container) container.classList.add('verified');
        } else {
             statusEl.textContent = '';
             if (container) container.classList.remove('verified');
        }
    }

    async loadCustomPrefixes() {
        // Eliminado
    }

    addOptionToGroup(group, value) {
        const newOption = document.createElement('option');
        newOption.value = value;
        newOption.text = value;
        
        // Insertar antes de la opción vacía
        const emptyOption = Array.from(group.children).find(opt => opt.value === "");
        if (emptyOption) {
            group.insertBefore(newOption, emptyOption);
        } else {
            group.appendChild(newOption);
        }
    }

    loadUserData() {
        const user = window.authManager.currentUser;
        if (!user) return;

        const prefix = user.prefix || 'Chef';
        
        // Si el prefijo actual es uno que no está en la lista estática ni en la de custom, 
        // lo agregamos temporalmente para que se vea seleccionado (por si viene de una versión anterior o compartida)
        if (!this.staticPrefixes.includes(prefix) && true) {
            const otherGroup = document.getElementById('custom-prefixes-group');
            if (otherGroup) this.addOptionToGroup(otherGroup, prefix);
        }

        if (this.fields.prefix) {
            this.fields.prefix.value = prefix;
            if (prefix) this.fields.prefix.classList.add('has-value');
            this.updateDeleteButtonVisibility();
        }

        if (this.fields.first_name) this.fields.first_name.value = user.first_name || '';
        if (this.fields.last_name) this.fields.last_name.value = user.last_name || '';
        if (this.fields.email) this.fields.email.value = user.email || '';

        this.updateProfileVisuals(user);
    }

    handlePrefixChange() {
        const select = this.fields.prefix;
        const wrapper = this.fields.customPrefixWrapper;
        const input = this.fields.customPrefixInput;

        if (select.value === "") {
            if (wrapper) wrapper.style.display = 'block';
            if (input) {
                input.value = "";
                input.focus();
            }
        } else {
            if (wrapper) wrapper.style.display = 'none';
        }
        
        this.updateDeleteButtonVisibility();
    }

    updateDeleteButtonVisibility() {
        if (!this.btnDeletePrefix || !this.fields.prefix) return;
        
        const currentVal = this.fields.prefix.value;
        // Solo mostrar botón de borrar si es un prefijo personalizado del usuario
        const isCustom = false;
        this.btnDeletePrefix.style.display = isCustom ? 'flex' : 'none';
    }

    handleCustomPrefixBlur() {
        const input = this.fields.customPrefixInput;
        const select = this.fields.prefix;
        const wrapper = this.fields.customPrefixWrapper;

        const newValue = input.value.trim();
        if (newValue) {
            let option = Array.from(select.options).find(opt => opt.value === newValue);
            if (!option) {
                const otherGroup = document.getElementById('custom-prefixes-group');
                if (otherGroup) this.addOptionToGroup(otherGroup, newValue);
            }
            select.value = newValue;
            if (wrapper) wrapper.style.display = 'none';
        }
    }

    async handleDeletePrefix() {
        // Eliminado
    }

    updateProfileVisuals(user) {
        // Actualizar avatar grande del perfil (Desktop y Mobile)
        const initialsElements = [
            document.getElementById('avatar-initials'),
            document.getElementById('avatar-initials-mobile')
        ].filter(Boolean);
        const imgElements = [
            document.getElementById('avatar-img'),
            document.getElementById('avatar-img-mobile')
        ].filter(Boolean);

        if (user.avatar_url) {
            imgElements.forEach(img => {
                img.src = user.avatar_url;
                img.style.display = 'block';
                img.style.opacity = '1';
            });
            initialsElements.forEach(init => init.style.display = 'none');
        } else {
            imgElements.forEach(img => img.style.display = 'none');
            const initials = ((user.first_name?.[0] || '') + (user.last_name?.[0] || '')).toUpperCase() || '??';
            initialsElements.forEach(init => {
                init.textContent = initials;
                init.style.display = 'block';
            });
        }

        // Sincronizar Hero moderno (nombre, título, email e idioma)
        const badgeEl = document.getElementById('profile-hero-badge');
        const nameEl = document.getElementById('profile-hero-name');
        const emailEl = document.getElementById('profile-hero-email');
        const langStatEl = document.getElementById('profile-stat-lang');

        if (badgeEl) badgeEl.textContent = user.prefix || 'Chef';
        if (nameEl) {
            const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
            nameEl.textContent = fullName || user.email || 'Chef';
        }
        if (emailEl) emailEl.textContent = user.email || '';
        if (langStatEl) {
            const lang = window.i18n ? window.i18n.getLang() : 'es';
            langStatEl.textContent = lang === 'en' ? 'English' : 'Español';
        }

        // Sincronizar con el sidebar si está presente (v201 fix)
        if (window.updateGlobalUserUI) {
            window.updateGlobalUserUI();
            // Re-sync after a short delay for safety in profile view
            setTimeout(() => window.updateGlobalUserUI(), 500);
        }
    }

    async loadQuickStats() {
        const recipesEl = document.getElementById('profile-stat-recipes');
        const foldersEl = document.getElementById('profile-stat-folders');
        if (!recipesEl && !foldersEl) return;

        try {
            if (window.db && typeof window.db.getMyRecipes === 'function') {
                const res = await window.db.getMyRecipes();
                const list = Array.isArray(res) ? res : (res?.recipes || []);
                if (recipesEl) {
                    recipesEl.textContent = String(list.length);
                }
            }
            if (window.db && typeof window.db.getMyFolders === 'function') {
                const foldersRes = await window.db.getMyFolders();
                const folders = Array.isArray(foldersRes) ? foldersRes : (foldersRes?.folders || []);
                if (foldersEl) {
                    foldersEl.textContent = String(folders.length);
                }
            }
        } catch (err) {
            console.warn('No se pudieron cargar estadísticas rápidas del perfil:', err);
        }
    }

    toggleQuickLanguage() {
        if (!window.i18n) return;
        const current = window.i18n.getLang ? window.i18n.getLang() : 'es';
        const next = current === 'en' ? 'es' : 'en';
        if (typeof window.i18n.setLang === 'function') {
            window.i18n.setLang(next);
        } else if (typeof window.i18n.applyLanguage === 'function') {
            localStorage.setItem('app_lang', next);
            window.i18n.applyLanguage(next);
        }
        const langStatEl = document.getElementById('profile-stat-lang');
        if (langStatEl) {
            langStatEl.textContent = next === 'en' ? 'English' : 'Español';
        }
    }

    async handleAvatarUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        const user = window.authManager.currentUser;
        if (!user) return;

        // Limpiar input
        e.target.value = '';

        // Previsualización inmediata (Desktop y Mobile)
        const imgElements = [
            document.getElementById('avatar-img'),
            document.getElementById('avatar-img-mobile')
        ].filter(Boolean);
        const initialsElements = [
            document.getElementById('avatar-initials'),
            document.getElementById('avatar-initials-mobile')
        ].filter(Boolean);
        
        if (imgElements.length > 0) {
            const previewUrl = URL.createObjectURL(file);
            imgElements.forEach(img => {
                img.src = previewUrl;
                img.style.display = 'block';
                img.style.opacity = '0.5';
            });
            initialsElements.forEach(init => init.style.display = 'none');
        }

        try {
            window.utils.showToast('Subiendo foto...', 'info');
            
            // 1. Borrar anterior
            if (user.avatar_url) {
                try {
                    const urlPath = user.avatar_url.split('?')[0];
                    const oldFileName = urlPath.split('/').pop();
                    if (oldFileName && oldFileName.includes(user.auth_user_id)) {
                        await window.supabaseClient.storage
                            .from('avatars')
                            .remove([oldFileName]);
                    }
                } catch (err) {}
            }

            // 2. Convertir a JPEG via canvas (resuelve HEIC, tamaño y content-type en iOS)
            const jpegBlob = await this._toJpegBlob(file, 1200, 0.85);

            // 3. Subir nueva
            const fileName = `${user.auth_user_id}_${Date.now()}.jpg`;
            const { error: uploadError } = await window.supabaseClient.storage
                .from('avatars')
                .upload(fileName, jpegBlob, {
                    cacheControl: '3600',
                    upsert: true,
                    contentType: 'image/jpeg'
                });

            if (uploadError) throw uploadError;
            
            // 4. URL
            const { data: { publicUrl } } = window.supabaseClient.storage
                .from('avatars')
                .getPublicUrl(fileName);
                
            user.avatar_url = publicUrl; 
            const res = await window.authManager.updateProfile({ avatar_url: publicUrl });
            if (!res.success) throw new Error(res.error);
            
            window.utils.showToast('Foto de perfil actualizada', 'success');
            this.updateProfileVisuals(window.authManager.currentUser);
        } catch (error) {
            console.error('Error uploading avatar:', error);
            window.utils.showToast('Error al subir la foto', 'error');
            this.updateProfileVisuals(user); 
        }
    }

    /** Convierte cualquier imagen (incluido HEIC de iPhone) a un Blob JPEG redimensionado */
    _toJpegBlob(file, maxSize = 1200, quality = 0.85) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const objectUrl = URL.createObjectURL(file);

            img.onload = () => {
                URL.revokeObjectURL(objectUrl);

                let { width, height } = img;
                if (width > maxSize || height > maxSize) {
                    if (width > height) {
                        height = Math.round((height * maxSize) / width);
                        width = maxSize;
                    } else {
                        width = Math.round((width * maxSize) / height);
                        height = maxSize;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob(
                    (blob) => blob ? resolve(blob) : reject(new Error('Canvas toBlob falló')),
                    'image/jpeg',
                    quality
                );
            };

            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('No se pudo leer la imagen'));
            };

            img.src = objectUrl;
        });
    }

    async handleSave(e) {
        e.preventDefault();

        const firstName = this.fields.first_name.value.trim();
        const lastName = this.fields.last_name.value.trim();
        const prefix = this.fields.prefix.value;
        const newPass = this.fields.new_password.value;
        const confirmPass = this.fields.confirm_password.value;

        if (!firstName) {
            window.utils.showToast('El nombre es obligatorio', 'error');
            return;
        }

        this.btnSave.disabled = true;
        const originalContent = this.btnSave.innerHTML;
        this.btnSave.innerHTML = '<span class="material-symbols-outlined animate-spin">sync</span> Guardando...';

        try {
            let profileUpdated = false;
            let passwordUpdated = false;

            const user = window.authManager.currentUser;
            if (firstName !== user.first_name || lastName !== user.last_name || prefix !== user.prefix) {
                const res = await window.authManager.updateProfile({
                    first_name: firstName,
                    last_name: lastName,
                    prefix: prefix
                });
                if (!res.success) throw new Error(res.error);
                profileUpdated = true;
                this.updateProfileVisuals(res.user);
            }

            if (newPass) {
                if (!this.currentPasswordVerified) {
                    throw new Error('Primero debes verificar tu contraseña actual');
                }
                if (newPass.length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres');
                if (newPass !== confirmPass) throw new Error('Las nuevas contraseñas no coinciden');

                const resPass = await window.authManager.updatePassword(newPass);
                if (!resPass.success) throw new Error(resPass.error);
                passwordUpdated = true;

                this.fields.new_password.value = '';
                this.fields.confirm_password.value = '';
                this.fields.current_password.value = '';
                const statusEl = document.getElementById('current-pass-status');
                if (statusEl) statusEl.textContent = '';
                this.currentPasswordVerified = false;
            }

            if (profileUpdated || passwordUpdated) {
                window.utils.showToast('Perfil actualizado correctamente', 'success');
            } else {
                window.utils.showToast('No se detectaron cambios', 'info');
            }
        } catch (error) {
            window.utils.showToast(error.message, 'error');
        } finally {
            this.btnSave.disabled = false;
            this.btnSave.innerHTML = originalContent;
        }
    }

    togglePass(inputId, iconElement) {
        const input = document.getElementById(inputId);
        const icon = iconElement.querySelector('.material-symbols-outlined');
        if (input.type === 'password') {
            input.type = 'text';
            icon.textContent = 'visibility_off';
        } else {
            input.type = 'password';
            icon.textContent = 'visibility';
        }
    }

    toggleSecurity() {
        const content = document.getElementById('security-content');
        const chevron = document.getElementById('security-chevron');
        if (content) {
            content.classList.toggle('expanded');
            if (chevron) {
                chevron.textContent = content.classList.contains('expanded') ? 'expand_less' : 'expand_more';
            }
        }
    }

    toggleOfflineSection() {
        const content = document.getElementById('offline-content');
        const chevron = document.getElementById('offline-chevron');
        if (content) {
            content.classList.toggle('expanded');
            if (chevron) {
                chevron.textContent = content.classList.contains('expanded') ? 'expand_less' : 'expand_more';
            }
            if (content.classList.contains('expanded')) {
                this.loadOfflineStatus();
            }
        }
    }

    async loadOfflineStatus() {
        const statusEl = document.getElementById('offline-status-text');
        if (!statusEl) return;
        try {
            if (window.localDB) {
                await window.localDB.init();
                const fullRecipes = await window.localDB.getAll('recipes_full');
                const completeCount = (fullRecipes || []).filter(r => Array.isArray(r.ingredients)).length;
                const indexRecipes = await window.localDB.getAll('recipes_index');
                const totalIndex = (indexRecipes || []).length;
                statusEl.innerHTML = `Disponibles offline: <strong style="color: #10B981;">${completeCount}</strong> de ${totalIndex || completeCount} recetas completas.`;
            } else {
                statusEl.textContent = 'Almacenamiento local listo.';
            }
        } catch (e) {
            statusEl.textContent = 'Almacenamiento local disponible.';
        }
    }

    async handleDownloadOffline() {
        if (!window.syncManager) {
            window.utils?.showToast?.('Sincronizador no disponible', 'error');
            return;
        }
        await window.syncManager.preloadOfflineRecipes({ silent: false });
        await this.loadOfflineStatus();
    }

    handleClearOffline() {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const confirmMsg = isEn 
            ? 'Free up offline storage on this device?' 
            : '¿Liberar el espacio de recetas en este dispositivo?';
        const actionBtn = isEn ? 'Liberar' : 'Liberar';
        const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

        const triggerAction = window.showActionToast || window.utils?.showActionToast;

        if (triggerAction) {
            triggerAction({
                message: confirmMsg,
                actionText: actionBtn,
                cancelText: cancelBtn,
                actionColor: '#EF4444',
                type: 'error',
                onConfirm: async () => {
                    await this._executeClearOffline();
                }
            });
        } else {
            this._executeClearOffline();
        }
    }

    async _executeClearOffline() {
        try {
            if (window.localDB) {
                await window.localDB.clear('recipes_full');
                localStorage.removeItem('recipepantry_initial_sync_completed');
                localStorage.removeItem('recipepantry_offline_prompt_dismissed');
                
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const msg = isEn ? 'Local storage freed successfully' : 'Espacio local liberado con éxito';
                if (window.utils && window.utils.showToast) {
                    window.utils.showToast(msg, 'success');
                } else if (window.showToast) {
                    window.showToast(msg, 'success');
                }
                
                await this.loadOfflineStatus();
            }
        } catch (err) {
            console.error('Error al limpiar caché:', err);
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            const errorMsg = isEn ? 'Error clearing local storage' : 'Error al liberar espacio local';
            if (window.utils && window.utils.showToast) {
                window.utils.showToast(errorMsg, 'error');
            } else if (window.showToast) {
                window.showToast(errorMsg, 'error');
            }
        }
    }
}

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
    window.profileManager = new ProfileManager();
});
