/**
 * Recipe Pantry - AdminUsersManager (Material 3 Expressive - Green Theme)
 * Panel de Gestión de Usuarios y Control de Acceso exclusivo para Super Administrador.
 * Autorizado exclusivamente para: alansosa225@gmail.com
 * Tarjeta limpia blanca, acentos verdes Material 3, integración con buscador global,
 * conteo real de notas/recetas, eliminación definitiva de usuarios y notificaciones snackbar.
 */

(function () {
    class AdminUsersManager {
        constructor() {
            this.SUPER_ADMIN_EMAIL = 'alansosa225@gmail.com';
            this.users = [];
            this.filteredUsers = [];
            this.selectedUser = null;
            this.searchQuery = '';
            this.isLoading = false;
            this.initialized = false;
            this._keyboardInitialized = false;
            this._reactiveAuthInitialized = false;
            this._globalSearchBound = false;

            this.initKeyboardEvents();
            this.initReactiveAuth();
            this.initGlobalSearch();
        }

        /**
         * Inicializa el cierre del modal con tecla Escape
         */
        initKeyboardEvents() {
            if (this._keyboardInitialized) return;
            this._keyboardInitialized = true;

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' || e.key === 'Esc') {
                    const modal = document.getElementById('admin-user-detail-modal');
                    if (modal && !modal.classList.contains('hidden')) {
                        this.closeUserModal();
                    }
                }
            });
        }

        /**
         * Detección reactiva de autenticación para enlaces directos (?view=help)
         * cuando el perfil termine de resolverse en segundo plano.
         */
        initReactiveAuth() {
            if (this._reactiveAuthInitialized) return;
            this._reactiveAuthInitialized = true;

            const checkAndRender = () => {
                if (typeof document === 'undefined' || !document.getElementById) return;
                const isSuper = this.isSuperAdmin();

                // Mostrar/ocultar enlace exclusivo en el sidebar solo para Super Admin
                const navItemUsers = document.getElementById('navItemUsers');
                if (navItemUsers) {
                    navItemUsers.classList.toggle('hidden', !isSuper);
                }

                const usersView = document.getElementById('usersView');
                const currentView = document.documentElement.getAttribute('data-current-view') ||
                    (window.dashboard && window.dashboard.currentView);
                if (usersView && isSuper && currentView === 'users' && usersView.children.length === 0) {
                    this.render(usersView);
                }
            };

            window.addEventListener('auth-changed', checkAndRender);
            window.addEventListener('auth-ready', checkAndRender);

            if (window.supabaseClient?.auth?.onAuthStateChange) {
                try {
                    window.supabaseClient.auth.onAuthStateChange(() => {
                        setTimeout(checkAndRender, 60);
                    });
                } catch (e) {}
            }

            if (typeof window !== 'undefined' && window.location) {
                const urlParams = new URLSearchParams(window.location.search);
                if (urlParams.get('view') === 'help' || urlParams.get('view') === 'users') {
                    let attempts = 0;
                    const interval = setInterval(() => {
                        attempts++;
                        checkAndRender();
                        if (this.isSuperAdmin() || attempts > 15) {
                            clearInterval(interval);
                        }
                    }, 350);
                }
            }
        }

        /**
         * Conecta el buscador global existente (#searchInput) con este módulo
         */
        initGlobalSearch() {
            if (this._globalSearchBound) return;

            const bindSearch = () => {
                const searchInput = document.getElementById('searchInput');
                if (searchInput && !this._globalSearchBound) {
                    this._globalSearchBound = true;
                    searchInput.addEventListener('input', (e) => {
                        const currentView = document.documentElement.getAttribute('data-current-view') || 
                                            (window.dashboard && window.dashboard.currentView);
                        if ((currentView === 'users' || currentView === 'help') && this.isSuperAdmin()) {
                            this.handleSearch(e.target.value);
                        }
                    });
                }
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', bindSearch);
            } else {
                bindSearch();
            }
        }

        /**
         * Muestra una notificación snackbar sin bloqueo modal
         */
        notify(message, type = 'info', timeout = 3000) {
            if (window.utils?.showToast) {
                window.utils.showToast(message, type, timeout);
            } else if (window.showToast) {
                window.showToast(message, type);
            } else {
                console.log(`[Toast ${type}]`, message);
            }
        }

        /**
         * Determina si el idioma activo es inglés
         */
        isEnglish() {
            return Boolean(window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en');
        }

        /**
         * Verifica si el usuario actual es el Super Administrador
         */
        isSuperAdmin() {
            const authEmail = (
                window.authManager?.currentUser?.email ||
                window.authManager?.session?.user?.email ||
                ''
            ).toLowerCase().trim();
            return authEmail === this.SUPER_ADMIN_EMAIL;
        }

        /**
         * Renderiza el contenedor principal en la vista de configuración/help
         * Tarjeta completamente blanca sin difuminados, acentos verdes Material 3.
         */
        async render(container) {
            if (!container) return;

            const adminCard = document.getElementById('superadmin-users-card') || container.closest('#superadmin-users-card');

            // Restricción estricta de seguridad en cliente
            if (!this.isSuperAdmin()) {
                container.innerHTML = '';
                if (adminCard) adminCard.style.display = 'none';
                return;
            }

            if (adminCard) adminCard.style.display = 'flex';

            const isEn = this.isEnglish();

            container.innerHTML = `
                <div class="admin-m3-section" style="position: relative; display: flex; flex-direction: column; gap: 16px;">
                    <!-- Estilos para Carrusel de Métricas M3 (Móvil) y Grid (Desktop) -->
                    <style>
                        .admin-metrics-carousel-wrapper {
                            position: relative;
                            margin-bottom: 20px;
                        }
                        .admin-metrics-carousel-track {
                            display: flex;
                            gap: 12px;
                            overflow-x: auto;
                            scroll-snap-type: x mandatory;
                            scroll-behavior: smooth;
                            -webkit-overflow-scrolling: touch;
                            padding: 4px 2px 8px 2px;
                            scrollbar-width: none;
                        }
                        .admin-metrics-carousel-track::-webkit-scrollbar {
                            display: none;
                        }
                        .admin-metric-card {
                            flex: 0 0 76%;
                            min-width: 200px;
                            max-width: 280px;
                            scroll-snap-align: start;
                            background: #FFFFFF;
                            border: 1px solid #E2E8F0;
                            border-radius: 18px;
                            padding: 16px;
                            display: flex;
                            align-items: center;
                            gap: 14px;
                            box-shadow: 0 2px 8px rgba(0,0,0,0.02);
                            transition: transform 0.2s, box-shadow 0.2s;
                            box-sizing: border-box;
                        }
                        .admin-metric-card:hover {
                            transform: translateY(-2px);
                            box-shadow: 0 6px 14px rgba(0,0,0,0.05);
                        }
                        @media (min-width: 640px) {
                            .admin-metrics-carousel-track {
                                display: grid !important;
                                grid-template-columns: repeat(3, 1fr) !important;
                                overflow-x: visible !important;
                                padding-bottom: 0 !important;
                            }
                            .admin-metric-card {
                                flex: 1 1 0 !important;
                                max-width: none !important;
                                min-width: 0 !important;
                            }
                            .admin-metrics-carousel-dots {
                                display: none !important;
                            }
                        }
                        .admin-metrics-carousel-dots {
                            display: flex;
                            justify-content: center;
                            align-items: center;
                            gap: 6px;
                            margin-top: 6px;
                        }
                        .admin-metrics-dot {
                            width: 7px;
                            height: 7px;
                            border-radius: 50%;
                            background: #CBD5E1;
                            transition: all 0.25s ease;
                            cursor: pointer;
                        }
                        .admin-metrics-dot.active {
                            width: 20px;
                            border-radius: 10px;
                            background: #10B981;
                        }

                        /* Modal (PC) y Bottom Sheet (Móvil) M3 Expressive para Detalle de Usuario */
                        .admin-detail-backdrop {
                            position: fixed;
                            inset: 0;
                            background: rgba(15, 23, 42, 0.45);
                            backdrop-filter: blur(4px);
                            -webkit-backdrop-filter: blur(4px);
                            z-index: 99999;
                            display: flex;
                            opacity: 0;
                            pointer-events: none;
                            transition: opacity 0.3s ease;
                        }
                        .admin-detail-sheet {
                            background: var(--surface, #FFFFFF);
                            box-sizing: border-box;
                            overflow-y: auto;
                            -webkit-overflow-scrolling: touch;
                            font-family: var(--font-display, 'Poppins', sans-serif);
                            will-change: transform, opacity;
                        }

                        /* Desktop: Modal Card centrado */
                        @media (min-width: 641px) {
                            .admin-detail-backdrop {
                                align-items: center;
                                justify-content: center;
                                padding: 24px;
                            }
                            .admin-detail-sheet {
                                border-radius: var(--radius-xl, 28px);
                                max-width: 520px;
                                width: 100%;
                                max-height: 90vh;
                                box-shadow: var(--shadow-lg, 0 25px 60px -15px rgba(0, 0, 0, 0.3));
                                border: 1px solid var(--border, rgba(226, 232, 240, 0.8));
                                transform: scale(0.95) translateY(16px);
                                transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
                            }
                            .admin-sheet-drag-handle {
                                display: none !important;
                            }
                            .admin-sheet-header {
                                border-radius: var(--radius-xl, 28px) var(--radius-xl, 28px) 0 0;
                                padding: 22px 24px 18px 24px;
                            }
                            .admin-sheet-body {
                                padding: 22px 24px 24px 24px;
                                display: flex;
                                flex-direction: column;
                                gap: 14px;
                            }
                            .admin-sheet-status-card {
                                padding: 14px 16px;
                                border-radius: 16px;
                            }
                            .admin-sheet-tech-card {
                                padding: 18px;
                                border-radius: 18px;
                                gap: 12px;
                            }
                            .admin-sheet-action-btn {
                                padding: 13px 20px;
                                border-radius: 16px;
                                font-size: 13.5px;
                            }
                        }

                        /* Móvil: Material 3 Expressive Full-Height Bottom Sheet */
                        @media (max-width: 768px) {
                            .admin-detail-backdrop {
                                align-items: flex-end;
                                justify-content: center;
                                padding: 0;
                            }
                            .admin-detail-sheet {
                                width: 100% !important;
                                max-width: 100% !important;
                                height: 100dvh !important;
                                max-height: 100dvh !important;
                                border-radius: 0 !important;
                                box-shadow: none !important;
                                border: none !important;
                                transform: translateY(0);
                                transition: height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1);
                                padding-top: 0 !important;
                                padding-bottom: max(16px, env(safe-area-inset-bottom));
                                overscroll-behavior: contain;
                                overflow-y: auto !important;
                                overflow-x: hidden !important;
                                touch-action: pan-y;
                                box-sizing: border-box !important;
                            }
                            .admin-detail-sheet .admin-sheet-header {
                                padding-top: max(18px, calc(env(safe-area-inset-top) + 12px)) !important;
                                margin-top: 0 !important;
                                width: 100% !important;
                                box-sizing: border-box !important;
                            }
                            .admin-detail-sheet.is-expanded {
                                height: 100dvh !important;
                                max-height: 100dvh !important;
                            }
                            .admin-sheet-drag-handle {
                                display: none !important;
                                transition: background 0.2s, transform 0.15s;
                            }
                            .admin-sheet-drag-handle:active {
                                background: #94A3B8;
                                transform: scaleX(1.2);
                            }
                            .admin-sheet-header {
                                border-radius: 28px 28px 0 0 !important;
                                padding: 12px 18px 10px 18px !important;
                            }
                            .admin-sheet-header .admin-user-avatar {
                                width: 44px !important;
                                height: 44px !important;
                                border-radius: 14px !important;
                                font-size: 16px !important;
                            }
                            .admin-sheet-header h3 {
                                font-size: 15.5px !important;
                            }
                            .admin-sheet-header .admin-user-email {
                                font-size: 12px !important;
                            }
                            .admin-sheet-body {
                                padding: 12px 16px 14px 16px !important;
                                display: flex;
                                flex-direction: column;
                                gap: 10px !important;
                            }
                            .admin-sheet-status-card {
                                padding: 10px 14px !important;
                                border-radius: 14px !important;
                            }
                            .admin-sheet-tech-card {
                                padding: 11px 13px !important;
                                border-radius: 14px !important;
                                gap: 7px !important;
                            }
                            .admin-sheet-action-btn {
                                padding: 11px 16px !important;
                                border-radius: 14px !important;
                                font-size: 12.5px !important;
                        }
                    </style>

                    <!-- Header Gestión de Usuarios (Sin icono, botón en esquina superior derecha) -->
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 20px;">
                        <div style="flex: 1; min-width: 0;">
                            <h3 style="margin: 0; font-size: 18px; font-weight: 800; color: #064E3B; letter-spacing: -0.02em;">
                                ${isEn ? 'User Management' : 'Gestión de Usuarios'}
                            </h3>
                            <p style="margin: 4px 0 0 0; font-size: 12.5px; color: #64748B; line-height: 1.35;">
                                ${isEn 
                                    ? 'Global account control, authorization, and database management.' 
                                    : 'Control global de cuentas, autorización de accesos y gestión de la base de datos.'}
                            </p>
                        </div>

                        <!-- Botón de Refrescar en la esquina superior derecha -->
                        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                            <button type="button" id="btn-admin-refresh-users" onclick="window.adminUsersManager.loadUsers(true)" style="
                                padding: 7px 13px;
                                background: rgba(255, 255, 255, 0.95);
                                border: 1px solid #E2E8F0;
                                border-radius: 12px;
                                font-size: 12px;
                                font-weight: 600;
                                color: #059669;
                                cursor: pointer;
                                display: flex;
                                align-items: center;
                                gap: 5px;
                                box-shadow: 0 2px 6px rgba(0,0,0,0.03);
                                transition: all 0.2s;
                                white-space: nowrap;
                            " onmouseover="this.style.background='#ECFDF5'" onmouseout="this.style.background='rgba(255, 255, 255, 0.95)'">
                                <span class="material-symbols-outlined" style="font-size: 17px;">refresh</span>
                                <span>${isEn ? 'Refresh' : 'Actualizar'}</span>
                            </button>
                        </div>
                    </div>

                    <!-- Lista de Usuarios M3 -->
                    <div id="admin-users-list" style="
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        max-height: 480px;
                        overflow-y: auto;
                        padding-right: 4px;
                    ">
                        ${window.utils && window.utils.getSkeletonHtml ? window.utils.getSkeletonHtml('users', 4) : ''}
                    </div>

                </div>

                <!-- Modal (PC) / Bottom Sheet (Móvil) de Detalle de Usuario M3 Expressive -->
                <div id="admin-user-detail-modal" class="admin-detail-backdrop hidden" 
                    onclick="if(event.target===this) window.adminUsersManager.closeUserModal()">
                    <div id="admin-user-detail-card" class="admin-detail-sheet">
                        <!-- Contenido dinámico del detalle -->
                    </div>
                </div>
            `;

            this.initGlobalSearch();
            // Optimización de caché en memoria:
            if (this.users && this.users.length > 0) {
                this.applyFilter();
                this.renderMetrics();
                this.renderList();
            } else {
                await this.loadUsers(false);
            }
        }

                /**
         * Carga la lista de usuarios desde Supabase
         */
        async loadUsers(showFeedback = false) {
            if (this.isLoading) return;
            this.isLoading = true;

            const isEn = this.isEnglish();
            const listEl = document.getElementById('admin-users-list');
            if (listEl && showFeedback) {
                listEl.innerHTML = `
                    <div style="text-align: center; padding: 40px; color: #64748B;">
                        <span class="material-symbols-outlined" style="font-size: 32px; color: #10B981; animation: spin 1s linear infinite;">sync</span>
                        <p style="margin: 8px 0 0 0; font-size: 13.5px; font-weight: 600;">
                            ${isEn ? 'Synchronizing users...' : 'Sincronizando usuarios...'}
                        </p>
                    </div>
                `;
            }

            try {
                let usersData = null;
                const { data: rpcData, error: rpcError } = await window.supabaseClient.rpc('admin_get_all_users');

                if (!rpcError && Array.isArray(rpcData)) {
                    usersData = rpcData;
                } else {
                    const { data: selectData, error: selectError } = await window.supabaseClient
                        .from('users')
                        .select('*')
                        .order('created_at', { ascending: false });

                    if (selectError) throw selectError;
                    usersData = selectData || [];
                }

                this.users = usersData.map(u => ({
                    ...u,
                    is_active: u.is_active !== false,
                    can_access_suppliers: u.can_access_suppliers === true,
                    suppliers_mode: u.suppliers_mode || 'shared'
                }));

                this.applyFilter();
                this.renderMetrics();
                this.renderList();

                if (showFeedback) {
                    const toastMsg = isEn 
                        ? `✅ ${this.users.length} users synchronized`
                        : `✅ ${this.users.length} usuarios sincronizados`;
                    this.notify(toastMsg, 'success', 2000);
                }
            } catch (err) {
                console.error('❌ Error al cargar usuarios para Super Admin:', err);
                if (listEl) {
                    listEl.innerHTML = `
                        <div style="text-align: center; padding: 30px; background: #FEF2F2; border-radius: 16px; border: 1px solid #FEE2E2;">
                            <span class="material-symbols-outlined" style="font-size: 32px; color: #EF4444;">error</span>
                            <p style="margin: 6px 0 0 0; font-size: 13.5px; font-weight: 700; color: #991B1B;">
                                ${isEn ? 'Error fetching users' : 'Error al obtener usuarios'}
                            </p>
                            <p style="margin: 4px 0 0 0; font-size: 12px; color: #B91C1C;">
                                ${err.message || (isEn ? 'Verify your connection and permissions.' : 'Verifica tu conexión y permisos.')}
                            </p>
                        </div>
                    `;
                }
            } finally {
                this.isLoading = false;
            }
        }

        /**
         * Renderiza tarjetas de métricas en verde M3
         */
        renderMetrics() {
            const metricsEl = document.getElementById('admin-users-metrics');
            if (!metricsEl) return;

            const isEn = this.isEnglish();
            const total = this.users.length;
            const activos = this.users.filter(u => u.is_active).length;
            const inactivos = total - activos;

            metricsEl.innerHTML = `
                <!-- Total Usuarios -->
                <div style="display: flex; align-items: center; justify-content: center; text-align: center; flex-direction: column; padding: 4px;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 18px; color: #10B981;">group</span>
                        <span style="font-size: 20px; font-weight: 800; color: #1E293B; line-height: 1;">${total}</span>
                    </div>
                    <span style="font-size: 11.5px; font-weight: 600; color: #64748B; margin-top: 4px;">${isEn ? 'Users' : 'Usuarios'}</span>
                </div>

                <!-- Activos -->
                <div style="display: flex; align-items: center; justify-content: center; text-align: center; flex-direction: column; padding: 4px; border-left: 1px solid #E2E8F0; border-right: 1px solid #E2E8F0;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 18px; color: #059669;">check_circle</span>
                        <span style="font-size: 20px; font-weight: 800; color: #047857; line-height: 1;">${activos}</span>
                    </div>
                    <span style="font-size: 11.5px; font-weight: 600; color: #047857; margin-top: 4px;">${isEn ? 'Active' : 'Activos'}</span>
                </div>

                <!-- Bloqueados -->
                <div style="display: flex; align-items: center; justify-content: center; text-align: center; flex-direction: column; padding: 4px;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="material-symbols-outlined" style="font-size: 18px; color: #EF4444;">block</span>
                        <span style="font-size: 20px; font-weight: 800; color: #B91C1C; line-height: 1;">${inactivos}</span>
                    </div>
                    <span style="font-size: 11.5px; font-weight: 600; color: #B91C1C; margin-top: 4px;">${isEn ? 'Blocked' : 'Bloqueados'}</span>
                </div>
            `;
        }

        /**
         * Inicializa eventos de scroll para actualizar los puntos del carrusel de métricas en móvil
         */
        setupMetricsCarousel() {
            const track = document.getElementById('admin-users-metrics');
            const dots = document.querySelectorAll('.admin-metrics-dot');
            if (!track || !dots.length) return;

            if (this._carouselScrollHandler) {
                track.removeEventListener('scroll', this._carouselScrollHandler);
            }

            this._carouselScrollHandler = () => {
                const scrollLeft = track.scrollLeft;
                const card = track.querySelector('.admin-metric-card');
                const cardWidth = card ? card.offsetWidth + 12 : 210;
                const activeIndex = Math.min(dots.length - 1, Math.max(0, Math.round(scrollLeft / cardWidth)));
                dots.forEach((dot, idx) => {
                    if (idx === activeIndex) {
                        dot.classList.add('active');
                    } else {
                        dot.classList.remove('active');
                    }
                });
            };

            track.addEventListener('scroll', this._carouselScrollHandler, { passive: true });
        }

        /**
         * Desplaza el carrusel de métricas a la tarjeta seleccionada
         */
        scrollToMetricCard(index) {
            const track = document.getElementById('admin-users-metrics');
            if (!track) return;
            const cards = track.querySelectorAll('.admin-metric-card');
            if (cards[index]) {
                cards[index].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
            }
        }

        /**
         * Maneja la búsqueda conectada al buscador global (#searchInput)
         */
        handleSearch(val) {
            this.searchQuery = (val || '').toLowerCase().trim();
            this.applyFilter();
            this.renderList();
        }

        clearSearch() {
            this.searchQuery = '';
            const searchInput = document.getElementById('searchInput');
            if (searchInput) searchInput.value = '';
            this.applyFilter();
            this.renderList();
        }

        applyFilter() {
            if (!this.searchQuery) {
                this.filteredUsers = [...this.users];
                return;
            }
            this.filteredUsers = this.users.filter(u => {
                const name = `${u.first_name || ''} ${u.last_name || ''}`.toLowerCase();
                const email = (u.email || '').toLowerCase();
                return name.includes(this.searchQuery) || email.includes(this.searchQuery);
            });
        }

        /**
         * Renderiza la lista de tarjetas M3 de usuarios
         */
        renderList() {
            const listEl = document.getElementById('admin-users-list');
            if (!listEl) return;

            const isEn = this.isEnglish();

            if (this.filteredUsers.length === 0) {
                listEl.innerHTML = `
                    <div style="text-align: center; padding: 36px; background: #F8FAFC; border-radius: 16px; border: 1px dashed #CBD5E1;">
                        <span class="material-symbols-outlined" style="font-size: 32px; color: #94A3B8;">search_off</span>
                        <p style="margin: 6px 0 0 0; font-size: 13.5px; font-weight: 600; color: #64748B;">
                            ${isEn ? 'No matching users found' : 'No se encontraron usuarios coincidentes'}
                        </p>
                    </div>
                `;
                return;
            }

            listEl.innerHTML = this.filteredUsers.map(user => {
                const isSuperAdminUser = (user.email || '').toLowerCase().trim() === this.SUPER_ADMIN_EMAIL;
                const initials = ((user.first_name?.[0] || '') + (user.last_name?.[0] || '')).toUpperCase() || 'U';
                const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || (isEn ? 'No Name' : 'Sin Nombre');
                const createdDate = user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, {
                    year: 'numeric', month: 'short', day: 'numeric'
                }) : (isEn ? 'Unrecorded date' : 'Fecha no registrada');

                const statusColor = user.is_active ? '#10B981' : '#EF4444';
                const statusBg = user.is_active ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)';
                const statusText = user.is_active 
                    ? (isEn ? 'Active' : 'Activo') 
                    : (isEn ? 'Blocked' : 'Bloqueado');
                const statusBorder = user.is_active ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)';

                return `
                    <div class="admin-user-card" onclick="window.adminUsersManager.openUserModal('${user.id}')" style="
                        background: #FFFFFF;
                        border: 1px solid #E2E8F0;
                        border-radius: 18px;
                        padding: 14px 18px;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 14px;
                        cursor: pointer;
                        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                        box-shadow: 0 2px 6px rgba(0,0,0,0.015);
                    "
                    onmouseover="this.style.borderColor='#10B981'; this.style.transform='translateY(-2px)'; this.style.boxShadow='0 8px 20px rgba(16, 185, 129, 0.08)';"
                    onmouseout="this.style.borderColor='#E2E8F0'; this.style.transform='translateY(0)'; this.style.boxShadow='0 2px 6px rgba(0,0,0,0.015)';"
                    >
                        <div style="display: flex; align-items: center; gap: 14px; min-width: 0;">
                            <!-- Avatar verde M3 -->
                            <div style="
                                width: 44px;
                                height: 44px;
                                border-radius: 14px;
                                background: linear-gradient(135deg, #10B981, #059669);
                                color: white;
                                font-size: 15px;
                                font-weight: 800;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                overflow: hidden;
                            ">
                                ${user.avatar_url ? `<img src="${user.avatar_url}" style="width: 100%; height: 100%; object-fit: cover;">` : (isSuperAdminUser ? '<span class="material-symbols-outlined" style="font-size: 24px;">shield_person</span>' : initials)}
                            </div>

                            <!-- Información principal -->
                            <div style="min-width: 0;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <div style="
                                        font-size: 14.5px;
                                        font-weight: 700;
                                        color: #1E293B;
                                        white-space: nowrap;
                                        overflow: hidden;
                                        text-overflow: ellipsis;
                                    ">
                                        ${fullName}
                                    </div>
                                    ${isSuperAdminUser ? `
                                        <span title="Super Admin" style="
                                            background: linear-gradient(135deg, #10B981, #059669);
                                            color: #FFFFFF;
                                            width: 20px;
                                            height: 20px;
                                            border-radius: 6px;
                                            display: inline-flex;
                                            align-items: center;
                                            justify-content: center;
                                            flex-shrink: 0;
                                            box-shadow: 0 2px 5px rgba(16, 185, 129, 0.3);
                                        ">
                                            <span class="material-symbols-outlined" style="font-size: 13px;">shield_person</span>
                                        </span>
                                    ` : ''}
                                </div>
                                <div style="
                                    font-size: 12.5px;
                                    color: #64748B;
                                    white-space: nowrap;
                                    overflow: hidden;
                                    text-overflow: ellipsis;
                                    margin-top: 2px;
                                ">
                                    ${user.email}
                                </div>
                            </div>
                        </div>

                        <!-- Estado y Flecha -->
                        <div style="display: flex; align-items: center; gap: 12px; flex-shrink: 0;">
                            <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end;">
                                     <span style="
                                        background: ${statusBg};
                                        color: ${statusColor};
                                        border: 1px solid ${statusBorder};
                                        font-size: 11px;
                                        font-weight: 700;
                                        padding: 2.5px 10px;
                                        border-radius: 100px;
                                        display: inline-flex;
                                        align-items: center;
                                        gap: 4px;
                                    ">
                                        <span style="width: 6px; height: 6px; border-radius: 50%; background: ${statusColor};"></span>
                                        ${statusText}
                                    </span>
                                </div>
                                <span style="font-size: 11px; color: #94A3B8;">
                                    ${isEn ? 'Registered:' : 'Registrado:'} ${createdDate}
                                </span>
                            </div>

                            <span class="material-symbols-outlined" style="font-size: 20px; color: #CBD5E1;">
                                chevron_right
                            </span>
                        </div>
                    </div>
                `;
            }).join('');
        }

        /**
         * Carga de forma asíncrona y exacta el conteo real de notas y recetas del usuario
         */
        async loadUserStats(user) {
            if (!user) return;
            const targetUserId = user.auth_user_id || user.id;
            const profileId = user.id;

            let notesCount = 0;
            // 1. Revisar caché local en localStorage (útil para el admin actual)
            try {
                const cachedRaw = localStorage.getItem(`pantry_notes_cache_${targetUserId}`) || 
                                  localStorage.getItem(`pantry_notes_cache_${profileId}`);
                if (cachedRaw) {
                    const parsed = JSON.parse(cachedRaw);
                    if (Array.isArray(parsed)) {
                        notesCount = parsed.length;
                    }
                }
            } catch (_) {}

            // 2. Consultar conteo exacto en Supabase para 'notes'
            try {
                const { count, error } = await window.supabaseClient
                    .from('notes')
                    .select('*', { count: 'exact', head: true })
                    .or(`user_id.eq.${targetUserId},user_id.eq.${profileId}`);

                if (!error && typeof count === 'number') {
                    notesCount = Math.max(notesCount, count);
                }
            } catch (_) {}

            user.notes_count = notesCount;

            // 3. Consultar conteo exacto en Supabase para 'recipes'
            let recipesCount = 0;
            try {
                const { count, error } = await window.supabaseClient
                    .from('recipes')
                    .select('*', { count: 'exact', head: true })
                    .or(`user_id.eq.${targetUserId},user_id.eq.${profileId}`);

                if (!error && typeof count === 'number') {
                    recipesCount = count;
                }
            } catch (_) {}

            user.recipes_count = recipesCount;

            // Actualizar elementos en el DOM si el modal está abierto para este usuario
            const recEl = document.getElementById(`user-recipes-count-${user.id}`);
            if (recEl) recEl.textContent = user.recipes_count;
            const noteEl = document.getElementById(`user-notes-count-${user.id}`);
            if (noteEl) noteEl.textContent = user.notes_count;
        }

        /**
         * Abre el Modal con la información detallada del usuario y opciones de control de acceso
         */
        openUserModal(userId) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;
            this.selectedUser = user;

            const isEn = this.isEnglish();
            const modal = document.getElementById('admin-user-detail-modal');
            const card = document.getElementById('admin-user-detail-card');
            if (!modal || !card) return;

            const isSuperAdminUser = (user.email || '').toLowerCase().trim() === this.SUPER_ADMIN_EMAIL;
            const initials = ((user.first_name?.[0] || '') + (user.last_name?.[0] || '')).toUpperCase() || 'U';
            const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || (isEn ? 'No Name' : 'Sin Nombre');
            const createdDate = user.created_at ? new Date(user.created_at).toLocaleString() : (isEn ? 'Unrecorded' : 'No registrado');
            const updatedDate = user.updated_at ? new Date(user.updated_at).toLocaleString() : (isEn ? 'Unrecorded' : 'No registrado');

            const statusBg = user.is_active ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)';
            const statusTextColor = user.is_active ? '#047857' : '#B91C1C';
            const statusText = user.is_active 
                ? (isEn ? 'Access Granted (Active)' : 'Acceso Permitido (Activo)') 
                : (isEn ? 'Access Revoked (Blocked)' : 'Acceso Revocado (Bloqueado)');
            const statusIcon = user.is_active ? 'check_circle' : 'block';

            card.innerHTML = `
                <!-- Drag Handle para Mobile Bottom Sheet M3 Expressive -->
                <div class="admin-sheet-drag-handle" onclick="window.adminUsersManager.toggleSheetExpand()" title="Deslizar o tocar para expandir"></div>

                <!-- Cabecera del modal / bottom sheet en verde M3 -->
                <div class="admin-sheet-header" style="
                    border-bottom: 1px solid #E2E8F0;
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    background: linear-gradient(135deg, #F8FAFC 0%, #ECFDF5 100%);
                ">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <div class="admin-user-avatar" style="
                            width: 50px;
                            height: 50px;
                            border-radius: 16px;
                            background: linear-gradient(135deg, #10B981, #059669);
                            color: white;
                            font-size: 18px;
                            font-weight: 800;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25);
                            overflow: hidden;
                            flex-shrink: 0;
                        ">
                            ${user.avatar_url ? `<img src="${user.avatar_url}" style="width: 100%; height: 100%; object-fit: cover;">` : (isSuperAdminUser ? '<span class="material-symbols-outlined" style="font-size: 26px;">shield_person</span>' : initials)}
                        </div>
                        <div>
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: #064E3B;">
                                    ${fullName}
                                </h3>
                                ${isSuperAdminUser ? `
                                    <span style="background: #059669; color: white; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 100px; display: inline-flex; align-items: center; gap: 3px;">
                                        <span class="material-symbols-outlined" style="font-size: 12px;">shield_person</span>
                                        Super Admin
                                    </span>
                                ` : ''}
                            </div>
                            <div class="admin-user-email" style="font-size: 13px; color: #64748B; margin-top: 2px; word-break: break-all;">
                                ${user.email}
                            </div>
                        </div>
                    </div>

                    <button type="button" onclick="window.adminUsersManager.closeUserModal()" style="
                        background: rgba(255,255,255,0.9);
                        border: 1px solid #CBD5E1;
                        border-radius: 50%;
                        width: 32px;
                        height: 32px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        color: #64748B;
                        cursor: pointer;
                        flex-shrink: 0;
                    ">
                        <span class="material-symbols-outlined" style="font-size: 18px;">close</span>
                    </button>
                </div>

                <!-- Cuerpo con Datos Completos del Usuario -->
                <div class="admin-sheet-body">
                    <!-- Ficha de Datos Técnicos M3 (Información de la Cuenta) -->
                    <div class="admin-sheet-tech-card" style="
                        background: #F8FAFC;
                        border: 1px solid #E2E8F0;
                        display: flex;
                        flex-direction: column;
                    ">
                        <div style="font-size: 11px; font-weight: 800; color: #047857; text-transform: uppercase; letter-spacing: 0.05em;">
                            ${isEn ? 'Account Information' : 'Información de la Cuenta'}
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                            <div>
                                <span style="font-size: 11px; color: #94A3B8;">${isEn ? 'Registration Date:' : 'Fecha de Registro:'}</span>
                                <div style="font-size: 12px; font-weight: 600; color: #1E293B;">
                                    ${createdDate}
                                </div>
                            </div>
                            <div>
                                <span style="font-size: 11px; color: #94A3B8;">${isEn ? 'Last Modified:' : 'Última Modificación:'}</span>
                                <div style="font-size: 12px; font-weight: 600; color: #1E293B;">
                                    ${updatedDate}
                                </div>
                            </div>
                        </div>

                        <!-- Conteo real de Recetas y Notas -->
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 2px;">
                            <div>
                                <span style="font-size: 11px; color: #94A3B8;">${isEn ? 'Created Recipes:' : 'Recetas Creadas:'}</span>
                                <button type="button"
                                    onclick="window.adminUsersManager.openUserRecipesSheet('${user.id}')"
                                    title="${isEn ? 'View user recipes (read-only)' : 'Ver recetas del usuario (solo lectura)'}"
                                    style="display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; padding: 3px 10px 3px 10px; border-radius: 9999px; border: 1px solid #BBF7D0; background: #ECFDF5; color: #059669; font-size: 13px; font-weight: 800; font-family: inherit; cursor: pointer; transition: transform 0.15s ease, background 0.15s ease;"
                                    onmousedown="this.style.transform='scale(0.95)'"
                                    onmouseup="this.style.transform='scale(1)'"
                                    onmouseleave="this.style.transform='scale(1)'">
                                    <span id="user-recipes-count-${user.id}">${user.recipes_count !== undefined ? user.recipes_count : (isEn ? 'Loading...' : 'Consultando...')}</span>
                                    <span class="material-symbols-outlined" style="font-size: 15px;">chevron_right</span>
                                </button>
                            </div>
                            <div>
                                <span style="font-size: 11px; color: #94A3B8;">${isEn ? 'Created Notes:' : 'Notas Creadas:'}</span>
                                <div id="user-notes-count-${user.id}" style="font-size: 13.5px; font-weight: 800; color: #059669;">
                                    ${user.notes_count !== undefined ? user.notes_count : (isEn ? 'Loading...' : 'Consultando...')}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Control de Acceso General a la App M3 Switch -->
                    <div style="
                        background: ${user.is_active ? '#F0FDF4' : '#FEF2F2'};
                        border: 1px solid ${user.is_active ? '#BBF7D0' : '#FECACA'};
                        border-radius: 18px;
                        padding: 14px 16px;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 14px;
                        transition: background-color 0.25s ease, border-color 0.25s ease;
                    ">
                        <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
                            <div style="
                                width: 40px;
                                height: 40px;
                                border-radius: 12px;
                                background: ${user.is_active ? '#DCFCE7' : '#FEE2E2'};
                                color: ${user.is_active ? '#047857' : '#DC2626'};
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                transition: all 0.25s ease;
                            ">
                                <span class="material-symbols-outlined" style="font-size: 22px;">${user.is_active ? 'check_circle' : 'block'}</span>
                            </div>
                            <div style="min-width: 0;">
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <span style="font-size: 13.5px; font-weight: 700; color: #1E293B;">
                                        ${isEn ? 'App Access' : 'Acceso a la Aplicación'}
                                    </span>
                                    <span style="
                                        font-size: 10px;
                                        font-weight: 800;
                                        padding: 1.5px 7px;
                                        border-radius: 100px;
                                        background: ${user.is_active ? '#DCFCE7' : '#FEE2E2'};
                                        color: ${user.is_active ? '#047857' : '#B91C1C'};
                                    ">
                                        ${user.is_active ? (isEn ? 'Active' : 'Activo') : (isEn ? 'Blocked' : 'Bloqueado')}
                                    </span>
                                </div>
                                <div style="font-size: 11.5px; color: #64748B; margin-top: 2px; line-height: 1.4;">
                                    ${user.is_active 
                                        ? (isEn ? 'Full access granted to use recipes, folders and notes.' : 'El usuario tiene acceso normal y completo a la aplicación.')
                                        : (isEn ? 'Access denied: user session is blocked and cannot use the app.' : 'Acceso denegado: el usuario no puede iniciar sesión ni usar la app.')}
                                </div>
                            </div>
                        </div>

                        <!-- Switch M3 Expressive para Acceso a la App -->
                        <div style="display: flex; align-items: center; flex-shrink: 0;">
                            ${isSuperAdminUser ? `
                                <span class="material-symbols-outlined" title="${isEn ? 'Super Admin Protected' : 'Super Admin Protegido'}" style="font-size: 20px; color: #10B981; padding: 6px;">lock</span>
                            ` : `
                                <label class="m3-switch" title="${user.is_active ? (isEn ? 'Click to revoke access' : 'Clic para revocar acceso') : (isEn ? 'Click to grant access' : 'Clic para conceder acceso')}">
                                    <input type="checkbox" id="switch-app-access-${user.id}" 
                                        ${user.is_active ? 'checked' : ''} 
                                        onchange="window.adminUsersManager.handleToggleAccess('${user.id}', this.checked)" />
                                    <span class="m3-switch-track">
                                        <span class="m3-switch-thumb">
                                            <span class="material-symbols-outlined">${user.is_active ? 'check' : 'close'}</span>
                                        </span>
                                    </span>
                                </label>
                            `}
                        </div>
                    </div>

                    <!-- Control de Acceso a Proveedores M3 Switch y Selector de Modo -->
                    <div style="
                        background: ${(isSuperAdminUser || user.can_access_suppliers) 
                            ? (user.suppliers_mode === 'empty' && !isSuperAdminUser ? '#F0F7FF' : '#F0FDF4') 
                            : '#F8FAFC'};
                        border: 1px solid ${(isSuperAdminUser || user.can_access_suppliers) 
                            ? (user.suppliers_mode === 'empty' && !isSuperAdminUser ? '#BFDBFE' : '#BBF7D0') 
                            : '#E2E8F0'};
                        border-radius: 18px;
                        padding: 14px 16px;
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        transition: background-color 0.25s ease, border-color 0.25s ease;
                    ">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 14px;">
                            <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
                                <div style="
                                    width: 40px;
                                    height: 40px;
                                    border-radius: 12px;
                                    background: ${(isSuperAdminUser || user.can_access_suppliers) 
                                        ? (user.suppliers_mode === 'empty' && !isSuperAdminUser ? '#DBEAFE' : '#DCFCE7') 
                                        : '#F1F5F9'};
                                    color: ${(isSuperAdminUser || user.can_access_suppliers) 
                                        ? (user.suppliers_mode === 'empty' && !isSuperAdminUser ? '#2563EB' : '#047857') 
                                        : '#64748B'};
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                    flex-shrink: 0;
                                    transition: all 0.25s ease;
                                ">
                                    <span class="material-symbols-outlined" style="font-size: 22px;">
                                        ${(user.suppliers_mode === 'empty' && !isSuperAdminUser) ? 'inventory_2' : 'local_shipping'}
                                    </span>
                                </div>
                                <div style="min-width: 0;">
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span style="font-size: 13.5px; font-weight: 700; color: #1E293B;">
                                            ${isEn ? 'Suppliers & Orders' : 'Módulo de Proveedores'}
                                        </span>
                                        ${isSuperAdminUser ? `
                                            <span style="
                                                font-size: 10px;
                                                font-weight: 800;
                                                padding: 1.5px 7px;
                                                border-radius: 100px;
                                                background: #DCFCE7;
                                                color: #047857;
                                            ">
                                                ${isEn ? 'Super Admin' : 'Super Admin'}
                                            </span>
                                        ` : ''}
                                    </div>
                                    <div style="font-size: 11.5px; color: #64748B; margin-top: 2px; line-height: 1.4;">
                                        ${isSuperAdminUser
                                            ? (isEn ? 'Full permanent access granted.' : 'Acceso total permanente por ser Super Administrador.')
                                            : (user.can_access_suppliers 
                                                ? (user.suppliers_mode === 'empty'
                                                    ? (isEn ? 'Empty module enabled: user creates and manages their own suppliers.' : 'Acceso activado con catálogo propio (módulo vacío e independiente).')
                                                    : (isEn ? 'Shared access enabled: user accesses your suppliers and catalog.' : 'Acceso activado compartiendo tus proveedores y catálogo.'))
                                                : (isEn ? 'Access disabled: hidden from user navigation.' : 'Acceso desactivado: el módulo está oculto en su menú.'))}
                                    </div>
                                </div>
                            </div>

                            <!-- Switch M3 Expressive -->
                            <div style="display: flex; align-items: center; flex-shrink: 0;">
                                ${isSuperAdminUser ? `
                                    <span class="material-symbols-outlined" title="${isEn ? 'Protected' : 'Protegido'}" style="font-size: 20px; color: #10B981; padding: 6px;">lock</span>
                                ` : `
                                    <label class="m3-switch" title="${user.can_access_suppliers ? (isEn ? 'Click to disable' : 'Clic para desactivar') : (isEn ? 'Click to enable' : 'Clic para activar')}">
                                        <input type="checkbox" id="switch-suppliers-access-${user.id}" 
                                            ${user.can_access_suppliers ? 'checked' : ''} 
                                            onchange="window.adminUsersManager.handleToggleSuppliersAccess('${user.id}', this.checked)" />
                                        <span class="m3-switch-track">
                                            <span class="m3-switch-thumb">
                                                <span class="material-symbols-outlined">${user.can_access_suppliers ? 'check' : 'close'}</span>
                                            </span>
                                        </span>
                                    </label>
                                `}
                            </div>
                        </div>

                        <!-- Selector M3 de Modo con Segmented Buttons (No Super Admin) -->
                        ${(!isSuperAdminUser && user.can_access_suppliers) ? `
                            <div style="
                                border-top: 1px dashed rgba(226, 232, 240, 0.9);
                                padding-top: 10px;
                                display: flex;
                                flex-direction: column;
                                gap: 8px;
                            ">
                                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                                    <span style="font-size: 11.5px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.03em;">
                                        ${isEn ? 'Operating Mode' : 'Modo de Operación'}
                                    </span>
                                    <span style="font-size: 11px; font-weight: 600; color: ${user.suppliers_mode === 'empty' ? '#2563EB' : '#059669'};">
                                        ${user.suppliers_mode === 'empty' 
                                            ? (isEn ? '● Independent Catalog' : '● Catálogo Independiente') 
                                            : (isEn ? '● Synced with Super User' : '● Sincronizado')}
                                    </span>
                                </div>
                                <div style="
                                    display: flex;
                                    background: #F1F5F9;
                                    border: 1px solid #E2E8F0;
                                    border-radius: 100px;
                                    padding: 3px;
                                    gap: 4px;
                                    width: 100%;
                                    box-sizing: border-box;
                                ">
                                    <button type="button" 
                                        onclick="window.adminUsersManager.handleSetSuppliersMode('${user.id}', 'shared')"
                                        style="
                                            flex: 1;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            gap: 6px;
                                            padding: 8px 12px;
                                            border-radius: 100px;
                                            border: none;
                                            font-family: var(--font-display, 'Poppins', sans-serif);
                                            font-size: 12px;
                                            font-weight: 700;
                                            cursor: pointer;
                                            transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                                            ${user.suppliers_mode !== 'empty' 
                                                ? 'background: #10B981; color: #FFFFFF; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28);' 
                                                : 'background: transparent; color: #64748B;'}
                                        ">
                                        <span class="material-symbols-outlined" style="font-size: 16px; ${user.suppliers_mode !== 'empty' ? 'color: #FFFFFF;' : 'color: #94A3B8;'}">group</span>
                                        <span>${isEn ? 'Shared Mode' : 'Modo Compartido'}</span>
                                    </button>
                                    <button type="button" 
                                        onclick="window.adminUsersManager.handleSetSuppliersMode('${user.id}', 'empty')"
                                        style="
                                            flex: 1;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            gap: 6px;
                                            padding: 8px 12px;
                                            border-radius: 100px;
                                            border: none;
                                            font-family: var(--font-display, 'Poppins', sans-serif);
                                            font-size: 12px;
                                            font-weight: 700;
                                            cursor: pointer;
                                            transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                                            ${user.suppliers_mode === 'empty' 
                                                ? 'background: #2563EB; color: #FFFFFF; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28);' 
                                                : 'background: transparent; color: #64748B;'}
                                        ">
                                        <span class="material-symbols-outlined" style="font-size: 16px; ${user.suppliers_mode === 'empty' ? 'color: #FFFFFF;' : 'color: #94A3B8;'}">inventory_2</span>
                                        <span>${isEn ? 'Empty Mode' : 'Modo Vacío'}</span>
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <!-- Control de Módulo: Tareas y Prep List -->
                    <div class="admin-sheet-tasks-config-card" style="
                        background: ${(isSuperAdminUser || user.can_access_tasks) 
                            ? (user.tasks_mode === 'isolated' && !isSuperAdminUser ? '#EFF6FF' : '#F0FDF4') 
                            : '#F8FAFC'};
                        border: 1px solid ${(isSuperAdminUser || user.can_access_tasks) 
                            ? (user.tasks_mode === 'isolated' && !isSuperAdminUser ? '#BFDBFE' : '#BBF7D0') 
                            : '#E2E8F0'};
                        border-radius: 18px;
                        padding: 14px 16px;
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        transition: background-color 0.25s ease, border-color 0.25s ease;
                    ">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 14px;">
                            <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
                                <div style="
                                    width: 40px;
                                    height: 40px;
                                    border-radius: 12px;
                                    background: ${(isSuperAdminUser || user.can_access_tasks) 
                                        ? (user.tasks_mode === 'isolated' && !isSuperAdminUser ? '#DBEAFE' : '#DCFCE7') 
                                        : '#F1F5F9'};
                                    color: ${(isSuperAdminUser || user.can_access_tasks) 
                                        ? (user.tasks_mode === 'isolated' && !isSuperAdminUser ? '#2563EB' : '#047857') 
                                        : '#64748B'};
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                    flex-shrink: 0;
                                    transition: all 0.25s ease;
                                ">
                                    <span class="material-symbols-outlined" style="font-size: 22px;">
                                        ${(user.tasks_mode === 'isolated' && !isSuperAdminUser) ? 'lock' : 'checklist'}
                                    </span>
                                </div>
                                <div style="min-width: 0;">
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span style="font-size: 13.5px; font-weight: 700; color: #1E293B;">
                                            ${isEn ? 'Daily Prep & To-Do Module' : 'Módulo Prep List & Tareas Diarias'}
                                        </span>
                                        ${isSuperAdminUser ? `
                                            <span style="
                                                font-size: 10px;
                                                font-weight: 800;
                                                padding: 1.5px 7px;
                                                border-radius: 100px;
                                                background: #DCFCE7;
                                                color: #047857;
                                            ">
                                                ${isEn ? 'Super Admin' : 'Super Admin'}
                                            </span>
                                        ` : ''}
                                    </div>
                                    <div style="font-size: 11.5px; color: #64748B; margin-top: 2px; line-height: 1.4;">
                                        ${isSuperAdminUser
                                            ? (isEn ? 'Full permanent access granted.' : 'Acceso total permanente por ser Super Administrador.')
                                            : (user.can_access_tasks 
                                                ? (user.tasks_mode === 'isolated'
                                                    ? (isEn ? 'Private module enabled: user has an independent empty prep list.' : 'Acceso activado con lista propia (módulo vacío e independiente).')
                                                    : (isEn ? 'Shared access enabled: tasks sync live with Super Admin.' : 'Acceso activado con sincronización en vivo con el Super Usuario.'))
                                                : (isEn ? 'Access disabled: hidden from user navigation.' : 'Acceso desactivado: el módulo está oculto en su menú.'))}
                                    </div>
                                </div>
                            </div>

                            <!-- Switch M3 Expressive -->
                            <div style="display: flex; align-items: center; flex-shrink: 0;">
                                ${isSuperAdminUser ? `
                                    <span class="material-symbols-outlined" title="${isEn ? 'Protected' : 'Protegido'}" style="font-size: 20px; color: #10B981; padding: 6px;">lock</span>
                                ` : `
                                    <label class="m3-switch" title="${user.can_access_tasks ? (isEn ? 'Click to disable' : 'Clic para desactivar') : (isEn ? 'Click to enable' : 'Clic para activar')}">
                                        <input type="checkbox" id="switch-tasks-access-${user.id}" 
                                            ${user.can_access_tasks ? 'checked' : ''} 
                                            onchange="window.adminUsersManager.handleToggleTasksAccess('${user.id}', this.checked)" />
                                        <span class="m3-switch-track">
                                            <span class="m3-switch-thumb">
                                                <span class="material-symbols-outlined">${user.can_access_tasks ? 'check' : 'close'}</span>
                                            </span>
                                        </span>
                                    </label>
                                `}
                            </div>
                        </div>

                        <!-- Selector M3 de Modo con Segmented Buttons (No Super Admin) -->
                        ${(!isSuperAdminUser && user.can_access_tasks) ? `
                            <div style="
                                border-top: 1px dashed rgba(226, 232, 240, 0.9);
                                padding-top: 10px;
                                display: flex;
                                flex-direction: column;
                                gap: 8px;
                            ">
                                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                                    <span style="font-size: 11.5px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.03em;">
                                        ${isEn ? 'Operating Mode' : 'Modo de Operación'}
                                    </span>
                                    <span style="font-size: 11px; font-weight: 600; color: ${user.tasks_mode === 'isolated' ? '#2563EB' : '#059669'};">
                                        ${user.tasks_mode === 'isolated' 
                                            ? (isEn ? '● Independent Prep List' : '● Lista Independiente') 
                                            : (isEn ? '● Synced with Super User' : '● Sincronizado')}
                                    </span>
                                </div>
                                <div style="
                                    display: flex;
                                    background: #F1F5F9;
                                    border: 1px solid #E2E8F0;
                                    border-radius: 100px;
                                    padding: 3px;
                                    gap: 4px;
                                    width: 100%;
                                    box-sizing: border-box;
                                ">
                                    <button type="button" 
                                        onclick="window.adminUsersManager.handleSetTasksMode('${user.id}', 'shared')"
                                        style="
                                            flex: 1;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            gap: 6px;
                                            padding: 8px 12px;
                                            border-radius: 100px;
                                            border: none;
                                            font-family: var(--font-display, 'Poppins', sans-serif);
                                            font-size: 12px;
                                            font-weight: 700;
                                            cursor: pointer;
                                            transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                                            ${user.tasks_mode !== 'isolated' 
                                                ? 'background: #10B981; color: #FFFFFF; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28);' 
                                                : 'background: transparent; color: #64748B;'}
                                        ">
                                        <span class="material-symbols-outlined" style="font-size: 16px; ${user.tasks_mode !== 'isolated' ? 'color: #FFFFFF;' : 'color: #94A3B8;'}">sync</span>
                                        <span>${isEn ? 'Shared Mode' : 'Modo Compartido'}</span>
                                    </button>
                                    <button type="button" 
                                        onclick="window.adminUsersManager.handleSetTasksMode('${user.id}', 'isolated')"
                                        style="
                                            flex: 1;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            gap: 6px;
                                            padding: 8px 12px;
                                            border-radius: 100px;
                                            border: none;
                                            font-family: var(--font-display, 'Poppins', sans-serif);
                                            font-size: 12px;
                                            font-weight: 700;
                                            cursor: pointer;
                                            transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                                            ${user.tasks_mode === 'isolated' 
                                                ? 'background: #2563EB; color: #FFFFFF; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28);' 
                                                : 'background: transparent; color: #64748B;'}
                                        ">
                                        <span class="material-symbols-outlined" style="font-size: 16px; ${user.tasks_mode === 'isolated' ? 'color: #FFFFFF;' : 'color: #94A3B8;'}">lock</span>
                                        <span>${isEn ? 'Empty Mode' : 'Modo Vacío'}</span>
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <!-- Panel de Acción: Restablecer Contraseña, Conceder / Revocar Acceso y Eliminación Definitiva -->
                    <div style="margin-top: 4px; display: flex; flex-direction: column; gap: 8px;">
                        
                        <!-- Botón Enviar Enlace para Restablecer Contraseña -->
                        <button type="button" id="btn-admin-reset-password" class="admin-sheet-action-btn" onclick="window.adminUsersManager.handleSendPasswordReset('${user.id}')" style="
                            width: 100%;
                            background: #EFF6FF;
                            color: #2563EB;
                            border: 1.5px solid rgba(37, 99, 235, 0.3);
                            font-weight: 700;
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            gap: 8px;
                            transition: all 0.2s;
                        "
                        onmouseover="this.style.background='#2563EB'; this.style.color='#FFFFFF';"
                        onmouseout="this.style.background='#EFF6FF'; this.style.color='#2563EB';"
                        >
                            <span class="material-symbols-outlined" style="font-size: 19px;">lock_reset</span>
                            <span>${isEn ? 'Send Password Reset Link' : 'Enviar Enlace para Restablecer Contraseña'}</span>
                        </button>
                        ${isSuperAdminUser ? `
                            <div style="
                                background: #F0FDF4;
                                border: 1px solid #BBF7D0;
                                border-radius: 14px;
                                padding: 12px;
                                text-align: center;
                                font-size: 12px;
                                color: #166534;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                gap: 6px;
                            ">
                                <span class="material-symbols-outlined" style="font-size: 18px; color: #10B981;">lock</span>
                                <span>${isEn ? 'Your Super Admin account is protected against revocation or deletion.' : 'Tu propia cuenta de Super Administrador está protegida contra revocación o eliminación.'}</span>
                            </div>
                        ` : `
                            <!-- Botón para Eliminar Usuario de la BD -->
                            <button type="button" id="btn-admin-delete-user" class="admin-sheet-action-btn" onclick="window.adminUsersManager.handleDeleteUser('${user.id}')" style="
                                width: 100%;
                                background: #FFF1F2;
                                color: #E11D48;
                                border: 1.5px solid rgba(225, 29, 72, 0.3);
                                font-weight: 700;
                                cursor: pointer;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                gap: 8px;
                                transition: all 0.2s;
                            "
                            onmouseover="this.style.background='#E11D48'; this.style.color='#FFFFFF';"
                            onmouseout="this.style.background='#FFF1F2'; this.style.color='#E11D48';"
                            >
                                <span class="material-symbols-outlined" style="font-size: 19px;">delete_forever</span>
                                <span>${isEn ? 'Permanently Delete User from DB' : 'Eliminar Usuario de la BD'}</span>
                            </button>
                        `}
                    </div>
                </div>
            `;

            const isMobile = window.matchMedia('(max-width: 640px)').matches;
            modal.classList.remove('hidden');
            modal.style.pointerEvents = 'auto';

            this._touchStartY = 0;
            this._touchDiffY = 0;
            this._isSheetExpanded = false;
            this._initialSheetHeight = 0;
            const smoothCurve = 'height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';

            if (isMobile) {
                card.classList.remove('is-expanded');
                card.style.height = 'auto';
                card.style.transform = 'translateY(100%)';
                card.style.transition = 'transform 0.38s cubic-bezier(0.1, 0.9, 0.2, 1)';
                modal.style.transition = 'opacity 0.28s ease';

                const measureBaseHeight = () => {
                    if (!this._isSheetExpanded && card.offsetHeight > 50) {
                        this._initialSheetHeight = card.offsetHeight;
                        card.style.height = `${this._initialSheetHeight}px`;
                    }
                };

                requestAnimationFrame(() => {
                    modal.style.opacity = '1';
                    card.style.transform = 'translateY(0)';
                    requestAnimationFrame(measureBaseHeight);
                    setTimeout(measureBaseHeight, 60);
                });
            } else {
                card.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
                modal.style.transition = 'opacity 0.3s ease';
                requestAnimationFrame(() => {
                    modal.style.opacity = '1';
                    card.style.transform = 'scale(1) translateY(0)';
                });
            }

            // Gestos táctiles de deslizamiento interactivo hacia arriba o abajo idénticos a los de las recetas
            if (!this._touchInitialized) {
                this._touchInitialized = true;

                card.addEventListener('touchstart', (e) => {
                    if (window.matchMedia('(max-width: 640px)').matches) {
                        this._touchStartY = e.touches[0].clientY;
                        this._touchDiffY = 0;
                        if (!this._initialSheetHeight && !this._isSheetExpanded) {
                            this._initialSheetHeight = card.offsetHeight || 380;
                        }
                    }
                }, { passive: true });

                card.addEventListener('touchmove', (e) => {
                    if (window.matchMedia('(max-width: 640px)').matches && this._touchStartY > 0) {
                        this._touchDiffY = e.touches[0].clientY - this._touchStartY;
                        if (!this._initialSheetHeight && !this._isSheetExpanded) {
                            this._initialSheetHeight = card.offsetHeight || 380;
                        }

                        if (!this._isSheetExpanded) {
                            if (this._touchDiffY < 0) {
                                // Jalando hacia arriba: sube dinámicamente hacia 92vh
                                const targetH = Math.min(window.innerHeight * 0.92, this._initialSheetHeight - this._touchDiffY);
                                card.style.transition = 'none';
                                card.style.height = `${targetH}px`;
                                card.style.transform = 'translateY(0)';
                            } else {
                                // Jalando hacia abajo: se desliza hacia abajo
                                card.style.transition = 'none';
                                card.style.transform = `translateY(${this._touchDiffY}px)`;
                            }
                        } else {
                            // Si ya está expandido y está arriba del scroll, contraer hacia abajo dinámicamente
                            if (card.scrollTop <= 2 && this._touchDiffY > 0) {
                                const startH = window.innerHeight * 0.92;
                                const targetH = Math.max(this._initialSheetHeight, startH - this._touchDiffY);
                                card.style.transition = 'none';
                                card.style.height = `${targetH}px`;
                                card.style.transform = 'translateY(0)';
                            }
                        }
                    }
                }, { passive: true });

                card.addEventListener('touchend', () => {
                    if (window.matchMedia('(max-width: 640px)').matches && this._touchStartY > 0) {
                        if (!this._initialSheetHeight && !this._isSheetExpanded) {
                            this._initialSheetHeight = card.offsetHeight || 380;
                        }
                        card.style.transition = smoothCurve;
                        void card.offsetHeight; // Forzar reflow para aplicar transición en todos los navegadores

                        if (!this._isSheetExpanded) {
                            if (this._touchDiffY < -35) {
                                // Se jaló hacia arriba: expandir a pantalla casi completa (92vh) con transición suave
                                this._isSheetExpanded = true;
                                card.classList.add('is-expanded');
                                card.style.height = '92vh';
                                card.style.transform = 'translateY(0)';
                            } else if (this._touchDiffY > 80) {
                                // Deslizado hacia abajo: cerrar con animación suave
                                this.closeUserModal();
                            } else {
                                // Regresar suavemente a la altura inicial
                                card.style.height = `${this._initialSheetHeight}px`;
                                card.style.transform = 'translateY(0)';
                            }
                        } else {
                            if (this._touchDiffY > 40) {
                                // Se jaló hacia abajo: contraer suavemente a la altura normal (misma curva que al subir)
                                this._isSheetExpanded = false;
                                card.classList.remove('is-expanded');
                                card.style.height = `${this._initialSheetHeight}px`;
                                card.style.transform = 'translateY(0)';
                            } else {
                                // Regresar suavemente a expandido 92vh
                                card.style.height = '92vh';
                                card.style.transform = 'translateY(0)';
                            }
                        }
                        this._touchStartY = 0;
                        this._touchDiffY = 0;
                    }
                }, { passive: true });
            }

            // Disparar carga real de estadísticas (notas y recetas)
            this.loadUserStats(user);

                    }

        /**
         * Alterna o fuerza la expansión completa del Bottom Sheet hacia arriba en móvil con la curva de receta
         */
        toggleSheetExpand(forceExpand = null) {
            const card = document.getElementById('admin-user-detail-card');
            if (!card || !window.matchMedia('(max-width: 640px)').matches) return;
            const smoothCurve = 'height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)';
            if (!this._initialSheetHeight) this._initialSheetHeight = card.offsetHeight || 380;
            const shouldExpand = forceExpand !== null ? forceExpand : !this._isSheetExpanded;

            this._isSheetExpanded = shouldExpand;
            card.style.transition = smoothCurve;
            void card.offsetHeight; // Forzar reflow para asegurar animación suave
            card.classList.toggle('is-expanded', this._isSheetExpanded);
            if (this._isSheetExpanded) {
                card.style.height = '92vh';
            } else {
                card.style.height = `${this._initialSheetHeight}px`;
            }
            card.style.transform = 'translateY(0)';
        }

        /**
         * Cierra el modal / bottom sheet de detalle con animación orgánica
         */
        closeUserModal() {
            const modal = document.getElementById('admin-user-detail-modal');
            const card = document.getElementById('admin-user-detail-card');
            if (!modal || !card) return;

            const isMobile = window.matchMedia('(max-width: 640px)').matches;
            modal.style.transition = 'opacity 0.28s ease';
            modal.style.opacity = '0';
            modal.style.pointerEvents = 'none';

            if (isMobile) {
                card.style.transition = 'transform 0.32s cubic-bezier(0.4, 0, 1, 1), height 0.32s cubic-bezier(0.4, 0, 1, 1)';
                card.style.transform = 'translateY(100%)';
            } else {
                card.style.transition = 'transform 0.25s ease';
                card.style.transform = 'scale(0.95) translateY(12px)';
            }

            setTimeout(() => {
                modal.classList.add('hidden');
                card.classList.remove('is-expanded');
                card.style.height = '';
                this._isSheetExpanded = false;
                this._initialSheetHeight = 0;
            }, 320);
        }

        /**
         * Manejador para enviar enlace de recuperación de contraseña al correo del usuario
         */
        async handleSendPasswordReset(userId) {
            const user = this.users.find(u => u.id === userId);
            if (!user || !user.email) {
                const isEn = this.isEnglish();
                this.notify(isEn ? '⚠️ User has no valid email registered' : '⚠️ El usuario no tiene un correo válido registrado', 'error', 3000);
                return;
            }

            const isEn = this.isEnglish();
            const confirmMsg = isEn
                ? `Send password reset email to ${user.email}?`
                : `¿Enviar enlace para restablecer contraseña a ${user.email}?`;

            const actionBtn = isEn ? 'Send Email' : 'Enviar Correo';
            const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

            const doSend = async () => {
                await this._executeSendPasswordReset(userId);
            };

            const triggerAction = window.showActionToast || window.utils?.showActionToast;

            if (triggerAction) {
                triggerAction({
                    message: confirmMsg,
                    actionText: actionBtn,
                    cancelText: cancelBtn,
                    actionColor: '#2563EB',
                    type: 'info',
                    onConfirm: doSend
                });
            } else {
                await doSend();
            }
        }

        /**
         * Ejecuta el envío de restablecimiento de contraseña mediante Supabase Auth
         */
        async _executeSendPasswordReset(userId) {
            const user = this.users.find(u => u.id === userId);
            if (!user || !user.email) return;

            const isEn = this.isEnglish();
            const btn = document.getElementById('btn-admin-reset-password');
            const origHTML = btn ? btn.innerHTML : '';
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 18px; animation: spin 1s linear infinite;">sync</span> ${isEn ? 'Sending link...' : 'Enviando enlace...'}`;
            }

            try {
                const redirectUrl = window.location.origin + '/reset-password.html';
                const { error } = await window.supabaseClient.auth.resetPasswordForEmail(user.email, {
                    redirectTo: redirectUrl
                });

                if (error) throw error;

                const successMsg = isEn 
                    ? `📧 Reset link sent to ${user.email}` 
                    : `📧 Enlace de restablecimiento enviado a ${user.email}`;
                this.notify(successMsg, 'success', 3500);

            } catch (err) {
                console.error('❌ Error enviando reset de contraseña:', err);
                const errMsg = isEn 
                    ? `❌ Error sending reset email: ${err.message || 'Unknown error'}` 
                    : `❌ Error al enviar enlace: ${err.message || 'Error desconocido'}`;
                this.notify(errMsg, 'error', 4000);
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = origHTML;
                }
            }
        }

        /**
         * Cambia directamente el modo del módulo Proveedores mediante Segmented Buttons
         */
        async handleSetSuppliersMode(userId, mode) {
            const user = this.users.find(u => u.id === userId);
            if (user && user.suppliers_mode === mode) return;
            await this._executeToggleSuppliersAccess(userId, true, mode);
        }

        /**
         * Alterna directamente entre Modo Compartido y Modo Vacío para el módulo de Proveedores
         */
        async handleToggleSuppliersMode(userId, isShared) {
            const mode = isShared ? 'shared' : 'empty';
            await this.handleSetSuppliersMode(userId, mode);
        }

        /**
         * Manejador de confirmación para activar o desactivar acceso al módulo de proveedores
         */
        async handleToggleSuppliersAccess(userId, grantAccess) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();

            // Si se desea activar, activar directamente con el modo configurado (o 'shared' por defecto)
            if (grantAccess) {
                await this._executeToggleSuppliersAccess(userId, true, user.suppliers_mode || 'shared');
                return;
            }

            // Si se desea desactivar, pedir confirmación estándar (3 filas con usuario en verde)
            const confirmMsg = isEn
                ? `<div style="display:flex;flex-direction:column;gap:4px;"><div>Disable Suppliers access?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">The module will be hidden from their navigation.</div></div>`
                : `<div style="display:flex;flex-direction:column;gap:4px;"><div>¿Deseas desactivar el acceso a Proveedores?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">El módulo se ocultará de su navegación.</div></div>`;

            const actionBtn = isEn ? 'Disable Suppliers' : 'Desactivar Proveedores';
            const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

            const doExecution = async () => {
                await this._executeToggleSuppliersAccess(userId, false, user.suppliers_mode || 'shared');
            };

            const rollbackSwitch = () => {
                const switchEl = document.getElementById(`switch-suppliers-access-${userId}`);
                if (switchEl) {
                    const realState = Boolean(user.can_access_suppliers);
                    switchEl.checked = realState;
                    const icon = switchEl.parentElement?.querySelector('.m3-switch-thumb .material-symbols-outlined');
                    if (icon) icon.textContent = realState ? 'check' : 'close';
                }
            };

            // Mantener el switch en su estado real hasta que el usuario confirme
            rollbackSwitch();

            const triggerAction = window.showActionToast || window.utils?.showActionToast;

            if (triggerAction) {
                triggerAction({
                    message: confirmMsg,
                    actionText: actionBtn,
                    cancelText: cancelBtn,
                    actionColor: '#D97706',
                    type: 'warning',
                    onConfirm: doExecution,
                    onCancel: rollbackSwitch
                });
            } else {
                await doExecution();
            }
        }

        /**
         * Abre un modal/diálogo interactivo M3 Expressive para elegir el modo de acceso a Proveedores:
         * 1. Compartir Proveedores del Admin
         * 2. Módulo Vacío e Independiente (crear sus propios proveedores)
         */
        openSuppliersModeSelectorModal(userId, isEnabling = false) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const currentMode = user.suppliers_mode || 'shared';

            // Eliminar cualquier modal previo
            const oldOverlay = document.getElementById('suppliers-mode-modal-overlay');
            if (oldOverlay) oldOverlay.remove();

            const overlay = document.createElement('div');
            overlay.id = 'suppliers-mode-modal-overlay';
            overlay.className = 'modal-overlay';
            overlay.style.cssText = `
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.55);
                backdrop-filter: blur(6px);
                -webkit-backdrop-filter: blur(6px);
                z-index: 100005;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                transition: opacity 0.25s ease;
            `;

            overlay.innerHTML = `
                <div id="suppliers-mode-modal-dialog" style="
                    background: #FFFFFF;
                    border: 1px solid #E2E8F0;
                    border-radius: 28px;
                    box-shadow: 0 20px 48px rgba(0,0,0,0.22);
                    padding: 24px;
                    width: 100%;
                    max-width: 480px;
                    font-family: var(--font-display, 'Poppins', sans-serif);
                    transform: scale(0.92) translateY(10px);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                ">
                    <!-- Encabezado con Icono M3 -->
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 16px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <div style="
                                width: 44px;
                                height: 44px;
                                border-radius: 14px;
                                background: linear-gradient(135deg, #10B981, #059669);
                                color: white;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
                            ">
                                <span class="material-symbols-outlined" style="font-size: 24px;">local_shipping</span>
                            </div>
                            <div>
                                <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: #064E3B; letter-spacing: -0.01em;">
                                    ${isEn ? 'Suppliers Module Access' : 'Acceso a Proveedores'}
                                </h3>
                                <div style="font-size: 12px; color: #64748B; margin-top: 2px;">
                                    ${user.first_name || user.email}
                                </div>
                            </div>
                        </div>

                        <button type="button" id="btn-close-mode-modal" style="
                            background: #F1F5F9;
                            border: none;
                            border-radius: 50%;
                            width: 30px;
                            height: 30px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            color: #64748B;
                            cursor: pointer;
                        ">
                            <span class="material-symbols-outlined" style="font-size: 18px;">close</span>
                        </button>
                    </div>

                    <!-- Mensaje explicativo -->
                    <p style="margin: 0 0 16px 0; font-size: 13px; color: #334155; line-height: 1.45;">
                        ${isEn 
                            ? 'Choose how this user will access the suppliers module:'
                            : 'Selecciona cómo deseas habilitar el módulo de proveedores para este usuario:'}
                    </p>

                    <!-- Opciones Expresivas M3 en Tarjetas Seleccionables -->
                    <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 22px;">
                        
                        <!-- Opción 1: Compartir Proveedores del Admin -->
                        <label id="opt-suppliers-shared" style="
                            display: flex;
                            align-items: flex-start;
                            gap: 12px;
                            padding: 14px;
                            border: 2px solid ${currentMode === 'shared' ? '#10B981' : '#E2E8F0'};
                            background: ${currentMode === 'shared' ? '#F0FDF4' : '#FFFFFF'};
                            border-radius: 18px;
                            cursor: pointer;
                            transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <input type="radio" name="suppliers_mode_choice" value="shared" ${currentMode === 'shared' ? 'checked' : ''} style="margin-top: 3px; accent-color: #10B981; cursor: pointer;">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <span class="material-symbols-outlined" style="font-size: 18px; color: #059669;">group</span>
                                    <span style="font-size: 13.5px; font-weight: 700; color: #064E3B;">
                                        ${isEn ? 'Share Admin Suppliers' : 'Compartir mis Proveedores'}
                                    </span>
                                </div>
                                <div style="font-size: 12px; color: #475569; margin-top: 3px; line-height: 1.4;">
                                    ${isEn 
                                        ? 'The user will see your suppliers, catalog and product list, and can place orders.'
                                        : 'El usuario tendrá acceso a tus proveedores y catálogo existentes, pudiendo consultar insumos y armar pedidos.'}
                                </div>
                            </div>
                        </label>

                        <!-- Opción 2: Módulo Vacío e Independiente -->
                        <label id="opt-suppliers-empty" style="
                            display: flex;
                            align-items: flex-start;
                            gap: 12px;
                            padding: 14px;
                            border: 2px solid ${currentMode === 'empty' ? '#2563EB' : '#E2E8F0'};
                            background: ${currentMode === 'empty' ? '#EFF6FF' : '#FFFFFF'};
                            border-radius: 18px;
                            cursor: pointer;
                            transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <input type="radio" name="suppliers_mode_choice" value="empty" ${currentMode === 'empty' ? 'checked' : ''} style="margin-top: 3px; accent-color: #2563EB; cursor: pointer;">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <span class="material-symbols-outlined" style="font-size: 18px; color: #2563EB;">inventory_2</span>
                                    <span style="font-size: 13.5px; font-weight: 700; color: #1E3A8A;">
                                        ${isEn ? 'Empty Module (Independent)' : 'Módulo Vacío e Independiente'}
                                    </span>
                                </div>
                                <div style="font-size: 12px; color: #475569; margin-top: 3px; line-height: 1.4;">
                                    ${isEn 
                                        ? 'The user starts with zero suppliers and creates their own suppliers and catalog.'
                                        : 'El usuario iniciará sin proveedores y podrá crear, editar y gestionar sus propios proveedores de manera aislada.'}
                                </div>
                            </div>
                        </label>
                    </div>

                    <!-- Botones de Acción M3 -->
                    <div style="display: flex; align-items: center; justify-content: flex-end; gap: 10px;">
                        <button type="button" id="btn-cancel-mode-modal" style="
                            background: #F1F5F9;
                            color: #475569;
                            border: none;
                            border-radius: 100px;
                            padding: 10px 18px;
                            font-size: 13px;
                            font-weight: 700;
                            font-family: inherit;
                            cursor: pointer;
                            transition: background-color 0.2s;
                        ">
                            ${isEn ? 'Cancel' : 'Cancelar'}
                        </button>
                        <button type="button" id="btn-confirm-mode-modal" style="
                            background: linear-gradient(135deg, #10B981, #059669);
                            color: #FFFFFF;
                            border: none;
                            border-radius: 100px;
                            padding: 10px 22px;
                            font-size: 13px;
                            font-weight: 700;
                            font-family: inherit;
                            cursor: pointer;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                            box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);
                            transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <span class="material-symbols-outlined" style="font-size: 18px;">check</span>
                            <span>${isEn ? 'Save Preference' : (isEnabling ? 'Conceder Acceso' : 'Guardar Modo')}</span>
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            // Escuchadores de interactividad en radios
            const optShared = overlay.querySelector('#opt-suppliers-shared');
            const optEmpty = overlay.querySelector('#opt-suppliers-empty');
            const radios = overlay.querySelectorAll('input[name="suppliers_mode_choice"]');

            const updateCardStyles = (val) => {
                if (val === 'shared') {
                    optShared.style.border = '2px solid #10B981';
                    optShared.style.background = '#F0FDF4';
                    optEmpty.style.border = '2px solid #E2E8F0';
                    optEmpty.style.background = '#FFFFFF';
                } else {
                    optEmpty.style.border = '2px solid #2563EB';
                    optEmpty.style.background = '#EFF6FF';
                    optShared.style.border = '2px solid #E2E8F0';
                    optShared.style.background = '#FFFFFF';
                }
            };

            radios.forEach(r => {
                r.addEventListener('change', () => updateCardStyles(r.value));
            });

            const closeModal = () => {
                const dialog = overlay.querySelector('#suppliers-mode-modal-dialog');
                if (dialog) dialog.style.transform = 'scale(0.92) translateY(10px)';
                overlay.style.opacity = '0';
                setTimeout(() => overlay.remove(), 240);

                // Si se estaba activando y canceló, restablecer el switch visual
                if (isEnabling) {
                    const switchEl = document.getElementById(`switch-suppliers-access-${userId}`);
                    if (switchEl) switchEl.checked = user.can_access_suppliers === true;
                }
            };

            overlay.querySelector('#btn-close-mode-modal').addEventListener('click', closeModal);
            overlay.querySelector('#btn-cancel-mode-modal').addEventListener('click', closeModal);
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeModal();
            });

            // Confirmar y guardar
            overlay.querySelector('#btn-confirm-mode-modal').addEventListener('click', async () => {
                const selectedRadio = overlay.querySelector('input[name="suppliers_mode_choice"]:checked');
                const chosenMode = selectedRadio ? selectedRadio.value : 'shared';
                closeModal();
                await this._executeToggleSuppliersAccess(userId, true, chosenMode);
            });

            // Animación de entrada
            requestAnimationFrame(() => {
                overlay.style.opacity = '1';
                const dialog = overlay.querySelector('#suppliers-mode-modal-dialog');
                if (dialog) dialog.style.transform = 'scale(1) translateY(0)';
            });
        }

        /**
         * Ejecuta la actualización de can_access_suppliers y suppliers_mode en Supabase
         */
        async _executeToggleSuppliersAccess(userId, grantAccess, suppliersMode = 'shared') {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const actionVerb = grantAccess 
                ? (isEn ? 'enable' : 'activar') 
                : (isEn ? 'disable' : 'desactivar');

            const switchInput = document.getElementById(`switch-suppliers-access-${userId}`);
            if (switchInput) switchInput.disabled = true;

            try {
                // Actualizar campo en tabla users
                let updateErr = null;
                const fullPayload = {
                    can_access_suppliers: grantAccess,
                    suppliers_mode: suppliersMode,
                    updated_at: new Date().toISOString()
                };

                const res = await window.supabaseClient
                    .from('users')
                    .update(fullPayload)
                    .eq('id', userId);

                updateErr = res.error;

                // Fallback defensivo si la columna suppliers_mode aún estuviera recargándose en el schema cache
                if (updateErr && (updateErr.message || '').includes('suppliers_mode')) {
                    console.warn('⚠️ Reintentando actualización sin suppliers_mode por caché de schema...');
                    const fallbackRes = await window.supabaseClient
                        .from('users')
                        .update({
                            can_access_suppliers: grantAccess,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', userId);
                    updateErr = fallbackRes.error;
                }

                if (updateErr) throw updateErr;

                // Actualizar estado en memoria
                user.can_access_suppliers = grantAccess;
                user.suppliers_mode = suppliersMode;
                user.updated_at = new Date().toISOString();

                // Si el usuario editado es el usuario actualmente autenticado, refrescar su perfil local
                const currentAuthId = window.authManager?.currentUser?.id;
                if (currentAuthId && currentAuthId === userId) {
                    if (window.authManager.currentUser) {
                        window.authManager.currentUser.can_access_suppliers = grantAccess;
                        window.authManager.currentUser.suppliers_mode = suppliersMode;
                    }
                    localStorage.setItem('recipe_pantry_user_profile', JSON.stringify(window.authManager.currentUser));
                    if (window.suppliersManager?.updateVisibility) {
                        window.suppliersManager.updateVisibility();
                    }
                    if (window.suppliersManager?.syncData) {
                        window.suppliersManager.syncData();
                    }
                }

                // Actualizar interfaz
                this.renderList();
                this.openUserModal(userId);

                const modeLabel = suppliersMode === 'empty'
                    ? (isEn ? 'Empty module' : 'Módulo vacío (propio)')
                    : (isEn ? 'Shared suppliers' : 'Proveedores compartidos');

                const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
                const userHighlight = `<span style="color: var(--primary-dark, #047857); font-weight: 700;">${fullName}</span>`;
                const toastMsg = grantAccess
                    ? (isEn
                        ? `Suppliers access granted to ${userHighlight} (${modeLabel})`
                        : `Acceso a Proveedores activado para ${userHighlight} (${modeLabel})`)
                    : (isEn
                        ? `Suppliers access disabled for ${userHighlight}`
                        : `Acceso a Proveedores desactivado para ${userHighlight}`);

                this.notify(toastMsg, grantAccess ? 'success' : 'error', 3500);

            } catch (err) {
                console.error('❌ Error al actualizar permisos de proveedores:', err);
                if (switchInput) {
                    switchInput.checked = user.can_access_suppliers === true;
                }
                const errMsg = isEn
                    ? `Error attempting to ${actionVerb} suppliers access: ${err.message || 'Server error'}`
                    : `Error al ${actionVerb} acceso a proveedores: ${err.message || 'Error del servidor'}`;

                this.notify(errMsg, 'error');
            } finally {
                if (switchInput) switchInput.disabled = false;
            }
        }

        /**
         * Manejador de confirmación para conceder o revocar acceso vía snackbar / showActionToast
         */
        async handleToggleAccess(userId, grantAccess) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const confirmMsg = grantAccess
                ? (isEn 
                    ? `<div style="display:flex;flex-direction:column;gap:4px;"><div>Grant app access?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">The user will be able to use the app again.</div></div>`
                    : `<div style="display:flex;flex-direction:column;gap:4px;"><div>¿Deseas conceder acceso a la app?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">El usuario podrá volver a usar la aplicación.</div></div>`)
                : (isEn 
                    ? `<div style="display:flex;flex-direction:column;gap:4px;"><div>Revoke app access?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">Their session will close immediately.</div></div>`
                    : `<div style="display:flex;flex-direction:column;gap:4px;"><div>¿Estás seguro de revocar el acceso?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">Su sesión se cerrará inmediatamente.</div></div>`);

            const actionBtn = grantAccess 
                ? (isEn ? 'Grant Access' : 'Conceder Acceso') 
                : (isEn ? 'Revoke Access' : 'Revocar Acceso');
            const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

            const doExecution = async () => {
                await this._executeToggleAccess(userId, grantAccess);
            };

            const rollbackSwitch = () => {
                const switchEl = document.getElementById(`switch-app-access-${userId}`);
                if (switchEl) {
                    const realState = user.is_active !== false;
                    switchEl.checked = realState;
                    const icon = switchEl.parentElement?.querySelector('.m3-switch-thumb .material-symbols-outlined');
                    if (icon) icon.textContent = realState ? 'check' : 'close';
                }
            };

            // Mantener el switch en su estado real hasta que el usuario confirme
            rollbackSwitch();

            const triggerAction = window.showActionToast || window.utils?.showActionToast;

            if (triggerAction) {
                triggerAction({
                    message: confirmMsg,
                    actionText: actionBtn,
                    cancelText: cancelBtn,
                    actionColor: grantAccess ? '#10B981' : '#EF4444',
                    type: grantAccess ? 'success' : 'error',
                    onConfirm: doExecution,
                    onCancel: rollbackSwitch
                });
            } else {
                await doExecution();
            }
        }

        /**
         * Ejecuta la revocación o concesión de acceso mediante Supabase
         */
        async _executeToggleAccess(userId, grantAccess) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const actionVerb = grantAccess 
                ? (isEn ? 'grant' : 'conceder') 
                : (isEn ? 'revoke' : 'revocar');

            const switchInput = document.getElementById(`switch-app-access-${userId}`);
            if (switchInput) switchInput.disabled = true;

            try {
                let rpcSucceeded = false;
                const { data: rpcRes, error: rpcErr } = await window.supabaseClient.rpc('admin_toggle_user_access', {
                    target_user_id: userId,
                    grant_access: grantAccess
                });

                if (!rpcErr) {
                    rpcSucceeded = true;
                } else {
                    const { error: updateErr } = await window.supabaseClient
                        .from('users')
                        .update({
                            is_active: grantAccess,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', userId);

                    if (updateErr) throw updateErr;
                }

                user.is_active = grantAccess;
                user.updated_at = new Date().toISOString();

                this.renderMetrics();
                this.renderList();
                this.openUserModal(userId);

                const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
                const userHighlight = `<span style="color: var(--primary-dark, #047857); font-weight: 700;">${fullName}</span>`;
                const toastMsg = grantAccess
                    ? (isEn 
                        ? `Access granted to ${userHighlight}`
                        : `Acceso concedido a ${userHighlight}`)
                    : (isEn 
                        ? `Access revoked for ${userHighlight}`
                        : `Acceso revocado a ${userHighlight}`);

                this.notify(toastMsg, grantAccess ? 'success' : 'error', 3000);

            } catch (err) {
                console.error('❌ Error al cambiar acceso de usuario:', err);
                if (switchInput) {
                    switchInput.checked = user.is_active !== false;
                }
                const errMsg = isEn 
                    ? `Error attempting to ${actionVerb} access: ${err.message || 'Server error'}`
                    : `Error al ${actionVerb} acceso: ${err.message || 'Error del servidor'}`;

                this.notify(errMsg, 'error');
            } finally {
                if (switchInput) switchInput.disabled = false;
            }
        }

        /**
         * Cambia directamente el modo del módulo Prep List mediante Segmented Buttons
         */
        async handleSetTasksMode(userId, mode) {
            const user = this.users.find(u => u.id === userId);
            if (user && user.tasks_mode === mode) return;
            await this.handleSetTasksAccess(userId, true, mode);
        }

        /**
         * Alterna directamente entre Modo Compartido y Modo Vacío para el módulo Prep List
         */
        async handleToggleTasksMode(userId, isShared) {
            const mode = isShared ? 'shared' : 'isolated';
            await this.handleSetTasksMode(userId, mode);
        }

        /**
         * Manejador de confirmación para activar o desactivar acceso al módulo Prep List
         */
        async handleToggleTasksAccess(userId, grantAccess) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();

            // Si se desea activar, activar directamente con el modo configurado (o 'shared' por defecto)
            if (grantAccess) {
                await this.handleSetTasksAccess(userId, true, user.tasks_mode || 'shared');
                return;
            }

            // Si se desea desactivar, pedir confirmación estándar (3 filas con usuario en verde)
            const confirmMsg = isEn
                ? `<div style="display:flex;flex-direction:column;gap:4px;"><div>Disable Prep List & Tasks access?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">The module will be hidden from their navigation.</div></div>`
                : `<div style="display:flex;flex-direction:column;gap:4px;"><div>¿Deseas desactivar Prep List & Tareas?</div><div style="color:var(--primary-dark, #047857);font-weight:700;word-break:break-all;">${user.email}</div><div style="color:#64748B;font-weight:500;font-size:13px;">El módulo se ocultará de su menú.</div></div>`;

            const actionBtn = isEn ? 'Disable Prep List' : 'Desactivar Módulo';
            const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

            const doExecution = async () => {
                await this.handleSetTasksAccess(userId, false, user.tasks_mode || 'shared');
            };

            const rollbackSwitch = () => {
                const switchEl = document.getElementById(`switch-tasks-access-${userId}`);
                if (switchEl) {
                    const realState = Boolean(user.can_access_tasks);
                    switchEl.checked = realState;
                    const icon = switchEl.parentElement?.querySelector('.m3-switch-thumb .material-symbols-outlined');
                    if (icon) icon.textContent = realState ? 'check' : 'close';
                }
            };

            // Mantener el switch en su estado real hasta que el usuario confirme
            rollbackSwitch();

            const triggerAction = window.showActionToast || window.utils?.showActionToast;

            if (triggerAction) {
                triggerAction({
                    message: confirmMsg,
                    actionText: actionBtn,
                    cancelText: cancelBtn,
                    actionColor: '#D97706',
                    type: 'warning',
                    onConfirm: doExecution,
                    onCancel: rollbackSwitch
                });
            } else {
                await doExecution();
            }
        }

        /**
         * Abre un modal/diálogo interactivo M3 Expressive para elegir el modo de acceso a Prep List & Tareas:
         * 1. Compartido con el Super Usuario (Sincronizado en vivo)
         * 2. Módulo Vacío e Independiente (Privado)
         */
        openTasksModeSelectorModal(userId, isEnabling = false) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const currentMode = user.tasks_mode || 'shared';

            // Eliminar cualquier modal previo
            const oldOverlay = document.getElementById('tasks-mode-modal-overlay');
            if (oldOverlay) oldOverlay.remove();

            const overlay = document.createElement('div');
            overlay.id = 'tasks-mode-modal-overlay';
            overlay.className = 'modal-overlay';
            overlay.style.cssText = `
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.55);
                backdrop-filter: blur(6px);
                -webkit-backdrop-filter: blur(6px);
                z-index: 100005;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                transition: opacity 0.25s ease;
            `;

            overlay.innerHTML = `
                <div id="tasks-mode-modal-dialog" style="
                    background: #FFFFFF;
                    border: 1px solid #E2E8F0;
                    border-radius: 28px;
                    box-shadow: 0 20px 48px rgba(0,0,0,0.22);
                    padding: 24px;
                    width: 100%;
                    max-width: 480px;
                    font-family: var(--font-display, 'Poppins', sans-serif);
                    transform: scale(0.92) translateY(10px);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                ">
                    <!-- Encabezado con Icono M3 -->
                    <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 16px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <div style="
                                width: 44px;
                                height: 44px;
                                border-radius: 14px;
                                background: linear-gradient(135deg, #10B981, #059669);
                                color: white;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
                            ">
                                <span class="material-symbols-outlined" style="font-size: 24px;">checklist</span>
                            </div>
                            <div>
                                <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: #064E3B; letter-spacing: -0.01em;">
                                    ${isEn ? 'Daily Prep & To-Do Access' : 'Acceso a Prep List & Tareas'}
                                </h3>
                                <div style="font-size: 12px; color: #64748B; margin-top: 2px;">
                                    ${user.first_name || user.email}
                                </div>
                            </div>
                        </div>

                        <button type="button" id="btn-close-tasks-mode-modal" style="
                            background: #F1F5F9;
                            border: none;
                            border-radius: 50%;
                            width: 30px;
                            height: 30px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            color: #64748B;
                            cursor: pointer;
                        ">
                            <span class="material-symbols-outlined" style="font-size: 18px;">close</span>
                        </button>
                    </div>

                    <!-- Mensaje explicativo -->
                    <p style="margin: 0 0 16px 0; font-size: 13px; color: #334155; line-height: 1.45;">
                        ${isEn 
                            ? 'Choose how this user will access the daily prep and tasks module:'
                            : 'Selecciona cómo deseas habilitar el módulo de tareas y prep list para este usuario:'}
                    </p>

                    <!-- Opciones Expresivas M3 en Tarjetas Seleccionables -->
                    <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 22px;">
                        
                        <!-- Opción 1: Sincronizado con Super Usuario -->
                        <label id="opt-tasks-shared" style="
                            display: flex;
                            align-items: flex-start;
                            gap: 12px;
                            padding: 14px;
                            border: 2px solid ${currentMode !== 'isolated' ? '#10B981' : '#E2E8F0'};
                            background: ${currentMode !== 'isolated' ? '#F0FDF4' : '#FFFFFF'};
                            border-radius: 18px;
                            cursor: pointer;
                            transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <input type="radio" name="tasks_mode_choice" value="shared" ${currentMode !== 'isolated' ? 'checked' : ''} style="margin-top: 3px; accent-color: #10B981; cursor: pointer;">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <span class="material-symbols-outlined" style="font-size: 18px; color: #059669;">sync</span>
                                    <span style="font-size: 13.5px; font-weight: 700; color: #064E3B;">
                                        ${isEn ? 'Shared with Super Admin (Live Sync)' : 'Compartido con el Super Usuario (Sincronizado)'}
                                    </span>
                                </div>
                                <div style="font-size: 12px; color: #475569; margin-top: 3px; line-height: 1.4;">
                                    ${isEn 
                                        ? 'Each day, your pending prep tasks appear on their screen and vice versa: any changes or new items sync in real-time.' 
                                        : 'Cada día las tareas por hacer que tengas se reflejan en este usuario y viceversa: si escribe o marca algo, lo ves reflejado en vivo.'}
                                </div>
                            </div>
                        </label>

                        <!-- Opción 2: Módulo Vacío / Independiente (Privado) -->
                        <label id="opt-tasks-isolated" style="
                            display: flex;
                            align-items: flex-start;
                            gap: 12px;
                            padding: 14px;
                            border: 2px solid ${currentMode === 'isolated' ? '#2563EB' : '#E2E8F0'};
                            background: ${currentMode === 'isolated' ? '#EFF6FF' : '#FFFFFF'};
                            border-radius: 18px;
                            cursor: pointer;
                            transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <input type="radio" name="tasks_mode_choice" value="isolated" ${currentMode === 'isolated' ? 'checked' : ''} style="margin-top: 3px; accent-color: #2563EB; cursor: pointer;">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <span class="material-symbols-outlined" style="font-size: 18px; color: #2563EB;">lock</span>
                                    <span style="font-size: 13.5px; font-weight: 700; color: #1E3A8A;">
                                        ${isEn ? 'Empty / Private (Independent)' : 'Módulo Vacío / Independiente (Privado)'}
                                    </span>
                                </div>
                                <div style="font-size: 12px; color: #475569; margin-top: 3px; line-height: 1.4;">
                                    ${isEn 
                                        ? 'The user starts with an empty list. They do not see your tasks and you do not see theirs.' 
                                        : 'El usuario tiene su lista de tareas vacía y privada. No ve nada de lo tuyo a menos que lo compartas, y tú no ves lo de él.'}
                                </div>
                            </div>
                        </label>
                    </div>

                    <!-- Botones de Acción M3 -->
                    <div style="display: flex; align-items: center; justify-content: flex-end; gap: 10px;">
                        <button type="button" id="btn-cancel-tasks-mode-modal" style="
                            background: #F1F5F9;
                            color: #475569;
                            border: none;
                            border-radius: 100px;
                            padding: 10px 18px;
                            font-size: 13px;
                            font-weight: 700;
                            font-family: inherit;
                            cursor: pointer;
                            transition: background-color 0.2s;
                        ">
                            ${isEn ? 'Cancel' : 'Cancelar'}
                        </button>
                        <button type="button" id="btn-confirm-tasks-mode-modal" style="
                            background: linear-gradient(135deg, #10B981, #059669);
                            color: #FFFFFF;
                            border: none;
                            border-radius: 100px;
                            padding: 10px 22px;
                            font-size: 13px;
                            font-weight: 700;
                            font-family: inherit;
                            cursor: pointer;
                            display: inline-flex;
                            align-items: center;
                            gap: 6px;
                            box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);
                            transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
                        ">
                            <span class="material-symbols-outlined" style="font-size: 18px;">check</span>
                            <span>${isEn ? 'Save Preference' : (isEnabling ? 'Conceder Acceso' : 'Guardar Modo')}</span>
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            // Escuchadores de interactividad en radios
            const optShared = overlay.querySelector('#opt-tasks-shared');
            const optIsolated = overlay.querySelector('#opt-tasks-isolated');
            const radios = overlay.querySelectorAll('input[name="tasks_mode_choice"]');

            const updateCardStyles = (val) => {
                if (val !== 'isolated') {
                    optShared.style.border = '2px solid #10B981';
                    optShared.style.background = '#F0FDF4';
                    optIsolated.style.border = '2px solid #E2E8F0';
                    optIsolated.style.background = '#FFFFFF';
                } else {
                    optIsolated.style.border = '2px solid #2563EB';
                    optIsolated.style.background = '#EFF6FF';
                    optShared.style.border = '2px solid #E2E8F0';
                    optShared.style.background = '#FFFFFF';
                }
            };

            radios.forEach(r => {
                r.addEventListener('change', () => updateCardStyles(r.value));
            });

            const closeModal = () => {
                const dialog = overlay.querySelector('#tasks-mode-modal-dialog');
                if (dialog) dialog.style.transform = 'scale(0.92) translateY(10px)';
                overlay.style.opacity = '0';
                setTimeout(() => overlay.remove(), 240);

                // Si se estaba activando y canceló, restablecer el switch visual
                if (isEnabling) {
                    const switchEl = document.getElementById(`switch-tasks-access-${userId}`);
                    if (switchEl) switchEl.checked = user.can_access_tasks === true;
                }
            };

            overlay.querySelector('#btn-close-tasks-mode-modal').addEventListener('click', closeModal);
            overlay.querySelector('#btn-cancel-tasks-mode-modal').addEventListener('click', closeModal);
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeModal();
            });

            // Confirmar y guardar
            overlay.querySelector('#btn-confirm-tasks-mode-modal').addEventListener('click', async () => {
                const selectedRadio = overlay.querySelector('input[name="tasks_mode_choice"]:checked');
                const chosenMode = selectedRadio ? selectedRadio.value : 'shared';
                closeModal();
                await this.handleSetTasksAccess(userId, true, chosenMode);
            });

            // Animación de entrada
            requestAnimationFrame(() => {
                overlay.style.opacity = '1';
                const dialog = overlay.querySelector('#tasks-mode-modal-dialog');
                if (dialog) dialog.style.transform = 'scale(1) translateY(0)';
            });
        }

        /**
         * Maneja el cambio de switch para habilitar/deshabilitar módulo Prep List (legacy fallback)
         */
        async onTasksAccessToggle(userId, isChecked) {
            await this.handleToggleTasksAccess(userId, isChecked);
        }

        /**
         * Maneja el cambio de modo de Prep List (legacy fallback)
         */
        async onTasksModeChange(userId, mode) {
            await this.handleSetTasksAccess(userId, true, mode);
        }

        /**
         * Actualiza permisos de acceso al módulo Prep List en Supabase
         */
        async handleSetTasksAccess(userId, canAccess, mode = 'shared') {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;
            const isEn = this.isEnglish();

            try {
                const { error: rpcErr } = await window.supabaseClient.rpc('admin_set_user_tasks_access', {
                    target_user_id: userId,
                    can_access: canAccess,
                    mode: mode
                });

                if (rpcErr) {
                    const { error: updateErr } = await window.supabaseClient
                        .from('users')
                        .update({
                            can_access_tasks: canAccess,
                            tasks_mode: mode,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', userId);

                    if (updateErr) throw updateErr;
                }

                user.can_access_tasks = canAccess;
                user.tasks_mode = mode;
                user.updated_at = new Date().toISOString();

                // Si es el usuario actual en sesión, actualizar en memoria y visibilidad
                const myId = window.authManager?.currentUser?.id;
                if (myId === userId && window.authManager?.currentUser) {
                    window.authManager.currentUser.can_access_tasks = canAccess;
                    window.authManager.currentUser.tasks_mode = mode;
                    localStorage.setItem('recipe_pantry_user_profile', JSON.stringify(window.authManager.currentUser));
                    if (window.tasksManager) {
                        window.tasksManager.updateVisibility();
                        if (mode === 'isolated') {
                            window.tasksManager.tasks = [];
                            window.tasksManager.saveCache();
                            window.tasksManager.renderList();
                        }
                        window.tasksManager.syncData();
                    }
                }

                this.renderList();
                this.openUserModal(userId);

                const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
                const userHighlight = `<span style="color: var(--primary-dark, #047857); font-weight: 700;">${fullName}</span>`;
                const toastMsg = canAccess
                    ? (mode === 'shared' 
                        ? (isEn ? `Prep List module enabled (Shared) for ${userHighlight}` : `Módulo Prep List habilitado (Compartido) para ${userHighlight}`)
                        : (isEn ? `Prep List module enabled (Private) for ${userHighlight}` : `Módulo Prep List habilitado (Privado) para ${userHighlight}`))
                    : (isEn ? `Prep List module disabled for ${userHighlight}` : `Módulo Prep List deshabilitado para ${userHighlight}`);

                this.notify(toastMsg, canAccess ? 'success' : 'error', 2800);
            } catch (err) {
                console.error('❌ Error al actualizar permisos de Prep List:', err);
                this.notify(isEn ? 'Error saving module permissions' : 'Error al guardar permisos del módulo', 'error');
            }
        }

        /**
         * Manejador de confirmación para eliminar usuario permanentemente de la BD vía snackbar / showActionToast
         */
        async handleDeleteUser(userId) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const confirmMsg = isEn 
                ? `⚠️ Permanently delete ${user.email} from database? All user data will be deleted.`
                : `⚠️ ¿Eliminar permanentemente a ${user.email} de la base de datos? Se eliminarán todos sus datos.`;

            const actionBtn = isEn ? 'Delete Permanently' : 'Eliminar Definitivamente';
            const cancelBtn = isEn ? 'Cancel' : 'Cancelar';

            const doDelete = async () => {
                await this._executeDeleteUser(userId);
            };

            const triggerAction = window.showActionToast || window.utils?.showActionToast;

            if (triggerAction) {
                triggerAction({
                    message: confirmMsg,
                    actionText: actionBtn,
                    cancelText: cancelBtn,
                    actionColor: '#E11D48',
                    type: 'error',
                    onConfirm: doDelete
                });
            } else {
                await doDelete();
            }
        }

        /**
         * Ejecuta la eliminación definitiva del usuario en Supabase (users, notes, recipes)
         */
        async _executeDeleteUser(userId) {
            const user = this.users.find(u => u.id === userId);
            if (!user) return;

            const isEn = this.isEnglish();
            const btn = document.getElementById('btn-admin-delete-user');
            const origHTML = btn ? btn.innerHTML : '';
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 18px; animation: spin 1s linear infinite;">sync</span> ${isEn ? 'Deleting from DB...' : 'Eliminando de la BD...'}`;
            }

            try {
                const userIdentities = [user.id, user.auth_user_id].filter(Boolean);

                // 1. Intentar RPC de borrado administrativo seguro (SECURITY DEFINER)
                let rpcDeleted = false;
                try {
                    const { data: rpcData, error: rpcErr } = await window.supabaseClient.rpc('admin_delete_user', {
                        target_user_id: userId
                    });
                    if (rpcErr) throw rpcErr;
                    if (rpcData && rpcData.success === false) {
                        throw new Error(rpcData.message || 'No se pudo eliminar el usuario de la BD.');
                    }
                    rpcDeleted = true;
                } catch (rpcEx) {
                    console.warn('RPC admin_delete_user falló, intentando cascada directa:', rpcEx);
                }

                // 2. Si no hubo RPC o para garantizar limpieza, eliminar registros asociados en cascada
                if (!rpcDeleted) {
                    try {
                        await window.supabaseClient.from('recipes').delete().in('user_id', userIdentities);
                    } catch (e) {
                        console.warn('Limpieza de recetas omitida o sin permisos:', e);
                    }

                    try {
                        await window.supabaseClient.from('notes').delete().in('user_id', userIdentities);
                    } catch (e) {
                        console.warn('Limpieza de notas omitida o sin permisos:', e);
                    }

                    const { error: delErr } = await window.supabaseClient
                        .from('users')
                        .delete()
                        .eq('id', userId);

                    if (delErr) throw delErr;
                }

                // 3. Remover del listado local en memoria
                this.users = this.users.filter(u => u.id !== userId);

                // 4. Actualizar interfaz y cerrar modal
                this.closeUserModal();
                this.applyFilter();
                this.renderMetrics();
                this.renderList();

                const successMsg = isEn 
                    ? `🗑️ User ${user.email} permanently deleted from database`
                    : `Usuario <span style="color: var(--primary-dark, #047857); font-weight: 700;">${user.email}</span> eliminado permanentemente de la base de datos`;

                this.notify(successMsg, 'success', 3500);

            } catch (err) {
                console.error('❌ Error al eliminar usuario de la BD:', err);
                const errMsg = isEn 
                    ? `Error deleting user: ${err.message || 'Server error'}`
                    : `Error al eliminar usuario: ${err.message || 'Error del servidor'}`;

                this.notify(errMsg, 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = origHTML;
                }
            }
        }

        /**
         * Super Admin: Abre un Bottom Sheet (móvil pantalla completa) / Modal (PC)
         * con las recetas de un usuario en modo solo lectura + botón Copiar a mi recetario.
         */
        async openUserRecipesSheet(userId) {
            if (!this.isSuperAdmin()) return;
            const user = this.users.find(u => u.id === userId);
            if (!user || !window.supabaseClient) return;

            const isEn = this.isEnglish();
            const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
            const existing = document.getElementById('admin-user-recipes-overlay');
            if (existing) existing.remove();

            const overlay = document.createElement('div');
            overlay.id = 'admin-user-recipes-overlay';
            overlay.className = 'admin-user-recipes-overlay';
            overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.5);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:100050;display:flex;align-items:center;justify-content:center;opacity:1;pointer-events:auto;';
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) overlay.remove();
            });

            const sheet = document.createElement('div');
            sheet.className = 'admin-user-recipes-sheet';
            sheet.style.cssText = 'background:#FFFFFF;width:100%;max-width:560px;max-height:88vh;border-radius:24px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.25);';
            if (window.innerWidth <= 768) {
                sheet.style.cssText = 'background:#FFFFFF;width:100%;max-width:100%;height:100dvh;max-height:100dvh;border-radius:0;display:flex;flex-direction:column;overflow:hidden;';
            }

            sheet.innerHTML = `
                <div class="admin-sheet-header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:max(18px, calc(env(safe-area-inset-top) + 12px)) 18px 14px 18px;border-bottom:1px solid #E2E8F0;background:linear-gradient(135deg,#F8FAFC 0%,#ECFDF5 100%);flex-shrink:0;">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                        <button type="button" id="aur-back-btn" style="display:none;width:36px;height:36px;border-radius:50%;border:1px solid #CBD5E1;background:#FFFFFF;color:#0F172A;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">
                            <span class="material-symbols-outlined" style="font-size:20px;">arrow_back</span>
                        </button>
                        <div style="min-width:0;">
                            <div id="aur-title" style="font-size:16px;font-weight:800;color:#064E3B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                ${isEn ? `Recipes · ${fullName}` : `Recetas de ${fullName}`}
                            </div>
                            <div id="aur-subtitle" style="font-size:12px;color:#64748B;margin-top:2px;">
                                ${isEn ? 'Read-only · Loading...' : 'Solo lectura · Consultando...'}
                            </div>
                        </div>
                    </div>
                    <button type="button" id="aur-close-btn" style="width:36px;height:36px;border-radius:50%;border:1px solid #E2E8F0;background:#FFFFFF;color:#475569;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">
                        <span class="material-symbols-outlined" style="font-size:19px;">close</span>
                    </button>
                </div>
                <div id="aur-search-wrap" style="padding:12px 16px 8px 16px;background:#FFFFFF;border-bottom:1px solid #F1F5F9;flex-shrink:0;">
                    <div style="position:relative;display:flex;align-items:center;">
                        <span class="material-symbols-outlined" style="position:absolute;left:12px;color:#94A3B8;font-size:20px;">search</span>
                        <input id="aur-search-input" type="text" placeholder="${isEn ? 'Filter recipes or folder...' : 'Filtrar por nombre o carpeta...'}" style="width:100%;height:42px;border-radius:9999px;border:1px solid #E2E8F0;background:#F8FAFC;padding:0 16px 0 40px;font-size:14px;color:#0F172A;outline:none;font-family:inherit;box-sizing:border-box;" />
                    </div>
                </div>
                <div id="aur-body" style="flex:1;overflow-y:auto;padding:14px 16px max(24px, env(safe-area-inset-bottom)) 16px;background:#F8FAFC;overscroll-behavior:contain;">
                    ${window.utils && window.utils.getSkeletonHtml ? window.utils.getSkeletonHtml('notes', 5) : '<div style="padding:24px;text-align:center;color:#64748B;">Cargando...</div>'}
                </div>
            `;

            overlay.appendChild(sheet);
            document.body.appendChild(overlay);

            sheet.querySelector('#aur-close-btn').addEventListener('click', () => overlay.remove());

            // Soporte botón Atrás del navegador/móvil dentro del visor de recetas
            if (!this._aurPopstateBound) {
                this._aurPopstateBound = true;
                window.addEventListener('popstate', () => {
                    const ov = document.getElementById('admin-user-recipes-overlay');
                    if (!ov || !this._inspectedUser) return;
                    const sh = ov.querySelector('.admin-user-recipes-sheet');
                    if (!sh) return;
                    if (this._aurInRecipeDetail) {
                        this._aurInRecipeDetail = false;
                        const searchVal = sh.querySelector('#aur-search-input')?.value || '';
                        this._renderUserRecipesList(sh, this._inspectedUser, searchVal);
                    } else if (this._inspectedUserFolder) {
                        this._inspectedUserFolder = null;
                        this._renderUserRecipesList(sh, this._inspectedUser, '');
                    } else {
                        ov.remove();
                    }
                });
            }
            this._aurInRecipeDetail = false;
            try { history.pushState({ aurLevel: 'list' }, ''); } catch (e) {}

            try {
                const identities = [user.id, user.auth_user_id].filter(Boolean);
                const orFilter = identities.map(id => `user_id.eq.${id}`).join(',');
                const { data, error } = await window.supabaseClient
                    .from('recipes')
                    .select('id, user_id, name_es, name_en, description_es, description_en, pantry_es, pantry_en, personal_notes, is_favorite, updated_at, is_active')
                    .or(orFilter)
                    .eq('is_active', true)
                    .order('updated_at', { ascending: false })
                    .limit(500);

                if (error) throw error;
                const ownRecipes = Array.isArray(data) ? data : [];
                const seenIds = new Set(ownRecipes.map(r => r.id));

                // Incluir también las carpetas compartidas aceptadas del usuario (ej. Stanley)
                try {
                    const { data: memberships } = await window.supabaseClient
                        .from('shared_folder_members')
                        .select('folder_name, role, status')
                        .eq('user_id', user.id)
                        .eq('status', 'accepted');

                    const folderNames = (memberships || []).map(m => (m.folder_name || '').trim()).filter(Boolean);
                    if (folderNames.length > 0) {
                        const orParts = [];
                        for (const fn of folderNames) {
                            const esc = fn.replace(/[%_,()]/g, '');
                            if (esc) {
                                orParts.push(`pantry_es.ilike.${esc}`);
                                orParts.push(`pantry_en.ilike.${esc}`);
                            }
                        }
                        if (orParts.length > 0) {
                            const { data: sfRecs } = await window.supabaseClient
                                .from('recipes')
                                .select('id, user_id, name_es, name_en, description_es, description_en, pantry_es, pantry_en, personal_notes, is_favorite, updated_at, is_active')
                                .eq('is_active', true)
                                .or(orParts.join(','))
                                .order('updated_at', { ascending: false })
                                .limit(500);
                            for (const r of (sfRecs || [])) {
                                if (!seenIds.has(r.id)) {
                                    ownRecipes.push({ ...r, isSharedFolder: true });
                                    seenIds.add(r.id);
                                }
                            }
                        }
                    }
                } catch (sfErr) {
                    console.warn('⚠️ No se pudieron cargar carpetas compartidas del usuario:', sfErr);
                }

                this._inspectedUserRecipes = ownRecipes;
                this._inspectedUser = user;
                this._inspectedUserFolder = null;

                const sub = sheet.querySelector('#aur-subtitle');
                if (sub) {
                    sub.textContent = isEn
                        ? `Read-only · ${this._inspectedUserRecipes.length} recipes`
                        : `Solo lectura · ${this._inspectedUserRecipes.length} recetas`;
                }

                const searchInput = sheet.querySelector('#aur-search-input');
                if (searchInput) {
                    searchInput.addEventListener('input', (e) => {
                        this._renderUserRecipesList(sheet, user, e.target.value);
                    });
                }

                this._renderUserRecipesList(sheet, user, '');
            } catch (err) {
                console.error('❌ Error cargando recetas del usuario:', err);
                const body = sheet.querySelector('#aur-body');
                if (body) {
                    body.innerHTML = `<div style="padding:32px 16px;text-align:center;color:#DC2626;font-size:14px;">${isEn ? 'Could not load recipes.' : 'No se pudieron cargar las recetas.'}</div>`;
                }
            }
        }

        openInspectedFolder(folderName) {
            const overlay = document.getElementById('admin-user-recipes-overlay');
            const sheet = overlay?.querySelector('.admin-user-recipes-sheet');
            if (!sheet || !this._inspectedUser) return;
            this._inspectedUserFolder = folderName || null;
            this._aurInRecipeDetail = false;
            if (folderName) {
                try { history.pushState({ aurLevel: 'folder', folder: folderName }, ''); } catch (e) {}
            }
            const searchInput = sheet.querySelector('#aur-search-input');
            if (searchInput) searchInput.value = '';
            this._renderUserRecipesList(sheet, this._inspectedUser, '');
        }

        _renderUserRecipesList(sheet, user, query = '') {
            const isEn = this.isEnglish();
            const body = sheet.querySelector('#aur-body');
            const backBtn = sheet.querySelector('#aur-back-btn');
            const closeBtn = sheet.querySelector('#aur-close-btn');
            const searchWrap = sheet.querySelector('#aur-search-wrap');
            const titleEl = sheet.querySelector('#aur-title');
            const subEl = sheet.querySelector('#aur-subtitle');
            if (!body) return;

            if (closeBtn) closeBtn.style.display = 'flex';
            const hdrEl = sheet.querySelector('.admin-sheet-header');
            if (hdrEl) hdrEl.style.background = 'linear-gradient(135deg,#F8FAFC 0%,#ECFDF5 100%)';
            if (subEl) subEl.style.display = 'block';
            if (titleEl) { titleEl.style.textAlign = 'left'; titleEl.style.fontSize = '16px'; }
            body.style.background = '#F8FAFC';

            const escape = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
            const all = this._inspectedUserRecipes || [];
            const activeFolder = this._inspectedUserFolder;
            const q = (query || '').trim().toLowerCase();

            if (searchWrap) searchWrap.style.display = 'block';

            const renderRecipeRow = (r, showFolderBadge = false) => {
                const name = (isEn ? (r.name_en || r.name_es) : (r.name_es || r.name_en)) || (isEn ? 'Untitled' : 'Sin título');
                const folder = (r.pantry_es || r.pantry_en || '').trim();
                return `
                    <button type="button"
                        onclick="window.adminUsersManager.openReadOnlyUserRecipe('${r.id}')"
                        style="width:100%;text-align:left;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;border:1px solid #E2E8F0;background:#FFFFFF;cursor:pointer;font-family:inherit;box-sizing:border-box;">
                        <div style="width:38px;height:38px;border-radius:12px;background:#ECFDF5;color:#059669;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <span class="material-symbols-outlined" style="font-size:20px;">description</span>
                        </div>
                        <div style="flex:1;min-width:0;">
                            <div style="font-size:14px;font-weight:700;color:#0F172A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escape(name)}</div>
                            ${showFolderBadge
                                ? (folder ? `<div style="font-size:11.5px;color:#059669;font-weight:600;margin-top:2px;">📁 ${escape(folder)}</div>` : `<div style="font-size:11.5px;color:#94A3B8;margin-top:2px;">${isEn ? 'No folder' : 'Sin carpeta'}</div>`)
                                : ''}
                        </div>
                        <span class="material-symbols-outlined" style="color:#94A3B8;font-size:20px;flex-shrink:0;">chevron_right</span>
                    </button>
                `;
            };

            // 1. Dentro de una carpeta específica
            if (activeFolder) {
                if (titleEl) titleEl.textContent = activeFolder;
                if (backBtn) {
                    backBtn.style.display = 'flex';
                    backBtn.onclick = () => this.openInspectedFolder(null);
                }
                const folderLower = activeFolder.trim().toLowerCase();
                const inFolder = all.filter(r => {
                    const f = (r.pantry_es || r.pantry_en || '').trim().toLowerCase();
                    if (f !== folderLower) return false;
                    if (!q) return true;
                    return (r.name_es || '').toLowerCase().includes(q) || (r.name_en || '').toLowerCase().includes(q);
                });
                if (subEl) subEl.textContent = isEn ? `Read-only · ${inFolder.length} recipes` : `Solo lectura · ${inFolder.length} ${inFolder.length === 1 ? 'receta' : 'recetas'}`;

                if (inFolder.length === 0) {
                    body.innerHTML = `<div style="padding:48px 16px;text-align:center;color:#64748B;font-size:14px;font-weight:600;">${isEn ? 'No recipes in this folder' : 'Sin recetas en esta carpeta'}</div>`;
                    return;
                }
                body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">${inFolder.map(r => renderRecipeRow(r, false)).join('')}</div>`;
                return;
            }

            // 2. Raíz del recetario del usuario
            if (backBtn) backBtn.style.display = 'none';
            if (titleEl) titleEl.textContent = isEn ? `Recipes · ${fullName}` : `Recetas de ${fullName}`;
            if (subEl) subEl.textContent = isEn ? `Read-only · ${all.length} recipes` : `Solo lectura · ${all.length} recetas`;

            // Si está buscando, mostrar coincidencias planas con insignia de carpeta
            if (q) {
                const matches = all.filter(r =>
                    (r.name_es || '').toLowerCase().includes(q) ||
                    (r.name_en || '').toLowerCase().includes(q) ||
                    (r.pantry_es || '').toLowerCase().includes(q) ||
                    (r.pantry_en || '').toLowerCase().includes(q)
                );
                if (matches.length === 0) {
                    body.innerHTML = `<div style="padding:48px 16px;text-align:center;color:#64748B;"><span class="material-symbols-outlined" style="font-size:44px;color:#CBD5E1;display:block;margin-bottom:8px;">menu_book</span><div style="font-size:14px;font-weight:600;">${isEn ? 'No recipes found' : 'No se encontraron recetas'}</div></div>`;
                    return;
                }
                body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">${matches.map(r => renderRecipeRow(r, true)).join('')}</div>`;
                return;
            }

            // Agrupar por carpetas y sin carpeta
            const folderMap = new Map();
            const rootRecipes = [];
            for (const r of all) {
                const folder = (r.pantry_es || r.pantry_en || '').trim();
                if (folder) {
                    const key = folder.toLowerCase();
                    if (!folderMap.has(key)) folderMap.set(key, { name: folder, count: 0, isShared: false });
                    const entry = folderMap.get(key);
                    entry.count++;
                    if (r.isSharedFolder) entry.isShared = true;
                } else {
                    rootRecipes.push(r);
                }
            }

            const folders = Array.from(folderMap.values()).sort((a, b) => {
                const aIsStanley = a.name.trim().toLowerCase() === 'stanley';
                const bIsStanley = b.name.trim().toLowerCase() === 'stanley';
                if (aIsStanley && !bIsStanley) return -1;
                if (!aIsStanley && bIsStanley) return 1;
                return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
            });
            let html = '';

            if (folders.length > 0) {
                html += `<div style="font-size:11.5px;font-weight:800;color:#047857;text-transform:uppercase;letter-spacing:0.04em;margin:2px 4px 8px 4px;">${isEn ? 'Folders' : 'Carpetas'} (${folders.length})</div>`;
                html += `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:${rootRecipes.length > 0 ? '18px' : '0'};">`;
                html += folders.map(f => {
                    const safeArg = escape(f.name).replace(/'/g, '&#39;');
                    return `
                        <button type="button"
                            onclick="window.adminUsersManager.openInspectedFolder('${safeArg}')"
                            style="width:100%;text-align:left;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;border:1px solid #BBF7D0;background:#F0FDF4;cursor:pointer;font-family:inherit;box-sizing:border-box;">
                            <div style="width:40px;height:40px;border-radius:12px;background:#DCFCE7;color:#059669;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                                <span class="material-symbols-outlined" style="font-size:22px;font-variation-settings:'FILL' 1;">folder</span>
                            </div>
                            <div style="flex:1;min-width:0;">
                                <div style="font-size:14.5px;font-weight:700;color:#064E3B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escape(f.name)}</div>
                                <div style="font-size:12px;color:#047857;font-weight:500;margin-top:2px;">${f.count} ${f.count === 1 ? (isEn ? 'recipe' : 'receta') : (isEn ? 'recipes' : 'recetas')}${f.isShared ? (isEn ? ' · Shared' : ' · Compartida') : ''}</div>
                            </div>
                            <span class="material-symbols-outlined" style="color:#059669;font-size:20px;flex-shrink:0;">chevron_right</span>
                        </button>
                    `;
                }).join('');
                html += `</div>`;
            }

            if (rootRecipes.length > 0) {
                html += `<div style="font-size:11.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.04em;margin:2px 4px 8px 4px;">${isEn ? 'Recipes without folder' : 'Recetas sin carpeta'} (${rootRecipes.length})</div>`;
                html += `<div style="display:flex;flex-direction:column;gap:8px;">${rootRecipes.map(r => renderRecipeRow(r, false)).join('')}</div>`;
            }

            if (folders.length === 0 && rootRecipes.length === 0) {
                html = `<div style="padding:48px 16px;text-align:center;color:#64748B;"><span class="material-symbols-outlined" style="font-size:44px;color:#CBD5E1;display:block;margin-bottom:8px;">menu_book</span><div style="font-size:14px;font-weight:600;">${isEn ? 'No recipes found' : 'No se encontraron recetas'}</div></div>`;
            }

            body.innerHTML = html;
        }

        async openReadOnlyUserRecipe(recipeId) {
            if (!this.isSuperAdmin()) return;
            const overlay = document.getElementById('admin-user-recipes-overlay');
            const sheet = overlay?.querySelector('.admin-user-recipes-sheet');
            const user = this._inspectedUser;
            const recipe = (this._inspectedUserRecipes || []).find(r => r.id === recipeId);
            if (!sheet || !user || !recipe) return;

            const isEn = this.isEnglish();
            const body = sheet.querySelector('#aur-body');
            const backBtn = sheet.querySelector('#aur-back-btn');
            const closeBtn = sheet.querySelector('#aur-close-btn');
            const searchWrap = sheet.querySelector('#aur-search-wrap');
            const titleEl = sheet.querySelector('#aur-title');
            const subEl = sheet.querySelector('#aur-subtitle');
            const escape = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

            const recipeName = (isEn ? (recipe.name_en || recipe.name_es) : (recipe.name_es || recipe.name_en)) || 'Sin título';
            if (titleEl) {
                titleEl.textContent = recipeName;
                titleEl.style.textAlign = 'center';
                titleEl.style.fontSize = '20px';
            }
            if (subEl) subEl.style.display = 'none';
            const hdrEl = sheet.querySelector('.admin-sheet-header');
            if (hdrEl) hdrEl.style.background = '#FFFFFF';
            if (searchWrap) searchWrap.style.display = 'none';
            if (closeBtn) closeBtn.style.display = 'none';
            this._aurInRecipeDetail = true;
            try { history.pushState({ aurLevel: 'recipe', recipeId }, ''); } catch (e) {}

            if (backBtn) {
                backBtn.style.display = 'flex';
                backBtn.onclick = () => {
                    this._aurInRecipeDetail = false;
                    const searchVal = sheet.querySelector('#aur-search-input')?.value || '';
                    this._renderUserRecipesList(sheet, user, searchVal);
                };
            }

            if (body) {
                body.innerHTML = window.utils && window.utils.getSkeletonHtml ? window.utils.getSkeletonHtml('generic', 1) : '<div style="padding:24px;text-align:center;">Cargando...</div>';
            }

            try {
                const [{ data: ingredients }, { data: steps }] = await Promise.all([
                    window.supabaseClient
                        .from('ingredients')
                        .select('id, name_es, name_en, quantity, unit_es, unit_en, order_index')
                        .eq('recipe_id', recipeId)
                        .order('order_index', { ascending: true }),
                    window.supabaseClient
                        .from('preparation_steps')
                        .select('id, step_number, instruction_es, instruction_en, time_minutes')
                        .eq('recipe_id', recipeId)
                        .order('step_number', { ascending: true })
                ]);

                this._inspectedRecipeDetail = { recipe, ingredients: ingredients || [], steps: steps || [] };
                this._inspectedScale = 1;

                // Two-tone title matching recipe-detail.html (first word green, rest black)
                if (titleEl) {
                    const words = String(recipeName).trim().split(/\s+/);
                    const highlightCount = (words.length > 2 && words[0].length <= 2) ? 2 : 1;
                    const firstWord = escape(words.slice(0, highlightCount).join(' '));
                    const restWords = escape(words.slice(highlightCount).join(' '));
                    titleEl.innerHTML = `<span style="color:#10B981;">${firstWord}</span>${restWords ? ` <span style="color:#111827;">${restWords}</span>` : ''}`;
                }

                const desc = (isEn ? (recipe.description_en || recipe.description_es) : (recipe.description_es || recipe.description_en)) || '';
                const folder = (recipe.pantry_es || recipe.pantry_en || '').trim();

                const formatQty = (q) => {
                    if (q === null || q === undefined || q === '' || isNaN(Number(q))) return '';
                    const scaled = Number(q) * (this._inspectedScale || 1);
                    return Number.isInteger(scaled) ? String(scaled) : parseFloat(scaled.toFixed(2)).toString();
                };

                const noSpaceUnits = /^(g|gr|kg|ml|l|oz|lb)$/i;
                const formatQtyUnit = (qStr, uStr) => {
                    if (!qStr && !uStr) return '';
                    if (!qStr) return uStr;
                    if (!uStr) return qStr;
                    return noSpaceUnits.test(uStr) ? `${qStr}${uStr}` : `${qStr} ${uStr}`;
                };

                const renderIngRows = () => (ingredients || []).length > 0
                    ? ingredients.map(ing => {
                        const qty = formatQty(ing.quantity);
                        const unit = ((isEn ? (ing.unit_en || ing.unit_es) : (ing.unit_es || ing.unit_en)) || '').trim();
                        const name = ((isEn ? (ing.name_en || ing.name_es) : (ing.name_es || ing.name_en)) || '').trim();
                        const qtyUnit = formatQtyUnit(qty, unit);
                        return `
                            <div style="display:flex;align-items:center;gap:14px;padding:12px 0;cursor:pointer;" onclick="const c=this.querySelector('.aur-check-ring');const on=c.dataset.checked==='1';c.dataset.checked=on?'0':'1';c.style.background=on?'#F8FAFC':'#10B981';c.style.borderColor=on?'#A7F3D0':'#10B981';c.innerHTML=on?'':'<span class=\\'material-symbols-outlined\\' style=\\'font-size:18px;color:#fff;font-weight:700;\\'>check</span>';this.querySelector('.aur-ing-text').style.opacity=on?'1':'0.45';this.querySelector('.aur-ing-text').style.textDecoration=on?'none':'line-through';">
                                <div class="aur-check-ring" data-checked="0" style="width:34px;height:34px;border-radius:50%;border:2.5px solid #A7F3D0;background:#F8FAFC;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all 0.18s ease;"></div>
                                <div class="aur-ing-text" style="font-size:16px;color:#111827;line-height:1.35;transition:opacity 0.18s ease;">
                                    ${qtyUnit ? `<strong class="aur-qty-val" data-base="${ing.quantity ?? ''}" data-unit="${escape(unit)}" style="color:#10B981;font-weight:800;margin-right:6px;">${escape(qtyUnit)}</strong>` : ''}<span>${escape(name)}</span>
                                </div>
                            </div>
                        `;
                    }).join('')
                    : `<div style="font-size:14px;color:#94A3B8;padding:8px 0;">${isEn ? 'No ingredients' : 'Sin ingredientes registrados'}</div>`;

                const stepsHtml = (steps || []).length > 0
                    ? steps.map((st, idx) => {
                        const text = (isEn ? (st.instruction_en || st.instruction_es) : (st.instruction_es || st.instruction_en)) || '';
                        return `<div style="display:flex;gap:12px;padding:12px 0;border-bottom:1px solid #F1F5F9;"><div style="width:28px;height:28px;border-radius:50%;background:#ECFDF5;color:#059669;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${st.step_number || idx + 1}</div><div style="font-size:15px;color:#1E293B;line-height:1.5;flex:1;">${escape(text)}</div></div>`;
                    }).join('')
                    : `<div style="font-size:14px;color:#94A3B8;">${isEn ? 'No preparation steps' : 'Sin pasos de preparación'}</div>`;

                body.style.background = '#FFFFFF';
                body.innerHTML = `
                    <div style="display:flex;flex-direction:column;gap:20px;padding:4px 2px 16px 2px;">
                        <!-- Selector de porciones estilo recipe-detail -->
                        <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 0 14px 0;border-bottom:1px solid #F1F5F9;">
                            <div>
                                <div style="font-size:11.5px;font-weight:800;letter-spacing:0.04em;color:#111827;text-transform:uppercase;">${isEn ? 'Select Servings' : 'Seleccionar Porciones'}</div>
                                <div id="aur-scale-label" style="font-size:12px;color:#64748B;font-weight:600;margin-top:2px;">${isEn ? 'Original recipe' : 'Receta original'}</div>
                            </div>
                            <div style="display:flex;align-items:center;gap:10px;background:#F0FDF4;padding:5px 6px;border-radius:9999px;">
                                <button type="button" id="aur-scale-dec" style="width:32px;height:32px;border-radius:50%;border:none;background:#E55B43;color:#FFFFFF;font-size:18px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">−</button>
                                <span id="aur-scale-val" style="min-width:22px;text-align:center;font-size:18px;font-weight:800;color:#111827;">1</span>
                                <button type="button" id="aur-scale-inc" style="width:32px;height:32px;border-radius:50%;border:none;background:#10B981;color:#FFFFFF;font-size:18px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">+</button>
                            </div>
                        </div>

                        ${desc ? `
                            <div>
                                <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;color:#111827;margin-bottom:10px;">
                                    <span class="material-symbols-outlined" style="font-size:20px;color:#475569;">description</span>
                                    <span>${isEn ? 'Description' : 'Descripción'}</span>
                                </div>
                                <div style="font-size:15px;color:#475569;line-height:1.5;">${escape(desc)}</div>
                            </div>
                        ` : ''}

                        <div>
                            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                                <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;color:#111827;">
                                    <span class="material-symbols-outlined" style="font-size:20px;color:#475569;">grocery</span>
                                    <span>${isEn ? 'Ingredients' : 'Ingredientes'}</span>
                                </div>
                                ${folder ? `<span style="font-size:11.5px;font-weight:700;color:#047857;background:#ECFDF5;padding:3px 10px;border-radius:9999px;">📁 ${escape(folder)}</span>` : ''}
                            </div>
                            <div>${renderIngRows()}</div>
                        </div>

                        ${(steps || []).length > 0 ? `
                            <div>
                                <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;color:#111827;margin-bottom:8px;">
                                    <span class="material-symbols-outlined" style="font-size:20px;color:#475569;">format_list_numbered</span>
                                    <span>${isEn ? 'Preparation' : 'Preparación'}</span>
                                </div>
                                <div>${stepsHtml}</div>
                            </div>
                        ` : ''}

                        <button type="button" id="aur-copy-btn"
                            onclick="window.adminUsersManager.copyUserRecipeToAdmin()"
                            style="width:100%;height:46px;border-radius:9999px;border:none;background:var(--primary, #10B981);color:#FFFFFF;font-size:14.5px;font-weight:700;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;box-shadow:0 4px 14px rgba(16,185,129,0.28);margin-top:8px;">
                            <span class="material-symbols-outlined" style="font-size:19px;">content_copy</span>
                            <span>${isEn ? 'Copy to my recipes' : 'Copiar a mi recetario'}</span>
                        </button>
                    </div>
                `;

                const applyScale = (nextScale) => {
                    this._inspectedScale = Math.max(0.25, Math.min(10, nextScale));
                    const valEl = body.querySelector('#aur-scale-val');
                    const lblEl = body.querySelector('#aur-scale-label');
                    if (valEl) {
                        valEl.textContent = this._inspectedScale < 1
                            ? `÷${Math.round(1 / this._inspectedScale)}`
                            : (Number.isInteger(this._inspectedScale) ? String(this._inspectedScale) : this._inspectedScale.toFixed(2));
                        valEl.style.color = this._inspectedScale < 1 ? '#E55B43' : (this._inspectedScale > 1 ? '#10B981' : '#111827');
                    }
                    if (lblEl) {
                        lblEl.textContent = this._inspectedScale === 1
                            ? (isEn ? 'Original recipe' : 'Receta original')
                            : (this._inspectedScale > 1 ? `×${this._inspectedScale}` : `÷${Math.round(1 / this._inspectedScale)}`);
                    }
                    body.querySelectorAll('.aur-qty-val').forEach(el => {
                        const base = el.getAttribute('data-base');
                        const unit = el.getAttribute('data-unit') || '';
                        const qStr = formatQty(base);
                        el.textContent = formatQtyUnit(qStr, unit);
                    });
                };
                body.querySelector('#aur-scale-dec')?.addEventListener('click', () => {
                    const s = this._inspectedScale;
                    applyScale(s > 1 ? s - 1 : (s === 1 ? 0.5 : (s === 0.5 ? 0.25 : 0.25)));
                });
                body.querySelector('#aur-scale-inc')?.addEventListener('click', () => {
                    const s = this._inspectedScale;
                    applyScale(s < 0.5 ? 0.5 : (s < 1 ? 1 : s + 1));
                });
            } catch (err) {
                console.error('❌ Error cargando detalle de receta:', err);
                if (body) {
                    body.innerHTML = `<div style="padding:32px 16px;text-align:center;color:#DC2626;font-size:14px;">${isEn ? 'Could not load recipe details.' : 'No se pudo cargar el detalle de la receta.'}</div>`;
                }
            }
        }

        async copyUserRecipeToAdmin() {
            if (!this.isSuperAdmin() || !this._inspectedRecipeDetail || !window.supabaseClient) return;
            const myId = window.authManager?.currentUser?.id;
            if (!myId) return;
            const isEn = this.isEnglish();
            const btn = document.getElementById('aur-copy-btn');
            if (btn) btn.disabled = true;

            try {
                const { recipe, ingredients, steps } = this._inspectedRecipeDetail;
                const { data: inserted, error: recErr } = await window.supabaseClient
                    .from('recipes')
                    .insert([{
                        user_id: myId,
                        name_es: recipe.name_es || recipe.name_en || 'Receta copiada',
                        name_en: recipe.name_en || null,
                        description_es: recipe.description_es || null,
                        description_en: recipe.description_en || null,
                        pantry_es: '',
                        pantry_en: '',
                        personal_notes: recipe.personal_notes || null,
                        is_active: true
                    }])
                    .select('id')
                    .single();
                if (recErr) throw recErr;

                if (ingredients.length > 0) {
                    await window.supabaseClient.from('ingredients').insert(
                        ingredients.map((ing, i) => ({
                            recipe_id: inserted.id,
                            name_es: ing.name_es || null,
                            name_en: ing.name_en || null,
                            quantity: ing.quantity ?? null,
                            unit_es: ing.unit_es || null,
                            unit_en: ing.unit_en || null,
                            order_index: ing.order_index ?? i
                        }))
                    );
                }
                if (steps.length > 0) {
                    await window.supabaseClient.from('preparation_steps').insert(
                        steps.map((st, i) => ({
                            recipe_id: inserted.id,
                            step_number: st.step_number ?? (i + 1),
                            instruction_es: st.instruction_es || null,
                            instruction_en: st.instruction_en || null,
                            time_minutes: st.time_minutes ?? null
                        }))
                    );
                }

                const rName = (recipe.name_es || recipe.name_en || '').trim();
                this.notify(
                    isEn
                        ? `Copied <span style="color:var(--primary-dark,#047857);font-weight:700;">${rName}</span> to your recipes`
                        : `Receta <span style="color:var(--primary-dark,#047857);font-weight:700;">${rName}</span> copiada a tu recetario`,
                    'success',
                    3200
                );
            } catch (err) {
                console.error('❌ Error copiando receta:', err);
                this.notify(isEn ? 'Could not copy recipe' : 'No se pudo copiar la receta', 'error');
            } finally {
                if (btn) btn.disabled = false;
            }
        }
    }

    window.adminUsersManager = new AdminUsersManager();
})();
