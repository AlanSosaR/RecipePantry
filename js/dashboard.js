// Lógica específica del Dashboard - v646
console.log('📄 [File] js/dashboard.js loaded (v646)');

class DashboardManager {
    escapeHTML(str) {
        if (!str) return '';
        return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    setFavFilter(type) {
        this.favFilterType = type;
        this.renderRecipesGrid(this.currentRecipes);
    }


    openMobileSearch() {
        const topBar = document.getElementById('mainTopBar');
        if (topBar && window.innerWidth <= 768) {
            topBar.classList.add('search-mobile-active');
            document.body.classList.add('search-view-active');
            const clearBtn = document.getElementById('clearSearch');
            const searchInput = document.getElementById('searchInput');
            if (clearBtn && searchInput) {
                clearBtn.classList.toggle('hidden', !searchInput.value.trim());
            }
            if (this.searchHistory && searchInput) {
                this.searchHistory.showSuggestions(searchInput.value.trim());
            }
        }
    }

    closeMobileSearch(e, clearText = false) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const isFromBackBtn = Boolean(e && (
            (e.currentTarget && e.currentTarget.id === 'btnSearchBack') ||
            (e.target && typeof e.target.closest === 'function' && e.target.closest('#btnSearchBack'))
        ));
        if (clearText || isFromBackBtn) {
            const searchInput = document.getElementById('searchInput');
            const clearBtn = document.getElementById('clearSearch');
            if (searchInput) {
                searchInput.value = '';
                searchInput.blur();
            }
            if (clearBtn) clearBtn.classList.add('hidden');
            if (this.currentView === 'allergens') {
                this.handleAllergenSearch('');
            } else if (this.currentView === 'menu') {
                if (window.restaurantMenu) window.restaurantMenu.setSearchQuery('');
            } else if (this.currentView === 'suppliers') {
                if (window.suppliersManager) window.suppliersManager.handleSearch('');
            } else if (this.currentView === 'tasks') {
                if (window.tasksManager) window.tasksManager.handleSearch('');
            } else if (this.currentView === 'help' && window.adminUsersManager) {
                if (window.adminUsersManager.isSuperAdmin()) window.adminUsersManager.handleSearch('');
            } else {
                this.loadRecipes({ search: '' });
            }
        }
        const topBar = document.getElementById('mainTopBar');
        if (topBar) {
            topBar.classList.remove('search-mobile-active');
        }
        document.body.classList.remove('search-view-active');
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.blur();
        }
        if (this.searchHistory) {
            this.searchHistory.hideSuggestions();
        }
    }

    handleSearchBack(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        this.closeMobileSearch(e, true);
    }

    clearSearchInput(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            searchInput.value = '';
            if (clearBtn) clearBtn.classList.add('hidden');
            if (this.currentView === 'allergens') {
                this.handleAllergenSearch('');
            } else if (this.currentView === 'menu') {
                if (window.restaurantMenu) window.restaurantMenu.setSearchQuery('');
            } else if (this.currentView === 'suppliers') {
                if (window.suppliersManager) window.suppliersManager.handleSearch('');
            } else if (this.currentView === 'tasks') {
                if (window.tasksManager) window.tasksManager.handleSearch('');
            } else {
                this.loadRecipes({ search: '' });
            }
            if (this.searchHistory) {
                this.searchHistory.showSuggestions('');
            }
            searchInput.focus();
        }
    }

    async loadFavoriteNotes() {
        try {
            const localFavNotes = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith('pantry_notes_cache_')) {
                    try {
                        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
                        if (Array.isArray(parsed)) {
                            parsed.forEach(n => {
                                if (n.is_favorite && !localFavNotes.some(x => x.id === n.id)) {
                                    localFavNotes.push(n);
                                }
                            });
                        }
                    } catch (_) {}
                }
            }

            try {
                const cached = JSON.parse(localStorage.getItem('rp_cached_fav_notes') || '[]');
                if (Array.isArray(cached) && cached.length > 0) {
                    this.favoriteNotes = cached.map(c => {
                        const fresh = localFavNotes.find(l => l.id === c.id);
                        return fresh ? { ...c, ...fresh } : c;
                    });
                } else if (localFavNotes.length > 0) {
                    this.favoriteNotes = localFavNotes;
                }
            } catch (e) {}

            if (!window.supabaseClient) return this.favoriteNotes || [];

            const { data, error } = await window.supabaseClient
                .from('notes')
                .select('id, title, content, type, color, is_pinned, is_favorite, updated_at, note_items(id, content, is_completed)')
                .eq('is_favorite', true)
                .order('updated_at', { ascending: false });

            if (!error && data) {
                this.favoriteNotes = data;
                localStorage.setItem('rp_cached_fav_notes', JSON.stringify(data));
                if (this.currentFolder === 'Favoritos') {
                    this.renderRecipesGrid(this.currentRecipes);
                }
            }
            return this.favoriteNotes || [];
        } catch (e) {
            console.warn('⚠️ Error al cargar notas favoritas:', e);
            return this.favoriteNotes || [];
        }
    }


    handleNoteClick(event, noteId) {
        if (event && event.target && event.target.closest('.col-actions, .col-checkbox, button')) return;
        const isDesktop = window.innerWidth >= 768;
        if (isDesktop) {
            this.openNoteInPanel(noteId);
            return;
        }
        window.location.href = `/nota-form?id=${encodeURIComponent(noteId)}&from=favoritos`;
    }

    async openNoteInPanel(noteId) {
        const container = document.getElementById('recipesGrid');
        const emptyState = document.getElementById('emptyState');
        if (!container) return;

        let note = (this.favoriteNotes || []).find(n => n.id === noteId);
        if (!note && window.supabaseClient) {
            try {
                const { data } = await window.supabaseClient
                    .from('notes')
                    .select('id, title, content, type, color, is_pinned, is_favorite, updated_at, note_items(id, content, is_completed)')
                    .eq('id', noteId)
                    .single();
                if (data) note = data;
            } catch (e) {}
        }

        if (!note) {
            window.location.href = `/nota-form?id=${encodeURIComponent(noteId)}&from=favoritos`;
            return;
        }

        const panelUrl = this.currentFolder ? `/?view=recipes&folder=${encodeURIComponent(this.currentFolder)}` : '/?view=recipes';
        history.pushState({ panelNote: noteId, folder: this.currentFolder }, '', panelUrl);

        this._panelPopstateHandler = () => {
            if (document.getElementById('panelDetailBody')) {
                this._closeDetailPanelInternal();
            }
        };
        window.addEventListener('popstate', this._panelPopstateHandler, { once: true });

        if (emptyState) emptyState.classList.add('hidden');
        const dashHeader = document.querySelector('.dashboard-header');
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.setProperty('display', 'none', 'important');
        }

        const breadcrumb = document.getElementById('folderBreadcrumb');
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }

        const suggestedCarousel = document.getElementById('suggestedCarouselSection');
        if (suggestedCarousel) suggestedCarousel.classList.add('hidden');

        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');
        if (this.closeFabMenu) this.closeFabMenu();

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const titleText = note.title && note.title.trim() ? note.title.trim() : (note.type === 'checklist' ? 'Lista sin título' : 'Nota sin título');
        const date = new Date(note.updated_at || note.created_at || Date.now()).toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        });

        let contentHtml = '';
        if (note.type === 'checklist') {
            const items = note.note_items || [];
            if (items.length === 0) {
                contentHtml = '<p style="color: var(--text-muted); font-style: italic;">(Sin elementos en la lista)</p>';
            } else {
                contentHtml = `
                    <div class="note-panel-checklist" style="display: flex; flex-direction: column; gap: 10px; margin-top: 16px;">
                        ${items.map(item => `
                            <div style="display: flex; align-items: center; gap: 10px; font-size: 15px; color: ${item.is_completed ? '#9ca3af' : 'var(--text-main, #1e293b)'}; ${item.is_completed ? 'text-decoration: line-through;' : ''}">
                                <span class="material-symbols-outlined" style="font-size: 20px; color: ${item.is_completed ? 'var(--primary, #10b981)' : '#9ca3af'}; font-variation-settings: 'FILL' ${item.is_completed ? 1 : 0};">
                                    ${item.is_completed ? 'check_box' : 'check_box_outline_blank'}
                                </span>
                                <span>${this.escapeHTML(item.content || '')}</span>
                            </div>
                        `).join('')}
                    </div>
                `;
            }
        } else {
            contentHtml = `
                <div class="note-panel-text-content" style="font-size: 15px; line-height: 1.6; color: var(--text-main, #1e293b); white-space: pre-wrap; margin-top: 16px;">
                    ${this.escapeHTML(note.content || '(Nota vacía)')}
                </div>
            `;
        }

        container.innerHTML = `
            <div class="pc-detail-panel note-detail-panel">
                <div class="pc-detail-topbar">
                    <button class="btn-back-circle-m3" id="btnPanelBack" onclick="window.dashboard.closeDetailPanel()" title="Volver">
                        <span class="material-symbols-outlined">arrow_back</span>
                    </button>
                    <div style="display:flex; gap:10px;" id="panelActionBtns">
                        <button class="m3-icon-btn active" id="panelBtnFavorite" title="Quitar de favoritos" style="color: var(--primary, #10B981);" onclick="window.dashboard.toggleFavoriteNoteFromDashboard('${note.id}'); window.dashboard.closeDetailPanel();">
                            <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' 1;">star</span>
                        </button>
                        <button class="m3-icon-btn" id="panelBtnEdit" title="Editar en Notas" onclick="window.location.href='/nota-form?id=${encodeURIComponent(note.id)}&from=favoritos'">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                    </div>
                </div>
                <div class="pc-detail-body" id="panelDetailBody" style="padding: 24px 28px; max-width: 800px; margin: 0 auto;">
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                        <span class="badge-folder-pill" style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: #b45309; background: #fef3c7; padding: 3px 10px; border-radius: 8px;">
                            <span class="material-symbols-outlined" style="font-size: 15px;">${note.type === 'checklist' ? 'check_box' : 'sticky_note_2'}</span>
                            <span>${note.type === 'checklist' ? (isEn ? 'Checklist Note' : 'Nota de lista') : (isEn ? 'Kitchen Note' : 'Nota de cocina')}</span>
                        </span>
                        <span style="font-size: 13px; color: var(--text-muted, #64748b);">• ${date}</span>
                    </div>
                    <h1 style="font-size: 26px; font-weight: 700; color: var(--text-main, #0f172a); margin: 0 0 16px 0; font-family: 'Poppins', sans-serif;">
                        ${this.escapeHTML(titleText)}
                    </h1>
                    <div class="note-panel-body-content" style="background: ${note.color && note.color !== 'transparent' ? note.color : '#f8fafc'}; padding: 20px; border-radius: 16px; border: 1px solid #e2e8f0;">
                        ${contentHtml}
                    </div>
                </div>
            </div>
        `;
    }

    async toggleFavoriteNoteFromDashboard(noteId) {
        try {
            const noteIndex = (this.favoriteNotes || []).findIndex(n => n.id === noteId);
            if (noteIndex !== -1) {
                this.favoriteNotes.splice(noteIndex, 1);
                localStorage.setItem('rp_cached_fav_notes', JSON.stringify(this.favoriteNotes));
            }
            if (window.supabaseClient) {
                await window.supabaseClient.from('notes').update({ is_favorite: false }).eq('id', noteId);
            }
            if (window.utils?.showToast) {
                window.utils.showToast(window.i18n ? 'Removed from favorites' : 'Nota eliminada de favoritos', 'success');
            }
            this.renderFolders();
            this.renderRecipesGrid(this.currentRecipes);
            this.updateTitleHeader();
        } catch (e) {
            console.warn('Error removing note from favorites:', e);
        }
    }

    renderNoteRow(note) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const date = new Date(note.updated_at || note.created_at || Date.now()).toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        });
        
        let displayTitle = '';
        if (note.title && note.title.trim()) {
            displayTitle = note.title.trim();
        } else if (note.content && note.content.trim()) {
            displayTitle = note.content.trim().split('\n')[0].slice(0, 50);
        } else if (note.type === 'checklist' && note.note_items && note.note_items.length > 0) {
            const firstItem = note.note_items.find(i => i.content && i.content.trim());
            displayTitle = firstItem ? firstItem.content.trim() : (isEn ? 'Untitled list' : 'Lista sin título');
        } else {
            displayTitle = isEn ? 'Untitled note' : 'Nota sin título';
        }

        const snippet = note.type === 'checklist' && (note.note_items || []).length > 0
            ? `${(note.note_items || []).length} ítems` 
            : '';

        return `
            <div class="file-row-m3 note-file-row" 
                 id="note-${note.id}"
                 role="option"
                 tabindex="0"
                 onclick="window.dashboard.handleNoteClick(event, '${note.id}')"
                 style="cursor: pointer;">
                
                <div class="col-checkbox" onclick="event.stopPropagation()"></div>

                <div class="col-icon">
                    <span class="material-symbols-outlined" style="font-size: 24px; color: #d97706;">${note.type === 'checklist' ? 'check_box' : 'sticky_note_2'}</span>
                </div>

                <div class="col-name text-ellipsis" style="display: flex; align-items: center; gap: 8px;">
                    <span class="recipe-name" style="font-weight: 600; font-size: 14px; color: var(--text-main, #0f172a); letter-spacing: -0.1px;">${this.escapeHTML(displayTitle)}</span>
                    ${snippet ? `<span style="font-size: 12px; color: #6b7280; margin-left: 4px;">• ${this.escapeHTML(snippet)}</span>` : ''}
                </div>

                <div class="col-access">
                    <span style="color: #4b5563; display: flex; align-items: center; gap: 4px;">
                        <span class="material-symbols-outlined" style="font-size: 17px;">edit_note</span>
                        ${note.type === 'checklist' ? (isEn ? 'Checklist' : 'Lista') : (isEn ? 'Text Note' : 'Nota de texto')}
                    </span>
                </div>

                <div class="col-date">${date}</div>

                <div class="col-actions">
                    <div class="row-actions-dropbox">
                        <button class="btn-icon-m3" title="${isEn ? 'Open note' : 'Abrir nota'}" onclick="event.stopPropagation(); window.dashboard.handleNoteClick(event, '${note.id}')">
                            <span class="material-symbols-outlined">open_in_new</span>
                        </button>
                        <button class="btn-icon-m3 active" 
                            title="Quitar de favoritos"
                            style="color: var(--primary, #10B981);"
                            onclick="event.stopPropagation(); window.dashboard.toggleFavoriteNoteFromDashboard('${note.id}')">
                            <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' 1;">star</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    constructor() {
        this.currentFilters = {};
        this.displayMode = 'list'; // Forzado a lista por solicitud de diseño
        this.currentView = localStorage.getItem('recipe_pantry_current_view') || 'recipes';
        this.currentRecipes = [];
        this.favoriteNotes = [];
        this.favFilterType = "all";
        this.isLoadingRecipes = true;
        this.hasLoadedInitialRecipes = false;
        this.selectedRecipeId = null;
        this.selectedRecipes = new Set();
        this.isSelectionMode = false;
        this.currentFolder = null;

        this.longPressTimer = null;
        this.ignoreNextClick = false;
        this.lastSelectedIndex = undefined;
        this.selectedSafeExclusions = new Set();
        this.activeDietaryProfile = null;
        this.showExcludedRecipes = false;
        this.safeFilterDropdownOpen = false;
        this.safeRecipesDropdownOpen = false;
        this.excludedRecipesDropdownOpen = false;

        // Cierre de dropdowns y selección al hacer click fuera
        document.addEventListener('click', (e) => {
            const allergenSplit = document.getElementById('allergenFilterSplitWrapper');
            if (allergenSplit && !allergenSplit.contains(e.target)) {
                const dd = document.getElementById('safeAllergenDropdown');
                if (dd && !dd.classList.contains('hidden')) {
                    dd.classList.add('hidden');
                    this.safeFilterDropdownOpen = false;
                    const arrow = allergenSplit.querySelector('.arrow-icon');
                    if (arrow) arrow.classList.remove('open');
                }
            }
            const safeSplit = document.getElementById('safeRecipesSplitWrapper');
            if (safeSplit && !safeSplit.contains(e.target)) {
                const dd = document.getElementById('safeRecipesDropdown');
                if (dd && !dd.classList.contains('hidden')) {
                    dd.classList.add('hidden');
                    this.safeRecipesDropdownOpen = false;
                }
            }
            const excludedSplit = document.getElementById('excludedRecipesSplitWrapper');
            if (excludedSplit && !excludedSplit.contains(e.target)) {
                const dd = document.getElementById('excludedRecipesDropdown');
                if (dd && !dd.classList.contains('hidden')) {
                    dd.classList.add('hidden');
                    this.excludedRecipesDropdownOpen = false;
                }
            }

            // Atajo de teclado: Escape cancela la selección si no hay modales abiertos
            window.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.isSelectionMode) {
                    const anyModalOpen = document.querySelector('.modal-overlay:not(.hidden)');
                    if (!anyModalOpen) {
                        this.clearSelection();
                    }
                }
            });
        });
    }

    // Mantener para compatibilidad con cachés viejas que aún llamen a esta función
    prefetchRecipe(id) {
        // No-op - El nuevo SyncManager maneja esto de forma global
    }

    setupOfflineIndicator() {
        // No-op - El indicador global ahora se gestiona de forma pasiva o se ha eliminado
    }

    getLoadingTextForCurrentView() {
        const urlParams = new URLSearchParams(window.location.search);
        const currentView = this.currentView || urlParams.get("view") || localStorage.getItem("recipe_pantry_current_view") || "recipes";
        const hasSupplier = Boolean(urlParams.get("supplier") || (window.suppliersManager && window.suppliersManager.selectedSupplierDetailId));
        const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === "en";

        if (currentView === "suppliers") {
            return hasSupplier 
                ? (isEn ? "Loading supplier..." : "Cargando proveedor...") 
                : (isEn ? "Loading suppliers..." : "Cargando proveedores...");
        }
        if (currentView === "menu") {
            return isEn ? "Loading menu..." : "Cargando menú...";
        }
        if (currentView === "tasks") {
            return isEn ? "Loading to-do..." : "Cargando por hacer...";
        }
        if (currentView === "favorites") {
            return isEn ? "Loading favorites..." : "Cargando favoritos...";
        }
        if (currentView === "shared") {
            return isEn ? "Loading shared..." : "Cargando compartidas...";
        }
        if (currentView === "allergens") {
            return isEn ? "Loading allergens..." : "Cargando alérgenos...";
        }
        if (currentView === "help" || currentView === "settings") {
            return isEn ? "Loading settings..." : "Cargando ajustes...";
        }
        return isEn ? "Loading recipes..." : "Cargando recetas...";
    }

    async init() {
        try {
            console.log('%c🚀 Dashboard Inicializado (Recipe Pantry Premium)', 'color: #10B981; font-weight: bold;');

            // 0. Parsear vista y carpeta de inmediato (sincrónicamente antes de cualquier await)
            const urlParams = new URLSearchParams(window.location.search);
            let viewParam = urlParams.get('view');
            const rawHash = (window.location.hash || '').replace('#', '').toLowerCase();
            if (!viewParam && ['help', 'settings', 'shared', 'favorites', 'allergens', 'menu', 'suppliers', 'tasks'].includes(rawHash)) {
                viewParam = rawHash;
            }
            if (viewParam === 'settings') viewParam = 'help';
            if (viewParam === 'favorites') { viewParam = 'recipes'; this.currentFolder = 'Favoritos'; }
            if (viewParam && ['recipes', 'favorites', 'shared', 'help', 'allergens', 'menu', 'suppliers', 'tasks'].includes(viewParam)) {
                this.currentView = viewParam;
            }

            // Sincronizar texto de carga inicial contextual según la vista activa
            const initialLoadingText = this.getLoadingTextForCurrentView();
            document.querySelectorAll('.m3-loading-text').forEach(el => {
                el.textContent = initialLoadingText;
            });

            if (this.currentView === 'recipes') {
                const folderParam = urlParams.get('folder');
                const sessionFolder = sessionStorage.getItem('rp_current_folder');
                if (folderParam) {
                    this.currentFolder = decodeURIComponent(folderParam).trim();
                } else if (sessionFolder && window.location.search.includes('folder=')) {
                    this.currentFolder = sessionFolder.trim();
                } else {
                    this.currentFolder = null; // siempre resetear al root si no hay param
                }
            }

            // Aplicar de inmediato el estado visual de la carpeta (oculta header general "Mis Recetas" y muestra el breadcrumb)
            this.renderFolders();

            // ⚡ CARGA INMEDIATA A 0 MILISEGUNDOS DESDE LOCALDB (IndexedDB)
            // Renderiza instantáneamente las recetas y carpetas locales sin bloquearse por autenticación o Supabase
            if (window.localDB && ['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                window.localDB.getAll('recipes_index').then(cachedRecipes => {
                    if (Array.isArray(cachedRecipes) && cachedRecipes.length > 0) {
                        this.currentRecipes = cachedRecipes;
                        this.hasLoadedInitialRecipes = true;
                        this.renderFolders();
                        this.renderRecipesGrid(this.currentRecipes);
                        this.updateTitleHeader();
                    }
                }).catch(() => {});
            }

            // 1. Verificar autenticación silenciosamente
            const isAuthenticated = await window.authManager.checkAuth();

            // Inicializar notificaciones en paralelo (no bloquea recetas)
            if (isAuthenticated && window.notificationManager) {
                window.notificationManager.init(); // fire-and-forget
            }

            // Sincronizar restaurante con el usuario validado de inmediato
            if (isAuthenticated && window.restaurantMenu) {
                window.restaurantMenu.syncFromSupabase();
            }

            const landingEl = document.getElementById('landing-section');
            const dashboardEl = document.getElementById('dashboard-app');

            if (!isAuthenticated) {
                console.log('💡 Modo Landing: Usuario no detectado');
                if (landingEl) landingEl.classList.remove('hidden');
                if (dashboardEl) dashboardEl.classList.add('hidden');
                return;
            }

            const appVersionString = 'v473';
            console.log(`%cRecipe Pantry Dashboard init - ${appVersionString} - stable release`, 'color: #10B981; font-weight: bold;');
            document.documentElement.setAttribute('data-auth-likely', 'true');
            if (landingEl) landingEl.classList.add('hidden');
            if (dashboardEl) dashboardEl.classList.remove('hidden');

            // Actualizar datos de usuario en la UI
            this.updateUserUI();

            // Mostrar snackbar de bienvenida personalizado al iniciar sesión
            const welcomeMsg = sessionStorage.getItem('rp_welcome_message');
            if (welcomeMsg) {
                sessionStorage.removeItem('rp_welcome_message');
                setTimeout(() => {
                    if (window.utils?.showToast) {
                        window.utils.showToast(welcomeMsg, 'success', 3500);
                    } else if (window.showToast) {
                        window.showToast(welcomeMsg, 'success');
                    }
                }, 600);
            }

            this.currentOffset = 0;
            if (!this.selectedRecipes) this.selectedRecipes = new Set();
            this.isSelectionMode = false;

            console.log(`📦 Cargando vista: ${this.currentView}...`);
            const activeNavItem = document.querySelector(`.nav-item[data-view="${this.currentView}"]`);
            this.switchView(this.currentView, activeNavItem);

            console.log('✨ Dashboard listo');

            this.setupEventListeners();

            // Sincronizar navegación atrás/adelante del navegador (0ms garantizados)
            window.addEventListener('popstate', async (e) => {
                const p = new URLSearchParams(window.location.search);
                const v = p.get('view') || 'recipes';
                const f = p.get('folder') ? decodeURIComponent(p.get('folder')).trim() : null;
                if (v && v !== this.currentView) {
                    const nav = document.querySelector(`.nav-item[data-view="${v}"]`);
                    this.switchView(v, nav);
                }
                this.currentFolder = f;
                this.clearSelection();
                this.renderFolders();

                // ⚡ Sincronización instantánea a 0ms con base de datos local
                if (window.localDB && ['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                    try {
                        const localRecipes = await window.localDB.getAll('recipes_index');
                        if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                            this.currentRecipes = localRecipes;
                        }
                    } catch (err) {}
                }
                if (this.hasLoadedInitialRecipes || (this.currentRecipes && this.currentRecipes.length > 0)) {
                    this.renderRecipesGrid(this.currentRecipes);
                }
                this.updateTitleHeader();
            });

            // Al restaurar la página desde la caché del navegador o volver atrás (pageshow)
            window.addEventListener('pageshow', async (event) => {
                this.closeMobileSearch();
                const p = new URLSearchParams(window.location.search);
                const urlFolder = p.get('folder') ? decodeURIComponent(p.get('folder')).trim() : null;
                const sessionFolder = sessionStorage.getItem('rp_current_folder');
                const f = urlFolder || sessionFolder || null;

                if (this.currentView === 'recipes') {
                    this.currentFolder = f || null;
                    this.clearSelection();
                    this.renderFolders();
                }

                // ⚡ Recarga INMEDIATA a 0ms desde la caché local (IndexedDB)
                // Se ejecuta SIEMPRE al volver atrás, sin depender de flags de persisted ni esperar a la red
                if (window.localDB && ['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                    try {
                        console.log('⚡ Retorno a dashboard (pageshow): sincronizando caché local a 0ms');
                        const localRecipes = await window.localDB.getAll('recipes_index');
                        if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                            this.currentRecipes = localRecipes;
                            this.renderFolders();
                            this.renderRecipesGrid(this.currentRecipes);
                            this.updateTitleHeader();
                        }
                    } catch (err) {
                        console.warn('Error en pageshow local sync:', err);
                    }
                }
            });

            // Sincronización instantánea ante mutaciones en otras pestañas o páginas (0ms)
            window.addEventListener('storage', async (e) => {
                if (e.key === 'rp_recipe_mutation') {
                    console.log('⚡ Mutación de receta detectada en storage, recargando a 0ms');
                    if (window.localDB && ['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                        try {
                            const localRecipes = await window.localDB.getAll('recipes_index');
                            if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                                this.currentRecipes = localRecipes;
                                this.renderFolders();
                                this.renderRecipesGrid(this.currentRecipes);
                                this.updateTitleHeader();
                            }
                        } catch (err) {}
                    }
                }
            });

            document.addEventListener('visibilitychange', async () => {
                if (document.visibilityState === 'visible') {
                    const rawMutation = localStorage.getItem('rp_recipe_mutation');
                    let mutTs = 0;
                    if (rawMutation) {
                        try {
                            const parsed = JSON.parse(rawMutation);
                            mutTs = Number(parsed.timestamp || parsed) || 0;
                        } catch {
                            mutTs = Number(rawMutation) || 0;
                        }
                    }

                    if (mutTs > (this._lastRenderMutationTime || 0)) {
                        this._lastRenderMutationTime = mutTs;
                        console.log('⚡ Visibilidad activa con mutación pendiente, recargando a 0ms');
                        if (window.localDB && ['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                            try {
                                const localRecipes = await window.localDB.getAll('recipes_index');
                                if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                                    this.currentRecipes = localRecipes;
                                    this.renderFolders();
                                    this.renderRecipesGrid(this.currentRecipes);
                                    this.updateTitleHeader();
                                }
                            } catch (err) {}
                        }
                    }
                }
            });

            // Check for deep link in hash
            this.checkDeepLink();

            // Comprobar si hay una receta compartida pendiente de guardar desde la URL
            const saveSharedRecipeId = urlParams.get('saveSharedRecipe');
            if (saveSharedRecipeId) {
                const notifId = urlParams.get('notifId') || '';
                const recName = urlParams.get('recipeName') ? decodeURIComponent(urlParams.get('recipeName')) : '';
                const cleanUrl = window.location.pathname;
                window.history.replaceState({}, '', cleanUrl);
                setTimeout(() => {
                    this.openSaveSharedRecipeModal(notifId, saveSharedRecipeId, recName);
                }, 400);
            }

            // 3. Persistencia de almacenamiento (Evitar que el navegador limpie caches)
            this.requestPersistence();

            // 4. Pull to Refresh (v225)
            this.initPullToRefresh();
        } catch (error) {
            console.error('❌ Error crítico en Dashboard.init:', error);
            const landingEl = document.getElementById('landing-section');
            if (landingEl) landingEl.classList.remove('hidden');
        }
    }

    initPullToRefresh() {
        // Container must be the scrollable main content
        const container = document.querySelector('.main-content');
        if (!container) return;

        let startY = 0;
        let pulling = false;
        const threshold = 70;
        
        // Remove old ptr-indicator if exists
        const oldPtr = document.getElementById('ptr-indicator');
        if (oldPtr) oldPtr.remove();

        // Create subtle Material 3 Expressive pull-to-refresh skeleton pill indicator (no spinner wheel)
        const ptrIndicator = document.createElement('div');
        ptrIndicator.id = 'ptr-indicator';
        ptrIndicator.innerHTML = `
            <div class="ptr-m3-wrapper" style="transform: scale(0); opacity: 0; transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); background: var(--surface, #FFFFFF); border: 1px solid var(--border, #E2E8F0); border-radius: 9999px; padding: 8px 16px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08); display: flex; align-items: center; gap: 8px;">
                <div class="m3-skeleton m3-skeleton-pill" style="width: 18px; height: 10px;"></div>
                <div class="m3-skeleton m3-skeleton-pill" style="width: 68px; height: 10px;"></div>
            </div>
        `;
        ptrIndicator.style.cssText = `
            position: absolute;
            top: 16px;
            left: 0;
            width: 100%;
            height: 52px;
            display: flex;
            align-items: center;
            justify-content: center;
            transform: translateY(-80px);
            transition: transform 0.25s cubic-bezier(0.2, 0, 0, 1), opacity 0.2s ease;
            z-index: 1000;
            opacity: 0;
            pointer-events: none;
        `;
        container.prepend(ptrIndicator);

        container.addEventListener('touchstart', (e) => {
            if (container.scrollTop === 0) {
                startY = e.touches[0].pageY;
                pulling = true;
            } else {
                pulling = false;
            }
        }, { passive: true });

        container.addEventListener('touchmove', (e) => {
            if (!pulling) return;
            const y = e.touches[0].pageY;
            const diff = y - startY;

            if (diff > 0 && container.scrollTop === 0) {
                const translateY = Math.min(-80 + (diff * 1.2), 24);
                const scale = Math.min(Math.max(diff / threshold, 0.1), 1);

                ptrIndicator.style.transform = `translateY(${translateY}px)`;
                ptrIndicator.style.opacity = Math.min(diff / 24, 1);
                
                const wrapper = ptrIndicator.querySelector('.ptr-m3-wrapper');
                if (wrapper) {
                    wrapper.style.transform = `scale(${scale})`;
                    wrapper.style.opacity = Math.min(diff / 20, 1);
                }
            } else {
                pulling = false;
                this.resetPTR(ptrIndicator);
            }
        }, { passive: true });

        container.addEventListener('touchend', async (e) => {
            if (!pulling) return;
            const y = e.changedTouches[0].pageY;
            const diff = y - startY;

            if (diff > threshold) {
                console.log('🔄 Pull to Refresh: Full-screen M3 Expressive Skeleton Sync');
                this.resetPTR(ptrIndicator);
                this.showFullPageSkeleton();

                const minDuration = new Promise(resolve => setTimeout(resolve, 450));
                try {
                    if (this.currentView === 'users' && window.adminUsersManager) {
                        await window.adminUsersManager.loadUsers();
                    } else {
                        if (window.syncManager) {
                            await window.syncManager.syncQueue({ silent: true });
                        }
                        await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
                        if (window.checkAppUpdate) {
                            await window.checkAppUpdate();
                        }
                    }
                    await minDuration;
                } catch (err) {
                    console.error('Error in pull-to-refresh action:', err);
                    await minDuration;
                } finally {
                    this.hideFullPageSkeleton();
                }
            } else {
                this.resetPTR(ptrIndicator);
            }
            pulling = false;
        }, { passive: true });
    }

    showFullPageSkeleton() {
        const existing = document.getElementById('m3PageSkeletonOverlay');
        if (existing) existing.remove();

        const view = (this.currentView || 'recipes').toLowerCase();
        const bodyVariant = view === 'suppliers' ? 'suppliers' : (view === 'notes' ? 'notes' : (view === 'tasks' ? 'tasks' : (view === 'users' ? 'users' : 'recipes')));
        const innerGrid = window.utils && window.utils.getSkeletonHtml
            ? window.utils.getSkeletonHtml(bodyVariant, bodyVariant === 'recipes' ? 8 : 6)
            : '';

        const overlay = document.createElement('div');
        overlay.id = 'm3PageSkeletonOverlay';
        overlay.className = 'm3-page-skeleton-overlay';
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'polite');
        overlay.setAttribute('aria-label', 'Actualizando...');

        // Mantener el header real visible y estable (M3 Expressive Stable Layouts)
        const headerEl = document.querySelector('.top-header, .topbar, .mobile-header, header');
        if (headerEl) {
            const rect = headerEl.getBoundingClientRect();
            if (rect.bottom > 0 && rect.bottom < 160) {
                overlay.style.top = `${Math.ceil(rect.bottom)}px`;
            }
        }
        const mainEl = document.querySelector('.main-content');
        if (mainEl) {
            const mRect = mainEl.getBoundingClientRect();
            if (mRect.left > 0) {
                overlay.style.left = `${Math.floor(mRect.left)}px`;
            }
        }

        overlay.innerHTML = `
            <div class="m3-page-skeleton-body" aria-hidden="true">
                <div class="m3-skeleton m3-skeleton-title" style="width: 140px; height: 22px;"></div>
                ${bodyVariant === 'recipes' ? `
                    <div class="m3-page-skeleton-folders">
                        <div class="m3-page-skeleton-folder-chip">
                            <div class="m3-skeleton" style="width: 38px; height: 38px; border-radius: 10px;"></div>
                            <div style="flex: 1;"><div class="m3-skeleton m3-skeleton-text" style="width: 72%; height: 13px;"></div><div class="m3-skeleton m3-skeleton-text" style="width: 52%; height: 10px; margin-top: 6px;"></div></div>
                        </div>
                        <div class="m3-page-skeleton-folder-chip">
                            <div class="m3-skeleton" style="width: 38px; height: 38px; border-radius: 10px;"></div>
                            <div style="flex: 1;"><div class="m3-skeleton m3-skeleton-text" style="width: 64%; height: 13px;"></div><div class="m3-skeleton m3-skeleton-text" style="width: 46%; height: 10px; margin-top: 6px;"></div></div>
                        </div>
                        <div class="m3-page-skeleton-folder-chip">
                            <div class="m3-skeleton" style="width: 38px; height: 38px; border-radius: 10px;"></div>
                            <div style="flex: 1;"><div class="m3-skeleton m3-skeleton-text" style="width: 78%; height: 13px;"></div><div class="m3-skeleton m3-skeleton-text" style="width: 50%; height: 10px; margin-top: 6px;"></div></div>
                        </div>
                        <div class="m3-page-skeleton-folder-chip">
                            <div class="m3-skeleton" style="width: 38px; height: 38px; border-radius: 10px;"></div>
                            <div style="flex: 1;"><div class="m3-skeleton m3-skeleton-text" style="width: 58%; height: 13px;"></div><div class="m3-skeleton m3-skeleton-text" style="width: 48%; height: 10px; margin-top: 6px;"></div></div>
                        </div>
                    </div>
                ` : ''}
                ${innerGrid}
            </div>
        `;
        document.body.classList.add('is-page-refreshing');
        document.body.appendChild(overlay);
    }

    hideFullPageSkeleton() {
        document.body.classList.remove('is-page-refreshing');
        const overlay = document.getElementById('m3PageSkeletonOverlay');
        if (!overlay) return;
        overlay.classList.add('is-hiding');
        setTimeout(() => overlay.remove(), 260);
    }

    resetPTR(indicator) {
        if (!indicator) return;
        indicator.classList.remove('ptr-loading');
        indicator.style.transform = 'translateY(-80px)';
        indicator.style.opacity = '0';
        const wrapper = indicator.querySelector('.ptr-m3-wrapper');
        if (wrapper) {
            wrapper.style.transform = 'scale(0)';
            wrapper.style.opacity = '0';
        }
    }

    updateUserUI() {
        if (window.updateGlobalUserUI) {
            window.updateGlobalUserUI();
        }
    }

    setupEventListeners() {
        // En desktop, si se hace scroll sobre cabeceras fijas (top-bar, carrusel, cabecera de tabla), reenviar a la lista de recetas
        const mainContent = document.querySelector('.main-content');
        if (mainContent) {
            mainContent.addEventListener('wheel', (e) => {
                if (window.innerWidth >= 1024) {
                    const listBody = document.querySelector('.recipe-list-body');
                    if (listBody && !listBody.contains(e.target)) {
                        listBody.scrollTop += e.deltaY;
                    }
                }
            }, { passive: true });
        }

        // Buscador
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        const searchWrapper = document.getElementById('searchWrapper');

        if (searchInput) {
            this.searchHistory = new SearchHistory(this);

            let timeout;
            searchInput.addEventListener('input', (e) => {
                const query = e.target.value.trim();

                // Toggle clear button visibility
                if (clearBtn) {
                    clearBtn.classList.toggle('hidden', query.length === 0);
                }

                clearTimeout(timeout);
                timeout = setTimeout(() => {
                    if (this.currentView === 'allergens') {
                        this.handleAllergenSearch(query);
                    } else if (this.currentView === 'menu') {
                        if (window.restaurantMenu) {
                            window.restaurantMenu.setSearchQuery(query);
                        }
                    } else if (this.currentView === 'help') {
                        if (window.adminUsersManager && window.adminUsersManager.isSuperAdmin()) {
                            window.adminUsersManager.handleSearch(query);
                        }
                    } else if (this.currentView === 'suppliers') {
                        if (window.suppliersManager) {
                            window.suppliersManager.handleSearch(query);
                        }
                    } else if (this.currentView === 'tasks') {
                        if (window.tasksManager) {
                            window.tasksManager.handleSearch(query);
                        }
                    } else {
                        this.loadRecipes({ search: query });
                    }
                }, 200);

                // En móvil: actualizar sugerencias / resultados en vivo para la vista activa
                if (this.searchHistory) {
                    this.searchHistory.showSuggestions(query);
                }
            });

            searchInput.addEventListener('focus', () => {
                this.openMobileSearch();
                if (this.searchHistory) {
                    this.searchHistory.showSuggestions(searchInput.value.trim());
                }
            });

            searchInput.addEventListener('click', () => {
                if (window.innerWidth <= 768) {
                    this.openMobileSearch();
                }
                if (this.searchHistory) {
                    this.searchHistory.showSuggestions(searchInput.value.trim());
                }
            });

            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    this.handleSearchBack(e);
                } else if (e.key === 'Enter') {
                    const q = searchInput.value.trim();
                    if (this.currentView === 'menu' && window.restaurantMenu) {
                        window.restaurantMenu.setSearchQuery(q);
                        this.closeMobileSearch();
                    } else if (this.currentView === 'suppliers' && window.suppliersManager) {
                        window.suppliersManager.handleSearch(q);
                        this.closeMobileSearch();
                    } else if (this.currentView === 'allergens') {
                        this.handleAllergenSearch(q);
                        this.closeMobileSearch();
                    } else if (this.currentView === 'tasks' && window.tasksManager) {
                        window.tasksManager.handleSearch(q);
                        this.closeMobileSearch();
                    } else if (this.currentView === 'help' && window.adminUsersManager) {
                        if (window.adminUsersManager.isSuperAdmin()) {
                            window.adminUsersManager.handleSearch(q);
                        }
                        this.closeMobileSearch();
                    } else {
                        this.loadRecipes({ search: q });
                    }
                }
            });

            if (searchWrapper) {
                searchWrapper.addEventListener('click', (e) => {
                    if (window.innerWidth <= 768) {
                        if (e.target.closest('#btnSearchBack') || e.target.closest('#clearSearch')) return;
                        this.openMobileSearch();
                        searchInput.focus();
                    }
                });
            }

            // Close suggestions when clicking outside
            document.addEventListener('click', (e) => {
                const topBar = document.getElementById('mainTopBar');
                if (topBar && topBar.classList.contains('search-mobile-active')) {
                    if (!topBar.contains(e.target)) {
                        this.closeMobileSearch();
                    }
                }
                if (searchWrapper && !searchWrapper.contains(e.target)) {
                    this.searchHistory.hideSuggestions();
                }
            });

            if (clearBtn) {
                clearBtn.addEventListener('click', () => {
                    searchInput.value = '';
                    clearBtn.classList.add('hidden');
                    if (this.currentView === 'allergens') {
                        this.handleAllergenSearch('');
                    } else if (this.currentView === 'menu') {
                        if (window.restaurantMenu) {
                            window.restaurantMenu.setSearchQuery('');
                        }
                    } else if (this.currentView === 'suppliers') {
                        if (window.suppliersManager) {
                            window.suppliersManager.handleSearch('');
                        }
                    } else if (this.currentView === 'tasks') {
                        if (window.tasksManager) {
                            window.tasksManager.handleSearch('');
                        }
                    } else {
                        this.loadRecipes({ search: '' });
                    }
                    if (this.searchHistory) {
                        this.searchHistory.showSuggestions('');
                    }
                    searchInput.focus();
                });
            }
        }

        // Navegación Sidebar Desktop
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const view = item.dataset.view;
                console.log(`🖱️ Click en nav-item: ${view}`);
                if (view) {
                    e.preventDefault();
                    this.switchView(view, item);
                    if (window.innerWidth < 1024) {
                        this.toggleSidebar(false);
                    }
                }
            });
        });

        const overlay = document.getElementById('sidebar-overlay');
        if (overlay) {
            overlay.addEventListener('click', () => this.toggleSidebar(false));
        }

        // Listener para actualizaciones (Cache-First Revalidation & Mutaciones 0ms)
        window.addEventListener('recipes-index-updated', async (e) => {
            console.log('🔄 Índice de recetas actualizado');
            if (e.detail && Array.isArray(e.detail) && e.detail.length > 0) {
                if (e.detail.length > 1 || !this.currentRecipes) {
                    this.currentRecipes = e.detail;
                } else {
                    const single = e.detail[0];
                    if (this.currentRecipes) {
                        const idx = this.currentRecipes.findIndex(r => r.id === single.id);
                        if (idx >= 0) {
                            this.currentRecipes[idx] = { ...this.currentRecipes[idx], ...single };
                        } else {
                            this.currentRecipes.unshift(single);
                        }
                    } else {
                        this.currentRecipes = [single];
                    }
                }
            } else if (window.localDB) {
                this.currentRecipes = await window.localDB.getAll('recipes_index') || [];
            }
            if (['recipes', 'favorites', 'shared'].includes(this.currentView)) {
                this.renderFolders();
                if (this.hasLoadedInitialRecipes || (this.currentRecipes && this.currentRecipes.length > 0)) {
                    this.renderRecipesGrid(this.currentRecipes);
                }
            }
        });

        // Listener para cambios de carpetas privadas
        window.addEventListener('folders-updated', () => {
            if (this.currentView === 'recipes') {
                this.renderFolders();
            }
        });

        // Cerrar menú estilo Dropbox o FAB menu al hacer click fuera
        document.addEventListener('click', (e) => {
            const menu = document.getElementById('newDropboxMenu');
            if (menu && !menu.classList.contains('hidden')) {
                const wrapper = document.querySelector('.dropbox-new-wrapper');
                if (!wrapper || !wrapper.contains(e.target)) {
                    menu.classList.add('hidden');
                }
            }
            if (!e.target.closest('#m3FabMenuContainer')) {
                this.closeFabMenu();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeFabMenu();
                this.closeNewDropboxMenu();
            }
        });
    }

    toggleSidebar(forceState = null) {
        const isOpen = document.getElementById('main-sidebar')?.classList.contains('active');
        const shouldOpen = forceState !== null ? forceState : !isOpen;
        if (window.toggleSidebar) {
            window.toggleSidebar(shouldOpen);
        }
    }

    toggleSlimSidebar() {
        if (window.toggleSlimSidebar) {
            window.toggleSlimSidebar();
        } else {
            const sidebar = document.getElementById('main-sidebar');
            if (sidebar) {
                sidebar.classList.toggle('sidebar--slim');
            }
        }
    }


    toggleDetailsSidebar(forceState = null) {
        const sidebar = document.getElementById('details-sidebar');
        if (!sidebar) return;

        const isOpen = sidebar.classList.contains('active');
        const shouldOpen = forceState !== null ? forceState : !isOpen;

        if (shouldOpen) {
            sidebar.classList.add('active');
        } else {
            sidebar.classList.remove('active');
            this.selectedRecipeId = null;
            this.updateSelectionUI();
        }
    }


    switchView(view, activeItem) {
        if (view === 'favorites') { this.currentFolder = 'Favoritos'; this.switchView('recipes'); return; }
        console.log(`[Dashboard] switchView triggered: ${view}`);
        this.currentView = view;

        // Limpiar selección actual si cambia de pestaña
        if (this.closeFabMenu) this.closeFabMenu();
        if (this.selectedRecipes) {
            this.selectedRecipes.clear();
            if (this.updateActionBar) this.updateActionBar();
        }
        localStorage.setItem('recipe_pantry_current_view', view);

        // Sincronizar URL para que al refrescar (F5) permanezca exactamente en esta vista
        try {
            const url = new URL(window.location.href);
            url.searchParams.set('view', view);
            if (view !== 'recipes' || !this.currentFolder) {
                url.searchParams.delete('folder');
            } else if (this.currentFolder) {
                url.searchParams.set('folder', this.currentFolder);
            }
            window.history.replaceState({ view, folder: this.currentFolder }, '', url.toString());
        } catch (e) {
            console.warn('[Dashboard] Could not update URL state:', e);
        }

        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        if (activeItem) {
            activeItem.classList.add('active');
        } else {
            const navEl = document.querySelector(`.nav-item[data-view="${view}"]`);
            if (navEl) navEl.classList.add('active');
        }

        document.documentElement.setAttribute('data-current-view', view);
        document.body.setAttribute('data-current-view', view);

        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');
        const dashHeader = document.querySelector('.dashboard-header');

        if (view !== 'recipes') {
            this.currentFolder = null;
            if (carousel) {
                carousel.classList.add('hidden');
                carousel.style.display = 'none';
            }
            if (breadcrumb) {
                breadcrumb.classList.add('hidden');
                breadcrumb.style.display = 'none';
            }
        }

        if (view !== 'suppliers') {
            document.body.classList.remove('supplier-detail-active');
            document.body.classList.remove('supplier-subview-item-active');
            if (window.suppliersManager) {
                window.suppliersManager.selectedSupplierDetailId = null;
                window.suppliersManager.activeOrderSupplierId = null;
                window.suppliersManager.currentSubView = 'list';
            }
            try {
                const url = new URL(window.location.href);
                url.searchParams.delete('supplier');
                url.searchParams.delete('order');
                url.searchParams.delete('subview');
                window.history.replaceState({ view, folder: this.currentFolder }, '', url.toString());
            } catch (e) {}
        } else if (window.suppliersManager) {
            // Si se pulsa Proveedores en el menú lateral estando en el detalle, regresar a la lista limpia
            if (window.suppliersManager.currentSubView === 'supplier-detail' || Boolean(window.suppliersManager.selectedSupplierDetailId)) {
                window.suppliersManager.backToList();
            }
        }

        if (['allergens', 'menu', 'help', 'settings', 'suppliers', 'tasks'].includes(view)) {
            if (dashHeader) {
                dashHeader.classList.add('hidden');
                dashHeader.style.setProperty('display', 'none', 'important');
            }
            const grid = document.getElementById('recipesGrid');
            if (grid) {
                grid.classList.add('hidden');
                grid.style.setProperty('display', 'none', 'important');
            }
        } else if (['recipes', 'favorites', 'shared'].includes(view)) {
            // Asegurar que la cabecera de recetas y el grid estén 100% visibles y libres de display:none
            if (dashHeader) {
                dashHeader.classList.remove('hidden');
                dashHeader.style.removeProperty('display');
                dashHeader.style.display = '';
            }
            const grid = document.getElementById('recipesGrid');
            if (grid) {
                grid.classList.remove('hidden');
                grid.style.removeProperty('display');
                grid.style.display = '';
            }
            // Ocultar sincrónicamente todas las vistas ajenas al recetario
            const otherViewIds = ['menuView', 'helpView', 'usersView', 'allergensView', 'suppliersView', 'tasksView'];
            otherViewIds.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.classList.add('hidden');
                    el.style.removeProperty('display');
                }
            });
            // Restaurar visibilidad del botón FAB (+) al regresar al recetario
            const fabBtn = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
            if (fabBtn) {
                fabBtn.classList.remove('hidden');
                fabBtn.style.removeProperty('display');
            }
            const fabMenuContainer = document.getElementById('m3FabMenuContainer');
            if (fabMenuContainer) {
                fabMenuContainer.classList.remove('hidden');
                fabMenuContainer.style.removeProperty('display');
            }
        }

        if (view === 'favorites') {
            this.loadRecipes({ favorite: true, orderBy: 'name_es', ascending: true });
        } else if (view === 'recipes') {
            this.loadRecipes({ orderBy: 'name_es', ascending: true });
        } else if (view === 'shared') {
            this.loadRecipes({ shared: true });
        } else if (view === 'help' || view === 'settings') {
            this.showHelpView();
        } else if (view === 'users') {
            this.showUsersView();
        } else if (view === 'allergens') {
            this.showAllergensView();
        } else if (view === 'menu') {
            this.showMenuView();
        } else if (view === 'suppliers') {
            this.showSuppliersView();
        } else if (view === 'tasks') {
            this.showTasksView();
        }

        // Actualizar botón "+ Nuevo" en la barra superior según la vista
        const btnNew = document.getElementById('btnNewRecipeTop');
        if (btnNew) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            if (view === 'menu') {
                btnNew.innerHTML = `
                    <span class="material-symbols-outlined">add</span>
                    <span>${isEn ? 'Add Dish' : 'Agregar Plato'}</span>
                `;
                btnNew.onclick = () => {
                    if (window.restaurantMenu) {
                        window.restaurantMenu.showAddDishForm();
                    }
                };
                btnNew.title = isEn ? 'Add dish to menu' : 'Agregar plato a la carta';
            } else if (view === 'suppliers') {
                btnNew.innerHTML = `
                    <span class="material-symbols-outlined">add</span>
                    <span data-i18n="newRecipeBtn">${(window.i18n && window.i18n.t) ? window.i18n.t('newRecipeBtn', 'Nuevo') : 'Nuevo'}</span>
                `;
                btnNew.onclick = (e) => { this.toggleNewDropboxMenu(e); };
                btnNew.title = (window.i18n && window.i18n.t) ? window.i18n.t('newRecipe', 'Crear') : 'Crear';
            } else {
                btnNew.innerHTML = `
                    <span class="material-symbols-outlined">add</span>
                    <span data-i18n="newRecipeBtn">${(window.i18n && window.i18n.t) ? window.i18n.t('newRecipeBtn', 'Nuevo') : 'Nuevo'}</span>
                `;
                btnNew.onclick = (e) => { this.toggleNewDropboxMenu(e); };
                btnNew.title = (window.i18n && window.i18n.t) ? window.i18n.t('newRecipe', 'Crear') : 'Crear';
            }
        }

        // Sincronizar items del menú Dropbox para la vista actual de inmediato
        this.updateDropboxMenuItems();

        if (view !== 'allergens' && view !== 'menu' && view !== 'suppliers' && view !== 'help' && view !== 'tasks' && view !== 'users') {
            this.allergenSearchQuery = '';
            const searchInput = document.getElementById('searchInput');
            if (searchInput) {
                searchInput.placeholder = (window.i18n && window.i18n.t) 
                    ? window.i18n.t('searchPlaceholder', 'Buscar en mi recetario...') 
                    : 'Buscar en mi recetario...';
            }
        }
    }

    showUsersView() {
        if (!window.adminUsersManager || !window.adminUsersManager.isSuperAdmin()) {
            this.switchView('recipes');
            return;
        }
        this.currentView = 'users';
        document.documentElement.setAttribute('data-current-view', 'users');
        document.body.setAttribute('data-current-view', 'users');

        const hideIds = ['recipesGrid', 'emptyState', 'helpView', 'allergensView', 'menuView', 'suppliersView', 'tasksView', 'suggestedCarouselSection', 'folderBreadcrumb'];
        hideIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.classList.add('hidden');
                el.style.display = 'none';
            }
        });
        const dashHeader = document.querySelector('.dashboard-header');
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');
        const fabMenuContainer = document.getElementById('m3FabMenuContainer');
        if (fabMenuContainer) fabMenuContainer.classList.add('hidden');

        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';
            searchInput.placeholder = isEn ? 'Search users...' : 'Buscar usuarios...';
        }

        const usersView = document.getElementById('usersView');
        if (usersView) {
            usersView.classList.remove('hidden');
            usersView.style.display = 'block';
            usersView.style.padding = '8px 0 40px 0';
            usersView.style.width = '100%';
            window.adminUsersManager.render(usersView);
        }
    }

    showHelpView() {
        console.log('[Dashboard] Executing showHelpView');
        this.currentView = 'help';
        document.documentElement.setAttribute('data-current-view', 'help');
        document.body.setAttribute('data-current-view', 'help');

        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('emptyState');
        const help = document.getElementById('helpView');
        const allergensView = document.getElementById('allergensView');
        const menuView = document.getElementById('menuView');
        const titleEl = document.getElementById('view-title');
        const dashHeader = document.querySelector('.dashboard-header');
        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');

        if (grid) grid.classList.add('hidden');
        if (empty) empty.classList.add('hidden');
        if (allergensView) allergensView.classList.add('hidden');
        if (menuView) menuView.classList.add('hidden');
        const suppliersView = document.getElementById('suppliersView');
        if (suppliersView) {
            suppliersView.classList.add('hidden');
            suppliersView.style.display = 'none';
        }
        const usersView = document.getElementById('usersView');
        if (usersView) {
            usersView.classList.add('hidden');
            usersView.style.display = 'none';
        }
        const tasksView = document.getElementById('tasksView');
        if (tasksView) {
            tasksView.classList.add('hidden');
            tasksView.style.display = 'none';
        }
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        if (carousel) {
            carousel.classList.add('hidden');
            carousel.style.display = 'none';
        }
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }
        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');

        if (help) {
            console.log('[Dashboard] Showing helpView container');
            help.classList.remove('hidden');
            help.style.removeProperty('display');
            help.style.display = '';
            if (window.helpModal) {
                console.log('[Dashboard] Calling helpModal.render()');
                window.helpModal.render();
            } else {
                console.error('[Dashboard] window.helpModal is NOT defined!');
                help.innerHTML = '<div style="padding:40px;text-align:center;">Cargando ayuda...</div>';
            }
        } else {
            console.error('[Dashboard] #helpView element NOT found in DOM!');
        }

        if (titleEl) {
            titleEl.textContent = (window.i18n && window.i18n.t) ? window.i18n.t('navHelp', 'Configuración') : 'Configuración';
        }

        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            searchInput.placeholder = isEn ? 'Search settings...' : 'Buscar en ajustes...';
            searchInput.value = '';
            const clearBtn = document.getElementById('searchClear');
            if (clearBtn) clearBtn.classList.toggle('hidden', !searchInput.value);
        }
    }

    showMenuView() {
        console.log('[Dashboard] Executing showMenuView');
        this.currentView = 'menu';
        document.documentElement.setAttribute('data-current-view', 'menu');
        document.body.setAttribute('data-current-view', 'menu');

        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('emptyState');
        const help = document.getElementById('helpView');
        const allergensView = document.getElementById('allergensView');
        const menuView = document.getElementById('menuView');
        const titleEl = document.getElementById('view-title');
        const dashHeader = document.querySelector('.dashboard-header');
        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');

        if (grid) grid.classList.add('hidden');
        if (empty) empty.classList.add('hidden');
        if (help) help.classList.add('hidden');
        if (allergensView) allergensView.classList.add('hidden');
        const suppliersView = document.getElementById('suppliersView');
        if (suppliersView) {
            suppliersView.classList.add('hidden');
            suppliersView.style.display = 'none';
        }
        const usersView = document.getElementById('usersView');
        if (usersView) {
            usersView.classList.add('hidden');
            usersView.style.display = 'none';
        }
        const tasksView = document.getElementById('tasksView');
        if (tasksView) {
            tasksView.classList.add('hidden');
            tasksView.style.display = 'none';
        }
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        if (carousel) {
            carousel.classList.add('hidden');
            carousel.style.display = 'none';
        }
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }
        const fab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
        if (fab) {
            fab.classList.remove('hidden');
            fab.style.removeProperty('display');
        }
        const fabContainer = document.getElementById('m3FabMenuContainer');
        if (fabContainer) {
            fabContainer.classList.remove('hidden');
            fabContainer.style.removeProperty('display');
        }

        if (this.isSelectionMode) this.clearSelection();

        if (menuView) {
            menuView.classList.remove('hidden');
            menuView.style.removeProperty('display');
            menuView.style.display = '';
            if (window.restaurantMenu) {
                window.restaurantMenu.isAddingDish = false;
                window.restaurantMenu.isViewingDocument = false;
                window.restaurantMenu.render();
                // Si no tiene menú o está cargando, asegurar sincronización
                if (!window.restaurantMenu.hasMenu || window.restaurantMenu.isLoading) {
                    window.restaurantMenu.syncFromSupabase();
                }
            }
        }

        if (titleEl) {
            titleEl.textContent = (window.i18n && window.i18n.t) ? (window.i18n.t('navMenu') || 'Menú') : 'Menú';
        }

        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            searchInput.placeholder = isEn 
                ? 'Search any dish, roast, burger, pizza or ingredient...' 
                : 'Buscar plato, pizza, asado, hamburguesa o ingrediente...';
            searchInput.value = (window.restaurantMenu && window.restaurantMenu.searchQuery) || '';
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !searchInput.value);
            }
        }
    }

    showSuppliersView() {
        console.log('[Dashboard] Executing showSuppliersView');
        this.currentView = 'suppliers';
        document.documentElement.setAttribute('data-current-view', 'suppliers');
        document.body.setAttribute('data-current-view', 'suppliers');

        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('emptyState');
        const help = document.getElementById('helpView');
        const allergensView = document.getElementById('allergensView');
        const menuView = document.getElementById('menuView');
        const suppliersView = document.getElementById('suppliersView');
        const titleEl = document.getElementById('view-title');
        const dashHeader = document.querySelector('.dashboard-header');
        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');

        if (grid) {
            grid.classList.add('hidden');
            grid.style.setProperty('display', 'none', 'important');
        }
        if (empty) empty.classList.add('hidden');
        if (help) help.classList.add('hidden');
        if (allergensView) allergensView.classList.add('hidden');
        if (menuView) menuView.classList.add('hidden');
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        if (carousel) {
            carousel.classList.add('hidden');
            carousel.style.display = 'none';
        }
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }
        const fab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
        if (fab) {
            fab.classList.remove('hidden');
            fab.style.removeProperty('display');
        }
        const fabContainer = document.getElementById('m3FabMenuContainer');
        if (fabContainer) {
            fabContainer.classList.remove('hidden');
            fabContainer.style.removeProperty('display');
        }

        if (this.isSelectionMode) this.clearSelection();

        const tasksView = document.getElementById('tasksView');
        if (tasksView) {
            tasksView.classList.add('hidden');
            tasksView.style.display = 'none';
        }

        if (suppliersView) {
            suppliersView.classList.remove('hidden');
            suppliersView.style.display = 'block';
            if (window.suppliersManager) {
                window.suppliersManager.render(suppliersView);
                if (typeof window.suppliersManager.updateFabVisibility === 'function') {
                    window.suppliersManager.updateFabVisibility();
                }
                if (typeof window.suppliersManager.updateSearchPlaceholder === 'function') {
                    window.suppliersManager.updateSearchPlaceholder();
                }
            }
        }

        if (titleEl) {
            titleEl.textContent = (window.i18n && window.i18n.t) ? (window.i18n.t('navSuppliers') || 'Proveedores') : 'Proveedores';
        }

        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            const mgr = window.suppliersManager;
            const urlSupplierId = (typeof window !== 'undefined' && window.location) ? new URLSearchParams(window.location.search).get('supplier') : null;
            const supplierId = mgr ? (mgr.selectedSupplierDetailId || mgr.activeSupplierId || urlSupplierId) : urlSupplierId;
            const isSupplierDetail = Boolean(supplierId) && (mgr ? (mgr.currentSubView === 'supplier-detail' || Boolean(mgr.selectedSupplierDetailId) || Boolean(urlSupplierId)) : true);
            const currentSupplier = (mgr && mgr.suppliers && supplierId) ? mgr.suppliers.find(s => s.id === supplierId) : null;
            const supName = currentSupplier ? (currentSupplier.name || '') : '';
            if (isSupplierDetail) {
                searchInput.placeholder = supName
                    ? (isEn ? ('Search products in ' + supName + '...') : ('Buscar productos en ' + supName + '...'))
                    : (isEn ? 'Search product...' : 'Buscar producto...');
            } else {
                searchInput.placeholder = isEn ? 'Search supplier...' : 'Buscar proveedor...';
            }
            if (isSupplierDetail) {
                if (mgr && mgr.searchQuery && !mgr._isSearchingSupplierProducts) {
                    mgr.searchQuery = '';
                }
                searchInput.value = (mgr && mgr.searchQuery) || '';
            } else {
                searchInput.value = (window.suppliersManager && window.suppliersManager.searchQuery) || '';
            }
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !searchInput.value);
            }
        }
    }

    showTasksView() {
        console.log('[Dashboard] Executing showTasksView');
        this.currentView = 'tasks';
        document.documentElement.setAttribute('data-current-view', 'tasks');
        document.body.setAttribute('data-current-view', 'tasks');

        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('emptyState');
        const help = document.getElementById('helpView');
        const allergensView = document.getElementById('allergensView');
        const menuView = document.getElementById('menuView');
        const suppliersView = document.getElementById('suppliersView');
        const tasksView = document.getElementById('tasksView');
        const titleEl = document.getElementById('view-title');
        const dashHeader = document.querySelector('.dashboard-header');
        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');

        if (grid) grid.classList.add('hidden');
        if (empty) empty.classList.add('hidden');
        if (help) help.classList.add('hidden');
        if (allergensView) allergensView.classList.add('hidden');
        if (menuView) menuView.classList.add('hidden');
        if (suppliersView) {
            suppliersView.classList.add('hidden');
            suppliersView.style.display = 'none';
        }
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        if (carousel) {
            carousel.classList.add('hidden');
            carousel.style.display = 'none';
        }
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }
        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');
        const fabContainer = document.getElementById('m3FabMenuContainer');
        if (fabContainer) fabContainer.classList.add('hidden');

        if (this.isSelectionMode) this.clearSelection();

        if (tasksView) {
            tasksView.classList.remove('hidden');
            tasksView.style.display = 'block';
            if (window.tasksManager) {
                window.tasksManager.render(tasksView);
            }
        }

        if (titleEl) {
            titleEl.textContent = (window.i18n && window.i18n.t) ? (window.i18n.t('navTasks') || 'Prep Diario') : 'Prep Diario';
        }

        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            searchInput.placeholder = isEn 
                ? 'Search to-do...' 
                : 'Buscar por hacer...';
            searchInput.value = (window.tasksManager && window.tasksManager.searchQuery) || '';
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !searchInput.value);
            }
        }
    }

    async fetchCompartidas() {
        return this.loadRecipes({ shared: true });
    }

    updateTitleHeader(forcedCount = null) {
        const titleEl = document.getElementById('view-title');
        if (!titleEl || this.isSelectionMode) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const baseTitle = window.i18n ? (window.i18n.t('navRecipes') || window.i18n.t('myRecipes')) : 'Recetas';
        const isSearching = !!(this.lastFilters && this.lastFilters.search && this.lastFilters.search.trim());

        const isRootFolder = (f) => {
            if (!f || typeof f !== 'string') return true;
            return !f.trim();
        };

        if (this.currentView === 'recipes') {
            if (this.currentFolder) {
                // Dentro de una carpeta: cuenta sólo las recetas de esa carpeta
                if (this.currentFolder === 'Favoritos') {
                    const favRecipesCount = (this.currentRecipes || []).filter(r => r.is_favorite).length;
                    const favNotesCount = (this.favoriteNotes || []).length;
                    const totalFav = forcedCount !== null ? forcedCount : (favRecipesCount + favNotesCount);
                    const favLabel = window.i18n ? (window.i18n.t('navFavorites') || 'Favoritos') : 'Favoritos';
                    titleEl.textContent = `${favLabel} (${totalFav})`;
                } else {
                    const targetFolderClean = this.currentFolder.trim().toLowerCase();
                    const folderCount = forcedCount !== null ? forcedCount : (this.currentRecipes || []).filter(r => {
                        const fEs = (r.pantry_es || '').trim().toLowerCase();
                        const fEn = (r.pantry_en || '').trim().toLowerCase();
                        return fEs === targetFolderClean || fEn === targetFolderClean;
                    }).length;
                    titleEl.textContent = `${this.currentFolder} (${folderCount})`;
                }
            } else if (isSearching) {
                const s = this.lastFilters.search.trim().toLowerCase();
                const searchCount = forcedCount !== null ? forcedCount : (this.currentRecipes || []).filter(r => {
                    const isRoot = isRootFolder(r.pantry_es);
                    if (!isRoot) return false;
                    return (r.name_es && r.name_es.toLowerCase().includes(s)) || (r.name_en && r.name_en.toLowerCase().includes(s));
                }).length;
                titleEl.textContent = `${this.lastFilters.search.trim()} (${searchCount})`;
            } else {
                // En la raíz (Despensa Principal): SÓLO cuenta recetas sin carpeta asignada
                const rootCount = forcedCount !== null ? forcedCount : (this.currentRecipes || []).filter(r => 
                    isRootFolder(r.pantry_es)
                ).length;
                titleEl.textContent = `${baseTitle} (${rootCount})`;
            }
        } else if (this.currentView === 'favorites' || this.currentFolder === 'Favoritos') {
            const favCount = forcedCount !== null ? forcedCount : (this.currentRecipes || []).filter(r => r.is_favorite).length;
            titleEl.textContent = `${window.i18n ? window.i18n.t('navFavorites') : 'Favoritos'} (${favCount})`;
        } else if (this.currentView === 'shared') {
            const sharedCount = forcedCount !== null ? forcedCount : (this.currentRecipes || []).length;
            titleEl.textContent = `${window.i18n ? window.i18n.t('navShared') : 'Compartidas'} (${sharedCount})`;
        }
    }

    async loadRecipes(filters = {}) {
        this.lastFilters = filters;
        this.isLoadingRecipes = true;

        // Si el panel de detalle de PC está abierto, actualizar datos silenciosamente sin sobreescribir la UI
        if (this.isDetailPanelOpen || document.getElementById('panelDetailBody') || document.querySelector('.pc-detail-panel')) {
            try {
                const result = await window.db.getMyRecipes(filters);
                if (result.success && result.recipes) {
                    this.currentRecipes = result.recipes;
                }
            } catch (e) {}
            this.isLoadingRecipes = false;
            return;
        }

        const emptyState = document.getElementById('emptyState');
        if (emptyState) emptyState.classList.add('hidden');

        const recipesGrid = document.getElementById('recipesGrid');
        if (recipesGrid) {
            recipesGrid.classList.remove('hidden');
            recipesGrid.style.removeProperty('display');
            recipesGrid.style.display = '';

            if (this.currentRecipes && this.currentRecipes.length > 0) {
                // Renderizar de inmediato lo que tenemos en memoria para no dejar pantalla en blanco
                this.renderRecipesGrid(this.currentRecipes);
            } else {
                const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';
                const recipesLoadLabel = this.currentView === 'favorites' 
                    ? (isEn ? 'Loading favorites...' : 'Cargando favoritos...')
                    : (this.currentView === 'shared' 
                        ? (isEn ? 'Loading shared...' : 'Cargando compartidas...')
                        : (isEn ? 'Loading recipes...' : 'Cargando recetas...'));
                recipesGrid.innerHTML = `
                    <div class="m3-skeleton-wrapper" role="status" aria-live="polite" aria-label="${recipesLoadLabel}" style="width: 100%; grid-column: 1 / -1;">
                        ${window.utils && window.utils.getSkeletonHtml ? window.utils.getSkeletonHtml('recipes', 6) : `
                            <div class="m3-contained-loader-wrapper">
                                <m3-loading-indicator contained size="48"></m3-loading-indicator>
                                <span class="m3-loading-text" data-i18n="loadingRecipes">${recipesLoadLabel}</span>
                            </div>
                        `}
                    </div>
                `;
            }
        }

        // Consultar SIEMPRE directo a la base de datos Supabase
        const result = await window.db.getMyRecipes(filters);
        await this.loadFavoriteNotes();

        this.isLoadingRecipes = false;
        this.hasLoadedInitialRecipes = true;

        if (!result.success) {
            console.error('Error cargando recetas:', result.error);
            if (!this.currentRecipes || this.currentRecipes.length === 0) {
                this.renderRecipesGrid([]);
            }
            return;
        }

        this.currentRecipes = result.recipes;
        if (!filters.search && result.recipes && result.recipes.length) {
            this.allRecipesCache = result.recipes;
        }

        const isRecipeView = ['recipes', 'favorites', 'shared'].includes(this.currentView);
        if (!isRecipeView) return;

        this.updateTitleHeader();

        const helpView = document.getElementById('helpView');
        if (helpView) helpView.classList.add('hidden');

        const allergensView = document.getElementById('allergensView');
        if (allergensView) allergensView.classList.add('hidden');

        const menuView = document.getElementById('menuView');
        if (menuView) menuView.classList.add('hidden');

        const suppliersView = document.getElementById('suppliersView');
        if (suppliersView) {
            suppliersView.classList.add('hidden');
            suppliersView.style.display = 'none';
        }
        const usersView = document.getElementById('usersView');
        if (usersView) {
            usersView.classList.add('hidden');
            usersView.style.display = 'none';
        }
        const tasksView = document.getElementById('tasksView');
        if (tasksView) {
            tasksView.classList.add('hidden');
            tasksView.style.display = 'none';
        }

        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.remove('hidden');

        const gridEl = recipesGrid || document.getElementById('recipesGrid');
        if (gridEl) gridEl.classList.remove('hidden');

        this.renderRecipesGrid(this.currentRecipes);
    }

    // --- Multi-Selection Logic (v13.7.0) ---
    toggleSelection(recipeId, isShift = false) {
        if (isShift && this.lastSelectedIndex !== undefined && this.currentRecipes) {
            const currentIndex = this.currentRecipes.findIndex(r => r.id === recipeId);
            const start = Math.min(this.lastSelectedIndex, currentIndex);
            const end = Math.max(this.lastSelectedIndex, currentIndex);

            for (let i = start; i <= end; i++) {
                this.selectedRecipes.add(this.currentRecipes[i].id);
            }
        } else {
            if (this.selectedRecipes.has(recipeId)) {
                this.selectedRecipes.delete(recipeId);
            } else {
                this.selectedRecipes.add(recipeId);
            }
            this.lastSelectedIndex = this.currentRecipes.findIndex(r => r.id === recipeId);
        }

        this.isSelectionMode = this.selectedRecipes.size > 0;
        this.updateSelectionModeClass();
        this.updateActionBar();
        this.renderRecipesGrid(this.currentRecipes);
    }

    updateSelectionModeClass() {
        const body = document.body;
        if (this.selectedRecipes.size > 0 || this.isSelectionMode) {
            body.classList.add('selection-mode-active');
        } else {
            body.classList.remove('selection-mode-active');
        }

        const container = document.getElementById('recipesGrid');
        if (container) {
            if (this.selectedRecipes.size > 0 || this.isSelectionMode) {
                container.classList.add('selection-mode-active');
            } else {
                container.classList.remove('selection-mode-active');
            }
        }
    }


    getVisibleRecipes() {
        if (!Array.isArray(this.currentRecipes) || this.currentRecipes.length === 0) return [];

        const isRootFolder = (f) => {
            if (!f || typeof f !== 'string') return true;
            return !f.trim();
        };

        const isSearching = !!(this.lastFilters && this.lastFilters.search && this.lastFilters.search.trim());

        if (this.currentView === 'recipes') {
            if (this.currentFolder) {
                // Dentro de una carpeta: solo recetas pertenecientes a esa carpeta
                return this.currentRecipes.filter(r => (r.pantry_es || '').trim().toLowerCase() === this.currentFolder.toLowerCase());
            } else if (isSearching) {
                const s = this.lastFilters.search.trim().toLowerCase();
                return this.currentRecipes.filter(r => {
                    const isRoot = isRootFolder(r.pantry_es);
                    if (!isRoot) return false;
                    return (r.name_es && r.name_es.toLowerCase().includes(s)) || (r.name_en && r.name_en.toLowerCase().includes(s));
                });
            } else {
                // En la raíz (Despensa Principal): recetas sueltas sin carpeta asignada
                return this.currentRecipes.filter(r => isRootFolder(r.pantry_es));
            }
        } else if (this.currentView === 'favorites') {
            return this.currentRecipes.filter(r => r.is_favorite);
        } else if (this.currentView === 'shared') {
            return this.currentRecipes.filter(r => r.sharingContext === 'received');
        }
        return this.currentRecipes;
    }

    handleSelectAll(e) {
        const visibleRecipes = this.getVisibleRecipes();
        if (!visibleRecipes || visibleRecipes.length === 0) return;

        if (e) {
            e.stopPropagation();
        }

        if (this._selectAllTimeout) return;
        this._selectAllTimeout = true;
        setTimeout(() => this._selectAllTimeout = false, 150);

        // Comprobar si todas las recetas visibles están seleccionadas (compatible con string y number)
        const isSelected = (id) => this.selectedRecipes.has(id) || this.selectedRecipes.has(String(id)) || this.selectedRecipes.has(Number(id));
        const allVisibleSelected = visibleRecipes.every(r => isSelected(r.id));

        if (allVisibleSelected) {
            // Si ya están seleccionadas, deseleccionar todo y salir del modo selección
            this.clearSelection();
            return;
        } else {
            // Si falta alguna o ninguna, seleccionamos todos los visibles
            visibleRecipes.forEach(r => this.selectedRecipes.add(r.id));
        }

        // Haptic feedback if available
        if (navigator.vibrate) try { navigator.vibrate(10); } catch(e){}

        this.isSelectionMode = this.selectedRecipes.size > 0;
        this.updateActionBar();
        this.renderRecipesGrid(this.currentRecipes);
        this.updateSelectAllCheckbox();
    }

    clearSelection() {
        this.selectedRecipes.clear();
        this.isSelectionMode = false;
        this.lastSelectedIndex = undefined;
        this.hideSelectionMenu();
        this.updateSelectionModeClass();
        this.updateActionBar();
        this.renderRecipesGrid(this.currentRecipes);
    }


    updateActionBar() {
        const title = document.getElementById('view-title');
        const countText = document.getElementById('selectionCountText');
        const countGroup = document.getElementById('selectionActionsGroup');
        const recipesGrid = document.getElementById('recipesGrid');
        const mobileToolbar = document.getElementById('mobileSelectionToolbar');
        const pcToolbar = document.getElementById('pcSelectionToolbar');
        const cancelBtn = document.getElementById('btnCancelSelectionTop');
        const fabContainer = document.getElementById('m3FabMenuContainer');
        const mainFab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');

        if (this.selectedRecipes.size > 0) {
            // Enter Selection Mode (v20.2.2 Refined)
            this.isSelectionMode = true;
            document.body.classList.add('selection-mode-active');
            if (recipesGrid) recipesGrid.classList.add('selection-mode-active');

            const isPC = window.innerWidth > 768;
            const count = this.selectedRecipes.size;
            const label = count === 1 ? 'seleccionado' : 'seleccionados';
            if (title) {
                if (isPC) {
                    title.innerHTML = `${count} ${label}`;
                    title.style.removeProperty('color');
                    title.style.removeProperty('font-weight');
                    title.style.removeProperty('font-size');
                } else {
                    title.innerHTML = `${label} (${count})`;
                    title.style.removeProperty('color');
                    title.style.removeProperty('font-weight');
                    title.style.removeProperty('font-size');
                }
            }
            if (countText) {
                countText.innerHTML = ''; 
                countText.classList.add('hidden');
            }

            if (countGroup) countGroup.classList.remove('hidden');
            if (cancelBtn) cancelBtn.style.display = 'inline-flex';

            // Barra de acciones en PC (Mover, Etiquetar, Compartir, Eliminar)
            if (pcToolbar) {
                if (isPC) {
                    pcToolbar.classList.remove('hidden');
                    pcToolbar.style.display = 'inline-flex';
                } else {
                    pcToolbar.classList.add('hidden');
                    pcToolbar.style.display = 'none';
                }
            }

            // Toolbar flotante SOLO para móvil
            if (mobileToolbar) {
                if (!isPC) {
                    mobileToolbar.classList.remove('hidden');
                    mobileToolbar.style.display = 'flex';
                } else {
                    mobileToolbar.classList.add('hidden');
                    mobileToolbar.style.display = 'none';
                }
            }

            // Ocultar FAB (+ verde) para dar protagonismo total al toolbar flotante en móvil
            if (fabContainer) fabContainer.style.setProperty('display', 'none', 'important');
            if (mainFab) mainFab.style.setProperty('display', 'none', 'important');

            // En modo selección se oculta el menú de 3 puntos (el Toolbar de Material 3 asume las acciones)
            const moreBtn = document.getElementById('selectionMoreBtn');
            if (moreBtn) {
                moreBtn.style.setProperty('display', 'none', 'important');
                moreBtn.classList.add('hidden');
            }
            const moreBtnHeader = document.getElementById('selectionMoreBtnHeader');
            if (moreBtnHeader) {
                moreBtnHeader.style.setProperty('display', 'none', 'important');
                moreBtnHeader.classList.add('hidden');
            }
            // Force PC selection header alignment leftwards next to title
            const dashHeader = document.querySelector('.dashboard-header');
            if (dashHeader) {
                dashHeader.classList.remove('hidden');
                if (window.innerWidth > 800) {
                    dashHeader.style.setProperty('justify-content', 'space-between', 'important');
                    dashHeader.style.setProperty('gap', '12px', 'important');
                }
            }

        } else {
            // Exit Selection Mode
            this.isSelectionMode = false;
            document.body.classList.remove('selection-mode-active');
            if (recipesGrid) recipesGrid.classList.remove('selection-mode-active');

            // Ocultar toolbars
            if (mobileToolbar) {
                mobileToolbar.classList.add('hidden');
                mobileToolbar.style.display = 'none';
            }
            if (pcToolbar) {
                pcToolbar.classList.add('hidden');
                pcToolbar.style.display = 'none';
            }

            if (cancelBtn) cancelBtn.style.display = 'none';

            // Restaurar botón + verde (FAB)
            if (fabContainer) fabContainer.style.removeProperty('display');
            if (mainFab) mainFab.style.removeProperty('display');

            // Restore original title count via centralized updateTitleHeader
            this.updateTitleHeader();
            if (title) {
                title.style.color = '';
                title.style.fontWeight = '';
                title.style.fontSize = '';
            }
            if (countText) countText.classList.add('hidden');
            // Hide the group completely when no items are selected (user request)
            if (countGroup) countGroup.classList.add('hidden');

            const moreBtn = document.getElementById('selectionMoreBtn');
            if (moreBtn) {
                moreBtn.style.setProperty('display', 'none', 'important');
                moreBtn.classList.add('hidden');
            }
            const moreBtnHeader = document.getElementById('selectionMoreBtnHeader');
            if (moreBtnHeader) {
                moreBtnHeader.style.setProperty('display', 'none', 'important');
            }
            // Restore normal PC header alignment
            const dashHeader = document.querySelector('.dashboard-header');
            if (dashHeader) {
                if (this.currentFolder && this.currentView === 'recipes') {
                    dashHeader.classList.add('hidden');
                } else {
                    dashHeader.classList.remove('hidden');
                }
                if (window.innerWidth > 800) {
                    dashHeader.style.setProperty('justify-content', 'space-between', 'important');
                    dashHeader.style.setProperty('gap', '8px', 'important');
                }
            }
        }

        this.updateSelectionModeClass();
        this.updateSelectAllCheckbox();
    }




    toggleSelectionMenu(event) {
        if (event) event.stopPropagation();

        const existingMenu = document.querySelector('.dropbox-menu-m3');
        if (existingMenu) {
            existingMenu.remove();
            return;
        }

        if (this.selectedRecipes.size === 0) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const menu = document.createElement('div');
        menu.className = 'dropbox-menu-m3';
        if (this.selectedRecipes.size === 1) {
            // SINGLE SELECTION: Match row menu exactly
            const recipeId = Array.from(this.selectedRecipes)[0];
            const recipe = this.currentRecipes.find(r => r.id === recipeId);
            if (!recipe) return;

            const isReceived = recipe.sharingContext === 'received';
            const isSent = recipe.sharingContext === 'sent';

            const sharedLabelHTML = isReceived ? `
                <div style="font-size: 12px; color: #0d5f3a; margin-top: 5px; display: flex; align-items: center; gap: 6px; line-height: 1.35; word-break: break-word;">
                    <span class="material-symbols-outlined" style="font-size:15px;flex-shrink:0;">groups</span>
                    <span>${window.i18n ? window.i18n.t('sharedBy') : 'Compartida por'}: <strong>${recipe.senderName || 'Chef'}</strong></span>
                </div>
            ` : isSent && recipe.sharedWith ? `
                <div style="font-size: 12px; color: #0d5f3a; margin-top: 5px; display: flex; align-items: center; gap: 6px; line-height: 1.35; word-break: break-word;">
                    <span class="material-symbols-outlined" style="font-size:15px;flex-shrink:0;">group</span>
                    <span>${window.i18n ? window.i18n.t('sharedWith') : 'Compartida con'}: <strong>${recipe.sharedWith}</strong></span>
                </div>
            ` : `
                <div style="font-size: 12px; color: #6b7280; margin-top: 5px; display: flex; align-items: center; gap: 6px; line-height: 1.35;">
                    <span class="material-symbols-outlined" style="font-size:15px;flex-shrink:0;">person</span>
                    <span>Solo tú</span>
                </div>
            `;

            const isFavorite = recipe.is_favorite;

            menu.innerHTML = `
                <div class="dropbox-menu-header">
                    <h4>${isEn ? (recipe.name_en || recipe.name_es) : recipe.name_es}</h4>
                    ${sharedLabelHTML}
                </div>
                <button class="context-menu-item" onclick="window.dashboard.copyLinkSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">link</span>
                    ${window.i18n ? window.i18n.t('copyLinkLabel') : 'Copiar enlace'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.shareSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">share</span>
                    ${window.i18n ? window.i18n.t('shareSelection') : 'Compartir'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.moveSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">drive_file_move</span>
                    ${isEn ? 'Move to folder' : 'Mover a carpeta'}
                </button>
                <div class="context-menu-divider"></div>
                <button class="context-menu-item" onclick="window.dashboard.editSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">edit</span>
                    ${window.i18n ? window.i18n.t('formEditRecipe') : 'Editar receta'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.startRename('${recipe.id}', event); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">edit_square</span>
                    ${window.i18n ? window.i18n.t('rename') : 'Renombrar'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.toggleFavorite('${recipe.id}', ${recipe.is_favorite}); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">${isFavorite ? 'star' : 'star_border'}</span>
                    ${isFavorite ? (window.i18n ? window.i18n.t('removeFav') : 'Quitar de favoritos') : (window.i18n ? window.i18n.t('addFav') : 'Añadir a favoritos')}
                </button>
                <div class="context-menu-divider"></div>
                ${isReceived ? `
                    <button class="context-menu-item" onclick="window.dashboard.saveSharedRecipe('${recipe.id}'); this.closest('.dropbox-menu-m3')?.remove();">
                        <span class="material-symbols-outlined">library_add</span>
                        ${window.i18n ? window.i18n.t('addToMyRecipes') : 'Agregar a mis recetas'}
                    </button>
                ` : ''}
                <button class="context-menu-item danger" onclick="window.dashboard.deleteSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">delete</span>
                    ${window.i18n ? window.i18n.t('deleteBtn') : 'Eliminar'}
                </button>
            `;
        } else {
            // MULTIPLE SELECTION: Batch actions
            const count = this.selectedRecipes.size;
            const headerText = count === 1 
                ? (window.i18n ? window.i18n.t('oneItemSelected') : '1 receta')
                : (window.i18n ? window.i18n.t('itemsSelected', { count }) : `${count} recetas`);

            menu.innerHTML = `
                <div class="dropbox-menu-header">
                    <h4>${headerText}</h4>
                </div>
                <button class="context-menu-item" onclick="window.dashboard.copyLinkSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">link</span>
                    ${window.i18n ? (count === 1 ? window.i18n.t('copyLinkLabel') : 'Copiar enlaces') : 'Copiar enlaces'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.shareSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">share</span>
                    ${isEn ? 'Share' : 'Compartir'}
                </button>
                <button class="context-menu-item" onclick="window.dashboard.moveSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">drive_file_move</span>
                    ${isEn ? 'Move to folder' : 'Mover a carpeta'}
                </button>
                <div class="context-menu-divider"></div>
                <button class="context-menu-item danger" onclick="window.dashboard.deleteSelected(); this.closest('.dropbox-menu-m3')?.remove();">
                    <span class="material-symbols-outlined">delete</span>
                    ${window.i18n ? window.i18n.t('deleteBtn') : 'Eliminar'}
                </button>
            `;
        }

        document.body.appendChild(menu);

        // Position menu
        const targetBtn = (event && event.currentTarget) ? event.currentTarget : (event?.target?.closest('button') || event?.target || document.body);
        const rect = targetBtn.getBoundingClientRect();

        if (window.innerWidth < 600) {
            // MOBILE: Bottom Sheet Style (v205)
            menu.classList.add('mobile-bottom-sheet');
            menu.style.position = 'fixed';
            menu.style.bottom = '40%';
            menu.style.left = '5%';
            menu.style.width = '90%';
            menu.style.top = 'auto';
            menu.style.transform = 'none';
            menu.style.borderRadius = '24px';
            menu.style.animation = 'm3-sheet-up 0.3s cubic-bezier(0, 0, 0.2, 1)';
            menu.style.zIndex = '3000';
        } else {
            let left = rect.left;
            // Si el botón está hacia la mitad derecha de la pantalla, alinear a la derecha
            if (rect.right > window.innerWidth / 2) {
                left = rect.right - 220;
            }
            // Clamping para asegurar que nunca quede fuera de la pantalla
            const menuWidth = 230;
            if (left < 16) left = 16;
            if (left + menuWidth > window.innerWidth - 16) {
                left = window.innerWidth - menuWidth - 16;
            }

            let top = rect.bottom + 8;
            if (top + 280 > window.innerHeight) {
                top = Math.max(16, rect.top - 280);
            }

            menu.style.top = `${top}px`;
            menu.style.left = `${left}px`;
        }

        // Close menu on outside click
        const closeMenu = (e) => {
            if (!menu.contains(e.target) && !targetBtn.contains(e.target)) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            }
        };
        setTimeout(() => document.addEventListener('click', closeMenu), 50);

        // Ensure menu closes when an action button is clicked
        menu.addEventListener('click', (e) => {
            if (e.target.closest('button')) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            }
        });
    }


    hideSelectionMenu() {
        const menu = document.getElementById('selectionOverflowMenu');
        if (menu) menu.classList.remove('show');
    }

    // --- Dropbox Selection Bridge Methods ---
    downloadSelected() {
        alert('Funcionalidad de descarga en desarrollo...');
    }

    copyLinkSelected() {
        if (this.selectedRecipes.size === 0) return;
        const recipeId = Array.from(this.selectedRecipes).sort()[0];
        this.copyLink(recipeId);
    }

    // --- Device-Specific Interaction Handlers (v11.0) ---
    handleRowClick(event, recipeId) {
        // Ignorar si se hizo clic directamente en el checkbox o su wrapper
        if (event.target.closest('.col-checkbox')) return;

        // Si acabamos de activar selección por long press, ignorar este click
        if (this.ignoreNextClick) {
            this.ignoreNextClick = false;
            return;
        }

        if (this.isSelectionMode) {
            // En modo selección, cualquier clic alterna el estado
            event.preventDefault();
            this.toggleSelection(recipeId, event.shiftKey);
        } else {
            // Modo normal, abrir receta
            this.handleRecipeClick(recipeId);
        }
    }

    handleRowTouchStart(event, recipeId) {
        this.longPressTimer = setTimeout(() => {
            if (!this.isSelectionMode) {
                this.ignoreNextClick = true; // Ignorar el click que seguirá al touch
                this.toggleSelection(recipeId);
                try {
                    if (navigator.vibrate) navigator.vibrate(50);
                } catch (e) {
                    console.warn('Vibration blocked by browser intervention');
                }
            }
        }, 600); // 600ms para asegurar que es intencional
    }

    handleRowTouchEnd() {
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }
    }

    editRecipe(recipeId) {
        const recipe = this.currentRecipes?.find(r => r.id === recipeId);
        const folder = this.currentFolder || recipe?.pantry_es || '';
        const folderParam = folder ? `&folder=${encodeURIComponent(folder)}&returnTo=folder` : '';
        window.location.href = `/recipe-form?id=${recipeId}${folderParam}`;
    }

    editSelected() {
        if (this.selectedRecipes.size === 0) return;
        const recipeId = Array.from(this.selectedRecipes).sort()[0];
        this.editRecipe(recipeId);
    }

    renameSelected() {
        if (this.selectedRecipes.size === 0) return;
        const recipeId = Array.from(this.selectedRecipes).sort()[0];
        const recipe = this.currentRecipes.find(r => r.id === recipeId);
        const newName = prompt('Ingrese el nuevo nombre:', recipe ? recipe.name : '');
        if (newName && newName.trim()) {
            // Implementation for rename can be added here
            alert('Cambiando nombre a: ' + newName);
        }
    }


    updateSelectAllCheckbox() {
        const selectAllTop = document.getElementById('selectAllCheckboxTop');
        const selectAllList = document.getElementById('selectAllCheckboxList');

        const visibleRecipes = this.getVisibleRecipes();
        const hasVisible = visibleRecipes && visibleRecipes.length > 0;
        const allSelected = hasVisible && visibleRecipes.every(r => this.selectedRecipes.has(r.id));
        const isAnySelected = hasVisible && visibleRecipes.some(r => this.selectedRecipes.has(r.id));
        const isIndeterminate = isAnySelected && !allSelected;

        const applyState = (cb) => {
            if (!cb) return;
            cb.checked = allSelected;
            cb.indeterminate = isIndeterminate;
            if (allSelected) {
                cb.setAttribute('checked', 'checked');
            } else {
                cb.removeAttribute('checked');
            }
        };

        [selectAllTop, selectAllList].forEach(applyState);

        // Refuerzo en siguiente frame para garantizar sincronía total con eventos de render
        requestAnimationFrame(() => {
            const top = document.getElementById('selectAllCheckboxTop');
            const list = document.getElementById('selectAllCheckboxList');
            [top, list].forEach(applyState);
        });
    }



    async confirmDeleteSelected() {
        await this.deleteSelected();
    }

    async deleteSelected() {
        if (!this.selectedRecipes || this.selectedRecipes.size === 0) return;
        
        // v246: Capturar la selección INMEDIATAMENTE para evitar que se pierda 
        // mientras el usuario interactúa con el snackbar de confirmación.
        const selectedIdsArr = Array.from(this.selectedRecipes).map(id => id.toString());
        const selectedIdsSet = new Set(selectedIdsArr);
        const recipesToDelete = this.currentRecipes.filter(r => selectedIdsSet.has(r.id.toString()));
        
        const count = selectedIdsArr.length;
        console.log(`[Dashboard] Initializing deleteSelected for ${count} recipes. IDs:`, selectedIdsArr);

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        let confirmMsg = '';
        if (count === 1) {
            const singleRecipe = recipesToDelete[0];
            const rName = singleRecipe
                ? (isEn ? (singleRecipe.name_en || singleRecipe.name_es || singleRecipe.name) : (singleRecipe.name_es || singleRecipe.name_en || singleRecipe.name))
                : '';
            confirmMsg = rName
                ? (isEn ? `Are you sure you want to delete "${rName}"?` : `¿Seguro que desea eliminar "${rName}"?`)
                : (isEn ? 'Are you sure you want to delete 1 recipe?' : '¿Seguro que desea eliminar 1 receta?');
        } else {
            confirmMsg = isEn
                ? `Are you sure you want to delete ${count} recipes?`
                : `¿Seguro que desea eliminar ${count} recetas?`;
        }

        window.showActionSnackbar(confirmMsg, 'ELIMINAR', async () => {
            try {
                console.log('[Dashboard] Executing deletion for captured IDs:', selectedIdsArr);
                
                // --- Optimistic UI Update ---
                // Usamos la lista capturada para filtrar, no el estado actual que podría haber cambiado
                this.currentRecipes = this.currentRecipes.filter(r => !selectedIdsSet.has(r.id.toString()));
                this.clearSelection(); // Esto limpia el Set y refresca la interfaz visualmente
                
                const userId = window.authManager.currentUser?.id;
                
                // Si la lista de objetos está vacía por algún motivo, usamos los IDs crudos
                const targets = recipesToDelete.length > 0 
                    ? recipesToDelete 
                    : selectedIdsArr.map(id => ({ id }));

                const deletePromises = targets.map(async (recipe) => {
                    try {
                        const rId = recipe.id.toString();
                        // Nota: Si es fallback, sharingContext será undefined, irá por deleteRecipe normal
                        if (recipe.sharingContext === 'received') {
                            return await window.db.deleteSharedRecipe(userId, rId);
                        } else {
                            return await window.db.deleteRecipe(rId);
                        }
                    } catch (e) {
                        console.error(`[Dashboard] Error in promise for recipe ${recipe.id}:`, e);
                        return { success: false };
                    }
                });

                const results = await Promise.all(deletePromises);
                const successCount = results.filter(r => r && r.success).length;
                console.log(`[Dashboard] Deletion results: ${successCount}/${targets.length}`);

                // Refresco forzado tras la operación para estar en sincronía total
                await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
                
                const singleRecipe = recipesToDelete[0];
                const rName = (count === 1 && singleRecipe)
                    ? (isEn ? (singleRecipe.name_en || singleRecipe.name_es || singleRecipe.name) : (singleRecipe.name_es || singleRecipe.name_en || singleRecipe.name))
                    : '';
                let msg = '';
                if (successCount === targets.length) {
                    if (count === 1 && rName) {
                        msg = isEn ? `"${rName}" deleted` : `"${rName}" eliminada`;
                    } else {
                        msg = count === 1
                            ? (window.i18n ? window.i18n.t('deleteSuccess') : 'Receta eliminada correctamente')
                            : `${count} recetas eliminadas`;
                    }
                } else {
                    msg = `${successCount} recetas eliminadas`;
                }
                window.showToast(msg, 'success');

            } catch (err) {
                console.error('[Dashboard] Fatal error in deleteSelected callback:', err);
                window.utils.showToast('Error al procesar el borrado', 'error');
                this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
            }
        });
    }

    async favoriteSelected() {
        if (this.selectedRecipes.size === 0) return;
        const ids = Array.from(this.selectedRecipes);
        const recipesToToggle = this.currentRecipes.filter(r => ids.includes(r.id));
        
        if (recipesToToggle.length === 0) return;

        // Determinar si vamos a marcar o desmarcar (usamos el primero como referencia)
        const firstRecipe = recipesToToggle[0];
        const newStatus = !firstRecipe.is_favorite;

        window.showToast(newStatus ? (window.i18n ? window.i18n.t('addingFavs') : 'Marcando como favoritos...') : (window.i18n ? window.i18n.t('removingFavs') : 'Quitando de favoritos...'), 'info');

        // Parallel update
        const togglePromises = ids.map(id => window.db.toggleFavorite(id, !newStatus));
        await Promise.all(togglePromises);

        this.clearSelection();
        await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
    }

    async moveSelected() {
        if (this.selectedRecipes.size === 0) return;
        this.openMoveModal(Array.from(this.selectedRecipes));
    }

    shareSelected() {
        if (!this.selectedRecipes || this.selectedRecipes.size === 0) return;
        const selectedIds = Array.from(this.selectedRecipes);
        if (window.shareModal) {
            window.shareModal.open(selectedIds, selectedIds.length === 1 ? 'recipe' : 'recipes');
        } else if (window.utils?.showToast) {
            window.utils.showToast(window.i18n ? 'Sharing not available' : 'Funcionalidad de compartir no disponible', 'error');
        }
    }

    // ─── Modal Etiquetar Selección en Bloque ──────────────────────
    openTagSelectedModal() {
        if (!this.selectedRecipes || this.selectedRecipes.size === 0) return;
        const count = this.selectedRecipes.size;
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        const modal = document.getElementById('tagRecipeModal');
        const titleEl = document.getElementById('tagModalTitle');
        const subtitleEl = document.getElementById('tagModalSubtitle');
        const inputEl = document.getElementById('tagModalInput');

        if (!modal) return;

        if (titleEl) {
            titleEl.textContent = isEn ? `Tag recipes (${count})` : `Etiquetar recetas (${count})`;
        }
        if (subtitleEl) {
            subtitleEl.textContent = isEn 
                ? `Assign tags to the ${count} selected recipes.` 
                : `Asigna una o más etiquetas a las ${count} recetas seleccionadas.`;
        }
        if (inputEl) inputEl.value = '';

        this.modalSelectedTags = new Set();

        // Sugerencias populares de etiquetas
        const defaultSuggestions = [
            'Salsas', 'Postres', 'Bebidas', 'Guarniciones', 
            'Desayuno', 'Platos Fuertes', 'Cenas', 'Rápidas', 
            'Vegetariano', 'Saludable', 'Pastas', 'Mariscos', 'Carnes'
        ];

        // Recolectar etiquetas existentes del recetario para enriquecer sugerencias
        const existingTagsInDB = new Set();
        (this.currentRecipes || []).forEach(r => {
            if (Array.isArray(r.tags)) {
                r.tags.forEach(t => { if (t && typeof t === 'string' && t.trim()) existingTagsInDB.add(t.trim()); });
            }
        });

        const allSuggestions = Array.from(new Set([...defaultSuggestions, ...existingTagsInDB]));
        this.modalSuggestedTags = allSuggestions;

        this.renderTagModalChips();
        modal.classList.remove('hidden');
    }

    closeTagModal() {
        const modal = document.getElementById('tagRecipeModal');
        if (modal) modal.classList.add('hidden');
        this.modalSelectedTags = null;
    }

    addCustomTagToModal() {
        const inputEl = document.getElementById('tagModalInput');
        if (!inputEl) return;
        const val = inputEl.value.trim();
        if (!val) return;
        
        if (!this.modalSelectedTags) this.modalSelectedTags = new Set();
        this.modalSelectedTags.add(val);
        inputEl.value = '';
        this.renderTagModalChips();
    }

    toggleModalTag(tag) {
        if (!this.modalSelectedTags) this.modalSelectedTags = new Set();
        if (this.modalSelectedTags.has(tag)) {
            this.modalSelectedTags.delete(tag);
        } else {
            this.modalSelectedTags.add(tag);
        }
        this.renderTagModalChips();
    }

    removeModalTag(tag) {
        if (this.modalSelectedTags) {
            this.modalSelectedTags.delete(tag);
            this.renderTagModalChips();
        }
    }

    renderTagModalChips() {
        const selectedContainer = document.getElementById('tagModalSelectedList');
        const suggestionsContainer = document.getElementById('tagModalSuggestionsList');
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        if (selectedContainer) {
            if (!this.modalSelectedTags || this.modalSelectedTags.size === 0) {
                selectedContainer.innerHTML = `<span style="font-size: 13px; color: #94A3B8; font-style: italic;">${isEn ? 'No tags selected yet. Click below or write one.' : 'Ninguna etiqueta seleccionada. Elige una abajo o escribe arriba.'}</span>`;
            } else {
                selectedContainer.innerHTML = Array.from(this.modalSelectedTags).map(tag => {
                    const safeTag = tag.replace(/"/g, '&quot;').replace(/'/g, "\\'");
                    return `
                        <span class="tag-chip-pill selected">
                            <span>${tag}</span>
                            <span class="remove-chip-btn" onclick="window.dashboard.removeModalTag('${safeTag}')" title="Eliminar">✕</span>
                        </span>
                    `;
                }).join('');
            }
        }

        if (suggestionsContainer) {
            const suggestions = this.modalSuggestedTags || [];
            suggestionsContainer.innerHTML = suggestions.map(tag => {
                const isSelected = this.modalSelectedTags && this.modalSelectedTags.has(tag);
                const safeTag = tag.replace(/"/g, '&quot;').replace(/'/g, "\\'");
                return `
                    <button type="button" class="tag-chip-pill ${isSelected ? 'selected' : ''}" onclick="window.dashboard.toggleModalTag('${safeTag}')">
                        <span class="material-symbols-outlined" style="font-size: 15px;">${isSelected ? 'check' : 'add'}</span>
                        <span>${tag}</span>
                    </button>
                `;
            }).join('');
        }
    }

    async applyTagsToSelected() {
        if (!this.modalSelectedTags || this.modalSelectedTags.size === 0) {
            window.showToast('Por favor añade o selecciona al menos una etiqueta', 'warning');
            return;
        }

        const tagsToApply = Array.from(this.modalSelectedTags);
        const selectedIds = Array.from(this.selectedRecipes);
        const count = selectedIds.length;
        const confirmBtn = document.getElementById('btnConfirmTagModal');
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Guardando...';
        }

        try {
            window.showToast('Aplicando etiquetas en bloque...', 'info');
            for (const id of selectedIds) {
                const recipe = (this.currentRecipes || []).find(r => String(r.id) === String(id));
                const currentTags = Array.isArray(recipe?.tags) ? recipe.tags : [];
                // Unir etiquetas sin duplicados
                const mergedTags = Array.from(new Set([...currentTags, ...tagsToApply]));

                if (window.db && typeof window.db.updateRecipe === 'function') {
                    await window.db.updateRecipe(id, { tags: mergedTags });
                } else if (window.supabaseClient) {
                    await window.supabaseClient.from('recipes').update({ tags: mergedTags }).eq('id', id);
                }

                if (recipe) {
                    recipe.tags = mergedTags;
                }
            }

            window.showToast(`Etiquetas aplicadas con éxito a ${count} recetas`, 'success');
            this.closeTagModal();
            this.clearSelection();
            await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
        } catch (err) {
            console.error('[Dashboard] Error applying tags:', err);
            window.showToast('Error al guardar etiquetas: ' + (err.message || err), 'error');
        } finally {
            if (confirmBtn) {
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Aplicar';
            }
        }
    }



    printSelectedRecipes(recipes) {
        if (!recipes || recipes.length === 0) return;
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            window.print();
            return;
        }

        const itemsHTML = recipes.map((r, i) => {
            const name = (isEn ? (r.name_en || r.name_es) : r.name_es) || r.name || 'Receta';
            return `
                <div style="page-break-inside: avoid; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
                    <h2 style="margin: 0 0 8px 0; color: #047857; font-size: 20px;">${i + 1}. ${name}</h2>
                    ${r.pantry_es ? `<p style="margin: 0 0 6px 0; font-size: 13px; color: #475569;"><strong>Carpeta:</strong> ${r.pantry_es}</p>` : ''}
                    ${Array.isArray(r.tags) && r.tags.length > 0 ? `<p style="margin: 0 0 6px 0; font-size: 13px; color: #475569;"><strong>Etiquetas:</strong> ${r.tags.join(', ')}</p>` : ''}
                    ${r.description_es ? `<p style="margin: 8px 0 12px 0; font-size: 14px; line-height: 1.5; color: #334155;">${r.description_es}</p>` : ''}
                    <p style="margin: 0; font-size: 11px; color: #94A3B8;">Recipe Pantry • ${window.location.origin}/recipe-detail?id=${r.id}</p>
                </div>
            `;
        }).join('');

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Exportar Recetas - Recipe Pantry</title>
                <style>
                    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #0F172A; max-width: 800px; margin: 0 auto; }
                    h1 { color: #1E293B; border-bottom: 2px solid #10B981; padding-bottom: 12px; font-size: 24px; }
                    @media print { body { padding: 0; } }
                </style>
            </head>
            <body>
                <h1>🍳 Recetas Seleccionadas (${recipes.length})</h1>
                ${itemsHTML}
                <script>
                    window.onload = function() { window.print(); }
                </script>
            </body>
            </html>
        `);
        printWindow.document.close();
    }
    // ─── Menú "Crear" Estilo Dropbox (Desktop) ──────────────────
    updateDropboxMenuItems() {
        const menu = document.getElementById('newDropboxMenu');
        if (!menu) return;
        const itemsContainer = menu.querySelector('.dropbox-create-items');
        const heading = menu.querySelector('.dropbox-create-heading');
        const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';

        if (this.currentView === 'suppliers') {
            if (heading) heading.textContent = isEn ? 'Suppliers & Orders' : 'Proveedores y Pedidos';
            if (itemsContainer) {
                itemsContainer.innerHTML = `
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('supplier-order')">
                        <div class="row-icon-box" style="background: rgba(16, 185, 129, 0.12); color: var(--primary-dark);">
                            <span class="material-symbols-outlined">shopping_cart_checkout</span>
                        </div>
                        <span class="row-title">${isEn ? 'Make Orders' : 'Hacer Órdenes'}</span>
                    </div>
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('supplier')">
                        <div class="row-icon-box" style="background: rgba(16, 185, 129, 0.12); color: var(--primary-dark);">
                            <span class="material-symbols-outlined">add_business</span>
                        </div>
                        <span class="row-title">${isEn ? 'New Supplier' : 'Nuevo Proveedor'}</span>
                    </div>
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('supplier-item')">
                        <div class="row-icon-box" style="background: rgba(16, 185, 129, 0.12); color: var(--primary-dark);">
                            <span class="material-symbols-outlined">add_photo_alternate</span>
                        </div>
                        <span class="row-title">${isEn ? 'Add Product' : 'Agregar Producto'}</span>
                    </div>
                `;
            }
        } else {
            if (heading) heading.textContent = isEn ? 'Create' : 'Crear';
            if (itemsContainer) {
                itemsContainer.innerHTML = `
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('folder')">
                        <div class="row-icon-box">
                            <span class="material-symbols-outlined">folder</span>
                        </div>
                        <span class="row-title">${isEn ? 'Folder' : 'Carpeta'}</span>
                    </div>
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('document')">
                        <div class="row-icon-box">
                            <span class="material-symbols-outlined">menu_book</span>
                        </div>
                        <span class="row-title" data-i18n="newRecipeDoc">${isEn ? 'Recipe' : 'Receta'}</span>
                    </div>
                    <div class="dropbox-create-row" onclick="window.dashboard.handleDropboxOption('scan')">
                        <div class="row-icon-box">
                            <span class="material-symbols-outlined">document_scanner</span>
                        </div>
                        <span class="row-title">${isEn ? 'Scan Recipe' : 'Escanear Receta'}</span>
                    </div>
                `;
            }
        }
    }

    toggleNewDropboxMenu(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        const menu = document.getElementById('newDropboxMenu');
        if (!menu) return;
        const isHidden = menu.classList.contains('hidden');
        if (isHidden) {
            this.updateDropboxMenuItems();
            menu.classList.remove('hidden');
        } else {
            menu.classList.add('hidden');
        }
    }

    closeNewDropboxMenu(e) {
        if (e) e.stopPropagation();
        const menu = document.getElementById('newDropboxMenu');
        if (menu) menu.classList.add('hidden');
    }

    // ─── Material 3 FAB Menu / Speed Dial (Móvil) ────────────────
    toggleFabMenu(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        if (this.currentView === 'menu' && window.restaurantMenu && !window.restaurantMenu.hasMenu) {
            window.restaurantMenu.openCreateMenuModal();
            return;
        }
        const fab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
        if (fab && fab.classList.contains('fab-menu-open')) {
            this.closeFabMenu();
        } else {
            this.openFabMenu();
        }
    }

    openFabMenu() {
        const fab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
        const actions = document.getElementById('m3FabActions');
        const scrim = document.getElementById('m3FabScrim');

        if (actions) {
            const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';
            if (this.currentView === 'suppliers') {
                actions.innerHTML = `
                    <div class="m3-fab-action-item" data-action="supplier-order" onclick="window.dashboard.handleDropboxOption('supplier-order')">
                        <span class="m3-fab-action-label">${isEn ? 'Make Orders' : 'Hacer Órdenes'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'Make Orders' : 'Hacer Órdenes'}">
                            <span class="material-symbols-outlined">shopping_cart_checkout</span>
                        </button>
                    </div>
                    <div class="m3-fab-action-item" data-action="supplier" onclick="window.dashboard.handleDropboxOption('supplier')">
                        <span class="m3-fab-action-label">${isEn ? 'New Supplier' : 'Nuevo Proveedor'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'New Supplier' : 'Nuevo Proveedor'}">
                            <span class="material-symbols-outlined">add_business</span>
                        </button>
                    </div>
                    <div class="m3-fab-action-item" data-action="supplier-item" onclick="window.dashboard.handleDropboxOption('supplier-item')">
                        <span class="m3-fab-action-label">${isEn ? 'Add Product' : 'Agregar Producto'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'Add Product' : 'Agregar Producto'}">
                            <span class="material-symbols-outlined">add_photo_alternate</span>
                        </button>
                    </div>
                `;
            } else if (this.currentView === 'menu') {
                actions.innerHTML = `
                    <div class="m3-fab-action-item" data-action="menu-dish" onclick="window.dashboard.handleDropboxOption('menu-dish')">
                        <span class="m3-fab-action-label">${isEn ? 'Add Dish' : 'Agregar Plato'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'Add Dish' : 'Agregar Plato'}">
                            <span class="material-symbols-outlined">restaurant_menu</span>
                        </button>
                    </div>
                `;
            } else {
                actions.innerHTML = `
                    <div class="m3-fab-action-item" data-action="folder" onclick="window.dashboard.handleDropboxOption('folder')">
                        <span class="m3-fab-action-label" data-i18n="newFolder">${isEn ? 'Folder' : 'Carpeta'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'New Folder' : 'Nueva Carpeta'}">
                            <span class="material-symbols-outlined">create_new_folder</span>
                        </button>
                    </div>
                    <div class="m3-fab-action-item" data-action="document" onclick="window.dashboard.handleDropboxOption('document')">
                        <span class="m3-fab-action-label" data-i18n="newRecipeDoc">${isEn ? 'Recipe' : 'Receta'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'New Recipe' : 'Nueva Receta'}">
                            <span class="material-symbols-outlined">menu_book</span>
                        </button>
                    </div>
                    <div class="m3-fab-action-item" data-action="scan" onclick="window.dashboard.handleDropboxOption('scan')">
                        <span class="m3-fab-action-label" data-i18n="scanRecipeBtn">${isEn ? 'Scan Recipe' : 'Escanear Receta'}</span>
                        <button type="button" class="m3-fab-mini-btn" title="${isEn ? 'Scan Recipe' : 'Escanear Receta'}">
                            <span class="material-symbols-outlined">document_scanner</span>
                        </button>
                    </div>
                `;
            }
        }

        if (fab) {
            fab.classList.add('fab-menu-open');
            fab.setAttribute('aria-expanded', 'true');
        }
        if (scrim) {
            scrim.classList.remove('hidden');
            void scrim.offsetHeight;
            scrim.classList.add('active');
        }
        if (actions) {
            actions.classList.remove('hidden');
            void actions.offsetHeight;
            actions.classList.add('active');
        }
    }

    closeFabMenu() {
        const fab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
        const actions = document.getElementById('m3FabActions');
        const scrim = document.getElementById('m3FabScrim');

        if (fab) {
            fab.classList.remove('fab-menu-open');
            fab.setAttribute('aria-expanded', 'false');
        }
        if (actions) {
            actions.classList.remove('active');
            setTimeout(() => {
                const currentFab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
                if (!currentFab?.classList.contains('fab-menu-open')) {
                    actions.classList.add('hidden');
                }
            }, 240);
        }
        if (scrim) {
            scrim.classList.remove('active');
            setTimeout(() => {
                const currentFab = document.getElementById('mainFabBtn') || document.querySelector('.fab-m3');
                if (!currentFab?.classList.contains('fab-menu-open')) {
                    scrim.classList.add('hidden');
                }
            }, 240);
        }
    }

    handleDropboxOption(option) {
        this.closeNewDropboxMenu();
        this.closeFabMenu();
        if (option === 'supplier-order') {
            if (window.suppliersManager) {
                window.suppliersManager.startMakingOrders();
            }
        } else if (option === 'supplier') {
            if (window.suppliersManager) {
                window.suppliersManager.openSupplierForm();
            }
        } else if (option === 'supplier-item') {
            if (window.suppliersManager) {
                window.suppliersManager.openItemForm();
            }
        } else if (option === 'menu-dish') {
            if (window.restaurantMenu) {
                window.restaurantMenu.showAddDishForm();
            }
        } else if (option === 'menu-create') {
            if (window.restaurantMenu) {
                window.restaurantMenu.openCreateMenuModal();
            }
        } else if (option === 'folder') {
            this.promptNewFolder();
        } else if (option === 'document') {
            const folderParam = this.currentFolder ? `?folder=${encodeURIComponent(this.currentFolder)}&returnTo=folder` : '';
            if (window.innerWidth <= 768) {
                this.openRecipeFormBottomSheet(folderParam);
            } else {
                window.location.href = `/recipe-form${folderParam}`;
            }
        } else if (option === 'scan') {
            const folderParam = this.currentFolder ? `?folder=${encodeURIComponent(this.currentFolder)}&returnTo=folder` : '';
            window.location.href = `/ocr${folderParam}`;
        }
    }

    /** Cierra el Bottom Sheet móvil de Nueva Receta */
    closeRecipeFormBottomSheet() {
        const backdrop = document.getElementById('m3RecipeSheetBackdrop');
        const sheet = document.getElementById('m3RecipeSheet');
        if (backdrop) backdrop.remove();
        if (sheet) sheet.remove();
        if (this._recipeSheetMessageHandler) {
            window.removeEventListener('message', this._recipeSheetMessageHandler);
            this._recipeSheetMessageHandler = null;
        }
    }

    /** Abre el formulario de Nueva Receta en un Bottom Sheet M3 Expressive (solo móvil) */
    openRecipeFormBottomSheet(folderParam = '') {
        this.closeRecipeFormBottomSheet();
        const isEn = (window.i18n && window.i18n.getLang() === 'en') || document.documentElement.lang === 'en';
        const extraParams = folderParam ? `&${folderParam.replace(/^\?/, '')}` : '';
        const iframeSrc = `/recipe-form?embed=sheet${extraParams}`;

        const backdrop = document.createElement('div');
        backdrop.className = 'm3-sheet-backdrop';
        backdrop.id = 'm3RecipeSheetBackdrop';
        backdrop.onclick = () => this.closeRecipeFormBottomSheet();

        const sheet = document.createElement('div');
        sheet.className = 'm3-modal-bottom-sheet m3-form-bottom-sheet m3-recipe-bottom-sheet';
        sheet.id = 'm3RecipeSheet';
        sheet.onclick = (e) => e.stopPropagation();

        sheet.innerHTML = `
            <div class="m3-form-sheet-header">
                <div class="m3-sheet-drag-handle" id="m3RecipeSheetHandle" style="margin-bottom: 10px; cursor: pointer;"></div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
                    <div style="min-width: 0; flex: 1;">
                        <h2 style="margin: 0; font-size: 18px; font-weight: 800; color: var(--text-main); letter-spacing: -0.01em; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                            ${isEn ? 'New Recipe' : 'Nueva Receta'}
                        </h2>
                    </div>
                    <button type="button" id="m3RecipeSheetCloseBtn" class="btn-icon-m3" aria-label="${isEn ? 'Close' : 'Cerrar'}" style="width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--border); background: var(--bg); display: flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer;">
                        <span class="material-symbols-outlined" style="font-size: 20px; color: var(--text-secondary);">close</span>
                    </button>
                </div>
            </div>
            <iframe src="${iframeSrc}" title="${isEn ? 'New Recipe' : 'Nueva Receta'}" style="width: 100%; height: 100%; flex: 1; min-height: 0; border: none; background: #FFFFFF;"></iframe>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(sheet);

        const setFullscreen = (next) => {
            sheet.style.removeProperty('transition');
            sheet.style.removeProperty('height');
            sheet.style.transform = '';
            sheet.classList.toggle('is-fullscreen', next);
        };

        const handleEl = sheet.querySelector('#m3RecipeSheetHandle');
        const closeBtn = sheet.querySelector('#m3RecipeSheetCloseBtn');
        const headerEl = sheet.querySelector('.m3-form-sheet-header');

        if (handleEl) handleEl.onclick = () => setFullscreen(!sheet.classList.contains('is-fullscreen'));
        if (closeBtn) closeBtn.onclick = () => this.closeRecipeFormBottomSheet();

        if (headerEl) {
            let startY = 0;
            let diffY = 0;
            let baseHeight = 0;
            let wasFullscreen = false;

            headerEl.addEventListener('touchstart', (e) => {
                startY = e.touches[0].clientY;
                diffY = 0;
                wasFullscreen = sheet.classList.contains('is-fullscreen');
                baseHeight = sheet.offsetHeight || Math.round(window.innerHeight * 0.88);
            }, { passive: true });

            headerEl.addEventListener('touchmove', (e) => {
                diffY = e.touches[0].clientY - startY;
                sheet.style.setProperty('transition', 'none', 'important');
                if (!wasFullscreen && diffY < 0) {
                    const targetH = Math.min(window.innerHeight, baseHeight - diffY);
                    sheet.style.setProperty('height', `${targetH}px`, 'important');
                    sheet.style.transform = '';
                } else if (wasFullscreen && diffY > 0) {
                    const targetH = Math.max(window.innerHeight * 0.72, window.innerHeight - diffY);
                    sheet.style.setProperty('height', `${targetH}px`, 'important');
                    sheet.style.transform = '';
                } else if (!wasFullscreen && diffY > 0) {
                    sheet.style.transform = `translateY(${diffY}px)`;
                }
            }, { passive: true });

            headerEl.addEventListener('touchend', () => {
                sheet.style.removeProperty('transition');
                sheet.style.removeProperty('height');
                sheet.style.transform = '';
                if (!wasFullscreen && diffY < -35) {
                    setFullscreen(true);
                } else if (wasFullscreen && diffY > 40) {
                    setFullscreen(false);
                } else if (!wasFullscreen && diffY > 90) {
                    this.closeRecipeFormBottomSheet();
                }
                diffY = 0;
            }, { passive: true });
        }

        this._recipeSheetMessageHandler = (event) => {
            if (!event.data || typeof event.data !== 'object') return;
            if (event.data.type === 'recipe-sheet-close') {
                this.closeRecipeFormBottomSheet();
            } else if (event.data.type === 'recipe-sheet-saved') {
                const { recipeId, folder } = event.data;
                this.closeRecipeFormBottomSheet();
                if (recipeId) {
                    window.location.href = `/recipe-detail?id=${recipeId}&f=1${folder ? '&folder=' + folder : ''}`;
                } else if (typeof this.loadRecipes === 'function') {
                    this.loadRecipes();
                }
            }
        };
        window.addEventListener('message', this._recipeSheetMessageHandler);
    }

    // ─── Gestión de Carpetas Privadas ────────────────────────────
    renderFolders() {
        const breadcrumb = document.getElementById('folderBreadcrumb');
        const folderLabel = document.getElementById('currentFolderNameLabel');
        const dashHeader = document.querySelector('.dashboard-header');

        if (this.currentView !== 'recipes') {
            if (breadcrumb) {
                breadcrumb.classList.add('hidden');
                breadcrumb.style.display = 'none';
            }
            const carouselSection = document.getElementById('suggestedCarouselSection');
            if (carouselSection) {
                carouselSection.classList.add('hidden');
                carouselSection.style.display = 'none';
            }
            if (['allergens', 'menu', 'help', 'settings'].includes(this.currentView)) {
                if (dashHeader) {
                    dashHeader.classList.add('hidden');
                    dashHeader.style.display = 'none';
                }
            } else if (dashHeader && !this.isSelectionMode) {
                dashHeader.classList.remove('hidden');
                dashHeader.style.display = '';
            }
            return;
        }

        if (this.currentFolder) {
            document.documentElement.setAttribute('data-active-folder', this.currentFolder);
            // Vista dentro de una carpeta: ocultar cabecera superior "Recetas" y carrusel
            if (dashHeader && !this.isSelectionMode) {
                dashHeader.classList.add('hidden');
            }

            const carouselSection = document.getElementById('suggestedCarouselSection');
            if (carouselSection) {
                carouselSection.classList.add('hidden');
            }

            if (breadcrumb) {
                breadcrumb.classList.remove('hidden');
                breadcrumb.style.display = 'flex';
                const isFavFolder = this.currentFolder === 'Favoritos';
                const targetFolderClean = this.currentFolder.trim().toLowerCase();
                const hasRecs = this.currentRecipes && this.currentRecipes.length > 0;
                let folderCount = null;
                if (hasRecs) {
                    if (isFavFolder) {
                        folderCount = ((this.currentRecipes || []).filter(r => r.is_favorite).length) + ((this.favoriteNotes || []).length);
                    } else {
                        folderCount = (this.currentRecipes || []).filter(r => {
                            const fEs = (r.pantry_es || '').trim().toLowerCase();
                            const fEn = (r.pantry_en || '').trim().toLowerCase();
                            return fEs === targetFolderClean || fEn === targetFolderClean;
                        }).length;
                    }
                }
                const favLabel = window.i18n ? (window.i18n.t('navFavorites') || 'Favoritos') : 'Favoritos';
                const displayName = isFavFolder ? favLabel : this.currentFolder;
                if (folderLabel) folderLabel.textContent = folderCount !== null ? `${displayName} (${folderCount})` : displayName;

                const crumbIcon = breadcrumb.querySelector('.folder-crumb-icon');
                if (crumbIcon) {
                    crumbIcon.textContent = isFavFolder ? 'star' : 'folder';
                    crumbIcon.style.color = isFavFolder ? '#f59e0b' : '';
                    if (isFavFolder) {
                        crumbIcon.style.fontVariationSettings = "'FILL' 1";
                    } else {
                        crumbIcon.style.fontVariationSettings = '';
                    }
                }
                const moreActions = breadcrumb.querySelector('.folder-breadcrumb-actions');
                if (moreActions) {
                    moreActions.style.display = isFavFolder ? 'none' : '';
                }
            }
        } else {
            document.documentElement.removeAttribute('data-active-folder');
            // Vista raíz de Mis Recetas: mostrar cabecera "Recetas"
            if (breadcrumb) {
                breadcrumb.classList.add('hidden');
                breadcrumb.style.display = 'none';
            }
            if (dashHeader) {
                dashHeader.classList.remove('hidden');
            }
        }
    }

    renderFolderRow(folderName, count) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const safeF = folderName.replace(/'/g, "\\'");
        return `
            <div class="file-row-m3 folder-row-dropbox" 
                 data-folder="${safeF}"
                 role="option"
                 tabindex="0"
                 onclick="window.dashboard.openFolder('${safeF}')"
                 style="cursor: pointer; background: #FAFDFB; border-bottom: 1.5px solid #F0FDF4;">
                
                <div class="col-checkbox" onclick="event.stopPropagation()">
                    <span class="material-symbols-outlined" style="font-size: 20px; color: #D1D5DB;">folder</span>
                </div>

                <div class="col-icon">
                    <span class="material-symbols-outlined" style="font-size: 26px; color: #10B981; font-variation-settings: 'FILL' 1;">folder</span>
                </div>

                <div class="col-name text-ellipsis" style="display: flex; align-items: center; gap: 8px;">
                    <span class="recipe-name" style="font-weight: 700; color: #111827;">${folderName}</span>
                    <span style="font-size: 11.5px; color: #059669; font-weight: 600; background: #ECFDF5; padding: 1px 7px; border-radius: 6px;">${count} ${count === 1 ? (isEn ? 'receta' : 'receta') : (isEn ? 'recetas' : 'recetas')}</span>
                </div>

                <div class="col-access">
                    <span style="color: #6B7280; font-size: 13px;">${window.i18n ? window.i18n.t('accessPrivate') : 'Solo tú'}</span>
                </div>

                <div class="col-date">—</div>

                <div class="col-actions">
                    <div class="row-actions-dropbox">
                        <button type="button" class="btn-icon-m3 row-folder-action-btn" title="Compartir carpeta" onclick="event.stopPropagation(); window.dashboard.openShareFolderModal('${safeF}')">
                            <span class="material-symbols-outlined" style="font-size: 18px;">share</span>
                        </button>
                        <button type="button" class="btn-icon-m3 row-folder-action-btn" title="Copiar enlace" onclick="event.stopPropagation(); window.dashboard.copyFolderLink('${safeF}')">
                            <span class="material-symbols-outlined" style="font-size: 18px;">link</span>
                        </button>
                        <button type="button" class="btn-icon-m3 row-folder-action-btn" title="Más opciones" onclick="event.stopPropagation(); window.dashboard.toggleFolderCardMenu(event, '${safeF}')">
                            <span class="material-symbols-outlined" style="font-size: 18px;">more_vert</span>
                        </button>
                        <button type="button" class="btn-icon-m3" title="Abrir carpeta" onclick="event.stopPropagation(); window.dashboard.openFolder('${safeF}')">
                            <span class="material-symbols-outlined">chevron_right</span>
                        </button>
                    </div>
                    <button type="button" class="btn-icon-m3 mobile-action-btn" onclick="event.stopPropagation(); window.dashboard.toggleFolderCardMenu(event, '${safeF}')">
                        <span class="material-symbols-outlined">more_vert</span>
                    </button>
                </div>
            </div>
        `;
    }

    renderSuggestedCarousel(folders = [], counts = {}) {
        const section = document.getElementById('suggestedCarouselSection');
        const track = document.getElementById('suggestedCarouselTrack');
        if (!section || !track) return;

        folders = (folders || []).filter(f => f && f.trim().toLowerCase() !== 'prueba 2' && f.trim().toLowerCase() !== 'favoritos');

        const favRecipesCount = (this.currentRecipes || []).filter(r => r.is_favorite).length;
        const favNotesCount = (this.favoriteNotes || []).length;
        const totalFav = favRecipesCount + favNotesCount;

        if (this.currentView !== 'recipes' || this.currentFolder || (folders.length === 0 && totalFav === 0)) {
            section.classList.add('hidden');
            section.style.display = 'none';
            track.innerHTML = '';
            return;
        }

        const isEn = window.i18n && window.i18n.getLang() === 'en';

        let favoritesCard = '';
        if (totalFav > 0) {
            const favTitle = isEn ? 'Favorites' : 'Favoritos';
            let countLabel = '';
            if (favRecipesCount > 0 && favNotesCount > 0) {
                countLabel = `${favRecipesCount} ${favRecipesCount === 1 ? 'receta' : 'recetas'}, ${favNotesCount} ${favNotesCount === 1 ? 'nota' : 'notas'}`;
            } else if (favNotesCount > 0) {
                countLabel = `${favNotesCount} ${favNotesCount === 1 ? 'nota' : 'notas'}`;
            } else {
                countLabel = `${favRecipesCount} ${favRecipesCount === 1 ? 'receta' : 'recetas'}`;
            }
            favoritesCard = `
                <div class="dropbox-carousel-card favorites-carousel-card" data-folder="Favoritos" onclick="window.dashboard.openFolder('Favoritos')" title="${favTitle}">
                    <div class="card-media card-media-favorites">
                        <span class="material-symbols-outlined folder-icon">star</span>
                    </div>
                    <div class="card-meta">
                        <span class="card-title" title="${favTitle}">${favTitle}</span>
                        <span class="card-subtitle">Carpeta • ${countLabel}</span>
                    </div>
                </div>
            `;
        }

        const folderCards = folders.map(f => {
            const safeF = f.replace(/'/g, "\\'");
            const count = counts[f] || 0;
            const countLabel = `${count} ${count === 1 ? 'receta' : 'recetas'}`;

            return `
                <div class="dropbox-carousel-card" data-folder="${safeF}" onclick="window.dashboard.openFolder('${safeF}')">
                    <div class="card-media">
                        <span class="material-symbols-outlined folder-icon">folder</span>
                    </div>
                    <div class="card-meta">
                        <span class="card-title" title="${f}">${f}</span>
                        <span class="card-subtitle">Carpeta • ${countLabel}</span>
                    </div>
                    <div class="card-hover-actions" onclick="event.stopPropagation()">
                        <button type="button" class="card-action-btn" title="Compartir" onclick="window.dashboard.openShareFolderModal('${safeF}')">
                            <span class="material-symbols-outlined">share</span>
                        </button>
                        <button type="button" class="card-action-btn" title="Copiar enlace" onclick="window.dashboard.copyFolderLink('${safeF}')">
                            <span class="material-symbols-outlined">link</span>
                        </button>
                        <button type="button" class="card-action-btn" title="Más opciones" onclick="window.dashboard.toggleFolderCardMenu(event, '${safeF}')">
                            <span class="material-symbols-outlined">more_vert</span>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        track.innerHTML = favoritesCard + folderCards;
        section.classList.remove('hidden');
        section.style.display = '';

        // Escuchar scroll para actualizar flechas activas/desactivadas dinámicamente
        if (!track._scrollListenerAttached) {
            track._scrollListenerAttached = true;
            track.addEventListener('scroll', () => {
                this.updateCarouselNavState();
            }, { passive: true });
        }
        requestAnimationFrame(() => this.updateCarouselNavState());
        setTimeout(() => this.updateCarouselNavState(), 120);

        // Restaurar estado de visibilidad del ojo (recordar preferencia)
        const isCollapsed = localStorage.getItem('suggested_carousel_collapsed') === 'true';
        this.updateSuggestedCarouselState(isCollapsed);
    }

    toggleSuggestedCarousel() {
        const track = document.getElementById('suggestedCarouselTrack');
        const isCurrentlyHidden = track ? track.classList.contains('hidden') : false;
        const willCollapse = !isCurrentlyHidden;
        if (willCollapse) {
            localStorage.setItem('suggested_carousel_collapsed', 'true');
        } else {
            localStorage.removeItem('suggested_carousel_collapsed');
        }
        this.updateSuggestedCarouselState(willCollapse);
    }

    updateSuggestedCarouselState(isCollapsed) {
        const track = document.getElementById('suggestedCarouselTrack');
        const navButtons = document.getElementById('carouselNavButtons');
        const eyeIcon = document.getElementById('suggestedEyeIcon');

        if (isCollapsed) {
            if (track) track.classList.add('hidden');
            if (navButtons) navButtons.classList.add('hidden');
            if (eyeIcon) eyeIcon.textContent = 'visibility_off';
        } else {
            if (track) track.classList.remove('hidden');
            if (navButtons) navButtons.classList.remove('hidden');
            if (eyeIcon) eyeIcon.textContent = 'visibility';
            this.updateCarouselNavState();
        }
    }

    scrollCarousel(direction) {
        const track = document.getElementById('suggestedCarouselTrack');
        if (track) {
            track.scrollBy({ left: direction * 280, behavior: 'smooth' });
            setTimeout(() => this.updateCarouselNavState(), 320);
        }
    }

    updateCarouselNavState() {
        const track = document.getElementById('suggestedCarouselTrack');
        const prevBtn = document.getElementById('btnCarouselPrev');
        const nextBtn = document.getElementById('btnCarouselNext');
        if (!track || !prevBtn || !nextBtn) return;

        const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
        const scrollLeft = track.scrollLeft;

        // Si todas las carpetas caben sin scroll
        if (maxScroll <= 5) {
            prevBtn.disabled = true;
            prevBtn.classList.add('disabled');
            prevBtn.classList.remove('is-active');
            nextBtn.disabled = true;
            nextBtn.classList.add('disabled');
            nextBtn.classList.remove('is-active');
            return;
        }

        const canScrollPrev = scrollLeft > 8;
        const canScrollNext = scrollLeft < maxScroll - 8;

        prevBtn.disabled = !canScrollPrev;
        prevBtn.classList.toggle('disabled', !canScrollPrev);
        prevBtn.classList.toggle('is-active', canScrollPrev);

        nextBtn.disabled = !canScrollNext;
        nextBtn.classList.toggle('disabled', !canScrollNext);
        nextBtn.classList.toggle('is-active', canScrollNext);
    }

    openShareFolderModal(folderName) {
        this.closeFolderCardMenu();
        if (window.shareModal) {
            window.shareModal.open(folderName, 'folder');
        }
    }

    copyFolderLink(folderName) {
        this.closeFolderCardMenu();
        const url = `${window.location.origin}${window.location.pathname}?folder=${encodeURIComponent(folderName)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => {
                window.showToast('Enlace de la carpeta copiado al portapapeles', 'success');
            });
        } else {
            window.showToast('Enlace copiado', 'success');
        }
    }

    toggleFolderCardMenu(event, folderName) {
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        const menu = document.getElementById('folderCardMenu');
        if (!menu) return;

        if (this._activeFolderMenuName === folderName && !menu.classList.contains('hidden')) {
            this.closeFolderCardMenu();
            return;
        }

        this._activeFolderMenuName = folderName;
        const safeF = folderName.replace(/'/g, "\\'");
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const isMobile = window.innerWidth <= 768;

        // Destacar tarjeta de carpeta activa con borde verde
        document.querySelectorAll('.dropbox-carousel-card.menu-open').forEach(c => c.classList.remove('menu-open'));
        const card = event.currentTarget.closest('.dropbox-carousel-card') || event.currentTarget;
        if (card && card.classList) card.classList.add('menu-open');

        // Limpiar backdrop previo
        const oldBd = document.getElementById('m3SheetBackdrop');
        if (oldBd) oldBd.remove();

        // Calcular estadísticas de la carpeta
        const folderRecipes = (this.currentRecipes || []).filter(r => (r.pantry_es || r.pantry_en || '').trim().toLowerCase() === folderName.trim().toLowerCase());
        const recipeCount = folderRecipes.length;
        const countStr = `${recipeCount} ${isEn ? (recipeCount === 1 ? 'recipe' : 'recipes') : (recipeCount === 1 ? 'receta' : 'recetas')}`;

        let latestDate = null;
        folderRecipes.forEach(r => {
            const d = r.updated_at ? new Date(r.updated_at) : (r.created_at ? new Date(r.created_at) : null);
            if (d && !isNaN(d.getTime())) {
                if (!latestDate || d > latestDate) latestDate = d;
            }
        });
        const dateStr = latestDate
            ? latestDate.toLocaleDateString(isEn ? 'en-US' : 'es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
            : (isEn ? 'No modifications' : 'Sin modificaciones');

        if (isMobile) {
            menu.className = 'm3-modal-bottom-sheet';
            menu.style.position = '';
            menu.style.top = '';
            menu.style.left = '';
            menu.style.width = '';
            menu.style.height = '';
            menu.style.transform = '';

            menu.innerHTML = `
                <div class="m3-sheet-drag-handle" title="${isEn ? 'Tap or swipe to expand' : 'Toca o desliza para expandir'}"></div>
                <div class="m3-sheet-header">
                    <h4>${folderName}</h4>
                </div>
                <div class="m3-sheet-details-expanded">
                    <div class="m3-sheet-detail-row">
                        <span class="m3-sheet-detail-label">
                            <span class="material-symbols-outlined m3-sheet-detail-icon">menu_book</span>
                            <span>${isEn ? 'Recipes' : 'Recetas'}</span>
                        </span>
                        <span class="m3-sheet-detail-val">${countStr}</span>
                    </div>
                    <div class="m3-sheet-detail-row">
                        <span class="m3-sheet-detail-label">
                            <span class="material-symbols-outlined m3-sheet-detail-icon icon-time">schedule</span>
                            <span>${isEn ? 'Last modified' : 'Última modificación'}</span>
                        </span>
                        <span class="m3-sheet-detail-val">${dateStr}</span>
                    </div>
                </div>
                <div class="m3-sheet-quick-row">
                    <button type="button" class="m3-quick-pill" onclick="window.dashboard.copyFolderLink('${safeF}'); window.dashboard.closeFolderCardMenu();">
                        <span class="material-symbols-outlined">link</span>
                        <span>${isEn ? 'Copy link' : 'Copiar enlace'}</span>
                    </button>
                    <button type="button" class="m3-quick-pill" onclick="window.dashboard.openShareFolderModal('${safeF}'); window.dashboard.closeFolderCardMenu();">
                        <span class="material-symbols-outlined">share</span>
                        <span>${isEn ? 'Share' : 'Compartir'}</span>
                    </button>
                </div>
                <button type="button" class="context-menu-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.openFolder('${safeF}')">
                    <span class="material-symbols-outlined">folder_open</span>
                    <span>${isEn ? 'Open folder' : 'Abrir carpeta'}</span>
                </button>
                <button type="button" class="context-menu-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.renameFolderByName('${safeF}')">
                    <span class="material-symbols-outlined">edit_square</span>
                    <span>${isEn ? 'Rename' : 'Cambiar nombre'}</span>
                </button>
                <div class="context-menu-divider"></div>
                <button type="button" class="context-menu-item danger" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.deleteFolderByName('${safeF}')">
                    <span class="material-symbols-outlined">delete</span>
                    <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                </button>
            `;

            const backdrop = document.createElement('div');
            backdrop.className = 'm3-sheet-backdrop';
            backdrop.id = 'm3SheetBackdrop';
            backdrop.onclick = () => this.closeFolderCardMenu();
            document.body.appendChild(backdrop);

            menu.classList.remove('hidden');

            let touchStartY = 0;
            let touchDiffY = 0;
            let isExpanded = false;
            let initialHeight = 0;
            const smoothCurve = 'height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';

            const measureBaseHeight = () => {
                if (!isExpanded && menu.offsetHeight > 50) {
                    initialHeight = menu.offsetHeight;
                    menu.style.height = `${initialHeight}px`;
                }
            };
            requestAnimationFrame(measureBaseHeight);
            setTimeout(measureBaseHeight, 60);

            const dragHandle = menu.querySelector('.m3-sheet-drag-handle');
            if (dragHandle) {
                dragHandle.onclick = (e) => {
                    e.stopPropagation();
                    if (!initialHeight) initialHeight = menu.offsetHeight || 320;
                    isExpanded = !isExpanded;
                    menu.style.transition = smoothCurve;
                    void menu.offsetHeight;
                    menu.classList.toggle('is-expanded', isExpanded);
                    if (isExpanded) {
                        menu.style.height = '92vh';
                    } else {
                        menu.style.height = `${initialHeight}px`;
                    }
                    menu.style.transform = '';
                };
            }

            menu.ontouchstart = (e) => {
                touchStartY = e.touches[0].clientY;
                touchDiffY = 0;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;
            };

            menu.ontouchmove = (e) => {
                touchDiffY = e.touches[0].clientY - touchStartY;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;

                if (!isExpanded) {
                    if (touchDiffY < 0) {
                        const targetH = Math.min(window.innerHeight * 0.92, initialHeight - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    } else {
                        menu.style.transition = 'none';
                        menu.style.transform = `translateY(${touchDiffY}px)`;
                    }
                } else {
                    if (menu.scrollTop <= 2 && touchDiffY > 0) {
                        const startH = window.innerHeight * 0.92;
                        const targetH = Math.max(initialHeight, startH - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    }
                }
            };

            menu.ontouchend = () => {
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;
                menu.style.transition = smoothCurve;
                void menu.offsetHeight;

                if (!isExpanded) {
                    if (touchDiffY < -35) {
                        isExpanded = true;
                        menu.classList.add('is-expanded');
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    } else if (touchDiffY > 70) {
                        this.closeFolderCardMenu();
                    } else {
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = 'translateY(0)';
                    }
                } else {
                    if (touchDiffY > 40) {
                        isExpanded = false;
                        menu.classList.remove('is-expanded');
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = '';
                    } else {
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    }
                }
                touchDiffY = 0;
            };

        } else {
            // DESKTOP: Popover anclado
            menu.className = 'dropbox-folder-popover';
            menu.style.transform = '';
            menu.ontouchstart = null;
            menu.ontouchmove = null;
            menu.ontouchend = null;
            menu.innerHTML = `
                <div class="folder-popover-items">
                    <button type="button" class="folder-popover-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.openFolder('${safeF}')">
                        <span class="material-symbols-outlined">folder</span>
                        <span>${isEn ? 'Open folder' : 'Abrir carpeta'}</span>
                    </button>
                    <button type="button" class="folder-popover-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.openShareFolderModal('${safeF}')">
                        <span class="material-symbols-outlined">share</span>
                        <span>${isEn ? 'Share' : 'Compartir'}</span>
                    </button>
                    <button type="button" class="folder-popover-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.copyFolderLink('${safeF}')">
                        <span class="material-symbols-outlined">link</span>
                        <span>${isEn ? 'Copy link' : 'Copiar enlace'}</span>
                    </button>
                    <button type="button" class="folder-popover-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.renameFolderByName('${safeF}')">
                        <span class="material-symbols-outlined">edit</span>
                        <span>${isEn ? 'Rename' : 'Cambiar nombre'}</span>
                    </button>
                    <div class="folder-popover-divider"></div>
                    <button type="button" class="folder-popover-item item-danger" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.deleteFolderByName('${safeF}')">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                    </button>
                </div>
            `;

            const cardRect = card.getBoundingClientRect();
            const menuWidth = 200;
            const menuHeight = 220;

            menu.style.position = 'fixed';
            let topPos = cardRect.bottom + 6;
            if (topPos + menuHeight > window.innerHeight - 10) {
                topPos = Math.max(10, cardRect.top - menuHeight - 6);
            }
            menu.style.top = `${topPos}px`;

            let leftPos = cardRect.left;
            if (leftPos + menuWidth > window.innerWidth - 12) {
                leftPos = Math.max(12, cardRect.right - menuWidth);
            }
            menu.style.left = `${leftPos}px`;
            menu.classList.remove('hidden');
        }
    }

    toggleCurrentFolderMenu(event) {
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        if (!this.currentFolder) return;

        const menu = document.getElementById('folderCardMenu');
        if (!menu) return;

        if (this._activeFolderMenuName === '__current_folder__' && !menu.classList.contains('hidden')) {
            this.closeFolderCardMenu();
            return;
        }

        this._activeFolderMenuName = '__current_folder__';
        const safeF = this.currentFolder.replace(/'/g, "\\'");
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const isMobile = window.innerWidth <= 768;

        const oldBd = document.getElementById('m3SheetBackdrop');
        if (oldBd) oldBd.remove();

        // Calcular estadísticas de la carpeta
        const folderRecipes = (this.currentRecipes || []).filter(r => (r.pantry_es || r.pantry_en || '').trim().toLowerCase() === this.currentFolder.trim().toLowerCase());
        const recipeCount = folderRecipes.length;
        const countStr = `${recipeCount} ${isEn ? (recipeCount === 1 ? 'recipe' : 'recipes') : (recipeCount === 1 ? 'receta' : 'recetas')}`;

        let latestDate = null;
        folderRecipes.forEach(r => {
            const d = r.updated_at ? new Date(r.updated_at) : (r.created_at ? new Date(r.created_at) : null);
            if (d && !isNaN(d.getTime())) {
                if (!latestDate || d > latestDate) latestDate = d;
            }
        });
        const dateStr = latestDate
            ? latestDate.toLocaleDateString(isEn ? 'en-US' : 'es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
            : (isEn ? 'No modifications' : 'Sin modificaciones');

        if (isMobile) {
            menu.className = 'm3-modal-bottom-sheet';
            menu.style.position = '';
            menu.style.top = '';
            menu.style.left = '';
            menu.style.width = '';
            menu.style.height = '';
            menu.style.transform = '';

            menu.innerHTML = `
                <div class="m3-sheet-drag-handle" title="${isEn ? 'Tap or swipe to expand' : 'Toca o desliza para expandir'}"></div>
                <div class="m3-sheet-header">
                    <h4>${this.currentFolder}</h4>
                </div>
                <div class="m3-sheet-details-expanded">
                    <div class="m3-sheet-detail-row">
                        <span class="m3-sheet-detail-label">
                            <span class="material-symbols-outlined m3-sheet-detail-icon">menu_book</span>
                            <span>${isEn ? 'Recipes' : 'Recetas'}</span>
                        </span>
                        <span class="m3-sheet-detail-val">${countStr}</span>
                    </div>
                    <div class="m3-sheet-detail-row">
                        <span class="m3-sheet-detail-label">
                            <span class="material-symbols-outlined m3-sheet-detail-icon icon-time">schedule</span>
                            <span>${isEn ? 'Last modified' : 'Última modificación'}</span>
                        </span>
                        <span class="m3-sheet-detail-val">${dateStr}</span>
                    </div>
                </div>
                <div class="m3-sheet-quick-row">
                    <button type="button" class="m3-quick-pill" onclick="window.dashboard.copyFolderLink('${safeF}'); window.dashboard.closeFolderCardMenu();">
                        <span class="material-symbols-outlined">link</span>
                        <span>${isEn ? 'Copy link' : 'Copiar enlace'}</span>
                    </button>
                    <button type="button" class="m3-quick-pill" onclick="window.dashboard.openShareFolderModal('${safeF}'); window.dashboard.closeFolderCardMenu();">
                        <span class="material-symbols-outlined">share</span>
                        <span>${isEn ? 'Share' : 'Compartir'}</span>
                    </button>
                </div>
                <button type="button" class="context-menu-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.renameCurrentFolder()">
                    <span class="material-symbols-outlined">edit_square</span>
                    <span>${isEn ? 'Edit name' : 'Cambiar nombre'}</span>
                </button>
                <div class="context-menu-divider"></div>
                <button type="button" class="context-menu-item danger" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.deleteCurrentFolder()">
                    <span class="material-symbols-outlined">delete</span>
                    <span>${isEn ? 'Delete folder' : 'Eliminar carpeta'}</span>
                </button>
            `;

            const backdrop = document.createElement('div');
            backdrop.className = 'm3-sheet-backdrop';
            backdrop.id = 'm3SheetBackdrop';
            backdrop.onclick = () => this.closeFolderCardMenu();
            document.body.appendChild(backdrop);

            menu.classList.remove('hidden');

            let touchStartY = 0;
            let touchDiffY = 0;
            let isExpanded = false;
            let initialHeight = 0;
            const smoothCurve = 'height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';

            const measureBaseHeight = () => {
                if (!isExpanded && menu.offsetHeight > 50) {
                    initialHeight = menu.offsetHeight;
                    menu.style.height = `${initialHeight}px`;
                }
            };
            requestAnimationFrame(measureBaseHeight);
            setTimeout(measureBaseHeight, 60);

            const dragHandle = menu.querySelector('.m3-sheet-drag-handle');
            if (dragHandle) {
                dragHandle.onclick = (e) => {
                    e.stopPropagation();
                    if (!initialHeight) initialHeight = menu.offsetHeight || 320;
                    isExpanded = !isExpanded;
                    menu.style.transition = smoothCurve;
                    void menu.offsetHeight;
                    menu.classList.toggle('is-expanded', isExpanded);
                    if (isExpanded) {
                        menu.style.height = '92vh';
                    } else {
                        menu.style.height = `${initialHeight}px`;
                    }
                    menu.style.transform = '';
                };
            }

            menu.ontouchstart = (e) => {
                touchStartY = e.touches[0].clientY;
                touchDiffY = 0;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;
            };

            menu.ontouchmove = (e) => {
                touchDiffY = e.touches[0].clientY - touchStartY;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;

                if (!isExpanded) {
                    if (touchDiffY < 0) {
                        const targetH = Math.min(window.innerHeight * 0.92, initialHeight - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    } else {
                        menu.style.transition = 'none';
                        menu.style.transform = `translateY(${touchDiffY}px)`;
                    }
                } else {
                    if (menu.scrollTop <= 2 && touchDiffY > 0) {
                        const startH = window.innerHeight * 0.92;
                        const targetH = Math.max(initialHeight, startH - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    }
                }
            };

            menu.ontouchend = () => {
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 320;
                menu.style.transition = smoothCurve;
                void menu.offsetHeight;

                if (!isExpanded) {
                    if (touchDiffY < -35) {
                        isExpanded = true;
                        menu.classList.add('is-expanded');
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    } else if (touchDiffY > 70) {
                        this.closeFolderCardMenu();
                    } else {
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = 'translateY(0)';
                    }
                } else {
                    if (touchDiffY > 40) {
                        isExpanded = false;
                        menu.classList.remove('is-expanded');
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = '';
                    } else {
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    }
                }
                touchDiffY = 0;
            };

        } else {
            menu.className = 'm3-expressive-menu';
            menu.style.transform = '';
            menu.ontouchstart = null;
            menu.ontouchmove = null;
            menu.ontouchend = null;
            menu.innerHTML = `
                <div class="m3-menu-header">
                    <span class="m3-menu-title">${this.currentFolder}</span>
                </div>
                <div class="m3-menu-items">
                    <button type="button" class="m3-menu-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.renameCurrentFolder()">
                        <span class="material-symbols-outlined">edit</span>
                        <span>${isEn ? 'Edit name' : 'Editar'}</span>
                    </button>
                    <button type="button" class="m3-menu-item" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.openShareFolderModal('${safeF}')">
                        <span class="material-symbols-outlined">share</span>
                        <span>${isEn ? 'Share' : 'Compartir'}</span>
                    </button>
                    <div class="m3-menu-divider"></div>
                    <button type="button" class="m3-menu-item m3-item-danger" onclick="window.dashboard.closeFolderCardMenu(); window.dashboard.deleteCurrentFolder()">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete folder' : 'Eliminar'}</span>
                    </button>
                </div>
            `;

            const btn = event.currentTarget;
            const rect = btn.getBoundingClientRect();
            const menuWidth = 190;
            menu.style.position = 'fixed';
            menu.style.width = `${menuWidth}px`;
            menu.style.top = `${rect.bottom + 6}px`;
            let leftPos = rect.right - menuWidth;
            if (leftPos < 10) leftPos = 10;
            menu.style.left = `${leftPos}px`;
            menu.classList.remove('hidden');
        }
    }

    closeFolderCardMenu() {
        const menu = document.getElementById('folderCardMenu');
        if (menu) {
            menu.classList.add('hidden');
            menu.style.transform = '';
            menu.ontouchstart = null;
            menu.ontouchmove = null;
            menu.ontouchend = null;
        }
        const bd = document.getElementById('m3SheetBackdrop');
        if (bd) bd.remove();
        document.querySelectorAll('.dropbox-carousel-card.menu-open').forEach(c => c.classList.remove('menu-open'));
        this._activeFolderMenuName = null;
    }

    renameFolderByName(folderName) {
        if (!folderName) return;
        this.closeFolderCardMenu();
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        // 1. Localizar el elemento que contiene el nombre de la carpeta
        let targetEl = null;
        let cardContainer = null;

        // Intentar en el carrusel de carpetas
        const carouselCards = document.querySelectorAll('.dropbox-carousel-card');
        for (const card of carouselCards) {
            if (card.getAttribute('data-folder') === folderName) {
                targetEl = card.querySelector('.card-title');
                cardContainer = card;
                break;
            }
        }

        // Si no está en el carrusel, intentar en las filas de carpetas
        if (!targetEl) {
            const folderRows = document.querySelectorAll('.folder-row-dropbox');
            for (const row of folderRows) {
                if (row.getAttribute('data-folder') === folderName) {
                    targetEl = row.querySelector('.recipe-name');
                    cardContainer = row;
                    break;
                }
            }
        }

        // Si estamos dentro de la carpeta (breadcrumb)
        if (!targetEl && this.currentFolder === folderName) {
            targetEl = document.getElementById('currentFolderNameLabel');
            cardContainer = document.getElementById('currentFolderNameText');
        }

        if (!targetEl) {
            console.warn('[Dashboard] Could not locate folder element for inline rename:', folderName);
            return;
        }

        // Evitar múltiples inputs simultáneos
        if (targetEl.tagName === 'INPUT' || targetEl.querySelector?.('.folder-inline-rename-input')) {
            return;
        }

        const originalText = folderName;
        if (cardContainer) cardContainer.classList.add('is-renaming');

        // Crear input inline estilo Dropbox
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'folder-inline-rename-input';
        input.value = originalText;
        input.spellcheck = false;
        input.autocomplete = 'off';

        // Evitar que clicks en el input activen abrir carpeta
        input.addEventListener('click', (e) => e.stopPropagation());
        input.addEventListener('mousedown', (e) => e.stopPropagation());
        input.addEventListener('dblclick', (e) => e.stopPropagation());

        let finished = false;

        const restore = (textToRestore) => {
            if (cardContainer) {
                cardContainer.classList.remove('is-renaming');
                if (cardContainer.classList.contains('dropbox-carousel-card')) {
                    cardContainer.setAttribute('data-folder', textToRestore);
                }
            }
            targetEl.textContent = textToRestore;
            targetEl.title = textToRestore;
            if (input.parentNode) {
                input.replaceWith(targetEl);
            }
        };

        const commit = async () => {
            if (finished) return;
            finished = true;

            const newName = input.value.trim();
            if (!newName) {
                restore(originalText);
                return;
            }

            if (newName && newName !== originalText) {
                try {
                    // Actualizar texto temporalmente mientras guarda
                    targetEl.textContent = newName;
                    if (input.parentNode) input.replaceWith(targetEl);
                    if (cardContainer) cardContainer.classList.remove('is-renaming');

                    // Actualizar inmediatamente en memoria las recetas para que el carrusel y conteos no queden desfasados
                    if (this.currentRecipes && Array.isArray(this.currentRecipes)) {
                        this.currentRecipes.forEach(r => {
                            if ((r.pantry_es || '').trim().toLowerCase() === originalText.trim().toLowerCase()) {
                                r.pantry_es = newName;
                                r.pantry_en = newName;
                            }
                        });
                    }

                    await window.db.renameFolder(originalText, newName);
                    if (this.currentFolder === originalText) {
                        this.currentFolder = newName;
                        try {
                            const u = new URL(window.location.href);
                            u.searchParams.set('folder', newName);
                            window.history.replaceState({ view: 'recipes', folder: newName }, '', u.toString());
                        } catch (e) {}
                    }
                    await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
                    window.showToast(isEn ? 'Folder renamed' : 'Nombre de carpeta actualizado', 'success');
                } catch (err) {
                    console.error('[renameFolderByName] Error:', err);
                    window.showToast(isEn ? 'Error renaming folder' : 'Error al cambiar nombre', 'error');
                    restore(originalText);
                }
            } else {
                restore(originalText);
            }
        };

        const cancel = () => {
            if (finished) return;
            finished = true;
            restore(originalText);
        };

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                commit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                cancel();
            }
        });

        input.addEventListener('blur', () => {
            commit();
        });

        // Reemplazar el título con el input y seleccionar texto
        targetEl.replaceWith(input);
        setTimeout(() => {
            input.focus();
            input.select();
        }, 50);
    }

    async deleteFolderByName(folderName) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        window.showActionToast({
            message: isEn
                ? `Delete folder <strong>"${folderName}"</strong> and all its recipes? This action cannot be undone.`
                : `¿Eliminar la carpeta <strong>"${folderName}"</strong> y todas sus recetas? Esta acción no se puede deshacer.`,
            actionText: isEn ? 'Delete' : 'Eliminar',
            cancelText: isEn ? 'Cancel' : 'Cancelar',
            type: 'error',
            actionColor: '#EF4444',
            onConfirm: async () => {
                // Actualizar inmediatamente en memoria eliminando las recetas de la carpeta
                if (this.currentRecipes && Array.isArray(this.currentRecipes)) {
                    this.currentRecipes = this.currentRecipes.filter(r => 
                        (r.pantry_es || '').trim().toLowerCase() !== folderName.trim().toLowerCase()
                    );
                }
                await window.db.deleteFolder(folderName);
                if (this.currentFolder === folderName) this.currentFolder = null;
                await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
                window.showToast(isEn ? 'Folder and recipes deleted' : 'Carpeta y recetas eliminadas', 'success');
            }
        });
    }

    selectFolder(folderName, replaceUrl = false) {
        return this.openFolder(folderName, replaceUrl);
    }

    openFolder(folderName, replaceUrl = false) {
        this.currentFolder = folderName ? folderName.trim() : null;
        this.clearSelection();

        try {
            if (this.currentFolder) {
                sessionStorage.setItem('rp_current_folder', this.currentFolder);
            } else {
                sessionStorage.removeItem('rp_current_folder');
            }
            const url = new URL(window.location.href);
            url.searchParams.set('view', 'recipes');
            if (this.currentFolder) {
                url.searchParams.set('folder', this.currentFolder);
            } else {
                url.searchParams.delete('folder');
            }
            if (replaceUrl) {
                window.history.replaceState({ view: 'recipes', folder: this.currentFolder }, '', url.toString());
            } else {
                window.history.pushState({ view: 'recipes', folder: this.currentFolder }, '', url.toString());
            }
        } catch (e) {
            console.warn('[Dashboard] Could not update URL state for folder:', e);
        }

        // Renderizado inmediato a 0ms con datos en memoria
        this.renderFolders();
        this.renderRecipesGrid(this.currentRecipes);
        this.updateTitleHeader();

        // ⚡ Verificación complementaria ultra-rápida desde localDB
        if (window.localDB) {
            window.localDB.getAll('recipes_index').then(localRecipes => {
                if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                    if (localRecipes.length !== (this.currentRecipes || []).length) {
                        this.currentRecipes = localRecipes;
                        this.renderFolders();
                        this.renderRecipesGrid(this.currentRecipes);
                        this.updateTitleHeader();
                    }
                }
            }).catch(() => {});
        }
    }

    promptNewFolder() {
        this.openFolderModal();
    }

    openFolderModal() {
        this.closeNewDropboxMenu();
        const modal = document.getElementById('createFolderModal');
        const input = document.getElementById('newFolderModalInput');
        this.folderShareSelectedUsers = [];
        this.renderFolderSelectedUsersChips();
        this.setFolderAccessType('only_me');
        if (modal) {
            modal.classList.remove('hidden');
            const isMobile = window.innerWidth <= 768;
            if (input) {
                input.value = '';
                setTimeout(() => {
                    input.focus();
                }, isMobile ? 250 : 50);
            }
            if (isMobile) {
                this.initFolderBottomSheetTouch();
            }
        }
    }

    closeFolderModal() {
        const modal = document.getElementById('createFolderModal');
        if (!modal) return;
        const sheet = modal.querySelector('.dropbox-folder-modal');
        if (sheet && window.innerWidth <= 768) {
            sheet.style.transition = 'transform 0.22s cubic-bezier(0.1, 0.9, 0.2, 1)';
            sheet.style.transform = 'translateY(100%)';
            setTimeout(() => {
                modal.classList.add('hidden');
                sheet.style.transform = '';
                sheet.style.transition = '';
            }, 220);
        } else {
            modal.classList.add('hidden');
        }
    }

    initFolderBottomSheetTouch() {
        const modal = document.getElementById('createFolderModal');
        if (!modal) return;
        const sheet = modal.querySelector('.dropbox-folder-modal');
        if (!sheet || sheet._touchBound) return;
        sheet._touchBound = true;

        let startY = 0;
        let currentY = 0;
        let isDragging = false;

        sheet.addEventListener('touchstart', (e) => {
            if (sheet.scrollTop > 5) return;
            startY = e.touches[0].clientY;
            currentY = startY;
            isDragging = true;
            sheet.style.transition = 'none';
        }, { passive: true });

        sheet.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            currentY = e.touches[0].clientY;
            const diffY = currentY - startY;
            if (diffY > 0) {
                sheet.style.transform = `translateY(${diffY}px)`;
            }
        }, { passive: true });

        sheet.addEventListener('touchend', () => {
            if (!isDragging) return;
            isDragging = false;
            const diffY = currentY - startY;
            sheet.style.transition = 'transform 0.25s cubic-bezier(0.1, 0.9, 0.2, 1)';
            if (diffY > 80) {
                sheet.style.transform = 'translateY(100%)';
                setTimeout(() => {
                    this.closeFolderModal();
                    sheet.style.transform = '';
                    sheet.style.transition = '';
                }, 240);
            } else {
                sheet.style.transform = 'translateY(0)';
                setTimeout(() => {
                    sheet.style.transition = '';
                }, 250);
            }
        });
    }

    setFolderAccessType(type) {
        const cardOnlyMe = document.getElementById('accessCardOnlyMe');
        const cardSpecific = document.getElementById('accessCardSpecific');
        const iconOnlyMe = document.getElementById('accessIconOnlyMe');
        const iconSpecific = document.getElementById('accessIconSpecific');
        const radioOnlyMe = document.getElementById('folderAccessOnlyMe');
        const radioSpecific = document.getElementById('folderAccessSpecific');

        const specificSection = document.getElementById('folderSpecificUsersSection');
        if (type === 'only_me') {
            if (cardOnlyMe) cardOnlyMe.classList.add('active');
            if (cardSpecific) cardSpecific.classList.remove('active');
            if (iconOnlyMe) {
                iconOnlyMe.style.display = 'inline-flex';
                iconOnlyMe.textContent = 'check_circle';
            }
            if (iconSpecific) {
                iconSpecific.style.display = 'none';
            }
            if (radioOnlyMe) radioOnlyMe.checked = true;
            if (specificSection) specificSection.classList.add('hidden');
        } else {
            if (cardSpecific) cardSpecific.classList.add('active');
            if (cardOnlyMe) cardOnlyMe.classList.remove('active');
            if (iconSpecific) {
                iconSpecific.style.display = 'inline-flex';
                iconSpecific.textContent = 'check_circle';
            }
            if (iconOnlyMe) {
                iconOnlyMe.style.display = 'none';
            }
            if (radioSpecific) radioSpecific.checked = true;
            if (specificSection) {
                specificSection.classList.remove('hidden');
                this.initFolderUserSearch();
                setTimeout(() => {
                    const modalContent = document.querySelector('#createFolderModal .dropbox-folder-modal');
                    if (modalContent) {
                        modalContent.scrollTo({ top: modalContent.scrollHeight, behavior: 'smooth' });
                    }
                }, 60);
            }
        }
    }

    async loadUsersForFolderShare() {
        if (this._folderShareUsersCache && this._folderShareUsersCache.length > 0) {
            return this._folderShareUsersCache;
        }
        if (!window.supabaseClient) return [];
        try {
            const { data: users, error } = await window.supabaseClient
                .from('users')
                .select('id, auth_user_id, email, first_name, last_name, prefix, avatar_url, settings')
                .order('first_name', { ascending: true });
            if (error) throw error;
            const myAuthId = window.authManager?.currentUser?.auth_user_id;
            const myId = window.authManager?.currentUser?.id;
            this._folderShareUsersCache = (users || []).filter(u => u.id !== myId && u.auth_user_id !== myAuthId);
            return this._folderShareUsersCache;
        } catch (e) {
            console.warn('Error loading users for folder share:', e);
            return [];
        }
    }

    async initFolderUserSearch() {
        const input = document.getElementById('folderUserSearchInput');
        const dropdown = document.getElementById('folderUserSuggestions');
        if (!input || !dropdown) return;

        const users = await this.loadUsersForFolderShare();

        if (!input._boundFolderSearch) {
            input._boundFolderSearch = true;

            const handleSearch = () => {
                const query = (input.value || '').trim().toLowerCase();
                const selectedIds = new Set((this.folderShareSelectedUsers || []).map(u => u.id));
                const filtered = (users || []).filter(u => {
                    if (selectedIds.has(u.id)) return false;
                    if (!query) return true;
                    const fullName = `${u.prefix || ''} ${u.first_name || ''} ${u.last_name || ''}`.toLowerCase();
                    const email = (u.email || '').toLowerCase();
                    return fullName.includes(query) || email.includes(query);
                });

                if (filtered.length === 0) {
                    dropdown.innerHTML = '<div style="padding: 12px; font-size: 13px; color: #6b7280; text-align: center;">No se encontraron personas</div>';
                    dropdown.classList.remove('hidden');
                    return;
                }

                dropdown.innerHTML = filtered.map(u => {
                    const initials = ((u.first_name?.[0] || '') + (u.last_name?.[0] || '')).toUpperCase() || (u.email?.[0] || '?').toUpperCase();
                    const name = `${u.prefix ? u.prefix + ' ' : ''}${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
                    const avatarHtml = u.avatar_url 
                        ? `<img src="${u.avatar_url}" class="folder-user-suggestion-avatar" alt="${name}">`
                        : `<div class="folder-user-suggestion-avatar">${initials}</div>`;
                    return `
                        <div class="folder-user-suggestion-item" data-user-id="${u.id}">
                            ${avatarHtml}
                            <div class="folder-user-suggestion-info">
                                <span class="folder-user-suggestion-name">${name}</span>
                                <span class="folder-user-suggestion-email">${u.email || ''}</span>
                            </div>
                        </div>
                    `;
                }).join('');

                dropdown.querySelectorAll('.folder-user-suggestion-item').forEach(item => {
                    item.addEventListener('click', () => {
                        const uid = item.getAttribute('data-user-id');
                        const selectedUser = users.find(u => u.id === uid);
                        if (selectedUser) {
                            if (!this.folderShareSelectedUsers) this.folderShareSelectedUsers = [];
                            this.folderShareSelectedUsers.push(selectedUser);
                            this.renderFolderSelectedUsersChips();
                            input.value = '';
                            dropdown.classList.add('hidden');
                        }
                    });
                });

                dropdown.classList.remove('hidden');
            };

            input.addEventListener('input', handleSearch);
            input.addEventListener('focus', handleSearch);

            document.addEventListener('click', (e) => {
                if (!e.target.closest('#folderSpecificUsersSection')) {
                    dropdown.classList.add('hidden');
                }
            });
        }
    }

    renderFolderSelectedUsersChips() {
        const container = document.getElementById('folderSelectedUsersChips');
        if (!container) return;
        const users = this.folderShareSelectedUsers || [];
        if (users.length === 0) {
            container.innerHTML = '';
            return;
        }

        container.innerHTML = users.map(u => {
            const initials = ((u.first_name?.[0] || '') + (u.last_name?.[0] || '')).toUpperCase() || (u.email?.[0] || '?').toUpperCase();
            const name = `${u.prefix ? u.prefix + ' ' : ''}${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
            const avatarHtml = u.avatar_url 
                ? `<img src="${u.avatar_url}" class="folder-user-chip-avatar" alt="${name}">`
                : `<div class="folder-user-chip-avatar">${initials}</div>`;
            return `
                <div class="folder-user-chip">
                    ${avatarHtml}
                    <span>${name}</span>
                    <button type="button" class="folder-user-chip-remove" onclick="window.dashboard.removeFolderShareUser('${u.id}')" title="Quitar">×</button>
                </div>
            `;
        }).join('');
    }

    removeFolderShareUser(userId) {
        if (!this.folderShareSelectedUsers) return;
        this.folderShareSelectedUsers = this.folderShareSelectedUsers.filter(u => u.id !== userId);
        this.renderFolderSelectedUsersChips();
        const input = document.getElementById('folderUserSearchInput');
        if (input && typeof input.focus === 'function') {
            input.focus();
        }
    }

    async submitFolderModal() {
        const input = document.getElementById('newFolderModalInput');
        const name = input ? input.value.trim() : '';
        if (!name) {
            window.showToast(window.i18n && window.i18n.getLang() === 'en' ? 'Folder name is required' : 'El nombre de la carpeta es obligatorio', 'warning');
            return;
        }

        const isSpecific = document.getElementById('folderAccessSpecific')?.checked;
        const selectedUsers = isSpecific ? (this.folderShareSelectedUsers || []) : [];
        this.closeFolderModal();

        const created = await window.db.createFolder(name);
        await this.renderFolders();
        this.renderRecipesGrid(this.currentRecipes);

        if (isSpecific && selectedUsers.length > 0 && window.supabaseClient) {
            const currentUserId = window.authManager?.currentUser?.id;
            const names = selectedUsers.map(u => `${u.prefix ? u.prefix + ' ' : ''}${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email).join(', ');

            for (const user of selectedUsers) {
                try {
                    // 1. Agregar la carpeta a users.settings.folders del perfil de esa persona
                    const { data: recipientUser } = await window.supabaseClient
                        .from('users')
                        .select('id, settings')
                        .eq('id', user.id)
                        .single();

                    if (recipientUser) {
                        const curSettings = recipientUser.settings || {};
                        let curFolders = Array.isArray(curSettings.folders) ? curSettings.folders : [];
                        if (!curFolders.some(f => f.toLowerCase() === created.toLowerCase())) {
                            curFolders.push(created);
                            curSettings.folders = curFolders;
                            await window.supabaseClient.from('users').update({ settings: curSettings }).eq('id', user.id);
                        }
                    }

                    // 2. Notificación en Supabase
                    await window.supabaseClient.from('notifications').insert([{
                        user_id: user.id,
                        from_user_id: currentUserId,
                        leido: false,
                        type: 'folder_shared',
                        metadata: {
                            folder_name: created,
                            message: `Te han compartido la carpeta "${created}"`
                        }
                    }]);
                } catch (err) {
                    console.warn(`Error compartiendo carpeta con usuario ${user.id}:`, err);
                }
            }

            window.showToast(
                window.i18n && window.i18n.getLang() === 'en'
                    ? `Folder "${created}" created and shared with ${names}`
                    : `Carpeta "${created}" creada y compartida con ${names}`,
                'success'
            );
        } else {
            window.showToast(
                window.i18n && window.i18n.getLang() === 'en' 
                    ? `Folder "${created}" created` 
                    : `Carpeta "${created}" creada con éxito`, 
                'success'
            );
        }
    }

    renameCurrentFolder() {
        if (!this.currentFolder) return;
        this.renameFolderByName(this.currentFolder);
    }

    async deleteCurrentFolder() {
        if (!this.currentFolder) return;
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const folderName = this.currentFolder;
        window.showActionToast({
            message: isEn
                ? `Delete folder <strong>"${folderName}"</strong> and all its recipes? This action cannot be undone.`
                : `¿Eliminar la carpeta <strong>"${folderName}"</strong> y todas sus recetas? Esta acción no se puede deshacer.`,
            actionText: isEn ? 'Delete' : 'Eliminar',
            cancelText: isEn ? 'Cancel' : 'Cancelar',
            type: 'error',
            actionColor: '#EF4444',
            onConfirm: async () => {
                if (this.currentRecipes && Array.isArray(this.currentRecipes)) {
                    this.currentRecipes = this.currentRecipes.filter(r => 
                        (r.pantry_es || '').trim().toLowerCase() !== folderName.trim().toLowerCase()
                    );
                }
                await window.db.deleteFolder(folderName);
                this.currentFolder = null;
                try {
                    const u = new URL(window.location.href);
                    u.searchParams.delete('folder');
                    window.history.replaceState({ view: 'recipes', folder: null }, '', u.toString());
                } catch (e) {}
                await this.loadRecipes({ ...this.lastFilters, forceRefresh: true });
                window.showToast(isEn ? 'Folder and recipes deleted' : 'Carpeta y recetas eliminadas', 'success');
            }
        });
    }

    async shareCurrentFolder() {
        if (!this.currentFolder) return;
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const folderRecipes = (this.currentRecipes || []).filter(r => (r.pantry_es || '').trim().toLowerCase() === this.currentFolder.toLowerCase());
        const count = folderRecipes.length;
        
        const shareText = isEn 
            ? `Folder: ${this.currentFolder} (${count} recipes in RecipePantry)`
            : `Carpeta: ${this.currentFolder} (${count} recetas en RecipePantry)`;
        
        if (navigator.share) {
            try {
                await navigator.share({
                    title: this.currentFolder,
                    text: shareText,
                    url: window.location.href
                });
            } catch (err) {
                if (err.name !== 'AbortError') {
                    navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
                    window.showToast(isEn ? 'Share info copied to clipboard' : 'Enlace copiado al portapapeles', 'success');
                }
            }
        } else {
            navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
            window.showToast(isEn ? 'Share info copied to clipboard' : 'Enlace copiado al portapapeles', 'success');
        }
    }

    async promptMoveSingle(recipeId) {
        this.openMoveModal([recipeId]);
    }

    async populateMoveModalFolderList(currentFolderOfItem = null) {
        const listEl = document.getElementById('moveModalFolderList');
        if (!listEl) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const isRoot = (f) => !f || typeof f !== 'string' || !f.trim() || (window.db && window.db._isRootFolderName && window.db._isRootFolderName(f));

        let allRecs = [];
        if (window.localDB) {
            try {
                allRecs = await window.localDB.getAll('recipes_index') || [];
            } catch (e) {}
        }
        if (!allRecs || allRecs.length === 0) {
            allRecs = Array.isArray(this.currentRecipes) ? this.currentRecipes : [];
        }

        const dbFolders = await window.db.getMyFolders();
        const folderMap = new Map();

        (dbFolders || []).forEach(f => {
            if (f && !isRoot(f)) {
                folderMap.set(f.trim().toLowerCase(), f.trim());
            }
        });

        allRecs.forEach(r => {
            const f = (r.pantry_es || '').trim();
            if (f && !isRoot(f) && f.toLowerCase() !== 'prueba 2') {
                if (!folderMap.has(f.toLowerCase())) {
                    folderMap.set(f.toLowerCase(), f);
                }
            }
        });

        const folders = Array.from(folderMap.values())
            .filter(f => f && f.trim().toLowerCase() !== 'prueba 2')
            .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

        const countMap = new Map();
        allRecs.forEach(r => {
            const f = (r.pantry_es || '').trim();
            if (f && !isRoot(f)) {
                const key = f.toLowerCase();
                countMap.set(key, (countMap.get(key) || 0) + 1);
            }
        });

        let html = '';
        const isCurrentRoot = (currentFolderOfItem !== null) && !currentFolderOfItem;
        html += `
            <div class="move-modal-folder-item ${isCurrentRoot ? 'current-location' : ''}" 
                 data-folder="" 
                 onclick="window.dashboard.selectMoveTarget('')" 
                 ondblclick="window.dashboard.selectAndExecuteMove('')">
                <div class="move-modal-item-icon">
                    <span class="material-symbols-outlined" style="font-size: 24px; color: #10B981; font-variation-settings: 'FILL' 1;">inventory_2</span>
                </div>
                <div class="move-modal-item-info">
                    <div class="move-modal-item-name">${isEn ? 'Main Pantry (Root)' : 'Despensa Principal (Raíz)'}</div>
                    <div class="move-modal-item-sub">${isCurrentRoot ? (isEn ? 'Current location' : 'Ubicación actual') : (isEn ? 'Main location' : 'Ubicación principal')}</div>
                </div>
                <div class="move-modal-item-access">${isEn ? 'Only you' : 'Solo tú'}</div>
            </div>
        `;

        folders.forEach(f => {
            const safeF = f.replace(/'/g, "\\'");
            const isCurrent = currentFolderOfItem !== null && currentFolderOfItem.toLowerCase() === f.toLowerCase();
            const count = countMap.get(f.toLowerCase()) || 0;
            const countLabel = `${count} ${count === 1 ? (isEn ? 'recipe' : 'receta') : (isEn ? 'recipes' : 'recetas')}`;

            html += `
                <div class="move-modal-folder-item ${isCurrent ? 'current-location' : ''}" 
                     data-folder="${safeF}" 
                     onclick="window.dashboard.selectMoveTarget('${safeF}')" 
                     ondblclick="window.dashboard.selectAndExecuteMove('${safeF}')">
                    <div class="move-modal-item-icon">
                        <span class="material-symbols-outlined" style="font-size: 24px; color: #10B981; font-variation-settings: 'FILL' 1;">folder</span>
                    </div>
                    <div class="move-modal-item-info">
                        <div class="move-modal-item-name" title="${f}">${f}</div>
                        <div class="move-modal-item-sub">${isCurrent ? (isEn ? 'Current location' : 'Ubicación actual') : countLabel}</div>
                    </div>
                    <div class="move-modal-item-access">${isEn ? 'Only you' : 'Solo tú'}</div>
                </div>
            `;
        });

        listEl.innerHTML = html;
    }

    async openMoveModal(recipeIds = []) {
        if (!recipeIds || recipeIds.length === 0) return;
        this.pendingSaveSharedRecipe = null;
        this.pendingMoveRecipeIds = recipeIds;
        this.selectedMoveTargetFolder = null;

        // Cerrar cualquier menú contextual abierto
        document.querySelectorAll('.recipe-context-menu').forEach(m => m.remove());

        const modal = document.getElementById('moveRecipeModal');
        const titleEl = document.getElementById('moveModalTitle');
        const listEl = document.getElementById('moveModalFolderList');
        const confirmBtn = document.getElementById('btnConfirmMoveModal');
        const newFolderRow = document.getElementById('moveModalNewFolderRow');
        const newFolderInput = document.getElementById('moveModalNewFolderInput');

        if (!modal || !listEl) return;

        // Reset inline new folder row
        if (newFolderRow) newFolderRow.classList.add('hidden');
        if (newFolderInput) newFolderInput.value = '';
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        const newFolderTriggerText = document.getElementById('btnMoveModalNewFolderText');
        if (newFolderTriggerText) {
            newFolderTriggerText.textContent = isEn ? 'Create new folder' : 'Crear carpeta nueva';
        }

        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = isEn ? 'Move' : 'Mover';
        }

        if (titleEl) {
            titleEl.textContent = recipeIds.length === 1
                ? (isEn ? 'Move 1 item to...' : 'Mover 1 elemento a...')
                : (isEn ? `Move ${recipeIds.length} items to...` : `Mover ${recipeIds.length} elementos a...`);
        }

        let allRecs = [];
        if (window.localDB) {
            try {
                allRecs = await window.localDB.getAll('recipes_index') || [];
            } catch (e) {}
        }
        if (!allRecs || allRecs.length === 0) {
            allRecs = Array.isArray(this.currentRecipes) ? this.currentRecipes : [];
        }

        // Determinar carpeta actual si es un solo elemento o si estamos dentro de una carpeta
        let currentFolderOfItem = null;
        if (recipeIds.length === 1) {
            const rec = allRecs.find(r => r.id === recipeIds[0]) || (this.currentRecipes || []).find(r => r.id === recipeIds[0]);
            currentFolderOfItem = (rec && rec.pantry_es) ? rec.pantry_es.trim() : '';
        } else if (this.currentFolder) {
            currentFolderOfItem = this.currentFolder.trim();
        } else {
            currentFolderOfItem = '';
        }

        await this.populateMoveModalFolderList(currentFolderOfItem);
        modal.classList.remove('hidden');
    }

    async openSaveSharedRecipeModal(notificationId, recipeId, recipeName, recipeIds = null) {
        if (!recipeId && (!recipeIds || recipeIds.length === 0)) return;
        this.pendingMoveRecipeIds = null;
        this.pendingSaveSharedRecipe = { notificationId, recipeId, recipeIds, recipeName };
        this.selectedMoveTargetFolder = null;

        document.querySelectorAll('.recipe-context-menu').forEach(m => m.remove());

        const modal = document.getElementById('moveRecipeModal');
        const titleEl = document.getElementById('moveModalTitle');
        const listEl = document.getElementById('moveModalFolderList');
        const confirmBtn = document.getElementById('btnConfirmMoveModal');
        const newFolderRow = document.getElementById('moveModalNewFolderRow');
        const newFolderInput = document.getElementById('moveModalNewFolderInput');

        if (!modal || !listEl) return;

        if (newFolderRow) newFolderRow.classList.add('hidden');
        if (newFolderInput) newFolderInput.value = '';
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        const newFolderTriggerText = document.getElementById('btnMoveModalNewFolderText');
        if (newFolderTriggerText) {
            newFolderTriggerText.textContent = isEn ? 'Create new folder' : 'Crear carpeta nueva';
        }

        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = isEn ? 'Save' : 'Guardar';
        }

        if (titleEl) {
            if (recipeIds && recipeIds.length > 1) {
                titleEl.textContent = isEn ? `Save ${recipeIds.length} recipes in...` : `Guardar ${recipeIds.length} recetas en...`;
            } else {
                const displayName = recipeName ? `"${recipeName}"` : (isEn ? 'recipe' : 'receta');
                titleEl.textContent = isEn ? `Save ${displayName} to...` : `Guardar ${displayName} en...`;
            }
        }

        await this.populateMoveModalFolderList(null);
        modal.classList.remove('hidden');
    }

    closeMoveModal() {
        const modal = document.getElementById('moveRecipeModal');
        if (modal) modal.classList.add('hidden');
        this.pendingMoveRecipeIds = null;
        this.pendingSaveSharedRecipe = null;
        this.selectedMoveTargetFolder = null;
    }

    selectMoveTarget(folderName) {
        this.selectedMoveTargetFolder = folderName;
        const listEl = document.getElementById('moveModalFolderList');
        const confirmBtn = document.getElementById('btnConfirmMoveModal');

        if (listEl) {
            const items = listEl.querySelectorAll('.move-modal-folder-item');
            items.forEach(item => {
                if (item.getAttribute('data-folder') === folderName) {
                    item.classList.add('selected');
                } else {
                    item.classList.remove('selected');
                }
            });
        }

        if (confirmBtn) {
            confirmBtn.disabled = false;
        }
    }

    async selectAndExecuteMove(folderName) {
        this.selectMoveTarget(folderName);
        await this.executeMoveModal();
    }

    async executeMoveModal() {
        if (this.selectedMoveTargetFolder === null) {
            return;
        }

        const targetFolder = this.selectedMoveTargetFolder.trim();
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        // Caso especial: Guardar receta(s) compartida(s)
        if (this.pendingSaveSharedRecipe) {
            const { notificationId, recipeId, recipeIds, recipeName } = this.pendingSaveSharedRecipe;
            this.closeMoveModal();
            if (recipeIds && recipeIds.length > 1) {
                if (window.notificationManager && typeof window.notificationManager.executeSaveBatchRecipesToFolder === 'function') {
                    await window.notificationManager.executeSaveBatchRecipesToFolder(notificationId, recipeIds, targetFolder);
                }
            } else if (window.notificationManager && typeof window.notificationManager.executeSaveRecipeToFolder === 'function') {
                await window.notificationManager.executeSaveRecipeToFolder(notificationId, recipeId, targetFolder, recipeName);
            }
            return;
        }

        if (!this.pendingMoveRecipeIds || this.pendingMoveRecipeIds.length === 0) {
            return;
        }

        const ids = [...this.pendingMoveRecipeIds];

        // 1. CERRAR MODAL INMEDIATAMENTE
        this.closeMoveModal();

        // 2. ACTUALIZACIÓN OPTIMISTA INSTANTÁNEA EN MEMORIA (0 ms)
        const idSet = new Set(ids);
        if (Array.isArray(this.currentRecipes)) {
            this.currentRecipes.forEach(r => {
                if (idSet.has(r.id)) {
                    r.pantry_es = targetFolder;
                    r.pantry_en = targetFolder;
                }
            });
        }
        if (Array.isArray(this.allRecipes)) {
            this.allRecipes.forEach(r => {
                if (idSet.has(r.id)) {
                    r.pantry_es = targetFolder;
                    r.pantry_en = targetFolder;
                }
            });
        }

        // Si la carpeta destino es nueva, asegurar que esté registrada en local inmediatamente
        if (targetFolder && window.db && window.db.createFolder) {
            window.db.createFolder(targetFolder);
        }

        // 3. RE-RENDERIZAR INMEDIATAMENTE LA GRILLA Y CONTADORES (0 ms)
        this.clearSelection();
        this.renderRecipesGrid(this.currentRecipes);
        this.renderFolders();
        this.updateTitleHeader();

        // 4. NOTIFICACIÓN INMEDIATA DE ÉXITO
        const targetDesc = targetFolder ? `"${targetFolder}"` : (isEn ? 'Main Pantry' : 'Despensa Principal');
        const successMsg = ids.length === 1
            ? (isEn ? `Recipe moved to ${targetDesc}` : `Receta movida a ${targetDesc}`)
            : (isEn ? `${ids.length} recipes moved to ${targetDesc}` : `${ids.length} recetas movidas a ${targetDesc}`);
        window.showToast(successMsg, 'success');

        // 5. SINCRONIZACIÓN EN SEGUNDO PLANO (sin bloquear ni congelar la pantalla)
        (async () => {
            try {
                await Promise.all(ids.map(id => window.db.moveRecipeToFolder(id, targetFolder)));
            } catch (err) {
                console.error('[executeMoveModal] Error de persistencia en background:', err);
                window.showToast(isEn ? 'Error syncing with server' : 'Error al sincronizar con el servidor', 'error');
            }
        })();
    }

    toggleNewFolderInMoveModal() {
        const row = document.getElementById('moveModalNewFolderRow');
        const input = document.getElementById('moveModalNewFolderInput');
        if (row) {
            row.classList.remove('hidden');
            if (input) {
                input.value = '';
                setTimeout(() => input.focus(), 50);
            }
        }
    }

    cancelCreateFolderInMoveModal() {
        const row = document.getElementById('moveModalNewFolderRow');
        const input = document.getElementById('moveModalNewFolderInput');
        if (row) row.classList.add('hidden');
        if (input) input.value = '';
    }

    async confirmCreateFolderInMoveModal() {
        const input = document.getElementById('moveModalNewFolderInput');
        if (!input) return;
        const name = input.value.trim();
        if (!name) return;

        try {
            await window.db.createFolder(name);
            this.cancelCreateFolderInMoveModal();

            if (this.pendingSaveSharedRecipe) {
                const { notificationId, recipeId, recipeName, recipeIds } = this.pendingSaveSharedRecipe;
                await this.openSaveSharedRecipeModal(notificationId, recipeId, recipeName, recipeIds);
                this.selectMoveTarget(name);
            } else {
                // Re-render move modal keeping current pendingMoveRecipeIds
                const currentPending = this.pendingMoveRecipeIds;
                await this.openMoveModal(currentPending);
                // Pre-seleccionar la carpeta recién creada
                this.selectMoveTarget(name);
            }
        } catch (err) {
            console.error('[confirmCreateFolderInMoveModal] Error:', err);
        }
    }

    // ----------------------------

    renderRecipesGrid(recipes) {
        const container = document.getElementById('recipesGrid');
        if (!container) return;

        // Si el panel de detalle de receta o nota está abierto en PC, protegerlo y no sobreescribir
        if (this.isDetailPanelOpen || document.getElementById('panelDetailBody') || document.querySelector('.pc-detail-panel')) {
            console.log('🛡️ Panel de detalle activo en PC: renderRecipesGrid protegido');
            return;
        }
        // Si la vista actual no es de recetas (ej. suppliers, menu, allergens, help, tasks),
        // nunca renderizar ni desplegar recetas para evitar filtraciones en PC o móvil
        if (!['recipes', 'favorites', 'shared'].includes(this.currentView)) {
            container.classList.add('hidden');
            container.style.setProperty('display', 'none', 'important');
            const emptyState = document.getElementById('emptyState');
            if (emptyState) emptyState.classList.add('hidden');
            return;
        }

        // Si la vista es de recetas, asegurar que el contenedor esté visible
        container.classList.remove('hidden');
        container.style.removeProperty('display');
        container.style.display = '';

        // Helper para identificar la raíz (recetas sin carpeta asignada)
        const isRootFolder = (f) => {
            if (!f || typeof f !== 'string') return true;
            return !f.trim();
        };

        // Filtrar por búsqueda o por carpeta actual
        let displayRecipes = recipes;
        const isSearching = !!(this.lastFilters && this.lastFilters.search && this.lastFilters.search.trim());
        if (isSearching) {
            const s = this.lastFilters.search.trim().toLowerCase();
            displayRecipes = (recipes || []).filter(r => {
                const nameEs = (r.name_es || '').toLowerCase();
                const nameEn = (r.name_en || '').toLowerCase();
                return nameEs.includes(s) || nameEn.includes(s);
            });
            if (this.currentFolder) {
                displayRecipes = displayRecipes.filter(r => (r.pantry_es || '').trim().toLowerCase() === this.currentFolder.toLowerCase());
            }
        } else if (this.currentView === 'recipes') {
            if (this.currentFolder) {
                // Dentro de una carpeta: solo recetas pertenecientes a esa carpeta
                if (this.currentFolder === 'Favoritos') {
                    displayRecipes = (recipes || []).filter(r => r.is_favorite);
                } else {
                    const targetFolderClean = this.currentFolder.trim().toLowerCase();
                    displayRecipes = (recipes || []).filter(r => {
                        const fEs = (r.pantry_es || '').trim().toLowerCase();
                        const fEn = (r.pantry_en || '').trim().toLowerCase();
                        return fEs === targetFolderClean || fEn === targetFolderClean;
                    });
                }
            } else {
                // En la vista global (raíz): recetas sueltas sin carpeta asignada
                displayRecipes = (recipes || []).filter(r => isRootFolder(r.pantry_es) && isRootFolder(r.pantry_en));
            }
        }

        // Renderizar sección de carpetas o breadcrumb
        this.renderFolders();

        // Sincronizar contador en cabecera con el número exacto de recetas mostradas
        this.updateTitleHeader(displayRecipes ? displayRecipes.length : null);

        // Renderizar o esconder carrusel de carpetas sugeridas (sólo si no se está buscando)
        if (this.currentView === 'recipes' && !this.currentFolder && !isSearching) {
            const savedFolders = (window.db && window.db.getMyFoldersSync) ? window.db.getMyFoldersSync() : [];
            const folderMap = new Map();

            // 1. Carpetas guardadas (excluyendo la raíz)
            savedFolders.forEach(f => {
                if (f && !isRootFolder(f)) {
                    folderMap.set(f.trim().toLowerCase(), f.trim());
                }
            });

            // 2. Carpetas presentes en recetas (excluyendo la raíz)
            (this.currentRecipes || []).forEach(r => {
                const f = (r.pantry_es || '').trim();
                if (f && !isRootFolder(f) && !folderMap.has(f.toLowerCase())) {
                    folderMap.set(f.toLowerCase(), f);
                }
            });

            // 3. Contar recetas por carpeta
            const counts = {};
            (this.currentRecipes || []).forEach(r => {
                const f = (r.pantry_es || '').trim();
                if (f && !isRootFolder(f)) {
                    const canonical = folderMap.get(f.toLowerCase()) || f;
                    counts[canonical] = (counts[canonical] || 0) + 1;
                }
            });

            // 4. Mostrar todas las carpetas (incluso vacías para poder gestionarlas o meterles recetas)
            const folders = Array.from(folderMap.values())
                .filter(f => !isRootFolder(f) && f.trim().toLowerCase() !== 'prueba 2')
                .sort((a, b) => {
                    const aIsStanley = a.trim().toLowerCase() === 'stanley';
                    const bIsStanley = b.trim().toLowerCase() === 'stanley';
                    if (aIsStanley && !bIsStanley) return -1;
                    if (!aIsStanley && bIsStanley) return 1;
                    return a.localeCompare(b, undefined, { sensitivity: 'base' });
                });

            this.renderSuggestedCarousel(folders, counts);
        } else {
            this.renderSuggestedCarousel([], {});
        }

        const emptyState = document.getElementById('emptyState');

        // Si todavía está en proceso de carga inicial o fetch y no hay recetas en memoria, no mostrar empty state prematuro
        if (this.isLoadingRecipes && (!recipes || recipes.length === 0)) {
            if (emptyState) emptyState.classList.add('hidden');
            container.innerHTML = `
                <div class="m3-skeleton-wrapper" role="status" aria-live="polite" style="width: 100%; grid-column: 1 / -1;">
                    ${window.utils && window.utils.getSkeletonHtml ? window.utils.getSkeletonHtml('recipes', 6) : `
                        <div class="m3-contained-loader-wrapper">
                            <m3-loading-indicator contained size="48"></m3-loading-indicator>
                            <span class="m3-loading-text" data-i18n="loadingRecipes">${window.i18n ? window.i18n.t('loadingRecipes') : 'Cargando recetas...'}</span>
                        </div>
                    `}
                </div>
            `;
            return;
        }

        const isFavFolderCheck = this.currentFolder === 'Favoritos';
        const favNotesCountCheck = isFavFolderCheck ? (this.favoriteNotes || []).length : 0;
        const hasAnyContent = isFavFolderCheck ? (displayRecipes.length > 0 || favNotesCountCheck > 0) : (displayRecipes.length > 0);
        if (!hasAnyContent) {
            container.innerHTML = '';
            if (emptyState) {
                // Actualizar contenido del empty state según la vista
                const imgGroup = document.getElementById('emptyStateImgGroup');
                const icon = document.getElementById('emptyStateIcon');
                const title = document.getElementById('emptyStateTitle');
                const desc = document.getElementById('emptyStateDesc');
                const btn = document.getElementById('emptyStateBtn');

                if (isSearching) {
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    const term = this.lastFilters.search.trim();
                    if (imgGroup) imgGroup.innerHTML = '<span class="material-symbols-outlined" style="font-size: 72px; color: #10B981; margin: 0 auto; display: block;">search_off</span>';
                    if (title) {
                        title.textContent = isEn ? `No recipe matches "${term}"` : `No existe ninguna receta con el nombre "${term}"`;
                        title.style.color = '#111827';
                    }
                    if (desc) {
                        desc.textContent = isEn ? 'Check the spelling or try searching for another dish or ingredient.' : 'Comprueba la ortografía o prueba a buscar otro plato o ingrediente.';
                        desc.style.color = '#6B7280';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                } else if (this.currentFolder) {
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    if (imgGroup) imgGroup.innerHTML = '<span class="material-symbols-outlined" style="font-size: 80px; color: #10B981; margin: 0 auto; display: block; opacity: 0.85;">folder_open</span>';
                    if (title) {
                        title.textContent = isEn ? `Folder "${this.currentFolder}" is empty` : `La carpeta "${this.currentFolder}" está vacía`;
                        title.style.color = '#111827';
                    }
                    if (desc) {
                        desc.textContent = isEn ? 'Move recipes to this folder or create a new one to keep your cooking organized.' : 'Mueve recetas a esta carpeta o crea una nueva para tener tus preparaciones organizadas.';
                        desc.style.color = '#6B7280';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                } else if (!this.currentFolder && this.currentView === 'recipes' && recipes.length > 0) {
                    // Todas las recetas están organizadas dentro de carpetas
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    if (imgGroup) imgGroup.innerHTML = '<span class="material-symbols-outlined" style="font-size: 64px; color: #10B981; margin: 0 auto; display: block;">folder</span>';
                    if (title) {
                        title.textContent = isEn ? 'All recipes are in folders' : 'Todas tus recetas están en carpetas';
                        title.style.color = '#10B981';
                    }
                    if (desc) {
                        desc.textContent = isEn ? 'Open any folder above to view its recipes.' : 'Abre cualquiera de las carpetas de arriba para ver sus recetas.';
                        desc.style.color = '#6B7280';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                } else if (this.currentView === 'shared') {
                    if (imgGroup) imgGroup.innerHTML = '<img src="assets/compartir.svg" style="width: 120px; height: auto; opacity: 0.9; margin: 0 auto; display: block;" alt="Shared">';
                    if (title) {
                        title.textContent = window.i18n ? window.i18n.t('noSharedRecipesTitle') : 'Tu despensa compartida está vacía';
                        title.style.color = '#10B981';
                    }
                    if (desc) {
                        desc.textContent = window.i18n ? window.i18n.t('noSharedRecipesDesc') : 'En Recipe Pantry, cocinar es mejor en compañía. Aquí aparecerán todos los secretos de cocina que otras personas compartan contigo.';
                        desc.style.color = '#000000';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                } else if (this.currentView === 'favorites') {
                    // v247: Nueva imagen like.svg para favoritos
                    if (imgGroup) imgGroup.innerHTML = '<img src="assets/like.svg" style="width: 140px; height: auto; opacity: 1; margin: 0 auto; display: block;" alt="Favorites">';
                    if (title) {
                        title.textContent = window.i18n ? window.i18n.t('noFavoritesTitle') : 'Tu lista de favoritos está vacía';
                        title.style.color = '#10B981';
                    }
                    if (desc) {
                        desc.textContent = window.i18n ? window.i18n.t('noFavoritesDesc') : 'Guarda tus recetas preferidas aquí para tenerlas siempre a mano.';
                        desc.style.color = '#000000';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                } else {
                    // Estado por defecto (Mis Recetas)
                    if (imgGroup) imgGroup.innerHTML = '<img src="assets/recipe.svg" style="width: 120px; height: auto; opacity: 0.9; margin: 0 auto; display: block;" alt="Recipes">';
                    if (title) {
                        title.textContent = window.i18n ? window.i18n.t('noRecipesTitle') : 'Tu despensa de recetas está vacía';
                        title.style.color = '#10B981';
                    }
                    if (desc) {
                        desc.textContent = window.i18n ? window.i18n.t('noRecipesDesc') : 'Digitaliza o agrega tus preparaciones favoritas para que nunca se pierdan.';
                        desc.style.color = '#000000';
                        desc.style.opacity = '1';
                    }
                    if (btn) btn.classList.add('hidden');
                }

                emptyState.classList.remove('hidden');
            }
            return;
        }
        if (emptyState) emptyState.classList.add('hidden');

        // Solo renderizamos en modo lista (v34)
        container.className = 'recipes-grid list-view-m3';
        container.classList.remove('hidden');
        container.style.removeProperty('display');
        container.style.display = '';
        const colName = window.i18n ? window.i18n.t('colName') : 'NOMBRE';
        const colCategory = window.i18n ? window.i18n.t('colCategory') : 'CATEGORÍA';
        const colAccess = window.i18n ? window.i18n.t('colAccess') : 'ACCESO';
        const colDate = window.i18n ? window.i18n.t('colLastModified') : 'ÚLTIMA MODIFICACIÓN';

        const header = `
            <div class="list-header-m3">
                <div class="col-checkbox">
                    <label class="m3-checkbox-wrapper">
                        <input type="checkbox" id="selectAllCheckboxList" class="m3-checkbox-input" onchange="window.dashboard.handleSelectAll(event)">
                        <span class="m3-checkbox-visual"></span>
                    </label>
                </div>
                <div class="col-selection-menu">
                    <button class="btn-icon-m3" id="selectionMoreBtnHeader" onclick="window.dashboard.toggleSelectionMenu(event)" style="display: none;" title="Más opciones">
                        <span class="material-symbols-outlined" style="font-size: 24px;">more_vert</span>
                    </button>
                </div>
                <div class="col-name">${colName}</div>
                <div class="col-access">${colAccess}</div>
                <div class="col-date">${colDate}</div>
                <div class="col-actions"></div>
            </div>
        `;

        const isFavFolder = this.currentFolder === 'Favoritos';
        let displayNotes = isFavFolder ? (this.favoriteNotes || []) : [];
        if (isFavFolder && isSearching) {
            const s = this.lastFilters.search.trim().toLowerCase();
            displayNotes = displayNotes.filter(n => (n.title && n.title.toLowerCase().includes(s)) || (n.content && n.content.toLowerCase().includes(s)));
        }

        let recipeRows = displayRecipes.map(recipe => this.renderRecipeRow(recipe)).join('');
        let noteRows = isFavFolder ? displayNotes.map(note => this.renderNoteRow(note)).join('') : '';

        container.innerHTML = header + `<div class="recipe-list-body">${recipeRows}${noteRows}</div>`;
        this.updateSelectAllCheckbox();
        this.updateActionBar(); // Asegurar que botones globales se actualicen tras el render
    }

    renderRecipeRow(recipe) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const date = new Date(recipe.updated_at).toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        });
        const isSelected = this.selectedRecipes.has(recipe.id) || this.selectedRecipes.has(String(recipe.id));

        return `
            <div class="file-row-m3 ${isSelected ? 'selected' : ''}" 
                 id="recipe-${recipe.id}"
                 role="option"
                 aria-selected="${isSelected}"
                 tabindex="0"
                 onclick="window.dashboard.handleRowClick(event, '${recipe.id}')"
                 onmousedown="window.dashboard.handleRowTouchStart(event, '${recipe.id}')"
                 onmouseup="window.dashboard.handleRowTouchEnd(event)"
                 onmouseleave="window.dashboard.handleRowTouchEnd(event)"
                 ontouchstart="window.dashboard.handleRowTouchStart(event, '${recipe.id}')"
                 ontouchend="window.dashboard.handleRowTouchEnd(event)">
                
                <div class="col-checkbox" onclick="event.stopPropagation()">
                    <label class="m3-checkbox-wrapper">
                        <input type="checkbox" class="m3-checkbox-input" ${isSelected ? 'checked' : ''} onchange="window.dashboard.toggleSelection('${recipe.id}')">
                        <span class="m3-checkbox-visual"></span>
                    </label>
                </div>

                <div class="col-icon">
                    <span class="material-symbols-outlined" style="font-size: 24px; color: var(--secondary);">description</span>
                </div>

                <div class="col-name text-ellipsis" style="display: flex; align-items: center; gap: 8px;">
                    <span class="recipe-name">${isEn ? (recipe.name_en || recipe.name_es) : (recipe.name_es || recipe.name_en)}</span>
                    ${(!this.currentFolder && recipe.pantry_es && recipe.pantry_es.trim()) ? `
                        <span class="badge-folder-pill" onclick="event.stopPropagation(); window.dashboard.openFolder('${recipe.pantry_es.trim().replace(/'/g, "\\'")}')" style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; color: #047857; background: #D1FAE5; padding: 2px 8px; border-radius: 6px; cursor: pointer; flex-shrink: 0;" title="Carpeta: ${recipe.pantry_es.trim()}">
                            <span class="material-symbols-outlined" style="font-size: 13px;">folder</span>
                            <span>${recipe.pantry_es.trim()}</span>
                        </span>
                    ` : ''}
                </div>

                <div class="col-access">
                    ${recipe.sharingContext === 'received'
                ? (recipe.sharedPermission === 'view_and_copy'
                    ? `<span style="color:#c7a44b;display:flex;align-items:center;gap:4px">
                            <span class="material-symbols-outlined" style="font-size:18px;font-variation-settings:'FILL' 1,'wght' 400">file_copy</span>
                            ${window.i18n ? window.i18n.t('canCopy') : 'Puede copiar'}</span>`
                    : `<span style="color:#10B981;display:flex;align-items:center;gap:4px">
                            <span class="material-symbols-outlined" style="font-size:18px;font-variation-settings:'FILL' 1,'wght' 400">visibility</span>
                            ${window.i18n ? window.i18n.t('canView') : 'Solo ver'}</span>`)
                : recipe.sharingContext === 'sent' ? `<span style="color: var(--primary); font-weight: 600;">${window.i18n ? window.i18n.t('accessShared') : 'Compartida'}</span>` : (window.i18n ? window.i18n.t('accessPrivate') : 'Solo tú')}
                </div>

                <div class="col-date">${date}</div>

                <div class="col-actions">
                    <div class="row-actions-dropbox">
                        <button class="btn-share-highlight" onclick="event.stopPropagation(); window.dashboard.shareRecipe('${recipe.id}')">
                            ${window.i18n ? window.i18n.t('shareBtn') : 'Compartir'}
                        </button>
                        <button class="btn-icon-m3" title="Copiar enlace" onclick="event.stopPropagation(); window.dashboard.copyLink('${recipe.id}')">
                            <span class="material-symbols-outlined">link</span>
                        </button>
                        <button class="btn-icon-m3" title="Editar" onclick="event.stopPropagation(); window.dashboard.editRecipe('${recipe.id}')">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                        <button class="btn-icon-m3" title="Eliminar" style="color: var(--md-error);" onclick="event.stopPropagation(); window.dashboard.confirmDelete('${recipe.id}')">
                            <span class="material-symbols-outlined">delete</span>
                        </button>
                        <button class="btn-icon-m3 ${recipe.is_favorite ? 'active' : ''}" 
                            title="Favorito"
                            onclick="event.stopPropagation(); window.dashboard.toggleFavorite('${recipe.id}', ${recipe.is_favorite})">
                            <span class="material-symbols-outlined" style="${recipe.is_favorite ? 'color: #EAB308; font-variation-settings: \'FILL\' 1;' : ''}">
                                ${recipe.is_favorite ? 'star' : 'star_border'}
                            </span>
                        </button>
                        <button class="btn-icon-m3" title="Más opciones" onclick="window.dashboard.showMoreOptions('${recipe.id}', event)">
                            <span class="material-symbols-outlined">more_vert</span>
                        </button>
                    </div>
                    <!-- Mobile Actions -->
                    <button class="btn-icon-m3 mobile-action-btn" onclick="event.stopPropagation(); window.dashboard.showMoreOptions('${recipe.id}', event)">
                        <span class="material-symbols-outlined">more_vert</span>
                    </button>
                </div>
            </div>
        `;
    }

    renderRecipeCard(recipe) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const date = new Date(recipe.updated_at).toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
            day: '2-digit', month: '2-digit'
        });
        const isSelected = this.selectedRecipes.has(recipe.id);

        return `
            <div class="recipe-card-m3 ${isSelected ? 'selected' : ''}" 
                 id="recipe-card-${recipe.id}"
                 role="option"
                 aria-selected="${isSelected}"
                 tabindex="0"
                 onclick="window.dashboard.handleRowClick(event, '${recipe.id}')"
                 onmousedown="window.dashboard.handleRowTouchStart(event, '${recipe.id}')"
                 onmouseup="window.dashboard.handleRowTouchEnd(event)"
                 onmouseleave="window.dashboard.handleRowTouchEnd(event)"
                 ontouchstart="window.dashboard.handleRowTouchStart(event, '${recipe.id}')"
                 ontouchend="window.dashboard.handleRowTouchEnd(event)"
                 style="position:relative;">
                <!-- Image/Icon first -->
                <div class="recipe-card-image">
                    <span class="material-symbols-outlined">restaurant</span>
                </div>
                <div class="recipe-card-content">
                    <h4 class="recipe-card-title">${isEn ? (recipe.name_en || recipe.name_es) : (recipe.name_es || recipe.name_en)}</h4>
                    <div class="recipe-card-meta">
                        <span>${date}</span>
                    </div>
                </div>

                <!-- Trailing elements (Right) -->
                <div class="recipe-card-actions">
                    <div class="col-checkbox" onclick="event.stopPropagation()">
                        <label class="m3-checkbox-wrapper">
                            <input type="checkbox" class="m3-checkbox-input" ${isSelected ? 'checked' : ''} onchange="window.dashboard.toggleSelection('${recipe.id}')">
                            <span class="m3-checkbox-visual"></span>
                        </label>
                    </div>
                    <button class="btn-icon-m3" onclick="event.stopPropagation(); window.dashboard.showMoreOptions('${recipe.id}', event)">
                        <span class="material-symbols-outlined">more_vert</span>
                    </button>
                </div>
            </div>
        `;
    }

    isRootFolder(f) {
        if (!f || typeof f !== 'string') return true;
        const trimmed = f.trim().toLowerCase();
        return !trimmed || trimmed === 'general' || trimmed === 'mis recetas' || trimmed === 'my recipes' || trimmed === 'todas las recetas' || trimmed === 'all recipes';
    }

    handleRecipeClick(recipeId) {
        // En PC (viewport >= 768px) mostrar el detalle en el panel principal sin navegar
        const isDesktop = window.innerWidth >= 768;
        const recipe = this.currentRecipes.find(r => r.id === recipeId);
        const permission = recipe?.sharedPermission;

        if (isDesktop) {
            this.openDetailInPanel(recipeId, recipe, permission);
            return;
        }

        // Móvil: navegación directa al detalle pasando permiso si existe y carpeta de origen
        const targetFolder = this.currentFolder || (recipe?.pantry_es && !this.isRootFolder(recipe.pantry_es) ? recipe.pantry_es.trim() : '');
        let url = `/recipe-detail?id=${encodeURIComponent(recipeId)}`;
        if (permission) {
            url += `&permission=${encodeURIComponent(permission)}`;
        }
        if (targetFolder) {
            url += `&folder=${encodeURIComponent(targetFolder)}`;
        }
        window.location.href = url;
    }

    async openDetailInPanel(recipeId, recipe, permission) {
        this.isDetailPanelOpen = true;
        const container = document.getElementById('recipesGrid');
        const emptyState = document.getElementById('emptyState');

        if (!container) return;

        // Si la receta pertenece a una carpeta y no teníamos carpeta fijada, recordarla
        if (!this.currentFolder && recipe?.pantry_es && !this.isRootFolder(recipe.pantry_es)) {
            this.currentFolder = recipe.pantry_es.trim();
        }

        // Actualizar URL del navegador sin navegar (SPA style) preservando la carpeta si existe
        const panelUrl = this.currentFolder ? `/?view=recipes&folder=${encodeURIComponent(this.currentFolder)}` : '/?view=recipes';
        history.pushState({ panelRecipe: recipeId, folder: this.currentFolder }, '', panelUrl);

        // Listener para el botón Atrás del navegador: cierra el panel
        this._panelPopstateHandler = () => {
            if (document.getElementById('panelDetailBody')) {
                this._closeDetailPanelInternal();
            }
        };
        window.addEventListener('popstate', this._panelPopstateHandler, { once: true });

        // Actualizar Top Bar principal en PC para mostrar el nombre de la receta y ocultar búsqueda/nuevo/notificaciones
        const mainTopBar = document.getElementById('mainTopBar');
        if (mainTopBar) {
            mainTopBar.classList.add('recipe-detail-active');
            const topBarTitle = document.getElementById('topBarRecipeTitle');
            if (topBarTitle) {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const initialName = isEn ? (recipe?.name_en || recipe?.name_es) : (recipe?.name_es || recipe?.name_en || 'Receta');
                const parts = initialName.split(' ');
                const fw = parts[0] || '';
                const rest = parts.slice(1).join(' ');
                topBarTitle.innerHTML = rest ? `<span class="text-primary">${fw}</span> ${rest}` : `<span class="text-primary">${fw}</span>`;
            }
        }

        // Ocultar header de dashboard y empty state mientras se muestra detalle
        if (emptyState) emptyState.classList.add('hidden');
        const dashHeader = document.querySelector('.dashboard-header');
        if (dashHeader) dashHeader.classList.add('hidden');

        // Ocultar barra/breadcrumb de carpeta si está abierta
        const breadcrumb = document.getElementById('folderBreadcrumb');
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }

        const suggestedCarousel = document.getElementById('suggestedCarouselSection');
        if (suggestedCarousel) suggestedCarousel.classList.add('hidden');

        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');
        if (this.closeFabMenu) this.closeFabMenu();

        // Mostrar skeleton de carga en el panel
        container.innerHTML = `
            <div class="pc-detail-panel">
                <div class="pc-detail-topbar">
                    <button class="btn-back-circle-m3" id="btnPanelBack" onclick="window.dashboard.closeDetailPanel()" title="Volver">
                        <span class="material-symbols-outlined">arrow_back</span>
                    </button>
                    <div style="display:flex; gap:10px;" id="panelActionBtns">
                        <button class="m3-icon-btn" id="panelBtnFavorite" title="Favorito">
                            <span class="material-symbols-outlined">favorite</span>
                        </button>
                        <button class="m3-icon-btn" id="panelBtnEdit" title="Editar">
                            <span class="material-symbols-outlined">edit</span>
                        </button>
                        <button class="m3-icon-btn" id="panelBtnDelete" style="color:var(--error);" title="Eliminar">
                            <span class="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>
                <div class="pc-detail-body" id="panelDetailBody">
                    <div class="loading-inline" style="padding: 40px 20px; text-align: center;">
                        ${window.utils && window.utils.getContainedLoaderHtml ? window.utils.getContainedLoaderHtml('Cargando receta...', null) : '<div class="spinner-sm" style="margin: 0 auto 12px auto;"></div><p style="color: var(--text-muted); font-size: 14px;">Cargando receta...</p>'}
                    </div>
                </div>
            </div>
        `;

        try {
            // Cargar datos completos de la receta (ingredientes + pasos)
            const result = await window.db.getRecipeById(recipeId);
            if (!result.success || !result.recipe) {
                document.getElementById('panelDetailBody').innerHTML = `<p style="padding:24px;color:var(--error);">No se pudo cargar la receta.</p>`;
                return;
            }

            const rec = result.recipe;
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            const name = isEn ? (rec.name_en || rec.name_es) : rec.name_es;
            const description = isEn ? (rec.description_en || rec.description_es) : rec.description_es;
            const titleParts = (name || 'Receta').split(' ');
            const firstWord = titleParts[0];
            const restTitle = titleParts.slice(1).join(' ');
            const isFav = rec.is_favorite;
            const currentUserId = window.authManager?.currentUser?.id;
            const isOwner = rec.user_id === currentUserId;
            const topBarTitleEl = document.getElementById('topBarRecipeTitle');
            if (topBarTitleEl) {
                topBarTitleEl.innerHTML = `<span class="text-primary">${firstWord}</span> ${restTitle}`;
            }

            // Conectar acciones en Top Bar principal
            const topBarFavBtn = document.getElementById('topBarBtnFavorite');
            const topBarEditBtn = document.getElementById('topBarBtnEdit');
            const topBarDeleteBtn = document.getElementById('topBarBtnDelete');

            const syncFavUi = (fav) => {
                if (topBarFavBtn) {
                    if (fav) {
                        topBarFavBtn.classList.add('active');
                        topBarFavBtn.querySelector('span').style.fontVariationSettings = "'FILL' 1";
                        topBarFavBtn.style.color = 'var(--primary, #10B981)';
                    } else {
                        topBarFavBtn.classList.remove('active');
                        topBarFavBtn.querySelector('span').style.fontVariationSettings = "'FILL' 0";
                        topBarFavBtn.style.color = '';
                    }
                }
            };
            syncFavUi(rec.is_favorite);

            window.dashboard.togglePanelFavorite = async () => {
                const res = await window.db.toggleFavorite(recipeId, this._panelRecipe.is_favorite);
                if (res.success) {
                    this._panelRecipe.is_favorite = res.isFavorite;
                    syncFavUi(res.isFavorite);
                    const pFav = document.getElementById('panelBtnFavorite');
                    if (pFav) {
                        if (res.isFavorite) {
                            pFav.classList.add('active');
                            pFav.querySelector('span').style.fontVariationSettings = "'FILL' 1";
                        } else {
                            pFav.classList.remove('active');
                            pFav.querySelector('span').style.fontVariationSettings = "'FILL' 0";
                        }
                    }
                    window.utils?.showToast(res.isFavorite ? '❤️ Añadido a favoritos' : 'Eliminado de favoritos', 'success');
                }
            };

            window.dashboard.editPanelRecipe = () => {
                this.editRecipe(recipeId);
            };

            window.dashboard.deletePanelRecipe = () => {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const rName = isEn ? (recipe.name_en || recipe.name_es) : recipe.name_es;
                const confirmMsg = rName
                    ? (isEn ? `Are you sure you want to delete "${rName}"?` : `¿Seguro que desea eliminar "${rName}"?`)
                    : (window.i18n ? window.i18n.t('deleteConfirm') : '¿Seguro que desea eliminar la receta?');
                window.showActionSnackbar?.(confirmMsg, 'ELIMINAR', async () => {
                    const res = await window.db.deleteRecipe(recipeId);
                    if (res.success) {
                        window.utils?.showToast('Receta eliminada', 'success');
                        setTimeout(() => this.closeDetailPanel(), 800);
                    }
                });
            };

            if (!isOwner || permission) {
                if (topBarEditBtn) topBarEditBtn.style.display = 'none';
                if (topBarDeleteBtn) topBarDeleteBtn.style.display = 'none';
            } else {
                if (topBarEditBtn) topBarEditBtn.style.display = '';
                if (topBarDeleteBtn) topBarDeleteBtn.style.display = '';
            }

            const ingredients = rec.ingredients || [];
            const steps = rec.steps || rec.preparation_steps || [];
            const baseServings = rec.servings || 2;

            // Estado de escala para el panel
            this._panelScale = 1;
            this._panelRecipe = rec;
            this._panelRecipeId = recipeId;
            this._panelPermission = permission;

            const isSubrecipeItem = (ing) => {
                if (window.isSubrecipeItem) return window.isSubrecipeItem(ing);
                const unit = (isEn ? (ing.unit_en || ing.unit_es) : ing.unit_es) || '';
                const ingName = (isEn ? (ing.name_en || ing.name_es) : ing.name_es) || '';
                const originalQty = (ing.quantity !== undefined && ing.quantity !== null && String(ing.quantity).trim() !== 'null' && String(ing.quantity).trim() !== 'undefined')
                    ? String(ing.quantity).trim()
                    : '';
                if (originalQty && parseFloat(originalQty) > 0) return false;
                const text = `${unit || ''} ${ingName || ''}`.replace(/\s+/g, ' ').trim();
                if (!text) return false;
                if (/^[-*#(\[\s]*\d+/i.test(text) && !/:\s*$/.test(text)) return false;
                if (/^[-*#(\[\s]*(for\b|para\b|to serve\b|para servir\b)/i.test(text)) return true;
                if (/^[-*#(\[\s]*(?:\d+[\.\)\-\s]+)?[^:]{2,80}:\s*(\([^)]+\))?$/i.test(text)) return true;
                if (/\b(dredge|dip|sauce|glaze|marinade|topping|filling|batter|crust|rub|frosting|dressing|syrup|dough|salsa|relleno|masa|adobo|cobertura|marinado|crema|base)\b/i.test(text) && /[:\)]\s*$/.test(text)) return true;
                return false;
            };

            const renderIngredients = (scale) => {
                const isReduced = scale < 1;
                const isIncreased = scale > 1;
                const pillClass = isReduced ? 'qty-reduced' : (isIncreased ? 'qty-increased' : '');

                return ingredients.map(ing => {
                    const unit = (isEn ? (ing.unit_en || ing.unit_es) : ing.unit_es) || '';
                    const ingName = (isEn ? (ing.name_en || ing.name_es) : ing.name_es) || '';
                    const originalQty = (ing.quantity !== undefined && ing.quantity !== null && String(ing.quantity).trim() !== 'null' && String(ing.quantity).trim() !== 'undefined')
                        ? String(ing.quantity).trim()
                        : '';

                    if (isSubrecipeItem(ing)) {
                        let cleanTitle = `${unit} ${ingName}`.replace(/^[:\s\-*#]+|[:\s\-*#]+$/g, '').trim();
                        cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
                        return `
                            <div class="m3-subrecipe-header-container" style="margin-top: 18px; margin-bottom: 8px;">
                                <div class="m3-subrecipe-pill">
                                    <span class="material-symbols-outlined subrecipe-pill-icon" style="font-size: 16px;">bookmark</span>
                                    <span>${cleanTitle}</span>
                                </div>
                            </div>`;
                    }

                    let renderedContent = '';

                    if (scale === 1) {
                        // Modo Normal: números e indicadores/unidades (g, lb, etc.) resaltados en verde oficial (#10B981)
                        const unitList = 'g|gr|grs|gramos?|kg|kilos?|kilogramos?|ml|mls|mililitros?|l|lt|lts|litros?|oz|lb|lbs|libras?|tbsp|cda|cdas|cucharadas?|tsp|cdita|cditas|cucharaditas?|taza|tazas|cup|cups|ud|uds|pz|pza|pzas|piezas?|clove|cloves|dientes?|pinch|pizca|pizcas';
                        const qtyUnitRegex = new RegExp(`(^|[\s(\[])((\d+\s+\d+\/\d+|\d+\/\d+|\d+[.,]\d+|\d+)(\s*(?:${unitList})\b)?)`, 'i');

                        if (originalQty) {
                            const qtyUnit = `${originalQty} ${unit}`.trim();
                            renderedContent = `<span class="ingredient-num-normal">${qtyUnit}</span> <span class="ingredient-name-text">${ingName}</span>`;
                        } else {
                            const rawText = `${unit} ${ingName}`.replace(/\s+/g, ' ').trim();
                            let hasMatched = false;
                            renderedContent = rawText.replace(qtyUnitRegex, (match, prefix, fullQty) => {
                                if (hasMatched) return match;
                                hasMatched = true;
                                return `${prefix}<span class="ingredient-num-normal">${fullQty.trim()}</span> `;
                            }).replace(/\s+/g, ' ').trim();
                        }
                    } else {
                        // Modo Escalado: Píldora Terracota al reducir (#e55b43), Píldora Verde al aumentar (#10B981)
                        if (originalQty) {
                            const val = window.utils ? window.utils.parseToDecimal(originalQty) : parseFloat(originalQty);
                            if (val !== null && !isNaN(val) && val > 0) {
                                const scaled = val * scale;
                                const formattedQty = window.utils && window.utils.formatAmount
                                    ? window.utils.formatAmount(scaled, unit)
                                    : (window.utils ? window.utils.formatQuantity(scaled) : scaled.toString());
                                const pillText = `${formattedQty} ${unit}`.trim();
                                renderedContent = `
                                    <span class="ingredient-qty-pill ${pillClass}">${pillText}</span>
                                    <span class="ingredient-name-text">${ingName}</span>
                                `.trim();
                            } else {
                                renderedContent = `${originalQty} ${unit} ${ingName}`.replace(/\s+/g, ' ').trim();
                            }
                        } else {
                            const rawText = `${unit} ${ingName}`.trim();
                            const regex = /(\d+\s+\d+\/\d+|\d+\/\d+|\d+[\.,]\d+|\d+)(\s*(?:g|gr|grs|gramos?|kg|kilos?|kilogramos?|ml|mls|mililitros?|l|lt|lts|litros?|oz|lb|tbsp|tsp|cda|cdita|taza|cup|ud|pz|pza|piezas?|clove|cloves|dientes?)\b)?/i;
                            let hasMatched = false;

                            const scaledText = rawText.replace(regex, (match, numStr, unitStr, offset, fullStr) => {
                                const prevChar = offset > 0 ? fullStr[offset - 1] : '';
                                if (/[a-zA-Z]/.test(prevChar)) return match;
                                if (hasMatched) return match;

                                const val = window.utils ? window.utils.parseToDecimal(numStr) : parseFloat(numStr);
                                if (val === null || isNaN(val) || val <= 0) return match;
                                hasMatched = true;

                                const scaled = val * scale;
                                const matchedUnit = (unitStr || '').trim();
                                const formattedQty = window.utils && window.utils.formatAmount
                                    ? window.utils.formatAmount(scaled, matchedUnit)
                                    : (window.utils ? window.utils.formatQuantity(scaled) : scaled.toString());
                                const pillText = `${formattedQty}${matchedUnit ? ' ' + matchedUnit : ''}`.trim();
                                return `<span class="ingredient-qty-pill ${pillClass}">${pillText}</span>`;
                            });

                            if (hasMatched) {
                                renderedContent = scaledText;
                            } else {
                                renderedContent = rawText;
                            }
                        }
                    }

                    return `
                        <label class="m3-ingredient-item">
                            <input class="hidden" type="checkbox" onchange="this.parentElement.classList.toggle('checked')"/>
                            <div class="m3-checkbox-premium">
                                <span class="material-symbols-outlined">check</span>
                            </div>
                            <span class="m3-ingredient-text">${renderedContent}</span>
                        </label>`;
                }).join('');
            };

            const renderSteps = () => steps.map((step, idx) => {
                const instruction = isEn ? (step.instruction_en || step.instruction_es) : step.instruction_es;
                return `
                    <label class="m3-step-item m3-step-checkable">
                        <input class="hidden" type="checkbox" onchange="this.closest('.m3-step-checkable').classList.toggle('step-done',this.checked)"/>
                        <div class="m3-step-badge">
                            <span class="step-num">${idx + 1}</span>
                            <span class="step-check material-symbols-outlined">check</span>
                        </div>
                        <p class="m3-step-text">${instruction}</p>
                    </label>`;
            }).join('');

            document.getElementById('panelDetailBody').innerHTML = `
                <header class="pc-detail-sticky-header recipe-hero-header">
                    <div class="pc-detail-sticky-inner">
                        <div class="m3-stepper-selector" id="panelServingSelector">
                            <div class="stepper-pill-horizontal">
                                <div class="stepper-label-group">
                                    <span class="stepper-label-text">SELECCIONAR PORCIONES</span>
                                    <span id="panelPortionText" class="recipe-portion-text">${isEn ? 'Original recipe' : 'Receta original'}</span>
                                </div>
                                <div class="stepper-controls">
                                    <button class="stepper-btn stepper-btn-decrease" id="panelBtnDecrease" title="${isEn ? 'Decrease' : 'Reducir porciones'}">
                                        <span class="material-symbols-outlined">remove</span>
                                    </button>
                                    <span id="panelPortionDisplay" class="portion-value">1</span>
                                    <button class="stepper-btn stepper-btn-increase" id="panelBtnIncrease" title="${isEn ? 'Increase' : 'Aumentar porciones'}">
                                        <span class="material-symbols-outlined">add</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </header>

                <div class="pc-detail-scroll">
                    <div class="content-sections">
                        ${description ? `
                        <section class="section-group">
                            <div class="section-header" style="justify-content:flex-start;">
                                <span class="material-symbols-outlined section-icon">description</span>
                                <h2 class="section-title">Description</h2>
                            </div>
                            <p class="recipe-story">${description}</p>
                        </section>` : ''}

                        ${ingredients.length > 0 ? `
                        <section class="section-group">
                            <div class="section-header" style="justify-content:flex-start;">
                                <span class="material-symbols-outlined section-icon">grocery</span>
                                <div style="display:flex;flex-direction:column;">
                                    <h2 class="section-title">Ingredients</h2>
                                    <span class="section-subtitle">${ingredients.length} ITEMS</span>
                                </div>
                            </div>
                            <div id="panelIngredientsList" style="display:flex;flex-direction:column;gap:8px;">
                                ${renderIngredients(1)}
                            </div>
                        </section>` : ''}

                        ${steps.length > 0 ? `
                        <section class="section-group">
                            <div class="section-header" style="justify-content:flex-start;">
                                <span class="material-symbols-outlined section-icon">format_list_numbered</span>
                                <h2 class="section-title">Preparation</h2>
                            </div>
                            <div id="panelStepsList" style="position:relative;display:flex;flex-direction:column;gap:8px;">
                                ${renderSteps()}
                            </div>
                        </section>` : ''}
                    </div>
                </div>
            `;

            // Botón favorito
            const favBtn = document.getElementById('panelBtnFavorite');
            if (favBtn) {
                if (isFav) {
                    favBtn.classList.add('active');
                    favBtn.querySelector('span').style.fontVariationSettings = "'FILL' 1";
                }
                favBtn.addEventListener('click', async () => {
                    const result = await window.db.toggleFavorite(recipeId, this._panelRecipe.is_favorite);
                    if (result.success) {
                        this._panelRecipe.is_favorite = result.isFavorite;
                        if (result.isFavorite) {
                            favBtn.classList.add('active');
                            favBtn.querySelector('span').style.fontVariationSettings = "'FILL' 1";
                        } else {
                            favBtn.classList.remove('active');
                            favBtn.querySelector('span').style.fontVariationSettings = "'FILL' 0";
                        }
                        window.utils?.showToast(result.isFavorite ? '❤️ Añadido a favoritos' : 'Eliminado de favoritos', 'success');
                    }
                });
            }

            // Botones editar y eliminar — solo para propietario
            const editBtn = document.getElementById('panelBtnEdit');
            const deleteBtn = document.getElementById('panelBtnDelete');
            if (!isOwner || permission) {
                if (editBtn) editBtn.style.display = 'none';
                if (deleteBtn) deleteBtn.style.display = 'none';
            } else {
                if (editBtn) editBtn.addEventListener('click', () => {
                    this.editRecipe(recipeId);
                });
                if (deleteBtn) deleteBtn.addEventListener('click', async () => {
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    const rName = isEn ? (recipe.name_en || recipe.name_es) : recipe.name_es;
                    const confirmMsg = rName
                        ? (isEn ? `Are you sure you want to delete "${rName}"?` : `¿Seguro que desea eliminar "${rName}"?`)
                        : (window.i18n ? window.i18n.t('deleteConfirm') : '¿Seguro que desea eliminar la receta?');
                    window.showActionSnackbar?.(confirmMsg, 'ELIMINAR', async () => {
                        const res = await window.db.deleteRecipe(recipeId);
                        if (res.success) {
                            window.utils?.showToast('Receta eliminada', 'success');
                            setTimeout(() => this.closeDetailPanel(), 800);
                        }
                    });
                });
            }

            // Escalado de porciones en el panel (exacto a la vista móvil)
            const fractionalSteps = [0.25, 1 / 3, 0.5, 1];
            const updatePanelScale = (newScale) => {
                if (newScale < 0.24) return;
                this._panelScale = newScale;

                let mainDisplay = '';
                if (newScale < 1) {
                    const divFactor = Math.round(1 / newScale);
                    mainDisplay = `÷${divFactor}`;
                } else if (newScale % 1 === 0) {
                    mainDisplay = String(newScale);
                } else {
                    mainDisplay = parseFloat(newScale.toFixed(2)).toString();
                }

                const portionDisplay = document.getElementById('panelPortionDisplay');
                const portionText = document.getElementById('panelPortionText');
                const ingList = document.getElementById('panelIngredientsList');
                const decBtn = document.getElementById('panelBtnDecrease');
                const incBtn = document.getElementById('panelBtnIncrease');

                if (portionDisplay) {
                    portionDisplay.textContent = mainDisplay;
                    if (newScale < 1) {
                        portionDisplay.style.color = '#e55b43';
                    } else if (newScale > 1) {
                        portionDisplay.style.color = '#10B981';
                    } else {
                        portionDisplay.style.color = '#1B1B1F';
                    }
                }

                if (portionText) {
                    if (newScale === 1) {
                        portionText.textContent = isEn ? 'Original recipe' : 'Receta original';
                        portionText.style.color = '#64748B';
                        portionText.style.display = 'block';
                    } else {
                        portionText.textContent = '';
                        portionText.style.display = 'none';
                    }
                }

                if (decBtn) {
                    if (newScale < 1) decBtn.classList.add('active-halo');
                    else decBtn.classList.remove('active-halo');
                }
                if (incBtn) {
                    if (newScale > 1) incBtn.classList.add('active-halo');
                    else incBtn.classList.remove('active-halo');
                }

                if (ingList) {
                    ingList.innerHTML = renderIngredients(newScale);
                }
            };

            document.getElementById('panelBtnIncrease')?.addEventListener('click', () => {
                let next;
                if (this._panelScale < 1) {
                    next = fractionalSteps.find(s => s > this._panelScale + 0.001) || 2;
                } else {
                    next = Math.floor(this._panelScale) + 1;
                }
                updatePanelScale(next);
            });

            document.getElementById('panelBtnDecrease')?.addEventListener('click', () => {
                let prev;
                if (this._panelScale <= 1) {
                    prev = [...fractionalSteps].reverse().find(s => s < this._panelScale - 0.001) || 0.25;
                } else {
                    prev = Math.ceil(this._panelScale) - 1;
                }
                updatePanelScale(prev);
            });

        } catch (err) {
            console.error('Error cargando detalle en panel:', err);
            const body = document.getElementById('panelDetailBody');
            if (body) body.innerHTML = `<p style="padding:24px;color:var(--error);">Error al cargar la receta.</p>`;
        }
    }

    closeDetailPanel() {
        // Actualizar URL del navegador y limpiar listener
        if (this._panelPopstateHandler) {
            window.removeEventListener('popstate', this._panelPopstateHandler);
            this._panelPopstateHandler = null;
        }
        const returnUrl = this.currentFolder ? `/?view=recipes&folder=${encodeURIComponent(this.currentFolder)}` : '/?view=recipes';
        history.pushState({ view: 'recipes', folder: this.currentFolder }, '', returnUrl);

        const panel = document.querySelector('.pc-detail-panel');
        if (panel) {
            panel.classList.add('closing');
            setTimeout(() => {
                this._closeDetailPanelInternal();
            }, 120);
        } else {
            this._closeDetailPanelInternal();
        }
    }

    _closeDetailPanelInternal() {
        this.isDetailPanelOpen = false;
        this._panelRecipe = null;
        this._panelRecipeId = null;
        // Restaurar mainTopBar en PC
        const mainTopBar = document.getElementById('mainTopBar');
        if (mainTopBar) {
            mainTopBar.classList.remove('recipe-detail-active');
        }

        // Restaurar el header del dashboard solo si no estamos dentro de una carpeta
        const dashHeader = document.querySelector('.dashboard-header');
        if (dashHeader && !this.currentFolder && !this.isSelectionMode) {
            dashHeader.classList.remove('hidden');
            dashHeader.style.removeProperty('display');
        }

        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.remove('hidden');

        // Restaurar la lista de recetas y el breadcrumb de carpetas
        this.renderFolders();
        this.updateTitleHeader();
        this.renderRecipesGrid(this.currentRecipes);

        // ⚡ Sincronización instantánea con localDB por si hubo ediciones o mutaciones mientras estaba en panel
        if (window.localDB) {
            window.localDB.getAll('recipes_index').then(localRecipes => {
                if (Array.isArray(localRecipes) && localRecipes.length > 0) {
                    this.currentRecipes = localRecipes;
                    this.renderFolders();
                    this.renderRecipesGrid(this.currentRecipes);
                    this.updateTitleHeader();
                }
            }).catch(() => {});
        }
    }

    updateSelectionUI() {
        document.querySelectorAll('.file-row, .recipe-card-m3').forEach(el => {
            el.classList.remove('selected');
        });
        const activeItem = document.querySelector(`[onclick*="${this.selectedRecipeId}"]`);
        if (activeItem) activeItem.classList.add('selected');
    }

    async requestPersistence() {
        if (navigator.storage && navigator.storage.persist) {
            const isPersisted = await navigator.storage.persist();
            console.log(`💾 Persistencia de almacenamiento: ${isPersisted ? 'Concedida' : 'Denegada'}`);
        }
    }



    async showRecipeDetails(recipeId) {
        const recipe = this.currentRecipes.find(r => r.id === recipeId);
        if (!recipe) return;

        this.toggleDetailsSidebar(true);
        const detailsContent = document.getElementById('details-content');
        if (!detailsContent) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const date = new Date(recipe.updated_at).toLocaleTimeString(isEn ? 'en-US' : 'es-ES', {
            hour: '2-digit', minute: '2-digit'
        }) + ' ' + new Date(recipe.updated_at).toLocaleDateString(isEn ? 'en-US' : 'es-ES');

        const isShared = recipe.sharingContext === 'received';
        const accessLabel = isShared
            ? (window.i18n ? window.i18n.t('navShared') : 'Compartida')
            : (window.i18n ? window.i18n.t('accessPrivate') : 'Solo tú');

        detailsContent.innerHTML = `
            <div class="details-preview">
                <div class="no-image-placeholder"><span class="material-symbols-outlined" style="font-size: 48px;">restaurant</span></div>
            </div>
            <div class="details-info-list" style="padding: 24px;">
                <h3 style="margin-bottom: 8px;">${isEn ? (recipe.name_en || recipe.name_es) : recipe.name_es}</h3>
                ${isShared ? `
                    <div style="font-size: 13px; color: var(--on-surface-variant); margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 18px;">person</span>
                        <span>${window.i18n ? window.i18n.t('sharedBy') : 'Compartida por'}: <strong>${recipe.senderName || 'Chef'}</strong></span>
                    </div>
                ` : recipe.sharingContext === 'sent' && recipe.sharedWith ? `
                    <div style="font-size: 13px; color: var(--primary); margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 18px;">group</span>
                        <span>${window.i18n ? window.i18n.t('sharedWith') : 'Compartida con'}: <strong>${recipe.sharedWith}</strong></span>
                    </div>
                ` : ''}
                <div class="details-meta-m3">
                    <span class="badge-tag">${accessLabel}</span>
                </div>
                
                ${isShared ? `
                <div style="margin-top: 24px;">
                    <md-filled-button onclick="window.dashboard.saveSharedRecipe('${recipe.id}')" style="width: 100%;">
                        <span slot="icon" class="material-symbols-outlined">library_add</span>
                        ${window.i18n ? window.i18n.t('addToMyRecipes') : 'Agregar a mis recetas'}
                    </md-filled-button>
                </div>
                ` : ''}

                <div class="details-section" style="margin-top: 24px;">
                    <label style="font-size: 12px; color: var(--on-surface-variant); font-weight: 600;">${window.i18n ? window.i18n.t('detailLastModified') : 'Última modificación'}</label>
                    <p style="font-size: 14px; margin-top: 4px;">${date}</p>
                </div>
                <div class="details-section" style="margin-top: 16px;">
                    <label style="font-size: 12px; color: var(--on-surface-variant); font-weight: 600;">${window.i18n ? window.i18n.t('recipeType') : 'Tipo'}</label>
                    <p style="font-size: 14px; margin-top: 4px;">${isShared ? (window.i18n ? window.i18n.t('recipeShared') : 'Receta compartida') : (window.i18n ? window.i18n.t('recipePersonal') : 'Receta personal')}</p>
                </div>
            </div>
        `;

        const sidebar = document.getElementById('details-sidebar');
        if (sidebar) sidebar.classList.add('active');
    }

    async toggleFavorite(recipeId, currentStatus) {
        const result = await window.db.toggleFavorite(recipeId, currentStatus);
        if (result.success) {
            const addedMsg = window.i18n ? window.i18n.t('favAdded') : 'Añadido a favoritos';
            const removedMsg = window.i18n ? window.i18n.t('favRemoved') : 'Eliminado de favoritos';
            window.utils.showToast(result.isFavorite ? addedMsg : removedMsg, 'success');
            const recipe = (this.currentRecipes && this.currentRecipes.find(r => String(r.id) === String(recipeId))) || (this.allRecipesCache && this.allRecipesCache.find(r => String(r.id) === String(recipeId)));
            if (recipe) {
                recipe.is_favorite = result.isFavorite;
                this.renderRecipesGrid(this.currentRecipes);
            }
        } else {
            window.utils.showToast(window.i18n ? window.i18n.t('favError') : 'Error al actualizar favoritos', 'error');
        }
    }

    shareRecipe(recipeId) {
        if (window.shareModal) {
            window.shareModal.open(recipeId);
        } else {
            window.utils.showToast(window.i18n ? window.i18n.t('shareNotAvailable') : 'Funcionalidad de compartir no disponible', 'error');
        }
    }

    copyLink(recipeId) {
        const url = `${window.location.origin}/recipe-detail?id=${recipeId}`;
        navigator.clipboard.writeText(url).then(() => {
            window.utils.showToast(window.i18n ? '🔗 Enlace copiado' : '🔗 Link copied', 'success');
        });
    }

    showMoreOptions(recipeId, event) {
        if (event) event.stopPropagation();

        const trigger = (event && event.currentTarget) ? event.currentTarget : ((event?.target?.closest('button')) || event?.target);

        // Si se acaba de cerrar porque se pulsó en el mismo botón trigger
        if (this._lastMenuClosedRecipeId === String(recipeId) && (Date.now() - (this._lastMenuClosedTime || 0)) < 350) {
            this._lastMenuClosedRecipeId = null;
            return;
        }

        const existingMenu = document.querySelector('.m3-modal-bottom-sheet, .dropbox-menu-m3');
        const existingBackdrop = document.getElementById('m3SheetBackdrop');
        if (existingMenu) {
            const isSameRecipe = existingMenu.dataset.recipeId === String(recipeId);
            existingMenu.remove();
            if (existingBackdrop) existingBackdrop.remove();
            if (isSameRecipe) {
                return;
            }
        }
        if (existingBackdrop) existingBackdrop.remove();

        const recipe = (this.currentRecipes && this.currentRecipes.find(r => String(r.id) === String(recipeId))) || (this.allRecipesCache && this.allRecipesCache.find(r => String(r.id) === String(recipeId)));
        if (!recipe) return;

        const isMobile = window.innerWidth < 600;
        const isShared = recipe.sharingContext === 'received';
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const recipeName = isEn ? (recipe.name_en || recipe.name_es) : recipe.name_es;
        const isFav = Boolean(recipe.is_favorite && recipe.is_favorite !== '0' && recipe.is_favorite !== 'false');

        const sharedLabelHTML = recipe.sharingContext === 'received' ? `
            <div style="font-size: 12px; color: #4b5563; margin-top: 4px; display: flex; align-items: center; gap: 6px; line-height: 1.35; word-break: break-word;">
                <span class="material-symbols-outlined" style="font-size:15px; flex-shrink:0; color:#6b7280;">person</span>
                <span>${window.i18n ? window.i18n.t('sharedBy') : 'Compartida por'}: <strong>${recipe.senderName || 'Chef'}</strong></span>
            </div>
        ` : recipe.sharingContext === 'sent' && recipe.sharedWith ? `
            <div style="font-size: 12px; color: #0d5f3a; margin-top: 4px; display: flex; align-items: center; gap: 6px; line-height: 1.35; word-break: break-word;">
                <span class="material-symbols-outlined" style="font-size:15px; flex-shrink:0; color:#0d5f3a;">group</span>
                <span>${window.i18n ? window.i18n.t('sharedWith') : 'Compartida con'}: <strong>${recipe.sharedWith}</strong></span>
            </div>
        ` : '';

        const menu = document.createElement('div');
        menu.dataset.recipeId = String(recipeId);

        let backdrop = null;

        if (isMobile) {
            // Material 3 Expressive Modal Bottom Sheet Expandable
            menu.className = 'm3-modal-bottom-sheet';

            const folderName = recipe.pantry_es || (isEn ? 'General' : 'General');
            const dateStr = recipe.updated_at ? new Date(recipe.updated_at).toLocaleDateString(isEn ? 'en-US' : 'es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
            const servingsStr = recipe.servings ? `${recipe.servings} ${isEn ? 'servings' : 'porciones'}` : '';
            const nameParts = (recipeName || '').split(' ');
            const firstWord = nameParts[0] || '';
            const restTitle = nameParts.slice(1).join(' ');
            const formattedTitle = restTitle ? `<span class="text-primary">${firstWord}</span> ${restTitle}` : `<span class="text-primary">${firstWord}</span>`;

            let sheetHTML = `
                <div class="m3-sheet-drag-handle" title="Toca o desliza para expandir"></div>
                <div class="m3-sheet-header">
                    <h4>${formattedTitle}</h4>
                    ${sharedLabelHTML}
                </div>
                <div class="m3-sheet-details-expanded">
                    ${folderName ? `
                        <div class="m3-sheet-detail-row">
                            <span class="m3-sheet-detail-label">
                                <span class="material-symbols-outlined m3-sheet-detail-icon">folder</span>
                                <span>${isEn ? 'Folder' : 'Carpeta'}</span>
                            </span>
                            <span class="m3-sheet-detail-val">${folderName}</span>
                        </div>` : ''}
                    ${dateStr ? `
                        <div class="m3-sheet-detail-row">
                            <span class="m3-sheet-detail-label">
                                <span class="material-symbols-outlined m3-sheet-detail-icon icon-time">schedule</span>
                                <span>${isEn ? 'Last modified' : 'Última modificación'}</span>
                            </span>
                            <span class="m3-sheet-detail-val">${dateStr}</span>
                        </div>` : ''}
                    ${servingsStr ? `
                        <div class="m3-sheet-detail-row">
                            <span class="m3-sheet-detail-label">
                                <span class="material-symbols-outlined m3-sheet-detail-icon icon-servings">restaurant</span>
                                <span>${isEn ? 'Servings' : 'Porciones'}</span>
                            </span>
                            <span class="m3-sheet-detail-val">${servingsStr}</span>
                        </div>` : ''}
                </div>
            `;

            if (isShared) {
                sheetHTML += `
                    <div class="m3-sheet-quick-row">
                        <button type="button" class="m3-quick-pill" onclick="window.dashboard.copyLink('${recipe.id}');">
                            <span class="material-symbols-outlined">link</span>
                            <span>${isEn ? 'Copy link' : 'Copiar enlace'}</span>
                        </button>
                    </div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.saveSharedRecipe('${recipe.id}');">
                        <span class="material-symbols-outlined">library_add</span>
                        <span>${window.i18n ? window.i18n.t('addToMyRecipes') : 'Agregar a mis recetas'}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item danger" onclick="window.dashboard.confirmDeleteFromMenu('${recipe.id}');">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                    </button>
                `;
            } else {
                sheetHTML += `
                    <div class="m3-sheet-quick-row">
                        <button type="button" class="m3-quick-pill" onclick="window.dashboard.copyLink('${recipe.id}');">
                            <span class="material-symbols-outlined">link</span>
                            <span>${isEn ? 'Copy link' : 'Copiar enlace'}</span>
                        </button>
                        <button type="button" class="m3-quick-pill" onclick="window.dashboard.shareRecipe('${recipe.id}');">
                            <span class="material-symbols-outlined">share</span>
                            <span>${isEn ? 'Share' : 'Compartir'}</span>
                        </button>
                        <button type="button" class="m3-quick-pill ${isFav ? 'is-favorite' : ''}" onclick="window.dashboard.toggleFavorite('${recipe.id}', ${isFav});">
                            <span class="material-symbols-outlined" style="${isFav ? 'font-variation-settings: \'FILL\' 1 !important; color: #eab308 !important;' : ''}">
                                ${isFav ? 'star' : 'star_border'}
                            </span>
                            <span>${isEn ? (isFav ? 'Favorited' : 'Favorite') : (isFav ? 'En favoritos' : 'Favorito')}</span>
                        </button>
                    </div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.editRecipe('${recipe.id}');">
                        <span class="material-symbols-outlined">edit</span>
                        <span>${window.i18n ? window.i18n.t('formEditRecipe') : 'Editar Receta'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.startRename('${recipe.id}', event);">
                        <span class="material-symbols-outlined">edit_square</span>
                        <span>${window.i18n ? window.i18n.t('rename') : 'Renombrar'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.promptMoveSingle('${recipe.id}');">
                        <span class="material-symbols-outlined">drive_file_move</span>
                        <span>${isEn ? 'Move to folder...' : 'Mover a carpeta...'}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item danger" onclick="window.dashboard.confirmDeleteFromMenu('${recipe.id}');">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                    </button>
                `;
            }

            menu.innerHTML = sheetHTML;

            backdrop = document.createElement('div');
            backdrop.className = 'm3-sheet-backdrop';
            backdrop.id = 'm3SheetBackdrop';
            backdrop.onclick = (e) => dismiss(e);
            document.body.appendChild(backdrop);
            document.body.appendChild(menu);

            // Control de expansión interactivo al arrastrar hacia arriba o abajo
            let touchStartY = 0;
            let touchDiffY = 0;
            let isExpanded = false;
            let initialHeight = 0;
            const smoothCurve = 'height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';

            const measureBaseHeight = () => {
                if (!isExpanded && menu.offsetHeight > 50) {
                    initialHeight = menu.offsetHeight;
                    menu.style.height = `${initialHeight}px`;
                }
            };

            requestAnimationFrame(measureBaseHeight);
            setTimeout(measureBaseHeight, 60);

            // Tocar el tirador alterna entre expandido y normal con transición suave y pausada
            const dragHandle = menu.querySelector('.m3-sheet-drag-handle');
            if (dragHandle) {
                dragHandle.onclick = (e) => {
                    e.stopPropagation();
                    if (!initialHeight) initialHeight = menu.offsetHeight || 360;
                    isExpanded = !isExpanded;
                    menu.style.transition = smoothCurve;
                    void menu.offsetHeight; // Forzar reflow para asegurar animación suave
                    menu.classList.toggle('is-expanded', isExpanded);
                    if (isExpanded) {
                        menu.style.height = '92vh';
                    } else {
                        menu.style.height = `${initialHeight}px`;
                    }
                    menu.style.transform = '';
                };
            }

            menu.addEventListener('touchstart', (e) => {
                touchStartY = e.touches[0].clientY;
                touchDiffY = 0;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 360;
            }, { passive: true });

            menu.addEventListener('touchmove', (e) => {
                touchDiffY = e.touches[0].clientY - touchStartY;
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 360;

                if (!isExpanded) {
                    if (touchDiffY < 0) {
                        // Jalando hacia arriba: sube dinámicamente hacia 92vh
                        const targetH = Math.min(window.innerHeight * 0.92, initialHeight - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    } else {
                        // Jalando hacia abajo: se desliza hacia abajo
                        menu.style.transition = 'none';
                        menu.style.transform = `translateY(${touchDiffY}px)`;
                    }
                } else {
                    // Si ya está expandido y está arriba del scroll, contraer hacia abajo dinámicamente
                    if (menu.scrollTop <= 2 && touchDiffY > 0) {
                        const startH = window.innerHeight * 0.92;
                        const targetH = Math.max(initialHeight, startH - touchDiffY);
                        menu.style.transition = 'none';
                        menu.style.height = `${targetH}px`;
                        menu.style.transform = '';
                    }
                }
            }, { passive: true });

            menu.addEventListener('touchend', () => {
                if (!initialHeight && !isExpanded) initialHeight = menu.offsetHeight || 360;
                menu.style.transition = smoothCurve;
                void menu.offsetHeight; // Forzar reflow para aplicar transición en todos los navegadores

                if (!isExpanded) {
                    if (touchDiffY < -35) {
                        // Se jaló hacia arriba: expandir a pantalla casi completa (92vh) con transición suave
                        isExpanded = true;
                        menu.classList.add('is-expanded');
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    } else if (touchDiffY > 80) {
                        // Deslizado hacia abajo: cerrar con animación suave
                        dismiss();
                    } else {
                        // Regresar suavemente a la altura inicial
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = 'translateY(0)';
                    }
                } else {
                    if (touchDiffY > 40) {
                        // Se jaló hacia abajo: contraer suavemente a la mitad/altura normal (misma curva que al subir)
                        isExpanded = false;
                        menu.classList.remove('is-expanded');
                        menu.style.height = `${initialHeight}px`;
                        menu.style.transform = '';
                    } else {
                        // Regresar suavemente a expandido 92vh
                        menu.style.height = '92vh';
                        menu.style.transform = '';
                    }
                }
                touchDiffY = 0;
            });

        } else {
            // DESKTOP: Menú desplegable anclado
            menu.className = 'dropbox-menu-m3';

            if (isShared) {
                menu.innerHTML = `
                    <div class="dropbox-menu-header">
                        <h4>${recipeName}</h4>
                        ${sharedLabelHTML}
                    </div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.saveSharedRecipe('${recipe.id}')">
                        <span class="material-symbols-outlined">library_add</span>
                        <span>${window.i18n ? window.i18n.t('addToMyRecipes') : 'Agregar a mis recetas'}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.copyLink('${recipe.id}')">
                        <span class="material-symbols-outlined">link</span>
                        <span>${window.i18n ? window.i18n.t('copyLinkLabel') : 'Copiar enlace'}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item danger" onclick="window.dashboard.confirmDeleteFromMenu('${recipe.id}')">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                    </button>
                `;
            } else {
                menu.innerHTML = `
                    <div class="dropbox-menu-header">
                        <h4>${recipeName}</h4>
                        ${sharedLabelHTML}
                    </div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.copyLink('${recipe.id}')">
                        <span class="material-symbols-outlined">link</span>
                        <span>${window.i18n ? window.i18n.t('copyLinkLabel') : 'Copiar enlace'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.shareRecipe('${recipe.id}')">
                        <span class="material-symbols-outlined">share</span>
                        <span>${window.i18n ? window.i18n.t('shareBtn') : 'Compartir'}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.editRecipe('${recipe.id}')">
                        <span class="material-symbols-outlined">edit</span>
                        <span>${window.i18n ? window.i18n.t('formEditRecipe') : 'Editar Receta'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.startRename('${recipe.id}', event)">
                        <span class="material-symbols-outlined">edit_square</span>
                        <span>${window.i18n ? window.i18n.t('rename') : 'Renombrar'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.promptMoveSingle('${recipe.id}');">
                        <span class="material-symbols-outlined">drive_file_move</span>
                        <span>${isEn ? 'Move to folder...' : 'Mover a carpeta...'}</span>
                    </button>
                    <button type="button" class="context-menu-item" onclick="window.dashboard.toggleFavorite('${recipe.id}', ${recipe.is_favorite})">
                        <span class="material-symbols-outlined">${recipe.is_favorite ? 'star' : 'star_border'}</span>
                        <span>${recipe.is_favorite ? (window.i18n ? window.i18n.t('removeFav') : 'Quitar de favoritos') : (window.i18n ? window.i18n.t('addFav') : 'Añadir a favoritos')}</span>
                    </button>
                    <div class="context-menu-divider"></div>
                    <button type="button" class="context-menu-item danger" onclick="window.dashboard.confirmDeleteFromMenu('${recipe.id}')">
                        <span class="material-symbols-outlined">delete</span>
                        <span>${isEn ? 'Delete' : 'Eliminar'}</span>
                    </button>
                `;
            }

            document.body.appendChild(menu);

            const rect = trigger?.getBoundingClientRect ? trigger.getBoundingClientRect() : { top: 0, bottom: 0, left: 0, right: 0 };
            const menuWidth = 255;
            const vh = window.innerHeight;
            const vw = window.innerWidth;
            const margin = 12;

            menu.style.position = 'fixed';
            menu.style.width = `${menuWidth}px`;

            const spaceBelow = vh - rect.bottom - margin;
            const spaceAbove = rect.top - margin;

            let top;
            let maxH;

            if (spaceBelow >= 260 || spaceBelow >= spaceAbove) {
                top = rect.bottom + 6;
                maxH = Math.min(spaceBelow - 8, 420);
            } else {
                maxH = Math.min(spaceAbove - 8, 420);
                top = Math.max(margin, rect.top - maxH - 6);
            }

            let left = rect.right - menuWidth;
            if (left + menuWidth > vw - margin) {
                left = vw - menuWidth - margin;
            }
            if (left < margin) {
                left = margin;
            }

            menu.style.top = `${top}px`;
            menu.style.left = `${left}px`;
            menu.style.maxHeight = `${maxH}px`;
            menu.style.overflowY = 'auto';
            menu.style.overflowX = 'hidden';
        }

        const dismiss = (e) => {
            if (trigger && e && trigger.contains(e.target)) {
                this._lastMenuClosedTime = Date.now();
                this._lastMenuClosedRecipeId = String(recipeId);
            }
            menu.remove();
            if (backdrop) backdrop.remove();
            const anyBd = document.getElementById('m3SheetBackdrop');
            if (anyBd) anyBd.remove();
            cleanup();
        };

        const onDocClick = (e) => {
            if (!menu.contains(e.target)) {
                dismiss(e);
            }
        };

        const cleanup = () => {
            document.removeEventListener('click', onDocClick);
            document.removeEventListener('touchstart', onDocClick);
        };

        setTimeout(() => {
            document.addEventListener('click', onDocClick);
            document.addEventListener('touchstart', onDocClick, { passive: true });
        }, 50);

        menu.addEventListener('click', (e) => {
            if (e.target.closest('button')) {
                dismiss();
            }
        });
    }

    downloadRecipe(recipeId) {
        window.utils.showToast(window.i18n ? window.i18n.t('downloading') : 'Descarga iniciada...', 'success');
    }

    // Nueva función puente para menús (v243)
    confirmDeleteFromMenu(recipeId) {
        // Seleccionamos solo esta receta para usar el flujo unificado deleteSelected
        this.selectedRecipes.clear();
        this.selectedRecipes.add(recipeId);
        this.deleteSelected();
    }

    async confirmDelete(recipeId) {
        // Redirigir al nuevo flujo unificado
        this.confirmDeleteFromMenu(recipeId);
    }

    startRename(recipeId, event) {
        if (event) event.stopPropagation();

        const menu = document.querySelector('.dropbox-menu-m3');
        if (menu) menu.remove();

        const recipe = this.currentRecipes.find(r => r.id === recipeId);
        if (!recipe) return;

        const selector = `[onclick*="${recipeId}"]`;
        const container = document.querySelector(selector);
        if (!container) return;

        const nameEl = container.querySelector('.recipe-name, .recipe-card-title');
        if (!nameEl) return;

        const original = nameEl.textContent;
        const input = document.createElement('input');
        input.value = original;
        input.style.cssText = `
            border: 2px solid #1a73e8;
            border-radius: 4px;
            padding: 2px 8px;
            font-size: inherit;
            font-weight: 500;
            width: 100%;
            background: var(--bg);
            color: var(--on-surface);
            outline: none;
            box-sizing: border-box;
        `;

        const save = async () => {
            if (input.parentNode === null) return;
            const newName = input.value.trim() || original;
            const spanOrH4 = document.createElement(nameEl.tagName);
            spanOrH4.className = nameEl.className;
            spanOrH4.textContent = newName;
            input.replaceWith(spanOrH4);

            if (newName !== original) {
                // Nuevo: Verificar unicidad de nombre
                const exists = await window.db.recipeNameExists(newName, { excludeId: recipeId });
                if (exists) {
                    const errorMsg = window.i18n 
                        ? window.i18n.t('recipeNameAlreadyExists', { name: newName }) 
                        : `"${newName}" ya existe en tus recetas, cámbialo para que puedas agregarla.`;
                    window.utils.showToast(errorMsg, 'error');
                    spanOrH4.textContent = original; // Revertir visualmente
                    return;
                }

                const result = await window.db.updateRecipe(recipeId, { name_es: newName });
                if (result.success) {
                    recipe.name_es = newName;
                    window.utils.showToast(window.i18n ? window.i18n.t('renameSuccess') : 'Nombre actualizado', 'success');
                } else {
                    spanOrH4.textContent = original;
                    window.utils.showToast(window.i18n ? window.i18n.t('renameError') : 'Error al renombrar', 'error');
                }
            }
        };

        const cancel = () => {
            if (input.parentNode === null) return;
            const spanOrH4 = document.createElement(nameEl.tagName);
            spanOrH4.className = nameEl.className;
            spanOrH4.textContent = original;
            input.replaceWith(spanOrH4);
        };

        nameEl.replaceWith(input);
        input.focus();
        input.select();

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); save(); }
            if (e.key === 'Escape') { e.preventDefault(); cancel(); }
        });
        input.addEventListener('blur', save);
    }

    async checkDeepLink() {
        const hash = window.location.hash;
        if (hash.startsWith('#/recipe/')) {
            const recipeId = hash.split('/').pop();
            if (recipeId) {
                const isAuthenticated = await window.authManager.checkAuth();
                if (!isAuthenticated) {
                    localStorage.setItem('redirect_after_login', hash);
                    window.location.href = '/login';
                } else {
                    window.location.href = `/recipe-detail?id=${recipeId}`;
                }
            }
        }
    }

    async saveSharedRecipe(recipeId) {
        const recipe = this.currentRecipes.find(r => r.id === recipeId);
        const recipeName = recipe ? (window.i18n.getLang() === 'en' ? (recipe.name_en || recipe.name_es) : recipe.name_es) : '';

        // Cerrar menú inmediatamente
        const existingMenu = document.querySelector('.dropbox-menu-m3');
        if (existingMenu) existingMenu.remove();

        try {
            // Nuevo: Verificar si el nombre ya existe antes de intentar duplicar
            // IMPORTANTE: Al mover de compartidas a mis recetas, solo bloqueamos si ya existe en MIS RECETAS
            const exists = await window.db.recipeNameExists(recipeName, { includeShared: false });
            if (exists) {
                const errorMsg = window.i18n 
                    ? window.i18n.t('recipeNameAlreadyExists', { name: recipeName }) 
                    : `"${recipeName}" ya existe en tus recetas, cámbialo para que puedas agregarla.`;
                window.utils.showToast(errorMsg, 'error');
                return;
            }

            window.utils.showToast(window.i18n ? window.i18n.t('savingRecipe') : 'Guardando receta...', 'info');
            const result = await window.db.duplicateRecipe(recipeId, window.authManager.currentUser.id);
            if (result.success) {
                const successMsg = window.i18n
                    ? window.i18n.t('recipeAddedToCollection', { name: recipeName })
                    : `✅ Receta ${recipeName} agregada a tu colección`;
                window.utils.showToast(successMsg, 'success');

                // Switch back to "My Recipes" tab to show the newly saved recipe
                setTimeout(() => {
                    const recipesNavItem = document.querySelector('.nav-item[data-view="recipes"]');
                    this.switchView('recipes', recipesNavItem);
                    this.toggleDetailsSidebar(false);
                }, 100);
            } else {
                throw new Error(result.error);
            }
        } catch (err) {
            console.error('Save shared recipe error:', err);
            window.utils.showToast(window.i18n ? window.i18n.t('saveError') : 'Error al guardar la receta', 'error');
        }
    }

    // ==========================================
    // Módulo de Alergias (UK Food Standards Agency) - Material 3 Expressive
    // ==========================================

    showAllergensView() {
        console.log('[Dashboard] Executing showAllergensView');
        this.currentView = 'allergens';
        document.documentElement.setAttribute('data-current-view', 'allergens');
        document.body.setAttribute('data-current-view', 'allergens');

        const grid = document.getElementById('recipesGrid');
        const empty = document.getElementById('emptyState');
        const help = document.getElementById('helpView');
        const allergensView = document.getElementById('allergensView');
        const menuView = document.getElementById('menuView');
        const titleEl = document.getElementById('view-title');
        const dashHeader = document.querySelector('.dashboard-header');
        const carousel = document.getElementById('suggestedCarouselSection');
        const breadcrumb = document.getElementById('folderBreadcrumb');

        if (grid) grid.classList.add('hidden');
        if (empty) empty.classList.add('hidden');
        if (help) help.classList.add('hidden');
        if (menuView) menuView.classList.add('hidden');
        const suppliersView = document.getElementById('suppliersView');
        if (suppliersView) {
            suppliersView.classList.add('hidden');
            suppliersView.style.display = 'none';
        }
        const usersView = document.getElementById('usersView');
        if (usersView) {
            usersView.classList.add('hidden');
            usersView.style.display = 'none';
        }
        const tasksView = document.getElementById('tasksView');
        if (tasksView) {
            tasksView.classList.add('hidden');
            tasksView.style.display = 'none';
        }
        if (dashHeader) {
            dashHeader.classList.add('hidden');
            dashHeader.style.display = 'none';
        }
        if (carousel) {
            carousel.classList.add('hidden');
            carousel.style.display = 'none';
        }
        if (breadcrumb) {
            breadcrumb.classList.add('hidden');
            breadcrumb.style.display = 'none';
        }
        const fab = document.querySelector('.fab-m3');
        if (fab) fab.classList.add('hidden');

        if (this.isSelectionMode) this.clearSelection();

        if (allergensView) {
            allergensView.classList.remove('hidden');
            this.renderAllergensView();
        }

        if (titleEl) {
            titleEl.textContent = (window.i18n && window.i18n.t) ? (window.i18n.t('navAllergies') || 'Alergias') : 'Alergias';
        }

        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            if (this.currentAllergenTab === 'matrix') {
                searchInput.placeholder = isEn 
                    ? 'Search dish in allergen matrix (e.g. Chicken, Chips, Pizza...)' 
                    : 'Buscar plato en la matriz (ej: Chicken, Chips, Pizza...)';
                searchInput.value = this.matrixSearchQuery || '';
            } else {
                searchInput.placeholder = isEn 
                    ? 'Search allergen, hidden ingredient, or sauce...' 
                    : 'Buscar alérgeno, salsa o ingrediente oculto...';
                searchInput.value = this.allergenSearchQuery || '';
            }
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !(this.currentAllergenTab === 'matrix' ? this.matrixSearchQuery : this.allergenSearchQuery));
            }
        }

        // Cargar recetas en segundo plano si aún no se han cargado para alimentar comensal seguro y matriz
        if (!this.currentRecipes || this.currentRecipes.length === 0) {
            window.db.getMyRecipes({ orderBy: 'name_es', ascending: true }).then(res => {
                if (res.success && res.recipes) {
                    this.currentRecipes = res.recipes;
                    if (this.currentAllergenTab && this.currentAllergenTab !== 'guide') {
                        this.renderAllergensView();
                    }
                }
            }).catch(e => console.warn('No se pudieron precargar recetas para vista de alergias:', e));
        }
    }

    setAllergenTab(tabName) {
        this.currentAllergenTab = tabName;
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        if (searchInput) {
            if (tabName === 'matrix') {
                searchInput.placeholder = isEn 
                    ? 'Search dish in allergen matrix (e.g. Chicken, Chips, Pizza...)' 
                    : 'Buscar plato en la matriz (ej: Chicken, Chips, Pizza...)';
                searchInput.value = this.matrixSearchQuery || '';
            } else if (tabName === 'safe') {
                searchInput.placeholder = isEn 
                    ? 'Search allergen or dish...' 
                    : 'Buscar alérgeno o plato...';
                searchInput.value = '';
            } else {
                searchInput.placeholder = isEn 
                    ? 'Search allergen, hidden ingredient, or sauce...' 
                    : 'Buscar alérgeno, salsa o ingrediente oculto...';
                searchInput.value = this.allergenSearchQuery || '';
            }
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !searchInput.value);
            }
        }
        this.renderAllergensView();
    }

    renderAllergensView() {
        const container = document.getElementById('allergensView');
        if (!container) return;

        if (!this.currentAllergenTab) this.currentAllergenTab = 'safe';
        if (!this.selectedSafeExclusions) this.selectedSafeExclusions = new Set();
        if (this.allergenSearchQuery === undefined) this.allergenSearchQuery = '';

        const allergens = window.restaurantMenu ? window.restaurantMenu.getAllergens() : [];
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const t = (key, fallback) => (window.i18n && window.i18n.t ? window.i18n.t(key) : fallback) || fallback;

        container.innerHTML = `
            <div class="allergens-module">
                <!-- Hero Header Material 3 Expressive (Visible en PC siempre, y en Móvil solo si no es safe) -->
                <div class="allergens-hero-m3 ${this.currentAllergenTab === 'safe' ? 'desktop-only' : ''}">
                    <span class="m3-uk-fsa-badge hero-corner-badge">
                        <span class="material-symbols-outlined" style="font-size: 15px;">verified_user</span>
                        <span>${isEn ? 'Food Safety' : 'Seguridad Alimentaria'}</span>
                    </span>
                    <div class="allergens-hero-top-row">
                        <div class="allergens-hero-icon">
                            <span class="material-symbols-outlined">health_and_safety</span>
                        </div>
                        <div class="allergens-hero-heading-block">
                            <h2>${isEn ? 'Food Allergens & Cross-Contamination' : 'Alergias y Contaminación Cruzada'}</h2>
                            <p class="allergens-hero-desc">
                                ${isEn 
                                    ? 'Official allergen registry, hidden ingredients, and cross-contamination prevention adapted to your kitchen and country regulations.' 
                                    : 'Registro de alérgenos, ingredientes de riesgo y prevención de contaminación cruzada adaptado a tu cocina y normativa local.'}
                            </p>
                        </div>
                    </div>
                    <div class="allergens-hero-bottom-row">
                        <div class="allergens-meta-chips allergens-hero-badges">
                            <span class="m3-badge-pill">
                                <span class="material-symbols-outlined" style="font-size: 14px;">check_circle</span>
                                ${allergens.length} ${isEn ? 'Registered Allergens' : 'Alérgenos Registrados'}
                            </span>
                            <span class="m3-badge-pill">
                                <span class="material-symbols-outlined" style="font-size: 14px;">kitchen</span>
                                ${isEn ? 'Hidden Ingredients' : 'Ingredientes Ocultos'}
                            </span>
                            <span class="m3-badge-pill">
                                <span class="material-symbols-outlined" style="font-size: 14px;">warning</span>
                                ${isEn ? 'Cross-Contact Risks' : 'Protocolos Contaminación'}
                            </span>
                            ${(window.restaurantMenu && window.restaurantMenu.hasMenu) ? `
                                <span class="m3-badge-pill" style="background: #ECFDF5; color: #065F46; font-weight: 700;">
                                    <span class="material-symbols-outlined" style="font-size: 14px; color: #059669;">storefront</span>
                                    ${window.restaurantMenu.restaurantName || "Mi Restaurante"}
                                </span>
                                ${window.restaurantMenu.isShared ? `
                                    <button type="button" class="m3-badge-pill" onclick="window.restaurantMenu.leaveSharedMenu()" style="cursor: pointer; background: #FFF1F2; color: #E11D48; font-weight: 700; border: 1px solid #FECDD3; display: inline-flex; align-items: center; gap: 4px;" title="${isEn ? 'Leave shared restaurant' : 'Dejar de seguir este restaurante'}">
                                        <span class="material-symbols-outlined" style="font-size: 14px; color: #E11D48;">logout</span>
                                        ${isEn ? 'Leave' : 'Dejar de seguir'}
                                    </button>
                                ` : ''}
                            ` : ''}
                        </div>
                    </div>
                </div>

                <!-- Material 3 Segmented Navigation Tabs -->
                <div class="allergens-tabs-m3">
                    <button class="m3-nav-tab ${this.currentAllergenTab === 'safe' ? 'active' : ''}" onclick="window.dashboard.setAllergenTab('safe')">
                        <span class="material-symbols-outlined">shield</span>
                        <span class="tab-label-text">
                            <span>${isEn ? 'Safe Diner' : 'Comensal Seguro'}</span>
                        </span>
                        ${this.selectedSafeExclusions && this.selectedSafeExclusions.size > 0 ? `<span class="tab-counter-badge">${this.selectedSafeExclusions.size}</span>` : ''}
                    </button>
                    <button class="m3-nav-tab ${this.currentAllergenTab === 'guide' ? 'active' : ''}" onclick="window.dashboard.setAllergenTab('guide')">
                        <span class="material-symbols-outlined">menu_book</span>
                        <span class="tab-label-text">
                            <span>${isEn ? 'Allergens Guide' : 'Guía de Alérgenos'}</span>
                        </span>
                    </button>
                    <button class="m3-nav-tab ${this.currentAllergenTab === 'matrix' ? 'active' : ''}" onclick="window.dashboard.setAllergenTab('matrix')">
                        <span class="material-symbols-outlined">table_chart</span>
                        <span class="tab-label-text">
                            <span>${isEn ? 'Allergen Matrix' : 'Matriz de Alérgenos'}</span>
                        </span>
                    </button>
                </div>

                <!-- Tab Mount Point -->
                <div id="allergenTabContent"></div>
            </div>
        `;

        if (this.currentAllergenTab === 'guide') {
            this.renderAllergenGuideTab(isEn, t);
        } else if (this.currentAllergenTab === 'safe') {
            this.renderAllergenSafeTab(isEn, t);
        } else if (this.currentAllergenTab === 'matrix') {
            this.renderAllergenMatrixTab(isEn, t);
        }
    }

    renderAllergenGuideTab(isEn, t) {
        const tabMount = document.getElementById('allergenTabContent');
        if (!tabMount) return;

        const allergens = window.restaurantMenu ? window.restaurantMenu.getAllergens() : [];
        const hasMenu = window.restaurantMenu && window.restaurantMenu.hasMenu;
        const isOwner = window.restaurantMenu && window.restaurantMenu.isOwner;

        if (allergens.length === 0) {
            tabMount.innerHTML = `
                <div class="allergens-empty-state" style="padding: 56px 20px; text-align: center; background: #FFFFFF; border-radius: 24px; border: 1.5px solid #E2E8F0; margin-top: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.03);">
                    <div style="width: 76px; height: 76px; margin: 0 auto 18px auto; border-radius: 50%; background: #ECFDF5; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(16,185,129,0.15);">
                        <span class="material-symbols-outlined" style="font-size: 40px; color: #059669;">health_and_safety</span>
                    </div>
                    <h3 style="font-size: 20px; font-weight: 800; color: #0F172A; margin: 0 0 8px 0;">
                        ${isEn ? 'No Allergens Configured' : 'No hay alérgenos registrados'}
                    </h3>
                    <p style="color: #64748B; max-width: 520px; margin: 0 auto 24px auto; font-size: 14.5px; line-height: 1.6;">
                        ${isEn 
                            ? 'Allergen regulations and lists vary depending on the country or culinary style. Register your kitchen allergens from scratch with their hidden risks and cross-contamination protocols.' 
                            : 'Las normativas de alérgenos varían según el país o tipo de cocina. Registra desde cero los alérgenos aplicables a tu restaurante, sus ingredientes ocultos y protocolos de contaminación cruzada.'}
                    </p>
                    ${hasMenu ? `
                        <button type="button" class="btn-primary" onclick="window.restaurantMenu.openAllergenModal()" style="border-radius: 999px; padding: 0 26px; height: 46px; font-weight: 700; font-size: 14px; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);">
                            <span class="material-symbols-outlined" style="font-size: 20px;">add_circle</span>
                            <span>${isEn ? 'Add Kitchen Allergen' : 'Registrar Nuevo Alérgeno'}</span>
                        </button>
                    ` : `
                        <button type="button" class="btn-primary" onclick="window.restaurantMenu.openCreateMenuModal()" style="border-radius: 999px; padding: 0 26px; height: 46px; font-weight: 700; font-size: 14px; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);">
                            <span class="material-symbols-outlined" style="font-size: 20px;">storefront</span>
                            <span>${isEn ? 'Create Restaurant Menu First' : 'Crear Carta de Restaurante Primero'}</span>
                        </button>
                    `}
                </div>
            `;
            return;
        }

        const q = (this.allergenSearchQuery || '').toLowerCase().trim();

        const getStr = (val) => {
            if (!val) return '';
            if (Array.isArray(val)) return val.join(' ').toLowerCase();
            return String(val).toLowerCase();
        };

        const toItems = (val) => {
            if (!val) return [];
            if (Array.isArray(val)) return val;
            return String(val).split(',').map(s => s.trim()).filter(Boolean);
        };

        const filtered = allergens.filter(a => {
            if (!q) return true;
            const nameEs = (a.name_es || a.name || '').toLowerCase();
            const nameEn = (a.name_en || '').toLowerCase();
            const desc = isEn ? (a.desc_en || '').toLowerCase() : (a.desc_es || '').toLowerCase();
            const hides = getStr(isEn ? a.whereItHides_en : (a.whereItHides_es || a.whereItHides));
            const risks = getStr(isEn ? a.contaminationRisks_en : (a.contaminationRisks_es || a.contaminationRisks));
            const kws = (a.keywords || []).join(' ').toLowerCase();
            return nameEs.includes(q) || nameEn.includes(q) || desc.includes(q) || hides.includes(q) || risks.includes(q) || kws.includes(q);
        });

        tabMount.innerHTML = `
            <div class="guide-toolbar-m3" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; gap: 12px; flex-wrap: wrap;">
                <div class="guide-stats-chip">
                    <span>${filtered.length} / ${allergens.length} ${isEn ? 'matching allergens' : 'alérgenos en tu cocina'}</span>
                </div>
                ${hasMenu ? `
                    <button type="button" class="btn-primary" onclick="window.restaurantMenu.openAllergenModal()" style="border-radius: 999px; height: 40px; padding: 0 20px; font-size: 13.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);">
                        <span class="material-symbols-outlined" style="font-size: 18px;">add</span>
                        <span>${isEn ? 'Add Allergen' : 'Añadir Alérgeno'}</span>
                    </button>
                ` : ''}
            </div>

            <div class="allergens-cards-grid">
                ${filtered.length === 0 ? `
                    <div class="allergens-empty-state">
                        <span class="material-symbols-outlined" style="font-size: 48px; color: var(--md-sys-color-outline);">search_off</span>
                        <p>${isEn ? 'No allergens or ingredients matched your search.' : 'No se encontraron alérgenos o ingredientes para esa búsqueda.'}</p>
                        <button class="btn-m3-tonal" onclick="window.dashboard.handleAllergenSearch('')">${isEn ? 'Clear search' : 'Limpiar búsqueda'}</button>
                    </div>
                ` : filtered.map(item => `
                    <div class="allergen-card-expressive" style="--allergen-accent: ${item.color || '#10B981'};">
                        <div class="allergen-card-header">
                            <div class="allergen-avatar" style="background: ${item.color || '#10B981'}18; color: ${item.color || '#10B981'};">
                                <span class="material-symbols-outlined">${item.icon || 'shield'}</span>
                            </div>
                            <div class="allergen-title-block" style="flex: 1;">
                                <h3>${item.name_es || item.name_en || item.name}</h3>
                                ${item.name_en && item.name_en !== (item.name_es || item.name) ? `
                                    <div class="allergen-official-name">
                                        <span>${item.name_en}</span>
                                    </div>
                                ` : ''}
                            </div>
                            ${isOwner ? `
                                <div style="display: flex; align-items: center; gap: 4px;">
                                    <button type="button" onclick="window.restaurantMenu.openAllergenModal('${item.id}')" title="Editar" style="background: none; border: none; cursor: pointer; color: #64748B; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center; transition: background 0.15s;" onmouseover="this.style.background='#F1F5F9'" onmouseout="this.style.background='none'">
                                        <span class="material-symbols-outlined" style="font-size: 18px;">edit</span>
                                    </button>
                                    <button type="button" onclick="window.restaurantMenu.confirmDeleteAllergen('${item.id}')" title="Eliminar" style="background: none; border: none; cursor: pointer; color: #EF4444; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center; transition: background 0.15s;" onmouseover="this.style.background='#FEE2E2'" onmouseout="this.style.background='none'">
                                        <span class="material-symbols-outlined" style="font-size: 18px;">delete</span>
                                    </button>
                                </div>
                            ` : ''}
                        </div>

                        ${(item.desc_es || item.desc_en) ? `<p class="allergen-description">${isEn ? (item.desc_en || item.desc_es) : (item.desc_es || item.desc_en)}</p>` : ''}

                        <!-- Caja 1: Dónde se esconde (Ejemplos Reales) -->
                        <div class="allergen-hides-box">
                            <div class="box-title">
                                <span class="material-symbols-outlined">kitchen</span>
                                <span>${isEn ? 'Where it hides in daily cooking:' : '¿Dónde se esconde en la cocina diaria?'}</span>
                            </div>
                            <ul class="box-list">
                                ${toItems(isEn ? item.whereItHides_en : (item.whereItHides_es || item.whereItHides)).map(ex => `
                                    <li>${ex}</li>
                                `).join('')}
                            </ul>
                        </div>

                        <!-- Caja 2: Riesgos de Contaminación Cruzada -->
                        <div class="allergen-risk-box">
                            <div class="box-title">
                                <span class="material-symbols-outlined">warning</span>
                                <span>${isEn ? 'Cross-contamination critical points:' : 'Puntos críticos de contaminación cruzada:'}</span>
                            </div>
                            <ul class="box-list">
                                ${toItems(isEn ? item.contaminationRisks_en : (item.contaminationRisks_es || item.contaminationRisks)).map(rk => `
                                    <li>${rk}</li>
                                `).join('')}
                            </ul>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    handleAllergenSearch(val) {
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput && searchInput.value !== val) {
            searchInput.value = val;
        }
        if (clearBtn) {
            clearBtn.classList.toggle('hidden', !val);
        }

        if (this.currentAllergenTab === 'matrix') {
            this.filterMatrixBySearch(val);
            return;
        }

        this.allergenSearchQuery = val;
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const t = (key, fallback) => (window.i18n && window.i18n.t ? window.i18n.t(key) : fallback) || fallback;
        this.renderAllergenGuideTab(isEn, t);
    }

    filterRecipesByAllergen(allergenId) {
        const allergen = (window.UK_ALLERGENS || []).find(a => a.id === allergenId);
        const name = allergen ? allergen.name_es : allergenId;
        const recipesNavItem = document.querySelector('.nav-item[data-view="recipes"]');
        this.switchView('recipes', recipesNavItem);
        this.loadRecipes({ search: name });
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.value = name;
            const clearBtn = document.getElementById('clearSearch');
            if (clearBtn) clearBtn.classList.remove('hidden');
        }
    }

    setMatrixSource(source) {
        this.matrixSource = source;
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const t = (key, fallback) => (window.i18n && window.i18n.t ? window.i18n.t(key) : fallback) || fallback;
        this.renderAllergenMatrixTab(isEn, t);
    }

    setMatrixSection(section) {
        this.matrixSelectedSection = section;
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const t = (key, fallback) => (window.i18n && window.i18n.t ? window.i18n.t(key) : fallback) || fallback;
        this.renderAllergenMatrixTab(isEn, t);
    }

    scrollMatrixChips(distance) {
        const container = document.getElementById('matrixCategoryChips');
        if (container) {
            container.scrollBy({ left: distance, behavior: 'smooth' });
        }
    }

    handleMatrixChipsWheel(e) {
        const container = document.getElementById('matrixCategoryChips');
        if (container && (e.deltaY !== 0 || e.deltaX !== 0)) {
            e.preventDefault();
            container.scrollLeft += (e.deltaY || e.deltaX);
        }
    }

    setupMatrixWhiteTooltips() {
        let tooltip = document.getElementById('m3WhiteMatrixTooltip');
        if (!tooltip) {
            tooltip = document.createElement('div');
            tooltip.id = 'm3WhiteMatrixTooltip';
            tooltip.className = 'm3-white-matrix-tooltip hidden';
            document.body.appendChild(tooltip);
        }

        window._m3TooltipState = window._m3TooltipState || { currentTarget: null, lastTouchTime: 0 };

        const showTooltip = (el) => {
            const title = el.getAttribute('data-m3-tooltip-title') || '';
            const desc = el.getAttribute('data-m3-tooltip-desc') || '';
            const tag = el.getAttribute('data-m3-tooltip-tag') || '';
            const icon = el.getAttribute('data-m3-tooltip-icon') || '';
            const iconColor = el.getAttribute('data-m3-tooltip-color') || '#0F172A';

            if (!title && !desc) return;

            tooltip.innerHTML = `
                <div class="m3-wt-container">
                    <div class="m3-wt-top-row">
                        ${icon ? `<span class="material-symbols-outlined m3-wt-icon" style="color: ${iconColor};">${icon}</span>` : ''}
                        ${tag ? `<span class="m3-wt-tag" style="background: ${iconColor}16; color: ${iconColor}; border: 1px solid ${iconColor}33;">${tag}</span>` : ''}
                    </div>
                    <div class="m3-wt-title">${title}</div>
                    ${desc ? `<div class="m3-wt-desc">${desc}</div>` : ''}
                </div>
            `;

            tooltip.classList.remove('hidden');
            tooltip.classList.remove('arrow-top', 'arrow-bottom');

            const rect = el.getBoundingClientRect();
            const ttRect = tooltip.getBoundingClientRect();

            let left = rect.left + (rect.width / 2) - (ttRect.width / 2);
            left = Math.max(12, Math.min(window.innerWidth - ttRect.width - 12, left));

            let top = rect.top - ttRect.height - 9;
            let arrowClass = 'arrow-bottom';
            if (top < 10) {
                top = rect.bottom + 9;
                arrowClass = 'arrow-top';
            }

            const arrowLeft = Math.max(16, Math.min(ttRect.width - 16, (rect.left + rect.width / 2) - left));
            tooltip.style.setProperty('--arrow-left', `${arrowLeft}px`);
            tooltip.classList.add(arrowClass);
            tooltip.style.top = `${top}px`;
            tooltip.style.left = `${left}px`;
            window._m3TooltipState.currentTarget = el;
        };

        const hideTooltip = () => {
            if (tooltip) {
                tooltip.classList.add('hidden');
            }
            window._m3TooltipState.currentTarget = null;
        };

        if (document.body.dataset.m3TooltipBound !== 'true') {
            document.body.dataset.m3TooltipBound = 'true';

            // Track touch timestamps on mobile/touch screens
            document.addEventListener('touchstart', () => {
                window._m3TooltipState.lastTouchTime = Date.now();
            }, { passive: true });

            // Desktop hover
            document.addEventListener('mouseover', (e) => {
                // Disregard simulated mouseover right after a touch
                if (Date.now() - (window._m3TooltipState.lastTouchTime || 0) < 800) return;

                const target = e.target.closest('[data-m3-tooltip-title]');
                if (target) {
                    showTooltip(target);
                }
            });

            document.addEventListener('mouseout', (e) => {
                if (Date.now() - (window._m3TooltipState.lastTouchTime || 0) < 800) return;

                const target = e.target.closest('[data-m3-tooltip-title]');
                if (target) {
                    if (e.relatedTarget && target.contains(e.relatedTarget)) return;
                    hideTooltip();
                }
            });

            // Mobile & Click Toggle: Tap once to show, tap again to close, tap outside to close
            document.addEventListener('click', (e) => {
                const target = e.target.closest('[data-m3-tooltip-title]') || 
                              (e.target.classList && e.target.classList.contains('col-allergen-cell') ? e.target.querySelector('[data-m3-tooltip-title]') : null);

                if (target) {
                    const isVisible = tooltip && !tooltip.classList.contains('hidden');
                    if (isVisible && window._m3TooltipState.currentTarget === target) {
                        // Tapped the same element again -> close it
                        hideTooltip();
                    } else {
                        // Tapped on an element for the first time or switched element -> show it
                        showTooltip(target);
                    }
                } else {
                    // Tapped outside any tooltip item -> close if currently visible
                    if (tooltip && !tooltip.classList.contains('hidden')) {
                        hideTooltip();
                    }
                }
            });

            window.addEventListener('scroll', hideTooltip, { passive: true, capture: true });
        }
    }



    filterMatrixBySearch(query) {
        this.matrixSearchQuery = (query || '').trim().toLowerCase();
        const rows = document.querySelectorAll('.matrix-dish-row');
        const sectionHeaders = document.querySelectorAll('.matrix-section-row');
        
        if (!this.matrixSearchQuery) {
            rows.forEach(r => r.style.display = '');
            sectionHeaders.forEach(s => s.style.display = '');
            return;
        }

        const visibleSections = new Set();
        rows.forEach(r => {
            const name = (r.getAttribute('data-name') || '').toLowerCase();
            const raw = (r.getAttribute('data-raw') || '').toLowerCase();
            const sec = r.getAttribute('data-section') || '';
            if (name.includes(this.matrixSearchQuery) || raw.includes(this.matrixSearchQuery)) {
                r.style.display = '';
                visibleSections.add(sec);
            } else {
                r.style.display = 'none';
            }
        });

        sectionHeaders.forEach(s => {
            const sec = s.getAttribute('data-section') || '';
            if (visibleSections.has(sec)) {
                s.style.display = '';
            } else {
                s.style.display = 'none';
            }
        });
    }

    renderAllergenMatrixTab(isEn, t) {
        const tabMount = document.getElementById('allergenTabContent');
        if (!tabMount) return;

        if (!window.restaurantMenu || !window.restaurantMenu.hasMenu) {
            tabMount.innerHTML = `
                <div class="allergens-empty-state" style="padding: 56px 20px; text-align: center; background: #FFFFFF; border-radius: 20px; border: 1.5px solid #E2E8F0; margin-top: 16px;">
                    <div style="width: 72px; height: 72px; margin: 0 auto 16px auto; border-radius: 50%; background: #EFF6FF; display: flex; align-items: center; justify-content: center;">
                        <span class="material-symbols-outlined" style="font-size: 38px; color: #2563EB;">table_chart</span>
                    </div>
                    <h3 style="font-size: 19px; font-weight: 800; color: #0F172A; margin: 0 0 8px 0;">
                        ${isEn ? 'No Active Restaurant Menu' : 'No tienes una carta de restaurante activa'}
                    </h3>
                    <p style="color: #64748B; max-width: 480px; margin: 0 auto 20px auto; font-size: 14px; line-height: 1.5;">
                        ${isEn 
                            ? 'To view the allergen matrix and cross-contact risks, you must have a restaurant menu active or shared with you.' 
                            : 'Para consultar la matriz de alérgenos y riesgos de contaminación cruzada necesitas tener una carta creada o compartida por tu equipo.'}
                    </p>
                    <button class="btn-primary" onclick="window.dashboard.switchView('menu')" style="border-radius: 999px; padding: 0 24px; height: 42px; font-weight: 700;">
                        ${isEn ? 'Go to Menu Management' : 'Ir a Gestión de Menú'}
                    </button>
                </div>
            `;
            return;
        }

        const allergens = window.restaurantMenu ? window.restaurantMenu.getAllergens() : [];
        if (allergens.length === 0) {
            tabMount.innerHTML = `
                <div class="allergens-empty-state" style="padding: 56px 20px; text-align: center; background: #FFFFFF; border-radius: 20px; border: 1.5px solid #E2E8F0; margin-top: 16px;">
                    <div style="width: 72px; height: 72px; margin: 0 auto 16px auto; border-radius: 50%; background: #ECFDF5; display: flex; align-items: center; justify-content: center;">
                        <span class="material-symbols-outlined" style="font-size: 38px; color: #059669;">table_chart</span>
                    </div>
                    <h3 style="font-size: 19px; font-weight: 800; color: #0F172A; margin: 0 0 8px 0;">
                        ${isEn ? 'No Allergens Configured' : 'Sin alérgenos configurados para la matriz'}
                    </h3>
                    <p style="color: #64748B; max-width: 480px; margin: 0 auto 20px auto; font-size: 14px; line-height: 1.5;">
                        ${isEn 
                            ? 'To view the cross-contamination and allergen matrix, first add the allergens for your kitchen in the "Allergens Guide" tab.' 
                            : 'Para consultar la matriz de platos y alérgenos de tu cocina, primero registra tus alérgenos en la pestaña "Guía de Alérgenos".'}
                    </p>
                    <button class="btn-primary" onclick="window.dashboard.setAllergenTab('guide')" style="border-radius: 999px; padding: 0 24px; height: 42px; font-weight: 700;">
                        ${isEn ? 'Go to Allergens Guide' : 'Ir a Guía de Alérgenos'}
                    </button>
                </div>
            `;
            return;
        }

        const dishes = window.restaurantMenu.getOfficialAllergens();

        if (!this.matrixSelectedSection) {
            this.matrixSelectedSection = 'ALL';
        }

        const sectionsList = [
            { id: 'ALL', name: isEn ? 'All Sections' : 'Todas las secciones', count: dishes.length },
            { id: 'FINGER FOOD', name: 'Finger Food', count: dishes.filter(d => d.section === 'FINGER FOOD').length },
            { id: 'MAINS', name: 'Mains & Steaks', count: dishes.filter(d => d.section === 'MAINS').length },
            { id: 'FLAT BREADS', name: 'Flat Breads', count: dishes.filter(d => d.section === 'FLAT BREADS').length },
            { id: 'SOS PIZZA', name: 'SOS Pizza & Dips', count: dishes.filter(d => d.section === 'SOS PIZZA').length },
            { id: 'SIDES', name: 'Sides & Salads', count: dishes.filter(d => d.section === 'SIDES').length },
            { id: 'KIDS MENU', name: 'Kids Menu', count: dishes.filter(d => d.section === 'KIDS MENU').length },
            { id: 'SUNDAY ROAST', name: 'Sunday Roast', count: dishes.filter(d => d.section === 'SUNDAY ROAST').length },
            { id: 'DESSERTS', name: 'Desserts & Gelato', count: dishes.filter(d => d.section === 'DESSERTS').length }
        ];

        // Filter by section if not ALL
        let filteredDishes = dishes;
        if (this.matrixSelectedSection !== 'ALL') {
            filteredDishes = dishes.filter(d => d.section === this.matrixSelectedSection);
        }

        tabMount.innerHTML = `
            <!-- Legend Banner -->
            <div class="matrix-legend-banner">
                <div class="matrix-legend-items">
                    <div class="matrix-legend-item"
                        data-m3-tooltip-title="${isEn ? 'Direct Ingredient' : 'Ingrediente Directo'}"
                        data-m3-tooltip-icon="close"
                        data-m3-tooltip-color="#EF4444"
                        data-m3-tooltip-tag="X"
                        data-m3-tooltip-desc="${isEn ? 'The allergen is an intentional recipe ingredient.' : 'El alérgeno está presente directamente en los ingredientes de la receta.'}">
                        <span class="matrix-badge-x">X</span>
                        <span>${isEn ? 'Contains allergen (Direct ingredient)' : 'Contiene el alérgeno (Ingrediente directo)'}</span>
                    </div>
                    <div class="matrix-legend-item"
                        data-m3-tooltip-title="${isEn ? 'Cross-Contamination Risk' : 'Riesgo de Contaminación Cruzada'}"
                        data-m3-tooltip-icon="warning"
                        data-m3-tooltip-color="#D97706"
                        data-m3-tooltip-tag="O"
                        data-m3-tooltip-desc="${isEn ? 'Risk of traces due to shared fryers, grills or prep utensils.' : 'Riesgo de trazas por freidoras compartidas, plancha o utensilios de cocina.'}">
                        <span class="matrix-badge-o">O</span>
                        <span>${isEn ? 'Cross-contamination risk (Shared fryers/equipment)' : 'Riesgo de contaminación cruzada (Freidoras/utensilios compartidos)'}</span>
                    </div>
                    <div class="matrix-legend-item"
                        data-m3-tooltip-title="${isEn ? 'Free from Allergen' : 'Libre del Alérgeno'}"
                        data-m3-tooltip-icon="check_circle"
                        data-m3-tooltip-color="#10B981"
                        data-m3-tooltip-tag="-"
                        data-m3-tooltip-desc="${isEn ? 'Safe recipe with no declared presence or cross-contact.' : 'Receta segura sin presencia directa ni riesgos reportados.'}">
                        <span class="matrix-badge-dash" style="font-size: 20px; line-height: 1;">-</span>
                        <span>${isEn ? 'Safe / Free from allergen' : 'Libre del alérgeno'}</span>
                    </div>
                </div>
            </div>

            <!-- Horizontal Scrollable Section Chips Carousel -->
            <div class="menu-category-carousel-wrapper" style="margin-bottom: 16px;">
                <button type="button" class="menu-carousel-arrow left" onclick="window.dashboard.scrollMatrixChips(-260)" title="${isEn ? 'Previous sections' : 'Secciones anteriores'}">
                    <span class="material-symbols-outlined">chevron_left</span>
                </button>
                <div class="menu-category-chips" id="matrixCategoryChips" onwheel="window.dashboard.handleMatrixChipsWheel(event)">
                    ${sectionsList.map(s => `
                        <button 
                            class="menu-category-chip ${this.matrixSelectedSection === s.id ? 'active' : ''}"
                            onclick="window.dashboard.setMatrixSection('${s.id}')"
                            type="button"
                        >
                            <span>${s.name}</span>
                            <span class="chip-count">${s.count}</span>
                        </button>
                    `).join('')}
                </div>
                <button type="button" class="menu-carousel-arrow right" onclick="window.dashboard.scrollMatrixChips(260)" title="${isEn ? 'Next sections' : 'Siguientes secciones'}">
                    <span class="material-symbols-outlined">chevron_right</span>
                </button>
            </div>

            <!-- Table Card with Full Width on PC -->
            <div class="matrix-card-container">
                <div class="matrix-table-wrapper" id="officialMatrixTableWrapper">
                    <table class="fsa-matrix-table" id="officialFsaMatrixTable">
                        <thead>
                            <tr class="matrix-header-allergens-row">
                                <th class="col-recipe-name">${isEn ? 'Dish / Kitchen Preparation' : 'Plato / Preparación de Cocina'}</th>
                                ${allergens.map(a => `
                                    <th class="col-allergen"
                                        data-m3-tooltip-title="${a.name_es || a.name_en || a.name}"
                                        data-m3-tooltip-icon="${a.icon || 'shield'}"
                                        data-m3-tooltip-color="${a.color || '#10B981'}"
                                        data-m3-tooltip-tag="${isEn ? 'Allergen' : 'Alérgeno'}"
                                        data-m3-tooltip-desc="${isEn ? 'Registered kitchen allergen.' : 'Alérgeno registrado de tu cocina.'}">
                                        <div class="th-allergen-inner" style="color: ${a.color || '#10B981'};">
                                            <span class="material-symbols-outlined" style="font-size: 18px;">${a.icon || 'shield'}</span>
                                            <span class="th-name">${a.name_es || a.name_en || a.name}</span>
                                        </div>
                                    </th>
                                `).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredDishes.length === 0 ? `
                                <tr>
                                    <td colspan="${allergens.length + 1}" style="text-align:center; padding: 36px; color: #64748B;">
                                        <span class="material-symbols-outlined" style="font-size: 36px; color: #94A3B8; display: block; margin-bottom: 8px;">search_off</span>
                                        ${isEn ? 'No dishes found matching this criteria.' : 'No se encontraron platos con los filtros seleccionados.'}
                                    </td>
                                </tr>
                            ` : this.renderMatrixTableRows(filteredDishes, allergens, isEn)}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        this.setupMatrixWhiteTooltips();
    }

    renderMatrixTableRows(dishes, allergens, isEn) {
        let currentSection = null;
        const rowsHtml = [];

        dishes.forEach(item => {
            // Render section header if in ALL mode
            if (this.matrixSelectedSection === 'ALL' && item.section && item.section !== currentSection) {
                currentSection = item.section;
                const count = dishes.filter(d => d.section === currentSection).length;
                rowsHtml.push(`
                    <tr class="matrix-section-row" data-section="${currentSection}">
                        <td colspan="${allergens.length + 1}">
                            <div class="matrix-section-title-sticky">
                                <span>${currentSection}</span>
                                <span class="matrix-section-pill-tag">${count} ${isEn ? 'dishes' : 'platos'}</span>
                            </div>
                        </td>
                    </tr>
                `);
            }

            const directAllergens = item.allergens || (window.detectRecipeAllergens ? window.detectRecipeAllergens(item) : []);
            const directSet = new Set(directAllergens.map(d => (typeof d === 'object' ? d.id : d)));
            const crossAllergens = item.crossContamination || (window.detectRecipeCrossContamination ? window.detectRecipeCrossContamination(item) : []);
            const crossSet = new Set(crossAllergens.map(c => (typeof c === 'object' ? c.id : c)));

            // Primary dish name always in English as requested for official kitchen matrix
            const displayName = item.name_en || item.name || item.rawName || item.name_es;
            const subName = (item.name_es && item.name_es !== displayName) ? item.name_es : '';

            rowsHtml.push(`
                <tr class="matrix-dish-row" data-name="${(displayName + ' ' + (subName || '')).toLowerCase()}" data-raw="${(item.rawName || '').toLowerCase()}" data-section="${item.section || ''}">
                    <td class="col-recipe-name-cell" onclick="window.dashboard.openRecipeDetails('${item.id}')">
                        <div style="display:flex; flex-direction:column; gap:2px;">
                            <strong style="color: #0F172A; font-size: 13.5px;">${displayName}</strong>
                            ${subName ? `<span style="font-size: 11px; color: #64748B; font-weight: normal;">${subName}</span>` : ''}
                            ${item.rawName ? `<span style="font-size: 10px; color: #94A3B8; font-family: monospace;">[${item.rawName}]</span>` : ''}
                        </div>
                    </td>
                    ${allergens.map(a => {
                        const hasX = directSet.has(a.id);
                        const hasO = crossSet.has(a.id);

                        if (hasX) {
                            return `
                                <td class="col-allergen-cell has-x">
                                    <span class="matrix-badge-x"
                                        data-m3-tooltip-title="${isEn ? `${a.name_en} (${a.name_es})` : `${a.name_es} (${a.name_en})`}"
                                        data-m3-tooltip-icon="close"
                                        data-m3-tooltip-color="#EF4444"
                                        data-m3-tooltip-tag="${isEn ? 'Direct Ingredient' : 'Ingrediente Directo'}"
                                        data-m3-tooltip-desc="${isEn ? `Direct ingredient in recipe for ${displayName}.` : `Ingrediente directo en la preparación de ${displayName}.`}">X</span>
                                </td>
                            `;
                        } else if (hasO) {
                            return `
                                <td class="col-allergen-cell has-o">
                                    <span class="matrix-badge-o"
                                        data-m3-tooltip-title="${isEn ? `${a.name_en} (${a.name_es})` : `${a.name_es} (${a.name_en})`}"
                                        data-m3-tooltip-icon="warning"
                                        data-m3-tooltip-color="#D97706"
                                        data-m3-tooltip-tag="${isEn ? 'Cross-Contamination' : 'Contacto Cruzado'}"
                                        data-m3-tooltip-desc="${isEn ? `Risk of traces in ${displayName} from fryers or utensils.` : `Riesgo de trazas en ${displayName} por freidoras compartidas o utensilios.`}">O</span>
                                </td>
                            `;
                        } else {
                            return `
                                <td class="col-allergen-cell">
                                    <span class="matrix-badge-dash"
                                        data-m3-tooltip-title="${isEn ? `${a.name_en} (${a.name_es})` : `${a.name_es} (${a.name_en})`}"
                                        data-m3-tooltip-icon="check_circle"
                                        data-m3-tooltip-color="#10B981"
                                        data-m3-tooltip-tag="${isEn ? 'Allergen Free' : 'Sin Alérgeno'}"
                                        data-m3-tooltip-desc="${isEn ? `Safe: No ${a.name_en} declared in ${displayName}.` : `Seguro: Sin ${a.name_es} declarado en ${displayName}.`}">-</span>
                                </td>
                            `;
                        }
                    }).join('')}
                </tr>
            `);
        });

        return rowsHtml.join('');
    }

    openRecipeDetails(recipeId) {
        if (!recipeId) return;

        // Check Stanley's official dishes
        const officialDishes = window.STANLEYS_OFFICIAL_ALLERGENS || [];
        const officialDish = officialDishes.find(d => d.id === recipeId);
        if (officialDish) {
            this.showOfficialDishModal(officialDish);
            return;
        }

        // Demo recipes fallback
        if (typeof recipeId === 'string' && recipeId.startsWith('demo-')) {
            const demoList = window.DEMO_UK_RECIPES || [];
            const dish = demoList.find(d => d.id === recipeId);
            if (dish) {
                this.showOfficialDishModal(dish);
                return;
            }
        }

        if (this.handleRecipeClick) {
            this.handleRecipeClick(recipeId);
        }
    }

    showOfficialDishModal(dish) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const allergens = window.restaurantMenu ? window.restaurantMenu.getAllergens() : [];

        const directAllergens = dish.allergens || (window.detectRecipeAllergens ? window.detectRecipeAllergens(dish) : []);
        const directSet = new Set(directAllergens.map(d => (typeof d === 'object' ? d.id : d)));

        const crossAllergens = dish.crossContamination || (window.detectRecipeCrossContamination ? window.detectRecipeCrossContamination(dish) : []);
        const crossSet = new Set(crossAllergens.map(c => (typeof c === 'object' ? c.id : c)));

        const safeAllergens = allergens.filter(a => !directSet.has(a.id) && !crossSet.has(a.id));

        const existing = document.getElementById('demoRecipeModal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'demoRecipeModal';
        modal.className = 'demo-recipe-modal-backdrop';
        modal.innerHTML = `
            <div class="demo-recipe-modal-card" style="max-width: 680px;">
                <div class="demo-modal-header" style="border-bottom: 1.5px solid #E2E8F0;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="width: 44px; height: 44px; border-radius: 12px; background: #0F172A; color: #FFF; display: flex; align-items: center; justify-content: center;">
                            <span class="material-symbols-outlined" style="font-size: 24px;">restaurant</span>
                        </div>
                        <div>
                            <h3 style="margin: 0; font-size: 19px; font-weight: 800; color: #0F172A;">
                                ${dish.name_en || dish.name || dish.name_es}
                            </h3>
                            <div style="display:flex; align-items:center; gap:8px; margin-top:4px;">
                                ${dish.name_es ? `<span style="font-size: 13px; color: #64748B;">${dish.name_es}</span>` : ''}
                                ${dish.section ? `<span class="matrix-section-pill-tag" style="background:#0F172A; color:#FFF;">${dish.section}</span>` : ''}
                                ${dish.rawName ? `<span style="font-size:11px; color:#94A3B8; font-family:monospace;">[${dish.rawName}]</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <button class="btn-close-modal-m3" onclick="document.getElementById('demoRecipeModal').remove()">
                        <span class="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div class="demo-modal-body" style="padding: 20px; display:flex; flex-direction:column; gap:16px;">
                    <!-- Cross Contamination Warning if applicable -->
                    ${crossSet.size > 0 ? `
                        <div style="background: #FFFBEB; border: 1.5px solid #FDE68A; border-radius: 14px; padding: 12px 16px; display:flex; align-items:flex-start; gap:12px;">
                            <span class="material-symbols-outlined" style="color: #D97706; font-size: 22px; flex-shrink: 0; margin-top: 2px;">warning</span>
                            <div style="font-size: 13px; color: #92400E; line-height: 1.5;">
                                <strong>${isEn ? 'Kitchen Cross-Contamination Alert (O):' : 'Aviso de Contaminación Cruzada (O):'}</strong>
                                <div>${isEn 
                                    ? 'This dish is cooked or prepared using shared equipment (e.g. shared deep fat fryers, grill or preparation surfaces) with other allergen-containing items.'
                                    : 'Este plato se elabora o fríe en equipos compartidos (ej: freidoras compartidas, plancha o tablas de corte) donde se procesan otros alimentos con alérgenos.'}</div>
                            </div>
                        </div>
                    ` : ''}

                    <!-- 1. Direct Allergens (X) -->
                    <div>
                        <h4 style="font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #DC2626; margin: 0 0 8px 0; display:flex; align-items:center; gap:6px;">
                            <span class="matrix-badge-x" style="width:20px; height:20px; font-size:11px;">X</span>
                            <span>${isEn ? `Direct Allergens (${directSet.size})` : `Alérgenos Directos (${directSet.size})`}</span>
                        </h4>
                        <div style="display:flex; gap:8px; flex-wrap:wrap;">
                            ${directSet.size === 0 ? `
                                <span style="font-size:13px; color:#059669; font-weight:600;">${isEn ? 'None (No direct allergens in ingredients)' : 'Ninguno (Sin alérgenos directos en los ingredientes)'}</span>
                            ` : Array.from(directSet).map(id => {
                                const a = allergens.find(x => x.id === id);
                                if (!a) return `<span class="matrix-badge-x" style="padding:4px 8px; width:auto; height:auto;">${id}</span>`;
                                const displayName = a.name_es || a.name_en || a.name || id;
                                return `
                                    <div style="display:inline-flex; align-items:center; gap:6px; background:#FEE2E2; border:1px solid #FECACA; color:#B91C1C; padding:6px 12px; border-radius:999px; font-size:12.5px; font-weight:700;">
                                        <span class="material-symbols-outlined" style="font-size:16px;">${a.icon || 'shield'}</span>
                                        <span>${displayName}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- 2. Cross Contamination (O) -->
                    <div>
                        <h4 style="font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #D97706; margin: 0 0 8px 0; display:flex; align-items:center; gap:6px;">
                            <span class="matrix-badge-o" style="width:20px; height:20px; font-size:11px;">O</span>
                            <span>${isEn ? `Cross-Contamination Risks (${crossSet.size})` : `Riesgos de Contaminación Cruzada (${crossSet.size})`}</span>
                        </h4>
                        <div style="display:flex; gap:8px; flex-wrap:wrap;">
                            ${crossSet.size === 0 ? `
                                <span style="font-size:13px; color:#64748B;">${isEn ? 'None reported in kitchen protocol' : 'Sin riesgo reportado en protocolo de cocina'}</span>
                            ` : Array.from(crossSet).map(id => {
                                const a = allergens.find(x => x.id === id);
                                if (!a) return `<span class="matrix-badge-o" style="padding:4px 8px; width:auto; height:auto;">${id}</span>`;
                                const displayName = a.name_es || a.name_en || a.name || id;
                                return `
                                    <div style="display:inline-flex; align-items:center; gap:6px; background:#FEF3C7; border:1px solid #FDE68A; color:#B45309; padding:6px 12px; border-radius:999px; font-size:12.5px; font-weight:700;">
                                        <span class="material-symbols-outlined" style="font-size:16px;">${a.icon || 'shield'}</span>
                                        <span>${displayName}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- 3. Safe Allergens Checklist -->
                    <div>
                        <h4 style="font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #059669; margin: 0 0 8px 0; display:flex; align-items:center; gap:6px;">
                            <span class="material-symbols-outlined" style="font-size:18px;">verified</span>
                            <span>${isEn ? `Free From (${safeAllergens.length})` : `Libre de (${safeAllergens.length})`}</span>
                        </h4>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            ${safeAllergens.map(a => `
                                <span style="font-size:11.5px; color:#047857; background:#ECFDF5; border:1px solid #A7F3D0; padding:3px 8px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;">
                                    <span class="material-symbols-outlined" style="font-size:13px;">check</span>
                                    <span>${isEn ? a.name_en : a.name_es}</span>
                                </span>
                            `).join('')}
                        </div>
                    </div>
                </div>

                <div class="demo-modal-footer" style="border-top: 1.5px solid #E2E8F0; padding: 14px 20px;">
                    <button class="btn-m3-tonal" onclick="document.getElementById('demoRecipeModal').remove()">
                        ${isEn ? 'Close' : 'Cerrar'}
                    </button>
                    <button class="btn-m3-filled" onclick="window.print()">
                        <span class="material-symbols-outlined">print</span>
                        <span>${isEn ? 'Print Technical Sheet' : 'Imprimir Ficha'}</span>
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    toggleSafeAllergenExclusion(allergenId, event) {
        if (event) {
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            if (typeof event.preventDefault === 'function') event.preventDefault();
        }
        if (!this.selectedSafeExclusions) {
            this.selectedSafeExclusions = new Set();
        }
        if (this.selectedSafeExclusions.has(allergenId)) {
            this.selectedSafeExclusions.delete(allergenId);
        } else {
            this.selectedSafeExclusions.add(allergenId);
        }
        this.renderAllergensView();
    }

    clearSafeExclusions() {
        if (this.selectedSafeExclusions) {
            this.selectedSafeExclusions.clear();
        }
        this.renderAllergensView();
    }

    toggleSafeAllergenDropdown(event) {
        if (event) {
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            if (typeof event.preventDefault === 'function') event.preventDefault();
        }
        this.safeFilterDropdownOpen = !this.safeFilterDropdownOpen;
        const dropdown = document.getElementById('safeAllergenDropdown');
        const arrow = document.querySelector('.m3-split-btn-arrow .arrow-icon');
        if (dropdown) {
            dropdown.classList.toggle('hidden', !this.safeFilterDropdownOpen);
        }
        if (arrow) {
            arrow.classList.toggle('open', this.safeFilterDropdownOpen);
        }
    }

    toggleExcludedRecipesDropdown(event) {
        if (event) {
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            if (typeof event.preventDefault === 'function') event.preventDefault();
        }
        this.excludedRecipesDropdownOpen = !this.excludedRecipesDropdownOpen;
        const dropdown = document.getElementById('excludedRecipesDropdown');
        if (dropdown) {
            dropdown.classList.toggle('hidden', !this.excludedRecipesDropdownOpen);
        }
    }

    toggleShowAllSafeAllergens() {
        this.showAllSafeAllergens = !this.showAllSafeAllergens;
        this.renderAllergensView();
    }

    renderAllergenSafeTab(isEn, t) {
        const tabMount = document.getElementById('allergenTabContent');
        if (!tabMount) return;

        const allergens = window.restaurantMenu ? window.restaurantMenu.getAllergens() : [];
        if (!window.restaurantMenu || !window.restaurantMenu.hasMenu) {
            tabMount.innerHTML = `
                <div class="allergens-empty-state" style="padding: 56px 20px; text-align: center; background: #FFFFFF; border-radius: 20px; border: 1.5px solid #E2E8F0; margin-top: 16px;">
                    <div style="width: 72px; height: 72px; margin: 0 auto 16px auto; border-radius: 50%; background: #EFF6FF; display: flex; align-items: center; justify-content: center;">
                        <span class="material-symbols-outlined" style="font-size: 38px; color: #2563EB;">shield_with_heart</span>
                    </div>
                    <h3 style="font-size: 19px; font-weight: 800; color: #0F172A; margin: 0 0 8px 0;">
                        ${isEn ? 'No Allergens Configured' : 'Sin alérgenos para filtrar'}
                    </h3>
                    <p style="color: #64748B; max-width: 480px; margin: 0 auto 20px auto; font-size: 14px; line-height: 1.5;">
                        ${isEn 
                            ? 'Configure your kitchen allergens in the "Allergens Guide" tab to filter safe dishes for diners with intolerances.' 
                            : 'Configura los alérgenos de tu restaurante en la pestaña "Guía de Alérgenos" para filtrar platos seguros para tus comensales.'}
                    </p>
                    <button class="btn-primary" onclick="window.dashboard.setAllergenTab('guide')" style="border-radius: 999px; padding: 0 24px; height: 42px; font-weight: 700;">
                        ${isEn ? 'Go to Allergens Guide' : 'Ir a Guía de Alérgenos'}
                    </button>
                </div>
            `;
            return;
        }

        const allRecipes = (window.restaurantMenu && window.restaurantMenu.getOfficialAllergens)
            ? window.restaurantMenu.getOfficialAllergens()
            : (Array.isArray(this.currentRecipes) ? this.currentRecipes : []);

        let safeRecipes = [];
        let warningRecipes = [];
        let excludedRecipes = [];

        if (this.selectedSafeExclusions && this.selectedSafeExclusions.size > 0 && allRecipes.length > 0) {
            allRecipes.forEach(recipe => {
                const direct = recipe.allergens || (window.detectRecipeAllergens ? window.detectRecipeAllergens(recipe) : []);
                const directIds = direct.map(d => (typeof d === 'object' ? d.id : d));
                const cross = recipe.crossContamination || (window.detectRecipeCrossContamination ? window.detectRecipeCrossContamination(recipe) : []);
                const crossIds = cross.map(c => (typeof c === 'object' ? c.id : c));

                const offendingDirect = directIds.filter(id => this.selectedSafeExclusions.has(id));
                const offendingCross = crossIds.filter(id => this.selectedSafeExclusions.has(id));

                if (offendingDirect.length > 0) {
                    excludedRecipes.push({ recipe, directIds, crossIds, offendingDirect });
                } else if (offendingCross.length > 0) {
                    warningRecipes.push({ recipe, directIds, crossIds, offendingCross });
                } else {
                    safeRecipes.push({ recipe, directIds, crossIds });
                }
            });
        }

        const hasExclusions = this.selectedSafeExclusions && this.selectedSafeExclusions.size > 0;

        // --- 1. HTML PARA ESCRITORIO (PC) - 100% IDÉNTICO AL ORIGINAL ---
        const pcHtml = `
            <div class="safe-filter-panel">
                <div class="safe-filter-header">
                    <div class="safe-filter-title">
                        <div class="safe-title-icon">
                            <span class="material-symbols-outlined">shield_with_heart</span>
                        </div>
                        <div>
                            <h3>${isEn ? 'Filter Dishes by Diner Allergies (Multiple)' : 'Filtro por Alergias del Comensal (Alergias Múltiples)'}</h3>
                            <p>${isEn 
                                ? 'Select allergens to exclude. Dishes are segregated into 100% Safe, Cross-Contamination Warning, and Excluded.'
                                : 'Marca los alérgenos a excluir. Los platos se clasifican en 100% Seguros, Aviso de Contaminación Cruzada y Excluidos.'}</p>
                        </div>
                    </div>
                </div>

                <!-- Direct Allergen Pills Selector Grid (Desktop PC) -->
                <div class="safe-pc-pills-container">
                    <div class="safe-pc-pills-header">
                        <div class="safe-pc-pills-title">
                            <span class="material-symbols-outlined" style="color: #059669;">shield</span>
                            <span>${isEn ? 'Kitchen Allergens (Click to exclude)' : 'Alérgenos Registrados (Haz clic para excluir)'}</span>
                        </div>
                        ${hasExclusions ? `
                            <button class="filter-clear-link" onclick="window.dashboard.clearSafeExclusions()" type="button">
                                <span class="material-symbols-outlined">restart_alt</span>
                                <span>${isEn ? 'Clear filters' : 'Limpiar filtros'}</span>
                            </button>
                        ` : ''}
                    </div>
                    <div class="allergen-chips-selector">
                        ${allergens.map(a => {
                            const isSelected = this.selectedSafeExclusions && this.selectedSafeExclusions.has(a.id);
                            const displayName = a.name_es || a.name_en || a.name;
                            return `
                                <button 
                                    type="button"
                                    class="allergen-toggle-chip ${isSelected ? 'selected' : ''}" 
                                    onclick="window.dashboard.toggleSafeAllergenExclusion('${a.id}', event)"
                                    title="${isSelected ? (isEn ? `Remove exclusion for ${displayName}` : `Quitar exclusión de ${displayName}`) : (isEn ? `Exclude ${displayName}` : `Excluir ${displayName}`)}"
                                >
                                    <span class="material-symbols-outlined" style="color: ${isSelected ? '#DC2626' : (a.color || '#10B981')}; font-size: 20px;">
                                        ${isSelected ? 'check_circle' : (a.icon || 'shield')}
                                    </span>
                                    <span>${displayName}</span>
                                    ${isSelected ? `<span class="chip-action-cross"><span class="material-symbols-outlined" style="font-size: 16px;">close</span></span>` : ''}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Active Filter Pills Row -->
                ${hasExclusions ? `
                    <div class="active-exclusions-pills-row">
                        <div class="active-exclusions-left">
                            <span class="active-exclusions-label">
                                <span class="material-symbols-outlined">do_not_disturb_on</span>
                                <span>${isEn ? 'Excluding dishes with:' : 'Excluyendo platos con:'}</span>
                            </span>
                            <div class="active-exclusions-pills-list">
                                ${Array.from(this.selectedSafeExclusions).map(id => {
                                    const a = allergens.find(x => x.id === id);
                                    const name = a ? `${a.name_en || a.name_es} (${a.name_es || a.name_en})` : id;
                                    return `
                                        <button class="active-exclusion-pill" onclick="window.dashboard.toggleSafeAllergenExclusion('${id}', event)" type="button" title="${isEn ? 'Remove from filter' : 'Quitar del filtro'}">
                                            <span>${name}</span>
                                            <span class="material-symbols-outlined pill-remove-icon">close</span>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                        <button class="btn-clear-exclusions-m3" onclick="window.dashboard.clearSafeExclusions()" type="button">
                            <span class="material-symbols-outlined">restart_alt</span>
                            <span>${isEn ? `Clear (${this.selectedSafeExclusions.size})` : `Limpiar (${this.selectedSafeExclusions.size})`}</span>
                        </button>
                    </div>

                    <!-- 1. Recetas 100% Seguras -->
                    <div class="safe-recipes-section">
                        <div class="safe-section-header">
                            <div class="safe-header-left">
                                <span class="material-symbols-outlined" style="color: #059669; font-size: 22px;">verified</span>
                                <span class="safe-header-count">${isEn ? `${safeRecipes.length} Safe Dishes (100% Free)` : `${safeRecipes.length} Platos 100% Seguros`}</span>
                            </div>
                            <span class="safe-header-sub">${isEn ? 'No direct allergens and no cross-contamination risk' : 'Libres de ingredientes directos y sin riesgo de contaminación cruzada'}</span>
                        </div>

                        <div class="safe-recipes-list">
                            ${safeRecipes.length === 0 ? `
                                <div class="allergens-empty-state">
                                    <span class="material-symbols-outlined" style="font-size: 44px; color: #94A3B8;">no_meals</span>
                                    <p>${isEn ? 'No dishes match this safe criteria.' : 'No se encontraron platos completamente libres de estos alérgenos.'}</p>
                                </div>
                            ` : safeRecipes.map(({ recipe }) => {
                                const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                                const subName = isEn ? recipe.name_es : recipe.name_en;
                                return `
                                    <div class="safe-recipe-card" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                        <div class="safe-recipe-info">
                                            <div class="safe-recipe-header-row">
                                                <h4 class="safe-recipe-title">${displayName}</h4>
                                                <span class="safe-tag-badge">
                                                    <span class="material-symbols-outlined">verified</span>
                                                    <span>${isEn ? 'Safe' : 'Seguro'}</span>
                                                </span>
                                                ${recipe.section ? `<span class="matrix-section-pill-tag">${recipe.section}</span>` : ''}
                                            </div>
                                            ${subName ? `<p style="font-size:12px; color:#64748B; margin:2px 0 6px 0;">${subName}</p>` : ''}
                                            <div class="split-clean-tag">
                                                <span class="material-symbols-outlined" style="font-size: 13px;">eco</span>
                                                <span>${isEn ? 'Free from selected allergens' : 'Libre de los alérgenos excluidos'}</span>
                                            </div>
                                        </div>
                                        <div class="safe-recipe-action">
                                            <button class="btn-m3-tonal" type="button">
                                                <span class="material-symbols-outlined">arrow_forward</span>
                                            </button>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- 2. Platos con Riesgo de Contaminación Cruzada (O) -->
                    ${warningRecipes.length > 0 ? `
                        <div class="safe-recipes-section" style="margin-top: 24px;">
                            <div class="safe-section-header" style="border-bottom-color: #FDE68A;">
                                <div class="safe-header-left">
                                    <span class="material-symbols-outlined" style="color: #D97706; font-size: 22px;">warning</span>
                                    <span class="safe-header-count" style="color: #B45309;">${isEn ? `${warningRecipes.length} Dishes with Cross-Contamination Risk (O)` : `${warningRecipes.length} Platos con Riesgo de Contaminación Cruzada (O)`}</span>
                                </div>
                                <span class="safe-header-sub" style="color: #92400E;">${isEn ? 'Ingredients are free, but prepared in shared fryers/surfaces' : 'No contienen el ingrediente, pero se elaboran en freidoras o zonas compartidas'}</span>
                            </div>

                            <div class="safe-recipes-list">
                                ${warningRecipes.map(({ recipe, offendingCross }) => {
                                    const offendingNames = offendingCross.map(id => {
                                        const found = allergens.find(a => a.id === id);
                                        return found ? (isEn ? found.name_en : found.name_es) : id;
                                    });
                                    const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                                    return `
                                        <div class="safe-recipe-card" style="border-color: #FDE68A; background: #FFFDF5;" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                            <div class="safe-recipe-info">
                                                <div class="safe-recipe-header-row">
                                                    <h4 class="safe-recipe-title">${displayName}</h4>
                                                    <span class="split-danger-badge" style="background:#FEF3C7; color:#B45309; border:1px solid #FDE68A;">
                                                        <span class="material-symbols-outlined" style="font-size:14px;">warning</span>
                                                        <span>${isEn ? 'Cross-Risk (O)' : 'Riesgo Cruzado (O)'}</span>
                                                    </span>
                                                    ${recipe.section ? `<span class="matrix-section-pill-tag">${recipe.section}</span>` : ''}
                                                </div>
                                                <div style="font-size: 12px; color: #92400E; margin-top: 4px;">
                                                    <strong>${isEn ? 'Shared equipment with:' : 'Equipo compartido con:'}</strong> ${offendingNames.join(', ')}
                                                </div>
                                            </div>
                                            <div class="safe-recipe-action">
                                                <button class="btn-m3-tonal" type="button" style="color: #B45309;">
                                                    <span class="material-symbols-outlined">arrow_forward</span>
                                                </button>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <!-- 3. Platos Excluidos (PC) -->
                    ${excludedRecipes.length > 0 ? `
                        <div class="safe-recipes-section" style="margin-top: 24px;">
                            <div class="safe-section-header" style="border-bottom-color: #FECACA;">
                                <div class="safe-header-left">
                                    <span class="material-symbols-outlined" style="color: #DC2626; font-size: 22px;">block</span>
                                    <span class="safe-header-count" style="color: #991B1B;">${isEn ? `${excludedRecipes.length} Excluded Dishes (Direct Allergen)` : `${excludedRecipes.length} Platos Excluidos (Alérgeno Directo)`}</span>
                                </div>
                                <span class="safe-header-sub" style="color: #7F1D1D;">${isEn ? 'Dishes containing one or more of your excluded allergens' : 'Platos que contienen uno o más de los alérgenos seleccionados'}</span>
                            </div>

                            <div class="safe-recipes-list">
                                ${excludedRecipes.map(({ recipe, offendingDirect }) => {
                                    const offendingNames = offendingDirect.map(id => {
                                        const found = allergens.find(a => a.id === id);
                                        return found ? (isEn ? found.name_en : found.name_es) : id;
                                    });
                                    const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                                    return `
                                        <div class="safe-recipe-card" style="border-color: #FECACA; background: #FFF5F5;" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                            <div class="safe-recipe-info">
                                                <div class="safe-recipe-header-row">
                                                    <h4 class="safe-recipe-title" style="color: #991B1B;">${displayName}</h4>
                                                    <span class="split-danger-badge" style="background:#FEE2E2; color:#991B1B; border:1px solid #FECACA;">
                                                        <span class="material-symbols-outlined" style="font-size:14px;">block</span>
                                                        <span>${isEn ? 'Excluded' : 'Excluido'}</span>
                                                    </span>
                                                    ${recipe.section ? `<span class="matrix-section-pill-tag">${recipe.section}</span>` : ''}
                                                </div>
                                                <div style="font-size: 12px; color: #DC2626; margin-top: 4px;">
                                                    <strong>${isEn ? 'Contains:' : 'Contiene:'}</strong> ${offendingNames.join(', ')}
                                                </div>
                                            </div>
                                            <div class="safe-recipe-action">
                                                <button class="btn-m3-tonal" type="button" style="color: #DC2626;">
                                                    <span class="material-symbols-outlined">arrow_forward</span>
                                                </button>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}
                ` : `
                    <div class="safe-banner-prompt">
                        <span class="material-symbols-outlined" style="color: #059669;">tune</span>
                        <span>${isEn 
                            ? 'Select allergens above to inspect dishes and find safe menu options.' 
                            : 'Selecciona los alérgenos arriba para clasificar los platos y encontrar opciones seguras.'}</span>
                    </div>
                `}
            </div>
        `;

        // --- 2. HTML PARA MÓVIL - REDISEÑO FLUIDO MATERIAL 3 ---
        const SAFE_ALLERGEN_PRESETS = [
            { id: 'gluten', name_es: 'Gluten', name_en: 'Gluten', icon: 'bakery_dining', iconColor: '#D97706', iconBg: '#FEF3C7' },
            { id: 'milk', name_es: 'Lácteos', name_en: 'Dairy', icon: 'water_drop', iconColor: '#2563EB', iconBg: '#EFF6FF' },
            { id: 'eggs', name_es: 'Huevos', name_en: 'Eggs', icon: 'egg', iconColor: '#CA8A04', iconBg: '#FEF9C3' },
            { id: 'fish', name_es: 'Pescado', name_en: 'Fish', icon: 'set_meal', iconColor: '#0284C7', iconBg: '#E0F2FE' },
            { id: 'nuts', name_es: 'Frutos secos', name_en: 'Tree Nuts', icon: 'nature', iconColor: '#7C2D12', iconBg: '#FFEDD5' },
            { id: 'peanuts', name_es: 'Maní', name_en: 'Peanuts', icon: 'nutrition', iconColor: '#B45309', iconBg: '#FEF3C7' },
            { id: 'soya', name_es: 'Soja', name_en: 'Soya', icon: 'eco', iconColor: '#16A34A', iconBg: '#DCFCE7' },
            { id: 'crustaceans', name_es: 'Crustáceos', name_en: 'Crustaceans', icon: 'phishing', iconColor: '#DC2626', iconBg: '#FEE2E2' },
            { id: 'celery', name_es: 'Apio', name_en: 'Celery', icon: 'spa', iconColor: '#2E7D32', iconBg: '#E8F5E9' },
            { id: 'mustard', name_es: 'Mostaza', name_en: 'Mustard', icon: 'grain', iconColor: '#EAB308', iconBg: '#FEFCE8' },
            { id: 'sesame', name_es: 'Sésamo', name_en: 'Sesame', icon: 'scatter_plot', iconColor: '#78716C', iconBg: '#F5F5F4' },
            { id: 'molluscs', name_es: 'Moluscos', name_en: 'Molluscs', icon: 'water', iconColor: '#0D9488', iconBg: '#CCFBF1' },
            { id: 'lupin', name_es: 'Altramuces', name_en: 'Lupin', icon: 'local_florist', iconColor: '#9333EA', iconBg: '#F3E8FF' },
            { id: 'sulphites', name_es: 'Sulfitos', name_en: 'Sulphites', icon: 'science', iconColor: '#9F1239', iconBg: '#FFE4E6' }
        ];

        const primaryIds = ['gluten', 'milk', 'eggs', 'fish', 'nuts', 'peanuts', 'soya'];
        let mobileDisplayList = [];
        if (this.showAllSafeAllergens) {
            mobileDisplayList = SAFE_ALLERGEN_PRESETS;
        } else {
            const extrasSelected = SAFE_ALLERGEN_PRESETS.filter(a => !primaryIds.includes(a.id) && this.selectedSafeExclusions && this.selectedSafeExclusions.has(a.id));
            mobileDisplayList = SAFE_ALLERGEN_PRESETS.filter(a => primaryIds.includes(a.id)).concat(extrasSelected);
        }

        const mobileHtml = `
            <div class="safe-diner-view-fluid">
                <!-- 1. Tarjeta Hero Normal (Sin fondo verde) -->
                <div class="safe-hero-card-m3">
                    <div class="safe-hero-badge">
                        <span class="material-symbols-outlined" style="font-size: 16px;">verified_user</span>
                        <span>${isEn ? 'Food Safety' : 'Seguridad Alimentaria'}</span>
                    </div>
                    <h2 class="safe-hero-title">${isEn ? 'Diner Allergens' : 'Alergias del comensal'}</h2>
                    <p class="safe-hero-subtitle">${isEn 
                        ? 'Select allergens to exclude. Dishes will be categorized automatically.' 
                        : 'Marca los alérgenos a excluir. Los platos se clasificarán automáticamente.'}</p>
                </div>

                <!-- 2. Cuadrícula de 2 Columnas de Chips Táctiles Blancos -->
                <div class="safe-chips-grid-m3">
                    ${mobileDisplayList.map(a => {
                        const isSelected = this.selectedSafeExclusions && this.selectedSafeExclusions.has(a.id);
                        const displayName = isEn ? a.name_en : a.name_es;
                        return `
                            <button type="button" 
                                    class="safe-allergen-chip ${isSelected ? 'is-selected' : ''}" 
                                    onclick="window.dashboard.toggleSafeAllergenExclusion('${a.id}', event)"
                                    title="${isSelected ? (isEn ? `Remove exclusion for ${displayName}` : `Quitar exclusión de ${displayName}`) : (isEn ? `Exclude ${displayName}` : `Excluir ${displayName}`)}">
                                <div class="safe-chip-avatar" style="${!isSelected ? `background: ${a.iconBg}; color: ${a.iconColor};` : ''}">
                                    <span class="material-symbols-outlined">${a.icon}</span>
                                </div>
                                <span class="safe-chip-label">${displayName}</span>
                                ${isSelected ? `
                                    <div class="safe-chip-check">
                                        <span class="material-symbols-outlined">check</span>
                                    </div>
                                ` : ''}
                            </button>
                        `;
                    }).join('')}

                    <!-- Botón + Ver todos / Ver menos -->
                    <button type="button" 
                            class="safe-chip-toggle-all" 
                            onclick="window.dashboard.toggleShowAllSafeAllergens()">
                        <span class="material-symbols-outlined">${this.showAllSafeAllergens ? 'expand_less' : 'add'}</span>
                        <span>${this.showAllSafeAllergens 
                            ? (isEn ? 'Show top' : 'Ver menos') 
                            : (isEn ? 'View all' : 'Ver todos')}</span>
                    </button>
                </div>

                <!-- 3. Resultados o Estado Vacío Flotante (Sin icono, solo texto) -->
                ${!hasExclusions ? `
                    <div class="safe-empty-state-fluid">
                        <p class="safe-empty-text">
                            ${isEn 
                                ? 'Select allergens above to categorize dishes and discover safe options.' 
                                : 'Selecciona los alérgenos arriba para clasificar los platos y encontrar opciones seguras.'}
                        </p>
                    </div>
                ` : `
                    <!-- Barra de Filtros Activos -->
                    <div class="safe-active-bar-m3">
                        <div class="safe-active-bar-left">
                            <span class="material-symbols-outlined" style="font-size: 20px; color: #059669;">tune</span>
                            <span>${isEn 
                                ? `Excluding ${this.selectedSafeExclusions.size} allergen${this.selectedSafeExclusions.size > 1 ? 's' : ''}` 
                                : `Excluyendo ${this.selectedSafeExclusions.size} alérgeno${this.selectedSafeExclusions.size > 1 ? 's' : ''}`}</span>
                        </div>
                        <button class="btn-clear-safe-m3" onclick="window.dashboard.clearSafeExclusions()" type="button">
                            <span class="material-symbols-outlined" style="font-size: 18px;">restart_alt</span>
                            <span>${isEn ? 'Clear filters' : 'Limpiar filtros'}</span>
                        </button>
                    </div>

                    <!-- 1. Platos 100% Seguros -->
                    <div class="safe-results-group-m3">
                        <div class="safe-group-header-m3">
                            <div class="safe-group-title-m3">
                                <span class="material-symbols-outlined" style="color: #059669; font-size: 22px;">verified</span>
                                <span>${isEn ? `${safeRecipes.length} Safe Dishes (100% Free)` : `${safeRecipes.length} Platos 100% Seguros`}</span>
                            </div>
                        </div>

                        ${safeRecipes.length === 0 ? `
                            <div style="padding: 24px 16px; text-align: center; color: #64748B; font-size: 13.5px; background: #FFFFFF; border-radius: 16px;">
                                ${isEn ? 'No dishes match this safe criteria.' : 'No se encontraron platos libres de estos alérgenos.'}
                            </div>
                        ` : safeRecipes.map(({ recipe }) => {
                            const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                            const subName = isEn ? recipe.name_es : recipe.name_en;
                            return `
                                <div class="safe-recipe-card-fluid" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                            <h4 style="margin: 0; font-size: 15.5px; font-weight: 700; color: #0F172A;">${displayName}</h4>
                                            <span style="display: inline-flex; align-items: center; gap: 3px; background: #ECFDF5; color: #065F46; font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px;">
                                                <span class="material-symbols-outlined" style="font-size: 13px;">verified</span>
                                                ${isEn ? 'Safe' : 'Seguro'}
                                            </span>
                                            ${recipe.section ? `<span style="background: #F1F5F9; color: #475569; font-size: 11px; padding: 2px 7px; border-radius: 6px; font-weight: 600;">${recipe.section}</span>` : ''}
                                        </div>
                                        ${subName && subName !== displayName ? `<p style="margin: 3px 0 0 0; font-size: 12px; color: #64748B;">${subName}</p>` : ''}
                                    </div>
                                    <span class="material-symbols-outlined" style="color: #94A3B8; font-size: 20px;">chevron_right</span>
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <!-- 2. Platos con Riesgo de Contaminación Cruzada (O) -->
                    ${warningRecipes.length > 0 ? `
                        <div class="safe-results-group-m3" style="margin-top: 18px;">
                            <div class="safe-group-header-m3">
                                <div class="safe-group-title-m3" style="color: #B45309;">
                                    <span class="material-symbols-outlined" style="color: #D97706; font-size: 22px;">warning</span>
                                    <span>${isEn ? `${warningRecipes.length} Cross-Contamination Risk (O)` : `${warningRecipes.length} Riesgo Contaminación Cruzada (O)`}</span>
                                </div>
                            </div>

                            ${warningRecipes.map(({ recipe, offendingCross }) => {
                                const offendingNames = offendingCross.map(id => {
                                    const found = allergens.find(a => a.id === id);
                                    return found ? (isEn ? found.name_en : found.name_es) : id;
                                });
                                const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                                return `
                                    <div class="safe-recipe-card-fluid" style="background: #FFFDF5; border-color: #FEF3C7;" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                        <div style="flex: 1; min-width: 0;">
                                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                                <h4 style="margin: 0; font-size: 15.5px; font-weight: 700; color: #92400E;">${displayName}</h4>
                                                <span style="display: inline-flex; align-items: center; gap: 3px; background: #FEF3C7; color: #B45309; font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px;">
                                                    <span class="material-symbols-outlined" style="font-size: 13px;">warning</span>
                                                    ${isEn ? 'Cross-Risk' : 'Aviso Cruzado'}
                                                </span>
                                            </div>
                                            <p style="margin: 4px 0 0 0; font-size: 12px; color: #B45309;">
                                                <strong>${isEn ? 'Shared with:' : 'Equipo compartido:'}</strong> ${offendingNames.join(', ')}
                                            </p>
                                        </div>
                                        <span class="material-symbols-outlined" style="color: #D97706; font-size: 20px;">chevron_right</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    ` : ''}

                    <!-- 3. Platos Excluidos (Móvil) -->
                    ${excludedRecipes.length > 0 ? `
                        <div class="safe-results-group-m3" style="margin-top: 18px;">
                            <div class="safe-group-header-m3">
                                <div class="safe-group-title-m3" style="color: #991B1B;">
                                    <span class="material-symbols-outlined" style="color: #DC2626; font-size: 22px;">block</span>
                                    <span>${isEn ? `${excludedRecipes.length} Excluded Dishes` : `${excludedRecipes.length} Platos Excluidos`}</span>
                                </div>
                            </div>

                            ${excludedRecipes.map(({ recipe, offendingDirect }) => {
                                const offendingNames = offendingDirect.map(id => {
                                    const found = allergens.find(a => a.id === id);
                                    return found ? (isEn ? found.name_en : found.name_es) : id;
                                });
                                const displayName = isEn ? (recipe.name_en || recipe.name || recipe.name_es) : (recipe.name_es || recipe.name_en || recipe.name);
                                return `
                                    <div class="safe-recipe-card-fluid" style="background: #FFFBFB; border-color: #FEE2E2; opacity: 0.9;" onclick="window.dashboard.openRecipeDetails('${recipe.id}')">
                                        <div style="flex: 1; min-width: 0;">
                                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                                <h4 style="margin: 0; font-size: 15.5px; font-weight: 700; color: #991B1B;">${displayName}</h4>
                                                <span style="display: inline-flex; align-items: center; gap: 3px; background: #FEE2E2; color: #991B1B; font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px;">
                                                    ${isEn ? 'Excluded' : 'Excluido'}
                                                </span>
                                            </div>
                                            <p style="margin: 4px 0 0 0; font-size: 12px; color: #DC2626;">
                                                <strong>${isEn ? 'Contains:' : 'Contiene:'}</strong> ${offendingNames.join(', ')}
                                            </p>
                                        </div>
                                        <span class="material-symbols-outlined" style="color: #EF4444; font-size: 20px;">chevron_right</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    ` : ''}
                `}
            </div>
        `;

        tabMount.innerHTML = `
            <div class="safe-pc-view desktop-only">
                ${pcHtml}
            </div>
            <div class="safe-mobile-view mobile-only">
                ${mobileHtml}
            </div>
        `;
    }

}

class SearchHistory {
    constructor(dashboard) {
        this.dashboard = dashboard;
        this.storageKey = 'recipe_pantry_search_history';
        try { localStorage.removeItem(this.storageKey); } catch (e) {}
        this.history = [];
        this.suggestionsEl = document.getElementById('searchViewContent');
        this.inputEl = document.getElementById('searchInput');
    }

    save(query) {
        // Historial desactivado
    }

    remove(query) {
        this.showSuggestions(this.inputEl ? this.inputEl.value.trim() : '');
    }

    clearAll() {
        this.showSuggestions('');
    }

    showSuggestions(query) {
        // En PC / escritorio (> 768px): La búsqueda filtra directamente en la vista; no se muestra popover flotante
        if (window.innerWidth > 768) {
            this.hideSuggestions();
            return;
        }

        if (!this.suggestionsEl) {
            this.suggestionsEl = document.getElementById('searchViewContent');
        }
        if (!this.suggestionsEl) return;

        const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';
        const trimmed = (query || '').trim();
        const currentView = this.dashboard.currentView || 'recipes';

        if (!trimmed) {
            this.renderEmptyStateForView(currentView, isEn);
            this.suggestionsEl.classList.remove('hidden');
            return;
        }

        this.renderLiveSearchResultsForView(currentView, trimmed, isEn);
        this.suggestionsEl.classList.remove('hidden');
    }

    hideSuggestions() {
        if (!this.suggestionsEl) {
            this.suggestionsEl = document.getElementById('searchViewContent');
        }
        if (this.suggestionsEl) {
            this.suggestionsEl.classList.add('hidden');
        }
    }

    getEmptyStateConfig(view, isEn) {
        if (view === 'suppliers') {
            const mgr = window.suppliersManager;
            const urlSupplierId = (typeof window !== 'undefined' && window.location) ? new URLSearchParams(window.location.search).get('supplier') : null;
            const activeId = mgr ? (mgr.selectedSupplierDetailId || mgr.activeSupplierId || urlSupplierId) : urlSupplierId;
            const isDetail = Boolean(activeId) && (mgr ? (mgr.currentSubView === 'supplier-detail' || Boolean(mgr.selectedSupplierDetailId) || Boolean(urlSupplierId)) : true);
            if (isDetail && activeId) {
                const currentSupplier = (mgr && mgr.suppliers) ? mgr.suppliers.find(s => s.id === activeId) : null;
                const supName = currentSupplier ? (currentSupplier.name || '') : '';
                const imageUrl = currentSupplier ? (currentSupplier.image_url || '') : '';
                const initials = supName ? supName.trim().substring(0, 2).toUpperCase() : '';
                return {
                    icon: 'inventory_2',
                    imageUrl: imageUrl,
                    initials: initials,
                    title: supName
                        ? (isEn ? ('Search products in ' + supName) : ('Buscar productos en ' + supName))
                        : (isEn ? 'Search products' : 'Buscar productos'),
                    text: supName
                        ? (isEn ? ('Type product name, format or SKU from ' + supName + '.') : ('Escribe nombre del producto, formato o SKU de ' + supName + '.'))
                        : (isEn ? 'Type product name, format or SKU to find items instantly.' : 'Escribe nombre del producto, formato o SKU para encontrar artículos al instante.')
                };
            }
            return {
                icon: 'local_shipping',
                title: isEn ? 'Search Suppliers' : 'Buscar Proveedores',
                text: isEn ? 'Type supplier name, contact, phone or category.' : 'Escribe nombre del proveedor, contacto, teléfono o categoría.'
            };
        }

        if (view === 'menu') {
            return {
                icon: 'restaurant',
                title: isEn ? 'Search Restaurant Menu' : 'Buscar en la Carta',
                text: isEn ? 'Type dish name, category, ingredients or allergens.' : 'Escribe nombre del plato, categoría, ingredientes o alérgenos.'
            };
        }

        if (view === 'allergens') {
            return {
                icon: 'health_and_safety',
                title: isEn ? 'Search Allergens' : 'Buscar en Alérgenos',
                text: isEn ? 'Search by dish, ingredient or allergen type in the matrix.' : 'Busca por plato, ingrediente o tipo de alérgeno en la matriz.'
            };
        }

        if (view === 'tasks') {
            return {
                icon: 'checklist',
                title: isEn ? 'Search Tasks' : 'Buscar Tareas',
                text: isEn ? 'Type task title, assignee, date or status.' : 'Escribe título de tarea, responsable, fecha o estado.'
            };
        }

        if (view === 'help' || view === 'settings' || view === 'users') {
            return {
                icon: 'manage_accounts',
                title: isEn ? 'Search Users' : 'Buscar Usuarios',
                text: isEn ? 'Type name or email to filter users.' : 'Escribe nombre o correo electrónico para filtrar miembros.'
            };
        }

        // Por defecto: Recetas (recipes, favorites, shared)
        return {
            icon: 'menu_book',
            title: isEn ? 'Search Recipes' : 'Buscar en mi recetario',
            text: isEn ? 'Type recipe name, ingredients or category to find recipes instantly.' : 'Escribe nombre, ingredientes o categoría para encontrar recetas al instante.'
        };
    }

    renderEmptyStateForView(view, isEn) {
        const config = this.getEmptyStateConfig(view, isEn);
        const iconOrAvatar = config.imageUrl ? `
            <div style="width: 64px; height: 64px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px auto; display: flex; align-items: center; justify-content: center; background: var(--surface, #F8FAFC); border: 2px solid var(--border, #E4E4E7); box-shadow: 0 2px 8px rgba(0,0,0,0.06); flex-shrink: 0;">
                <img referrerpolicy="no-referrer" src="${config.imageUrl}" alt="${this.escapeHtml(config.title)}" style="width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%;" onerror="this.style.display=\'none\'; this.nextElementSibling.style.display=\'flex\';" />
                <div style="display: none; width: 100%; height: 100%; border-radius: 50%; background: #e8f7f0; color: #0d7a50; align-items: center; justify-content: center; font-weight: 800; font-size: 22px; font-family: var(--font-display);">
                    ${this.escapeHtml(config.initials || 'PR')}
                </div>
            </div>
        ` : (config.initials ? `
            <div style="width: 64px; height: 64px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px auto; display: flex; align-items: center; justify-content: center; background: #e8f7f0; color: #0d7a50; font-weight: 800; font-size: 22px; font-family: var(--font-display); border: 2px solid var(--border, #E4E4E7); box-shadow: 0 2px 8px rgba(0,0,0,0.06); flex-shrink: 0;">
                ${this.escapeHtml(config.initials)}
            </div>
        ` : `
            <span class="material-symbols-outlined" style="font-size: 48px; color: var(--primary, #059669); margin-bottom: 12px;">${config.icon}</span>
        `);

        this.suggestionsEl.innerHTML = `
            <div class="search-empty-state-m3">
                ${iconOrAvatar}
                <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${config.title}</h4>
                <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${config.text}</p>
            </div>
        `;
    }

    renderLiveSearchResultsForView(view, query, isEn) {
        if (view === 'suppliers') {
            this.renderSuppliersResults(query, isEn);
        } else if (view === 'menu') {
            this.renderMenuResults(query, isEn);
        } else if (view === 'allergens') {
            this.renderAllergenResults(query, isEn);
        } else if (view === 'tasks') {
            this.renderTasksResults(query, isEn);
        } else if (view === 'help' || view === 'settings' || view === 'users') {
            this.renderUsersResults(query, isEn);
        } else {
            this.renderRecipesResults(query, isEn);
        }
    }

    renderRecipesResults(query, isEn) {
        const recipes = (this.dashboard.allRecipesCache && this.dashboard.allRecipesCache.length) 
            ? this.dashboard.allRecipesCache 
            : (this.dashboard.currentRecipes || []);
        const lowerQ = query.toLowerCase();

        const matches = recipes.filter(r => {
            const name = (r.name || r.name_es || r.name_en || '').toLowerCase();
            const pantry = (r.pantry_es || r.pantry_en || r.category || '').toLowerCase();
            const tags = Array.isArray(r.tags) ? r.tags.join(' ').toLowerCase() : '';
            return name.includes(lowerQ) || pantry.includes(lowerQ) || tags.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No recipes found' : 'No se encontraron recetas'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No results match "${this.escapeHtml(query)}". Try another word or ingredient.` : `No hay recetas que coincidan con "<strong>${this.escapeHtml(query)}</strong>". Intenta con otra palabra clave.`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 recipe found' : '1 receta encontrada')
            : (isEn ? `${matches.length} recipes found` : `${matches.length} recetas encontradas`);

        let html = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(recipe => {
                    const recipeName = recipe.name || recipe.name_es || recipe.name_en || (isEn ? 'Untitled Recipe' : 'Receta sin título');
                    const highlightedName = this.highlightText(recipeName, query);
                    const folder = recipe.pantry_es || recipe.pantry_en || recipe.category || (isEn ? 'Recipe' : 'Receta');
                    const time = (recipe.prep_time || recipe.cook_time) ? ` • ${recipe.prep_time || recipe.cook_time} min` : '';
                    const recipeIcon = recipe.icon || (recipe.type === 'checklist' ? 'check_box' : (recipe.type === 'note' ? 'sticky_note_2' : 'description'));
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectRecipe('${recipe.id}', '${encodeURIComponent(query)}')">
                            <div class="result-tile-icon-box">
                                <span class="material-symbols-outlined">${recipeIcon}</span>
                            </div>
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlightedName}</div>
                                <div class="result-tile-meta">${this.escapeHtml(folder)}${time}</div>
                            </div>
                            <button type="button" class="btn-icon-m3 result-tile-more-btn" title="${isEn ? 'More options' : 'Más opciones'}" onclick="event.stopPropagation(); window.dashboard.showMoreOptions('${recipe.id}', event)">
                                <span class="material-symbols-outlined">more_vert</span>
                            </button>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        this.suggestionsEl.innerHTML = html;
    }

    renderSuppliersResults(query, isEn) {
        const mgr = window.suppliersManager;
        const urlSupplierId = (typeof window !== 'undefined' && window.location) ? new URLSearchParams(window.location.search).get('supplier') : null;
        const activeId = mgr ? (mgr.selectedSupplierDetailId || mgr.activeSupplierId || urlSupplierId) : urlSupplierId;
        const isDetail = Boolean(activeId) && (mgr ? (mgr.currentSubView === 'supplier-detail' || Boolean(mgr.selectedSupplierDetailId) || Boolean(urlSupplierId)) : true);
        const lowerQ = query.toLowerCase();

        if (isDetail && activeId) {
            const currentSupplier = (mgr && mgr.suppliers) ? mgr.suppliers.find(s => s.id === activeId) : null;
            const supName = currentSupplier ? (currentSupplier.name || '') : '';
            const items = (mgr && mgr.items) ? mgr.items.filter(it => it.supplier_id === activeId) : [];
            const matches = items.filter(it => {
                const name = (it.name || '').toLowerCase();
                const sku = (it.sku || '').toLowerCase();
                const fmt = (it.package_format || it.unit || '').toLowerCase();
                const cat = (it.category || '').toLowerCase();
                const notes = (it.notes || '').toLowerCase();
                return name.includes(lowerQ) || sku.includes(lowerQ) || fmt.includes(lowerQ) || cat.includes(lowerQ) || notes.includes(lowerQ);
            });

            if (matches.length === 0) {
                this.suggestionsEl.innerHTML = `
                    <div class="search-empty-state-m3">
                        <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                        <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No products found' : 'No se encontraron productos'}</h4>
                        <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? ('No items match "' + this.escapeHtml(query) + '"' + (supName ? (' in <strong>' + this.escapeHtml(supName) + '</strong>') : '') + '.') : ('No hay productos que coincidan con "<strong>' + this.escapeHtml(query) + '</strong>"' + (supName ? (' en <strong>' + this.escapeHtml(supName) + '</strong>') : '') + '.')}</p>
                    </div>
                `;
                return;
            }

            const countLabel = matches.length === 1 
                ? (isEn ? '1 product found' : '1 producto encontrado') 
                : (isEn ? `${matches.length} products found` : `${matches.length} productos encontrados`);

            this.suggestionsEl.innerHTML = `
                <div class="search-view-header-row">
                    <span class="search-view-header-title">${countLabel}</span>
                </div>
                <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                    ${matches.slice(0, 30).map(it => {
                        const highlighted = this.highlightText(it.name || (isEn ? 'Product' : 'Producto'), query);
                        const meta = [it.sku ? (`SKU: ` + it.sku) : '', it.package_format || it.unit || '', it.category || ''].filter(Boolean).join(' • ');
                        const initials = (it.name || '??').trim().substring(0, 2).toUpperCase();
                        const iconOrImg = it.image_url ? `
                            <div class="result-tile-icon-box" style="border-radius: 50%; overflow: hidden; position: relative;">
                                <img referrerpolicy="no-referrer" src="${it.image_url}" alt="${this.escapeHtml(it.name || '')}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block;" loading="lazy" onerror="this.style.display=\'none\'; this.nextElementSibling.style.display=\'flex\';" />
                                <div style="display: none; width: 100%; height: 100%; border-radius: 50%; background: #e8f7f0; color: #0d7a50; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; font-family: var(--font-display);">
                                    ${this.escapeHtml(initials)}
                                </div>
                            </div>
                        ` : `
                            <div class="result-tile-icon-box" style="border-radius: 50%; overflow: hidden;">
                                <div style="width: 100%; height: 100%; border-radius: 50%; background: #e8f7f0; color: #0d7a50; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; font-family: var(--font-display);">
                                    ${this.escapeHtml(initials)}
                                </div>
                            </div>
                        `;
                        return `
                            <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectSupplierItem(\'${it.id}\', \'${it.supplier_id}\')">
                                ${iconOrImg}
                                <div class="result-tile-info">
                                    <div class="result-tile-title">${highlighted}</div>
                                    <div class="result-tile-meta">${this.escapeHtml(meta || (isEn ? 'Product' : 'Producto'))}</div>
                                </div>
                                <span class="material-symbols-outlined result-tile-arrow">arrow_forward</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            return;
        }

        const suppliers = mgr ? (mgr.suppliers || []) : [];
        const matches = suppliers.filter(s => {
            const name = (s.name || '').toLowerCase();
            const contact = (s.contact_name || '').toLowerCase();
            const cat = (s.category || '').toLowerCase();
            const phone = (s.phone || '').toLowerCase();
            return name.includes(lowerQ) || contact.includes(lowerQ) || cat.includes(lowerQ) || phone.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No suppliers found' : 'No se encontraron proveedores'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No suppliers match "${this.escapeHtml(query)}".` : `No hay proveedores que coincidan con "<strong>${this.escapeHtml(query)}</strong>".`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 supplier found' : '1 proveedor encontrado') 
            : (isEn ? `${matches.length} suppliers found` : `${matches.length} proveedores encontrados`);

        this.suggestionsEl.innerHTML = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(s => {
                    const highlighted = this.highlightText(s.name || 'Proveedor', query);
                    const meta = [s.category || '', s.contact_name || ''].filter(Boolean).join(' • ');
                    const initials = (s.name || 'PR').trim().substring(0, 2).toUpperCase();
                    const iconOrImg = s.image_url ? `
                        <div class="result-tile-icon-box" style="border-radius: 50%; overflow: hidden; position: relative;">
                            <img referrerpolicy="no-referrer" src="${s.image_url}" alt="${this.escapeHtml(s.name || '')}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block;" loading="lazy" onerror="this.style.display=\'none\'; this.nextElementSibling.style.display=\'flex\';" />
                            <div style="display: none; width: 100%; height: 100%; border-radius: 50%; background: #e8f7f0; color: #0d7a50; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; font-family: var(--font-display);">
                                ${this.escapeHtml(initials)}
                            </div>
                        </div>
                    ` : `
                        <div class="result-tile-icon-box" style="border-radius: 50%; overflow: hidden;">
                            <div style="width: 100%; height: 100%; border-radius: 50%; background: #e8f7f0; color: #0d7a50; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; font-family: var(--font-display);">
                                ${this.escapeHtml(initials)}
                            </div>
                        </div>
                    `;
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectSupplier(\'${s.id}\')">
                            ${iconOrImg}
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlighted}</div>
                                <div class="result-tile-meta">${this.escapeHtml(meta || (isEn ? 'Supplier' : 'Proveedor'))}</div>
                            </div>
                            <span class="material-symbols-outlined result-tile-arrow">arrow_forward</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    getMenuDishes() {
        if (!window.restaurantMenu) return [];
        let dishes = [];
        if (typeof window.restaurantMenu.getAllSections === 'function') {
            const sections = window.restaurantMenu.getAllSections() || [];
            sections.forEach(sec => {
                (sec.categories || []).forEach(cat => {
                    (cat.items || []).forEach(item => {
                        dishes.push(item);
                    });
                });
            });
        }
        if (dishes.length === 0 && window.STANLEYS_MENU_DATA && window.STANLEYS_MENU_DATA.sections) {
            window.STANLEYS_MENU_DATA.sections.forEach(sec => {
                (sec.categories || []).forEach(cat => {
                    (cat.items || []).forEach(item => {
                        dishes.push(item);
                    });
                });
            });
        }
        return dishes;
    }

    renderMenuResults(query, isEn) {
        const dishes = this.getMenuDishes();
        const lowerQ = query.toLowerCase();

        const matches = dishes.filter(d => {
            const name = (d.name || d.name_es || d.name_en || '').toLowerCase();
            const cat = (d.categoryName_es || d.categoryName_en || d.category_es || d.category_en || d.category || '').toLowerCase();
            const desc = (d.desc_es || d.desc_en || d.description_es || d.description_en || d.description || '').toLowerCase();
            const tags = Array.isArray(d.tags) ? d.tags.join(' ').toLowerCase() : '';
            const allergens = Array.isArray(d.allergens) ? d.allergens.join(' ').toLowerCase() : '';
            return name.includes(lowerQ) || cat.includes(lowerQ) || desc.includes(lowerQ) || tags.includes(lowerQ) || allergens.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No dishes found' : 'No se encontraron platos'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No dishes match "${this.escapeHtml(query)}".` : `No hay platos que coincidan con "<strong>${this.escapeHtml(query)}</strong>".`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 dish found' : '1 plato encontrado') 
            : (isEn ? `${matches.length} dishes found` : `${matches.length} platos encontrados`);

        this.suggestionsEl.innerHTML = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(d => {
                    const name = d.name || (isEn ? d.name_en : d.name_es) || 'Plato';
                    const highlighted = this.highlightText(name, query);
                    const cat = (isEn ? d.categoryName_en : d.categoryName_es) || d.category || '';
                    const price = d.price ? `${d.price}€` : '';
                    const meta = [cat, price].filter(Boolean).join(' • ');
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectMenuDish('${d.id}')">
                            <div class="result-tile-icon-box">
                                <span class="material-symbols-outlined">restaurant</span>
                            </div>
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlighted}</div>
                                <div class="result-tile-meta">${this.escapeHtml(meta || (isEn ? 'Dish' : 'Plato'))}</div>
                            </div>
                            <span class="material-symbols-outlined result-tile-arrow">arrow_forward</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    renderAllergenResults(query, isEn) {
        const recipes = (this.dashboard.allRecipesCache && this.dashboard.allRecipesCache.length) 
            ? this.dashboard.allRecipesCache 
            : (this.dashboard.currentRecipes || []);
        const lowerQ = query.toLowerCase();

        const matches = recipes.filter(r => {
            const name = (r.name || r.name_es || r.name_en || '').toLowerCase();
            const allergens = Array.isArray(r.allergens) ? r.allergens.join(' ').toLowerCase() : '';
            return name.includes(lowerQ) || allergens.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No allergen matches found' : 'Sin coincidencias en alérgenos'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No recipes or allergens match "${this.escapeHtml(query)}".` : `No hay recetas ni alérgenos que coincidan con "<strong>${this.escapeHtml(query)}</strong>".`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 recipe with allergens found' : '1 receta con alérgenos encontrada') 
            : (isEn ? `${matches.length} recipes found` : `${matches.length} recetas encontradas`);

        this.suggestionsEl.innerHTML = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(r => {
                    const name = r.name || r.name_es || r.name_en || 'Receta';
                    const highlighted = this.highlightText(name, query);
                    const allergensStr = Array.isArray(r.allergens) && r.allergens.length ? r.allergens.join(', ') : (isEn ? 'No allergens' : 'Sin alérgenos');
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectRecipe('${r.id}', '${encodeURIComponent(query)}')">
                            <div class="result-tile-icon-box">
                                <span class="material-symbols-outlined">health_and_safety</span>
                            </div>
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlighted}</div>
                                <div class="result-tile-meta">${this.escapeHtml(allergensStr)}</div>
                            </div>
                            <button type="button" class="btn-icon-m3 result-tile-more-btn" title="${isEn ? 'More options' : 'Más opciones'}" onclick="event.stopPropagation(); window.dashboard.showMoreOptions('${r.id}', event)">
                                <span class="material-symbols-outlined">more_vert</span>
                            </button>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    renderTasksResults(query, isEn) {
        const tasks = (window.tasksManager && window.tasksManager.tasks) ? window.tasksManager.tasks : [];
        const lowerQ = query.toLowerCase();

        const matches = tasks.filter(t => {
            const title = (t.title || '').toLowerCase();
            const desc = (t.description || '').toLowerCase();
            const assignee = (t.assignee_name || '').toLowerCase();
            return title.includes(lowerQ) || desc.includes(lowerQ) || assignee.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No tasks found' : 'No se encontraron tareas'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No tasks match "${this.escapeHtml(query)}".` : `No hay tareas que coincidan con "<strong>${this.escapeHtml(query)}</strong>".`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 task found' : '1 tarea encontrada') 
            : (isEn ? `${matches.length} tasks found` : `${matches.length} tareas encontradas`);

        this.suggestionsEl.innerHTML = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(t => {
                    const highlighted = this.highlightText(t.title || 'Tarea', query);
                    const isDone = Boolean(t.is_completed || t.completed);
                    const meta = [t.assignee_name || '', t.due_date || '', isDone ? (isEn ? 'Completed' : 'Completada') : (isEn ? 'Pending' : 'Pendiente')].filter(Boolean).join(' • ');
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectTask('${t.id}')">
                            <div class="result-tile-icon-box">
                                <span class="material-symbols-outlined">${isDone ? 'task_alt' : 'checklist'}</span>
                            </div>
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlighted}</div>
                                <div class="result-tile-meta">${this.escapeHtml(meta)}</div>
                            </div>
                            <span class="material-symbols-outlined result-tile-arrow">arrow_forward</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    renderUsersResults(query, isEn) {
        const users = (window.adminUsersManager && window.adminUsersManager.users) ? window.adminUsersManager.users : [];
        const lowerQ = query.toLowerCase();

        const matches = users.filter(u => {
            const name = (u.full_name || u.name || '').toLowerCase();
            const email = (u.email || '').toLowerCase();
            const role = (u.role || '').toLowerCase();
            return name.includes(lowerQ) || email.includes(lowerQ) || role.includes(lowerQ);
        });

        if (matches.length === 0) {
            this.suggestionsEl.innerHTML = `
                <div class="search-empty-state-m3">
                    <span class="material-symbols-outlined" style="font-size: 48px; color: var(--text-secondary); margin-bottom: 12px;">search_off</span>
                    <h4 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 600; color: var(--text-main);">${isEn ? 'No users found' : 'No se encontraron usuarios'}</h4>
                    <p style="margin: 0; font-size: 13.5px; color: var(--text-secondary); max-width: 280px; text-align: center;">${isEn ? `No users match "${this.escapeHtml(query)}".` : `No hay usuarios que coincidan con "<strong>${this.escapeHtml(query)}</strong>".`}</p>
                </div>
            `;
            return;
        }

        const countLabel = matches.length === 1 
            ? (isEn ? '1 user found' : '1 usuario encontrado') 
            : (isEn ? `${matches.length} users found` : `${matches.length} usuarios encontrados`);

        this.suggestionsEl.innerHTML = `
            <div class="search-view-header-row">
                <span class="search-view-header-title">${countLabel}</span>
            </div>
            <div class="search-results-list" style="display: flex; flex-direction: column; gap: 4px;">
                ${matches.slice(0, 30).map(u => {
                    const name = u.full_name || u.name || u.email || 'Usuario';
                    const highlighted = this.highlightText(name, query);
                    const meta = [u.email && u.email !== name ? u.email : '', u.role || ''].filter(Boolean).join(' • ');
                    return `
                        <div class="search-result-tile-m3" onclick="window.dashboard.searchHistory.selectUser('${u.id}')">
                            <div class="result-tile-icon-box">
                                <span class="material-symbols-outlined">person</span>
                            </div>
                            <div class="result-tile-info">
                                <div class="result-tile-title">${highlighted}</div>
                                <div class="result-tile-meta">${this.escapeHtml(meta || (isEn ? 'User' : 'Usuario'))}</div>
                            </div>
                            <span class="material-symbols-outlined result-tile-arrow">arrow_forward</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    selectTerm(encodedTerm) {
        const term = decodeURIComponent(encodedTerm);
        if (this.inputEl) {
            this.inputEl.value = term;
            const clearBtn = document.getElementById('clearSearch');
            if (clearBtn) clearBtn.classList.remove('hidden');
        }
        this.dashboard.loadRecipes({ search: term });
        this.showSuggestions(term);
    }

    selectRecipe(recipeId, encodedQuery) {
        const query = decodeURIComponent(encodedQuery);
        const isMobile = window.innerWidth <= 768;
        if (isMobile) {
            this.dashboard.openRecipeDetails(recipeId);
            return;
        }
        this.hideSuggestions();
        this.dashboard.closeMobileSearch();
        this.dashboard.openRecipeDetails(recipeId);
    }

    selectSupplier(supId) {
        if (this.dashboard && typeof this.dashboard.closeMobileSearch === 'function') {
            this.dashboard.closeMobileSearch(null, true);
        }
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            searchInput.value = '';
            searchInput.blur();
        }
        if (clearBtn) clearBtn.classList.add('hidden');
        if (window.suppliersManager) {
            window.suppliersManager.searchQuery = '';
        }
        if (this.dashboard && this.dashboard.currentView !== 'suppliers') {
            this.dashboard.switchView('suppliers');
            setTimeout(() => {
                const sInput = document.getElementById('searchInput');
                const cBtn = document.getElementById('clearSearch');
                if (sInput) { sInput.value = ''; sInput.blur(); }
                if (cBtn) cBtn.classList.add('hidden');
                if (window.suppliersManager) {
                    window.suppliersManager.searchQuery = '';
                    if (typeof window.suppliersManager.openSupplierDetail === 'function') {
                        window.suppliersManager.openSupplierDetail(supId);
                    }
                }
            }, 100);
            return;
        }
        if (window.suppliersManager && typeof window.suppliersManager.openSupplierDetail === 'function') {
            window.suppliersManager.openSupplierDetail(supId);
        }
    }

    selectSupplierItem(itemId, supplierId) {
        if (this.dashboard && typeof this.dashboard.closeMobileSearch === 'function') {
            this.dashboard.closeMobileSearch(null, true);
        }
        this.hideSuggestions();
        const searchInput = document.getElementById('searchInput');
        const clearBtn = document.getElementById('clearSearch');
        if (searchInput) {
            searchInput.value = '';
            searchInput.blur();
        }
        if (clearBtn) clearBtn.classList.add('hidden');
        if (window.suppliersManager) {
            window.suppliersManager.searchQuery = '';
            const targetSupplierId = supplierId || window.suppliersManager.selectedSupplierDetailId;
            if (targetSupplierId && typeof window.suppliersManager.renderSupplierProductsListHTML === 'function') {
                const mount = document.getElementById('supplier-products-mount');
                if (mount) {
                    mount.innerHTML = window.suppliersManager.renderSupplierProductsListHTML(targetSupplierId);
                }
            }
            if (typeof window.suppliersManager.openProductSideSheet === 'function') {
                window.suppliersManager.openProductSideSheet(itemId);
            } else if (typeof window.suppliersManager.openItemModal === 'function') {
                window.suppliersManager.openItemModal(itemId, supplierId);
            }
            setTimeout(() => {
                const row = document.getElementById(`product-row-${itemId}`);
                if (row) {
                    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    row.style.transition = 'background-color 0.3s ease';
                    row.style.backgroundColor = 'var(--primary-light, #d7f5e8)';
                    setTimeout(() => { row.style.backgroundColor = ''; }, 2000);
                }
            }, 150);
        }
    }

    selectMenuDish(dishId) {
        this.dashboard.closeMobileSearch();
        const dishes = this.getMenuDishes();
        const dish = dishes.find(d => d.id === dishId);
        const name = dish ? (dish.name || (dish.name_es || dish.name_en || '')) : '';
        const input = document.getElementById('searchInput');
        if (input && name) {
            input.value = name;
        }
        if (window.restaurantMenu) {
            if (name) {
                window.restaurantMenu.setSearchQuery(name);
            }
            setTimeout(() => {
                const card = document.getElementById(`card_${dishId}`);
                if (card) {
                    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    card.style.transition = 'box-shadow 0.3s ease, transform 0.3s ease';
                    card.style.boxShadow = '0 0 0 3px var(--primary, #10b981)';
                    setTimeout(() => { card.style.boxShadow = ''; }, 2200);
                }
            }, 150);
        }
    }

    selectTask(taskId) {
        this.dashboard.closeMobileSearch();
        if (window.tasksManager && typeof window.tasksManager.openEditTaskModal === 'function') {
            window.tasksManager.openEditTaskModal(taskId);
        }
    }

    selectUser(userId) {
        this.dashboard.closeMobileSearch();
        if (window.adminUsersManager && typeof window.adminUsersManager.openUserModal === 'function') {
            window.adminUsersManager.openUserModal(userId);
        }
    }

    highlightText(text, query) {
        if (!query) return this.escapeHtml(text);
        const escapedQuery = query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp('(' + escapedQuery + ')', 'gi');
        return this.escapeHtml(text).replace(regex, '<mark>$1</mark>');
    }

    escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
}

// Inicializar y exponer
window.dashboard = new DashboardManager();
window.dashboardManager = window.dashboard;
window.addEventListener('DOMContentLoaded', () => window.dashboard.init());

document.addEventListener('click', (e) => {
    if (!e.target.closest('#folderCardMenu') && !e.target.closest('.card-action-btn') && !e.target.closest('.row-folder-action-btn') && !e.target.closest('.mobile-action-btn') && !e.target.closest('.folder-more-btn')) {
        window.dashboard?.closeFolderCardMenu();
    }
});
