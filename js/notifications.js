/**
 * NotificationManager - Recipe Pantry
 * Maneja las notificaciones de archivos compartidos
 * Con flujo interactivo: Aceptar (agregar a mis recetas) / Dejar en compartidas
 */
class NotificationManager {
    constructor() {
        this.notifications = [];
        this.lastCount = 0;
        this.isReady = false;
        this.pendingNotifications = [];
        // IDs descartados: persisten en localStorage para sobrevivir refresco de página.
        // Evita que fetchNotifications los vuelva a mostrar aunque Supabase tarde en
        // actualizar leido=true.
        try {
            const saved = localStorage.getItem('rp_dismissed_notif_ids');
            this._dismissedIds = saved ? new Set(JSON.parse(saved)) : new Set();
            this._dismissedIds.delete('update-1');
            this._dismissedIds.delete('sync-prompt-1');
            this._dismissedIds.delete('trail-reminder-1');
        } catch (e) {
            this._dismissedIds = new Set();
        }
        this._listenersBound = false;
        this._lastRenderedKeys = '';
    }

    async init() {
        console.log('🔔 [Notifications] Iniciando manager...');
        this.menu = document.getElementById('notifications-menu');
        this.badge = document.getElementById('notifications-badge');
        this.list = document.getElementById('notifications-list');

        await this.fetchNotifications();
        this.setupRealtime();
        
        this.isReady = true;
        // Procesar pendientes si las hay
        if (this.pendingNotifications.length > 0) {
            console.log(`🔔 [Notifications] Procesando ${this.pendingNotifications.length} notificaciones pendientes...`);
            this.pendingNotifications.forEach(fn => fn());
            this.pendingNotifications = [];
        }

        if (!this._listenersBound) {
            this._listenersBound = true;

            // Cerrar menú al hacer clic fuera
            document.addEventListener('mousedown', (e) => {
                if (this.menu && !this.menu.classList.contains('hidden')) {
                    const btn = document.getElementById('btn-notifications');
                    if (btn && !this.menu.contains(e.target) && !btn.contains(e.target)) {
                        this.menu.classList.add('hidden');
                    }
                }
            });

            // Refrescar notificaciones al volver a la app o enfocar la pantalla
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    this.fetchNotifications();
                }
            });
            window.addEventListener('focus', () => {
                this.fetchNotifications();
            });
        }

        // Comprobar si acabamos de actualizar para mostrar confirmación de éxito
        if (sessionStorage.getItem('recipe_pantry_just_updated')) {
            sessionStorage.removeItem('recipe_pantry_just_updated');
            const isEn = window.i18n && window.i18n.getLang() === 'en';
            setTimeout(() => {
                if (window.utils && window.utils.showToast) {
                    window.utils.showToast(
                        isEn ? '✨ Recipe Pantry updated to the latest version!' : '✨ ¡Recipe Pantry se ha actualizado a la última versión!',
                        'success',
                        4500
                    );
                }
            }, 700);
        }

        // ── Firebase Push Notifications ──────────────────────────────────────
        // Registrar token FCM si el usuario está autenticado
        const currentUser = window.authManager?.currentUser;
        if (currentUser?.id) {
            if (typeof window.registerPushToken === 'function') {
                window.registerPushToken(currentUser.id);
            } else {
                // push.js puede no haber cargado aún si está después en el DOM
                window.addEventListener('push:ready', () => {
                    window.registerPushToken(currentUser.id);
                }, { once: true });
            }
        }

        // Escuchar mensajes push en foreground para refrescar el badge
        window.addEventListener('push:foreground', (e) => {
            console.log('📬 [Notifications] Push foreground recibido:', e.detail);
            // Refrescar notificaciones desde Supabase
            setTimeout(() => this.fetchNotifications(), 800);
        });

        // Inicializar handler de foreground
        if (typeof window.initForegroundPush === 'function') {
            window.initForegroundPush();
        }

        // Escuchar clics en notificaciones push desde el Service Worker
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data?.type === 'PUSH_CLICKED') {
                    console.log('📬 [Notifications] Push clicked message recibido desde SW:', event.data);
                    this.fetchNotifications();
                    setTimeout(() => {
                        if (this.menu && this.menu.classList.contains('hidden')) {
                            this.toggleMenu();
                        }
                    }, 500);
                }
            });
        }
        // ─────────────────────────────────────────────────────────────────────
    }

    async fetchNotifications(force = false) {
        try {
            const now = Date.now();
            if (!force && this._lastFetch && (now - this._lastFetch < 2500)) {
                return;
            }
            this._lastFetch = now;

            const user = window.authManager?.currentUser;
            if (!user) {
                console.warn('⚠️ [Notifications] No hay usuario para buscar notificaciones');
                return;
            }

            console.log(`🔔 [Notifications] Buscando notificaciones para user_id: ${user.id}`);

            const { data, error } = await window.supabaseClient
                .from('notifications')
                .select(`
                    id, 
                    created_at, 
                    leido, 
                    type,
                    from_user_id, 
                    recipe_id,
                    metadata,
                    from_user:users!from_user_id(first_name, last_name, email, prefix, avatar_url),
                    recipe:recipes(id, name_es, name_en)
                `)
                .eq('user_id', user.id)
                .is('leido', false)
                .order('created_at', { ascending: false });

            if (error) throw error;
            console.log(`🔔 [Notifications] Fetch successful for ${user.id}. Rows: ${data?.length || 0}`);
            if (data && data.length > 0) {
                console.log('🔔 [Notifications] Detalle de datos crudos:', data);
            }

            const serverNotifications = data.map(n => {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const recipeName = isEn ? (n.recipe?.name_en || n.recipe?.name_es) : n.recipe?.name_es;
                const senderName = [n.from_user?.first_name, n.from_user?.last_name].filter(Boolean).join(' ')
                    || n.from_user?.email
                    || (isEn ? 'Someone' : 'Alguien');
                const senderPrefix = n.from_user?.prefix || (isEn ? 'Chef' : 'Chef');
                const senderAvatar = n.from_user?.avatar_url || '';
                let meta = n.metadata || {};
                if (typeof meta === 'string') {
                    try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
                }
                const isMenu = n.type === 'menu_shared';
                const isNote = n.type === 'note_shared';
                const isFolder = n.type === 'folder_shared' || Boolean(meta.folder_name);
                const isBatch = !isFolder && (n.type === 'recipes_shared' || (Array.isArray(meta.recipe_ids) && meta.recipe_ids.length > 1));
                const batchCount = meta.recipe_count || (Array.isArray(meta.recipe_ids) ? meta.recipe_ids.length : 1);
                const restaurantName = meta.restaurant_name || (isEn ? 'Restaurant Menu' : 'Carta de Restaurante');
                const noteTitle = meta.note_title || (isEn ? 'Shared Note' : 'Nota compartida');
                const noteId = meta.note_id || n.recipe_id || null;
                const batchTitle = isEn ? `${batchCount} Shared recipes` : `${batchCount} Recetas compartidas`;

                return {
                    id: n.id,
                    recipeId: n.recipe_id,
                    recipeName: isMenu ? restaurantName : (isNote ? noteTitle : (isBatch ? batchTitle : (recipeName || (isEn ? 'Shared Recipe' : 'Receta compartida')))),
                    type: isFolder ? 'folder_shared' : (isBatch ? 'recipes_shared' : (n.type || 'recipe_shared')),
                    noteId: noteId,
                    noteTitle: noteTitle,
                    metadata: meta,
                    folderName: meta.folder_name || '',
                    recipeIds: Array.isArray(meta.recipe_ids) ? meta.recipe_ids : (n.recipe_id ? [n.recipe_id] : []),
                    recipeCount: batchCount,
                    menuId: meta.menu_id || null,
                    restaurantName: restaurantName,
                    menuMessage: meta.message || '',
                    timestamp: n.created_at,
                    sender: senderName,
                    prefix: senderPrefix,
                    avatarUrl: senderAvatar,
                    leido: n.leido
                };
            });

            // Preservar notificaciones locales (update, sync, trail_reminder, welcome)
            const localNotifications = this.notifications.filter(n =>
                ['app_update', 'offline_sync', 'trail_reminder', 'welcome'].includes(n.type)
            );
            this.notifications = [...localNotifications, ...serverNotifications];
            
            // Eliminar duplicados por ID
            const seen = new Set();
            this.notifications = this.notifications.filter(n => {
                if (!n.id) return true;
                const duplicate = seen.has(n.id);
                seen.add(n.id);
                return !duplicate;
            });

            // ⚡ Filtrar IDs descartados localmente (Supabase puede tardar en actualizar leido=true)
            // Esto evita el flash de 1 segundo donde la notificación reaparece brevemente
            if (this._dismissedIds && this._dismissedIds.size > 0) {
                this.notifications = this.notifications.filter(n => !this._dismissedIds.has(n.id));
            }

            this.updateBadge({ preserveOpenMenu: true });
            if (this.menu && !this.menu.classList.contains('hidden')) {
                const currentKeys = this.notifications.map(n => `${n.id}:${n.type}:${n.recipeName}`).join('|');
                if (this._lastRenderedKeys !== currentKeys) {
                    this.renderMenu();
                }
            }
        } catch (err) {
            console.error('❌ [Notifications] Error en fetchNotifications:', err);
        }
    }

    setupRealtime() {
        const user = window.authManager?.currentUser;
        if (!user) return;
        const userId = user.id;

        console.log(`📡 [Notifications] Configurando Realtime (INSERT) para user_id: ${userId}`);

        const channel = window.supabaseClient
            .channel(`notifications:${userId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'notifications',
                filter: `user_id=eq.${userId}`
            }, (payload) => {
                console.log('📬 [Notifications] Nuevo registro detectado vía Realtime!', payload);
                
                // Optimistic UI Update: Mostrar en la campana de inmediato
                if (payload.new && payload.new.id) {
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    const nType = payload.new.type || 'recipe_shared';
                    let meta = payload.new.metadata || {};
                    if (typeof meta === 'string') {
                        try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
                    }
                    const isMenu = nType === 'menu_shared';
                    const isFolder = nType === 'folder_shared' || Boolean(meta.folder_name);
                    const isBatch = !isFolder && (nType === 'recipes_shared' || (Array.isArray(meta.recipe_ids) && meta.recipe_ids.length > 1));
                    const batchCount = meta.recipe_count || (Array.isArray(meta.recipe_ids) ? meta.recipe_ids.length : 1);
                    const batchTitle = isEn ? `${batchCount} Shared recipes` : `${batchCount} Recetas compartidas`;
                    const restaurantName = meta.restaurant_name || (isEn ? 'Restaurant Menu' : 'Carta de Restaurante');
                    this.notifications.unshift({
                        id: payload.new.id,
                        recipeId: payload.new.recipe_id,
                        recipeName: isMenu ? restaurantName : (isBatch ? batchTitle : (isEn ? 'Loading recipe...' : 'Cargando receta...')),
                        type: isFolder ? 'folder_shared' : (isBatch ? 'recipes_shared' : nType),
                        folderName: meta.folder_name || '',
                        recipeIds: Array.isArray(meta.recipe_ids) ? meta.recipe_ids : (payload.new.recipe_id ? [payload.new.recipe_id] : []),
                        recipeCount: meta.recipe_count || (Array.isArray(meta.recipe_ids) ? meta.recipe_ids.length : 1),
                        menuId: meta.menu_id || null,
                        restaurantName: restaurantName,
                        menuMessage: meta.message || '',
                        timestamp: payload.new.created_at || new Date().toISOString(),
                        sender: '...',
                        prefix: '',
                        avatarUrl: '',
                        leido: false
                    });
                    this.updateBadge(); // Esto hará que tiemble y suba el contador inmediatamente
                    if (this.menu && !this.menu.classList.contains('hidden')) {
                        this.renderMenu();
                    }
                }

                // Delay para asegurar que los joins (from_user, recipes) estén listos
                setTimeout(() => this.fetchNotifications(), 800);
                
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const isBatchNotif = payload.new?.type === 'recipes_shared' || (Array.isArray(payload.new?.metadata?.recipe_ids) && payload.new.metadata.recipe_ids.length > 1);
                const toastMsg = (payload.new?.type === 'folder_shared')
                    ? (isEn ? '📁 You have received a new folder!' : '📁 ¡Has recibido una nueva carpeta!')
                    : (payload.new?.type === 'menu_shared')
                    ? (isEn ? '🍽️ You have been invited to a restaurant menu!' : '🍽️ ¡Te han compartido una carta de restaurante!')
                    : isBatchNotif
                    ? (isEn ? '📚 You have received multiple shared recipes!' : '📚 ¡Has recibido varias recetas compartidas!')
                    : (isEn ? '🔔 You have received a new recipe!' : '🔔 ¡Has recibido una nueva receta!');
                if (window.utils && window.utils.showToast) {
                    window.utils.showToast(toastMsg, 'info');
                }
            });

        channel.subscribe((status) => {
            console.log(`📡 [Notifications] Realtime Channel Status: ${status}`);
        });
    }

    updateBadge(options = {}) {
        if (!this.badge) {
            this.badge = document.getElementById('notifications-badge');
        }
        const unreadCount = this.notifications.filter(n => !n.leido).length;
        console.log(`🔔 [Notifications] Actualizando badge: ${unreadCount} pendientes`);
        const btn = document.getElementById('btn-notifications');
        const wrapper = document.querySelector('.notifications-wrapper');
        const actionsContainer = document.querySelector('#mainTopBar .top-bar-actions-m3');
        const topBar = document.getElementById('mainTopBar');

        if (unreadCount > 0) {
            if (this.badge) {
                this.badge.classList.remove('hidden');
                this.badge.textContent = unreadCount;
            }
            if (actionsContainer) actionsContainer.classList.remove('hidden');
            if (wrapper) wrapper.classList.remove('hidden');
            if (btn) btn.classList.remove('hidden');
            if (topBar) topBar.classList.remove('no-notifications');
            if (this.lastCount < unreadCount && btn) {
                btn.classList.add('bell-shake');
                setTimeout(() => btn.classList.remove('bell-shake'), 1000);
            }
        } else {
            if (this.badge) this.badge.classList.add('hidden');
            const isMenuOpen = this.menu && !this.menu.classList.contains('hidden');
            if (options && options.preserveOpenMenu && isMenuOpen) {
                this.lastCount = unreadCount;
                return;
            }
            const isMobile = window.innerWidth <= 768;
            if (isMobile) {
                if (actionsContainer) actionsContainer.classList.add('hidden');
                if (wrapper) wrapper.classList.add('hidden');
                if (btn) btn.classList.add('hidden');
                if (topBar) topBar.classList.add('no-notifications');
            } else {
                if (actionsContainer) actionsContainer.classList.remove('hidden');
                if (wrapper) wrapper.classList.remove('hidden');
                if (btn) btn.classList.remove('hidden');
                if (topBar) topBar.classList.remove('no-notifications');
            }
            if (isMenuOpen) {
                this.menu.classList.add('hidden');
            }
        }
        this.lastCount = unreadCount;
    }

    /**
     * Descarta una notificación localmente de forma instantánea.
     * Añade al blocklist (_dismissedIds) para que fetchNotifications nunca la vuelva a mostrar,
     * incluso si Supabase aún no ha procesado el UPDATE leido=true.
     */
    _dismissLocally(notificationId) {
        if (!notificationId) return;
        const isTransientLocal = ['update-1', 'sync-prompt-1', 'trail-reminder-1'].includes(notificationId);
        if (!isTransientLocal) {
            this._dismissedIds.add(notificationId);
            // Persistir en localStorage para sobrevivir refresco de página
            try {
                // Mantener solo los últimos 50 IDs para no saturar localStorage
                const arr = Array.from(this._dismissedIds).slice(-50);
                localStorage.setItem('rp_dismissed_notif_ids', JSON.stringify(arr));
            } catch (e) {}
        }
        this.notifications = this.notifications.filter(n => n.id !== notificationId);
        this.updateBadge();
        this.renderMenu();
    }

    addUpdateNotification(worker) {
        if (!this.isReady) {
            console.log('🔔 [Notifications] Manager no listo, encolando actualización...');
            this.pendingNotifications.push(() => this.addUpdateNotification(worker));
            return;
        }

        console.log('🔔 [Notifications] Agregando tarjeta de actualización manual...');
        if (sessionStorage.getItem('rp_dismissed_update_notification') === 'true' || (this._dismissedIds && this._dismissedIds.has('update-1'))) {
            console.log('🔔 [Notifications] Actualización ya descartada previamente.');
            return;
        }
        this.updateWorker = worker;
        // Evitar duplicados en la lista de UI
        if (this.notifications.some(n => n.type === 'app_update')) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';

        // Añadir al principio de la lista
        this.notifications.unshift({
            id: 'update-1',
            type: 'app_update',
            recipeName: isEn ? 'New Version Available' : 'Nueva versión disponible',
            sender: 'Sistema',
            timestamp: new Date().toISOString(),
            leido: false
        });

        this.updateBadge();
        if (this.menu && !this.menu.classList.contains('hidden')) {
            this.renderMenu();
        }

        // Animar la campana de forma llamativa para que el usuario lo note
        const btn = document.getElementById('btn-notifications');
        if (btn) {
            btn.classList.add('bell-update-pulse');
        }
    }

    addSyncNotification() {
        if (!this.isReady) {
            console.log('🔔 [Notifications] Manager no listo, encolando aviso de sync...');
            this.pendingNotifications.push(() => this.addSyncNotification());
            return;
        }

        // Evitar duplicados
        if (this.notifications.some(n => n.type === 'offline_sync')) return;

        const isEn = window.i18n && window.i18n.getLang() === 'en';

        // Añadir al principio de la lista
        this.notifications.unshift({
            id: 'sync-prompt-1',
            type: 'offline_sync',
            recipeName: isEn ? 'Recipes Offline' : 'Recetas Offline',
            sender: 'Sistema',
            timestamp: new Date().toISOString(),
            leido: false
        });

        this.updateBadge();
        if (this.menu && !this.menu.classList.contains('hidden')) {
            this.renderMenu();
        }
    }

    addTrailNotification(userName, force = false) {
        if (!this.isReady) {
            this.pendingNotifications.push(() => this.addTrailNotification(userName, force));
            return;
        }

        const excludedTrailEmails = ['cloudtkevin90@gmail.com'];
        let currentEmail = '';
        try {
            currentEmail = (
                window.authManager?.currentUser?.email ||
                window.authManager?.session?.user?.email ||
                (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').email) ||
                ''
            ).toLowerCase().trim();
        } catch (e) {}
        if (
            (currentEmail && excludedTrailEmails.includes(currentEmail)) ||
            window.tasksManager?.isExcludedFromTrailNotifications?.()
        ) {
            this.notifications = this.notifications.filter(
                n => n.id !== 'trail-reminder-1' && n.type !== 'trail_reminder'
            );
            this.updateBadge({ preserveOpenMenu: true });
            return;
        }

        const notifId = 'trail-reminder-1';
        if (force) {
            sessionStorage.removeItem('rp_dismissed_trail_notification');
            if (this._dismissedIds) this._dismissedIds.delete(notifId);
        }

        if (sessionStorage.getItem('rp_dismissed_trail_notification') === 'true') {
            return;
        }
        if (this._dismissedIds) {
            this._dismissedIds.delete(notifId);
        }

        const isEn = window.i18n && window.i18n.getLang() === 'en';
        const name = (userName || 'Chef').trim();

        // Si ya existe, actualizar el nombre del usuario en caso de que se haya hidratado después
        const existing = this.notifications.find(n => n.type === 'trail_reminder');
        if (existing) {
            if (name && name !== 'Chef' && existing.userName !== name) {
                existing.userName = name;
                existing.recipeName = isEn ? `Trail Reminder - ${name}` : `Recordatorio Trail - ${name}`;
                if (this.menu && !this.menu.classList.contains('hidden')) {
                    this.renderMenu();
                }
            }
            this.updateBadge({ preserveOpenMenu: true });
            return;
        }

        this.notifications.unshift({
            id: notifId,
            type: 'trail_reminder',
            recipeName: isEn ? `Trail Reminder - ${name}` : `Recordatorio Trail - ${name}`,
            sender: 'Trail App',
            userName: name,
            timestamp: new Date().toISOString(),
            leido: false
        });

        this.updateBadge({ preserveOpenMenu: true });
        if (this.menu && !this.menu.classList.contains('hidden')) {
            this.renderMenu();
        }
    }

    showBellTooltip(title, subtitle) {
        if (document.getElementById('bell-tooltip-offline')) return;
        const bellWrapper = document.querySelector('.notifications-wrapper');
        const bellBtn = document.getElementById('btn-notifications');
        if (!bellWrapper || !bellBtn) return;

        // Inyectar estilos una sola vez
        if (!document.getElementById('bell-tooltip-styles')) {
            const style = document.createElement('style');
            style.id = 'bell-tooltip-styles';
            style.textContent = `
                .bell-offline-tooltip {
                    position: absolute;
                    top: calc(100% + 12px);
                    right: -6px;
                    z-index: 99999;
                    background: #FFFFFF;
                    border: 1.5px solid rgba(16, 185, 129, 0.35);
                    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(16, 185, 129, 0.15);
                    border-radius: 18px;
                    padding: 12px 14px;
                    min-width: 250px;
                    max-width: 290px;
                    cursor: pointer;
                    animation: bellTooltipFadeIn 0.3s cubic-bezier(0.2, 0, 0, 1);
                    box-sizing: border-box;
                }
                @keyframes bellTooltipFadeIn {
                    from { opacity: 0; transform: translateY(-8px) scale(0.95); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .bell-offline-tooltip.slide-out {
                    opacity: 0;
                    transform: translateY(-6px) scale(0.95);
                    transition: all 0.25s ease;
                }
                .bell-tooltip-arrow {
                    position: absolute;
                    top: -7px;
                    right: 18px;
                    width: 12px;
                    height: 12px;
                    background: #FFFFFF;
                    border-top: 1.5px solid rgba(16, 185, 129, 0.35);
                    border-left: 1.5px solid rgba(16, 185, 129, 0.35);
                    transform: rotate(45deg);
                }
                .bell-tooltip-body {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                }
                .bell-tooltip-icon {
                    color: #10B981;
                    font-size: 22px;
                    flex-shrink: 0;
                    margin-top: 1px;
                }
                .bell-tooltip-text {
                    flex: 1;
                    min-width: 0;
                }
                .bell-tooltip-title {
                    font-size: 12.5px;
                    font-weight: 700;
                    color: #111827;
                    display: block;
                    line-height: 1.3;
                }
                .bell-tooltip-desc {
                    font-size: 11px;
                    color: #6B7280;
                    margin-top: 2px;
                    display: block;
                    line-height: 1.35;
                }
                .bell-tooltip-close {
                    background: transparent;
                    border: none;
                    color: #9CA3AF;
                    cursor: pointer;
                    font-size: 14px;
                    padding: 0 0 0 4px;
                    line-height: 1;
                }
                .bell-tooltip-close:hover {
                    color: #111827;
                }
            `;
            document.head.appendChild(style);
        }

        const tooltip = document.createElement('div');
        tooltip.id = 'bell-tooltip-offline';
        tooltip.className = 'bell-offline-tooltip';
        tooltip.innerHTML = `
            <div class="bell-tooltip-arrow"></div>
            <div class="bell-tooltip-body">
                <span class="material-symbols-outlined bell-tooltip-icon">download_for_offline</span>
                <div class="bell-tooltip-text">
                    <span class="bell-tooltip-title">${title}</span>
                    <span class="bell-tooltip-desc">${subtitle}</span>
                </div>
                <button type="button" class="bell-tooltip-close" title="Cerrar">✕</button>
            </div>
        `;

        // Al tocar la burbuja, abre el menú de notificaciones
        tooltip.addEventListener('click', (e) => {
            if (e.target.classList.contains('bell-tooltip-close')) {
                tooltip.classList.add('slide-out');
                setTimeout(() => tooltip.remove(), 250);
                return;
            }
            tooltip.remove();
            this.toggleMenu(e);
        });

        bellWrapper.appendChild(tooltip);

        // Auto ocultar después de 6 segundos
        setTimeout(() => {
            if (document.getElementById('bell-tooltip-offline')) {
                tooltip.classList.add('slide-out');
                setTimeout(() => tooltip.remove(), 250);
            }
        }, 6000);
    }

    toggleMenu(event) {
        if (event) event.stopPropagation();
        if (!this.menu) {
            this.menu = document.getElementById('notifications-menu');
            this.list = document.getElementById('notifications-list');
            this.badge = document.getElementById('notifications-badge');
        }
        if (!this.menu) return;

        const isHidden = this.menu.classList.contains('hidden');
        if (isHidden) {
            this.menu.classList.remove('hidden');
            this.renderMenu();
            this.fetchNotifications();
        } else {
            this.menu.classList.add('hidden');
        }
    }

    closeMenu() {
        if (!this.menu) {
            this.menu = document.getElementById('notifications-menu');
        }
        if (this.menu) {
            this.menu.classList.add('hidden');
        }
    }

    renderMenu() {
        if (!this.list) {
            this.list = document.getElementById('notifications-list');
        }
        if (!this.list) return;

        this._lastRenderedKeys = this.notifications.map(n => `${n.id}:${n.type}:${n.recipeName}`).join('|');

        const isEn = window.i18n && window.i18n.getLang() === 'en';

        if (this.notifications.length === 0) {
            this.list.innerHTML = `
                <div class="notifications-empty">
                    <div class="notifications-empty-icon">
                        <span class="material-symbols-outlined">notifications</span>
                    </div>
                    <p style="color:#111827; font-weight:600; margin-top:8px;">${isEn ? 'No notifications' : 'Sin notificaciones'}</p>
                </div>
            `;
            return;
        }

        try {
            this.list.innerHTML = this.notifications.map(n => {
            if (n.type === 'welcome') {
                return `
                    <div class="notification-item unread" style="background:transparent !important; padding:14px 16px; border-bottom:1px solid #f1f5f9;">
                        <div style="display:flex; align-items:flex-start; gap:12px;">
                            <div class="notification-avatar" style="flex-shrink:0; background:#d7f5e8; color:#0d5f3a; width:38px; height:38px; display:flex; align-items:center; justify-content:center; border-radius:10px; font-size:18px;">
                                🎉
                            </div>
                            <div style="flex:1; min-width:0;">
                                <span style="color:#111827 !important; font-weight:800; display:block; font-size:15px; letter-spacing:-0.2px;">¡Te damos la bienvenida!</span>
                                <span style="color:#111827 !important; font-size:13px; font-weight:500; display:block; margin-top:4px; line-height:1.4;">Toca para abrir tu mensaje de bienvenida.</span>
                                
                                <div style="display:flex; gap:8px; margin-top:10px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleWelcomeClick('${n.id}')"
                                        style="flex:1; padding:8px 12px; background:#10B981; color:white; border:none; border-radius:10px; font-size:12.5px; font-weight:700; cursor:pointer;">
                                        📋 Ver Bienvenida
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'app_update') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const msg = isEn ? 'Tap to apply the new version and reload.' : 'Toca para aplicar la nueva versión y recargar.';
                const btnText = isEn ? 'Update Now' : 'Actualizar ahora';
                return `
                    <div class="notification-item unread" style="background:transparent !important; padding:14px 16px; border-bottom:1px solid #f1f5f9;">
                        <div style="display:flex; align-items:flex-start; gap:12px;">
                            <div class="notification-avatar" style="flex-shrink:0; background:#d7f5e8; color:#0d5f3a; width:38px; height:38px; display:flex; align-items:center; justify-content:center; border-radius:10px; font-size:18px;">
                                🚀
                            </div>
                            <div style="flex:1; min-width:0;">
                                <span style="color:#111827 !important; font-weight:800; display:block; font-size:15px; letter-spacing:-0.2px;">${n.recipeName}</span>
                                <span style="color:#111827 !important; font-size:13px; font-weight:500; display:block; margin-top:4px; line-height:1.4;">${msg}</span>
                                
                                <!-- Action buttons -->
                                <div style="display:flex; gap:8px; margin-top:12px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleUpdateApp('${n.id}')"
                                        style="flex:1; padding:9px 12px; background:#10B981; color:white; border:none; border-radius:10px; font-size:12.5px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
                                        🔄 ${btnText}
                                    </button>
                                    <button onclick="event.stopPropagation(); window.notificationManager.dismissNotification('${n.id}')"
                                        style="padding:8px 14px; background:#f1f5f9; color:#111827; border:1px solid #cbd5e1; border-radius:10px; font-size:14px; font-weight:700; cursor:pointer;"
                                        title="${isEn ? 'Dismiss' : 'Cerrar'}">
                                        ✕
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'trail_reminder') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const name = (n.userName || 'Chef').trim();
                const msg = isEn ? `${name}, you have today's Trail pending to complete.` : `${name}, tienes pendiente hacer el Trail diario.`;
                const btnOpen = isEn ? 'Open Trail' : 'Abrir Trail';
                const btnDismiss = isEn ? 'Dismiss' : 'Entendido';
                return `
                    <div class="notification-item unread" onclick="event.stopPropagation();" style="background:transparent !important; padding:14px 16px; border-bottom:1px solid #f1f5f9; cursor:default;">
                        <div style="display:flex; align-items:flex-start; gap:12px;">
                            <div class="notification-avatar" style="flex-shrink:0; background:#e0f2fe; color:#0284c7; width:38px; height:38px; display:flex; align-items:center; justify-content:center; border-radius:10px; font-size:18px;">
                                📋
                            </div>
                            <div style="flex:1; min-width:0;">
                                <span style="color:#111827 !important; font-weight:800; display:block; font-size:15px; letter-spacing:-0.2px;">${n.recipeName}</span>
                                <span style="color:#111827 !important; font-size:13px; font-weight:500; display:block; margin-top:4px; line-height:1.4;">${msg}</span>
                                <div style="display:flex; gap:8px; margin-top:12px;">
                                    <button type="button" onclick="event.stopPropagation(); window.notificationManager.handleOpenTrail('${n.id}')"
                                            class="btn-accept-m3"
                                            style="padding:8px 14px; font-size:12px; font-weight:700; border-radius:9999px; background:#0284C7; color:#FFFFFF; border:none; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(2,132,199,0.25);">
                                        <span class="material-symbols-outlined" style="font-size:16px;">open_in_new</span>
                                        ${btnOpen}
                                    </button>
                                    <button type="button" onclick="event.stopPropagation(); window.notificationManager.dismissNotification('${n.id}')"
                                            class="btn-reject-m3"
                                            style="padding:8px 12px; font-size:12px; font-weight:600; border-radius:9999px; background:#F4F4F5; color:#71717A; border:none; cursor:pointer;">
                                        ${btnDismiss}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'offline_sync') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const msg = isEn 
                    ? 'Download your recipes to use them without internet (Optional).' 
                    : 'Descarga tus recetas para usarlas sin internet (Opcional).';
                const btnText = isEn ? 'Download Now' : 'Descargar ahora';
                const dismissText = isEn ? 'Dismiss' : 'Omitir';
                return `
                    <div class="notification-item unread" style="background:transparent !important; padding:14px 16px; border-bottom:1px solid #f1f5f9;">
                        <div style="display:flex; align-items:flex-start; gap:12px;">
                            <div class="notification-avatar" style="flex-shrink:0; background:#d7f5e8; color:#0d5f3a; width:38px; height:38px; display:flex; align-items:center; justify-content:center; border-radius:10px; font-size:18px;">
                                📥
                            </div>
                            <div style="flex:1; min-width:0;">
                                <span style="color:#111827 !important; font-weight:800; display:block; font-size:15px; letter-spacing:-0.2px;">${n.recipeName}</span>
                                <span style="color:#111827 !important; font-size:13px; font-weight:500; display:block; margin-top:4px; line-height:1.4;">${msg}</span>
                                
                                <!-- Action buttons -->
                                <div style="display:flex; gap:8px; margin-top:10px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleSyncDownload('${n.id}')"
                                        style="flex:1; padding:8px 12px; background:#10B981; color:white; border:none; border-radius:10px; font-size:12.5px; font-weight:700; cursor:pointer;">
                                        ⚡ ${btnText}
                                    </button>
                                    <button onclick="event.stopPropagation(); window.notificationManager.dismissNotification('${n.id}')"
                                        style="padding:8px 12px; background:#f1f5f9; color:#111827; border:1px solid #cbd5e1; border-radius:10px; font-size:12px; font-weight:600; cursor:pointer;">
                                        ${dismissText}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'folder_shared') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const folderTitle = n.folderName || (isEn ? 'Folder' : 'Carpeta');
                const count = n.recipeCount || (n.recipeIds ? n.recipeIds.length : 0);
                const countText = count ? `(${count} ${count === 1 ? (isEn ? 'recipe' : 'receta') : (isEn ? 'recipes' : 'recetas')})` : '';
                const safeRecipeIdsJson = encodeURIComponent(JSON.stringify(n.recipeIds || []));
                const safeFolderName = encodeURIComponent(n.folderName || '');
                const senderDisplayName = [n.prefix, n.sender].filter(Boolean).join(' ') || (isEn ? 'Someone' : 'Alguien');

                return `
                    <div class="notification-item ${n.leido ? '' : 'unread'}" style="background:transparent !important; padding:16px 18px; border-bottom:1px solid #f1f5f9; position:relative;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                                <div class="notification-avatar" style="flex-shrink:0; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:700; background:#d7f5e8; color:#0d5f3a; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                    ${n.avatarUrl ? `<img src="${n.avatarUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:50%; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" alt="">` : ''}
                                    <span class="material-symbols-outlined" style="${n.avatarUrl ? 'display:none;' : ''}font-size:18px; color:#0d5f3a; font-variation-settings: 'FILL' 1;">person</span>
                                </div>
                                <span style="color:var(--primary, #10B981) !important; font-size:14.5px; font-weight:700; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${senderDisplayName}</span>
                            </div>
                            <button onclick="event.stopPropagation(); window.notificationManager.handleDismissFolder('${n.id}', '${safeRecipeIdsJson}')"
                                style="background:transparent; border:none; color:#9ca3af; font-size:16px; cursor:pointer; padding:2px 6px; line-height:1; transition:color 0.2s;"
                                onmouseover="this.style.color='#111827'" onmouseout="this.style.color='#9ca3af'"
                                title="${isEn ? 'Dismiss' : 'Omitir'}">✕</button>
                        </div>

                        <div style="padding-left:2px;">
                            <span style="color:#111827 !important; font-weight:700; display:flex; align-items:center; gap:6px; font-size:13.5px; line-height:1.4;">
                                <span class="material-symbols-outlined" style="font-size:18px; color:var(--primary, #10B981); font-variation-settings: 'FILL' 1; flex-shrink:0;">folder</span>
                                <span>${isEn ? 'Shared a folder with you:' : 'Te ha compartido una carpeta:'} <strong style="font-weight:800;">${folderTitle}</strong> <span style="font-weight:500; font-size:12px; color:#4b5563;">${countText}</span></span>
                            </span>
                            <span style="color:#6b7280; font-size:11px; display:block; margin-top:4px;">${new Date(n.timestamp).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                            
                            <!-- Action buttons -->
                            <div style="display:flex; flex-direction:column; gap:9px; margin-top:14px;">
                                <button onclick="event.stopPropagation(); window.notificationManager.handleAcceptFolder('${n.id}', '${safeFolderName}', '${safeRecipeIdsJson}')"
                                    style="width:100%; padding:10px 14px; background:#10B981; color:white; border:none; border-radius:12px; font-size:12.5px; font-weight:700; cursor:pointer; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25); transition: transform 0.15s, filter 0.15s;"
                                    onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='none'">
                                    <span class="material-symbols-outlined" style="font-size:18px; font-variation-settings: 'FILL' 1;">folder</span>
                                    <span>${isEn ? 'Save folder' : 'Guardar toda la carpeta'}</span>
                                </button>
                                <div style="display:flex; gap:9px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleDismissFolder('${n.id}', '${safeRecipeIdsJson}')"
                                        style="width:100%; min-height:38px; padding:8px 10px; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                        onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'"
                                        title="${isEn ? 'Dismiss' : 'Omitir'}">
                                        ✕ ${isEn ? 'Dismiss' : 'Omitir'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'menu_shared') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const menuTitle = n.restaurantName || (isEn ? 'Restaurant Menu' : 'Carta de Restaurante');
                const safeMenuId = n.menuId || '';
                const senderDisplayName = [n.prefix, n.sender].filter(Boolean).join(' ') || (isEn ? 'Someone' : 'Alguien');

                return `
                    <div class="notification-item ${n.leido ? '' : 'unread'}" style="background:transparent !important; padding:16px 18px; border-bottom:1px solid #f1f5f9; position:relative;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                                <div class="notification-avatar" style="flex-shrink:0; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:700; background:#d7f5e8; color:#0d5f3a; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                    ${n.avatarUrl ? `<img src="${n.avatarUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:50%; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" alt="">` : ''}
                                    <span class="material-symbols-outlined" style="${n.avatarUrl ? 'display:none;' : ''}font-size:18px; color:#0d5f3a; font-variation-settings: 'FILL' 1;">person</span>
                                </div>
                                <span style="color:var(--primary, #10B981) !important; font-size:14.5px; font-weight:700; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${senderDisplayName}</span>
                            </div>
                            <button onclick="event.stopPropagation(); window.notificationManager.handleDismissMenu('${n.id}', '${safeMenuId}')"
                                style="background:transparent; border:none; color:#9ca3af; font-size:16px; cursor:pointer; padding:2px 6px; line-height:1; transition:color 0.2s;"
                                onmouseover="this.style.color='#111827'" onmouseout="this.style.color='#9ca3af'"
                                title="${isEn ? 'Dismiss' : 'Omitir'}">✕</button>
                        </div>

                        <div style="padding-left:2px;">
                            <span style="color:#111827 !important; font-weight:700; display:flex; align-items:center; gap:6px; font-size:13.5px; line-height:1.4;">
                                <span class="material-symbols-outlined" style="font-size:18px; color:var(--primary, #10B981); font-variation-settings: 'FILL' 1; flex-shrink:0;">restaurant_menu</span>
                                <span>${isEn ? 'Shared restaurant access with you:' : 'Te ha compartido el restaurante:'} <strong style="font-weight:800;">${menuTitle}</strong></span>
                            </span>
                            <span style="color:#111827 !important; font-size:12.5px; font-weight:500; display:block; margin-top:2px;">${isEn ? 'Includes food menu dishes & official allergen matrix' : 'Incluye carta de platos completa y matriz oficial de alérgenos.'}</span>
                            ${n.menuMessage ? `<span style="color:#111827 !important; font-size:12.5px; display:block; margin-top:3px; font-style:italic;">💬 "${n.menuMessage}"</span>` : ''}
                            <span style="color:#6b7280; font-size:11px; display:block; margin-top:4px;">${new Date(n.timestamp).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                            
                            <!-- Action buttons -->
                            <div style="display:flex; flex-direction:column; gap:9px; margin-top:14px;">
                                <button onclick="event.stopPropagation(); window.notificationManager.handleAcceptMenu('${n.id}', '${safeMenuId}')"
                                    style="width:100%; padding:10px 14px; background:#10B981; color:white; border:none; border-radius:12px; font-size:12.5px; font-weight:700; cursor:pointer; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25); transition: transform 0.15s, filter 0.15s;"
                                    onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='none'">
                                    ✅ ${isEn ? 'Accept Restaurant (Menu & Allergens)' : 'Aceptar Restaurante (Carta y Alérgenos)'}
                                </button>
                                <div style="display:flex; gap:9px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleDeclineMenu('${n.id}', '${safeMenuId}')"
                                        style="flex:1; min-height:38px; padding:8px 10px; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                        onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'"
                                        title="${isEn ? 'Decline' : 'Rechazar'}">
                                        ✕ ${isEn ? 'Decline' : 'Rechazar'}
                                    </button>
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleDismissMenu('${n.id}', '${safeMenuId}')"
                                        style="flex:1; min-height:38px; padding:8px 10px; background:#f1f5f9; color:#111827; border:1px solid #cbd5e1; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                        onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'">
                                        ${isEn ? 'Later' : 'Omitir'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'recipes_shared') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const count = n.recipeCount || (n.recipeIds ? n.recipeIds.length : 0);
                const countText = `${count} ${count === 1 ? (isEn ? 'recipe' : 'receta') : (isEn ? 'recipes' : 'recetas')}`;
                const safeRecipeIdsJson = encodeURIComponent(JSON.stringify(n.recipeIds || []));
                const messageText = n.metadata?.message ? `<span style="color:#111827 !important; font-size:12.5px; display:block; margin-top:3px; font-style:italic;">💬 "${n.metadata.message}"</span>` : '';
                const senderDisplayName = [n.prefix, n.sender].filter(Boolean).join(' ') || (isEn ? 'Someone' : 'Alguien');

                return `
                    <div class="notification-item ${n.leido ? '' : 'unread'}" style="background:transparent !important; padding:16px 18px; border-bottom:1px solid #f1f5f9; position:relative;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                                <div class="notification-avatar" style="flex-shrink:0; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:700; background:#d7f5e8; color:#0d5f3a; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                    ${n.avatarUrl ? `<img src="${n.avatarUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:50%; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" alt="">` : ''}
                                    <span class="material-symbols-outlined" style="${n.avatarUrl ? 'display:none;' : ''}font-size:18px; color:#0d5f3a; font-variation-settings: 'FILL' 1;">person</span>
                                </div>
                                <span style="color:var(--primary, #10B981) !important; font-size:14.5px; font-weight:700; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${senderDisplayName}</span>
                            </div>
                            <button onclick="event.stopPropagation(); window.notificationManager.handleDismissBatchRecipes('${n.id}', '${safeRecipeIdsJson}')"
                                style="background:transparent; border:none; color:#9ca3af; font-size:16px; cursor:pointer; padding:2px 6px; line-height:1; transition:color 0.2s;"
                                onmouseover="this.style.color='#111827'" onmouseout="this.style.color='#9ca3af'"
                                title="${isEn ? 'Dismiss' : 'Omitir'}">✕</button>
                        </div>

                        <div style="padding-left:2px;">
                            <span style="color:#111827 !important; font-weight:700; display:flex; align-items:center; gap:6px; font-size:13.5px; line-height:1.4;">
                                <span class="material-symbols-outlined" style="font-size:18px; color:var(--primary, #10B981); font-variation-settings: 'FILL' 1; flex-shrink:0;">collections_bookmark</span>
                                <span>${isEn ? `Shared ${countText} with you` : `Te ha compartido ${countText}`} <span style="font-weight:500; font-size:12px; color:#4b5563;">(${isEn ? 'Multiple selection' : 'Selección múltiple'})</span></span>
                            </span>
                            ${messageText}
                            <span style="color:#6b7280; font-size:11px; display:block; margin-top:4px;">${new Date(n.timestamp).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                            
                            <!-- Action buttons -->
                            <div style="display:flex; flex-direction:column; gap:9px; margin-top:14px;">
                                <button onclick="event.stopPropagation(); window.notificationManager.handleAcceptBatchRecipes('${n.id}', '${safeRecipeIdsJson}')"
                                    style="width:100%; padding:10px 14px; background:#10B981; color:white; border:none; border-radius:12px; font-size:12.5px; font-weight:700; cursor:pointer; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25); transition: transform 0.15s, filter 0.15s;"
                                    onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='none'">
                                    <span class="material-symbols-outlined" style="font-size:18px; font-variation-settings: 'FILL' 1;">folder</span>
                                    <span>${isEn ? `Save all ${count} recipes in...` : `Guardar las ${count} recetas en...`}</span>
                                </button>
                                <div style="display:flex; gap:9px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleDismissBatchRecipes('${n.id}', '${safeRecipeIdsJson}')"
                                        style="width:100%; min-height:38px; padding:8px 10px; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                        onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'"
                                        title="${isEn ? 'Dismiss' : 'Omitir'}">
                                        ✕ ${isEn ? 'Dismiss' : 'Omitir'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            if (n.type === 'note_shared') {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                const safeNoteId = n.noteId || '';
                const noteTitle = n.noteTitle || (isEn ? 'Shared Note' : 'Nota compartida');
                const senderDisplayName = [n.prefix, n.sender].filter(Boolean).join(' ') || (isEn ? 'Someone' : 'Alguien');

                return `
                    <div class="notification-item ${n.leido ? '' : 'unread'}" style="background:transparent !important; padding:16px 18px; border-bottom:1px solid #f1f5f9; position:relative;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                                <div class="notification-avatar" style="flex-shrink:0; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:700; background:#fef3c7; color:#b45309; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                    ${n.avatarUrl ? `<img src="${n.avatarUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:50%; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" alt="">` : ''}
                                    <span class="material-symbols-outlined" style="${n.avatarUrl ? 'display:none;' : ''}font-size:18px; color:#b45309; font-variation-settings: 'FILL' 1;">person</span>
                                </div>
                                <span style="color:var(--primary, #10B981) !important; font-size:14.5px; font-weight:700; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${senderDisplayName}</span>
                            </div>
                            <button onclick="event.stopPropagation(); window.notificationManager.handleDismissNote('${n.id}')"
                                style="background:transparent; border:none; color:#9ca3af; font-size:16px; cursor:pointer; padding:2px 6px; line-height:1; transition:color 0.2s;"
                                onmouseover="this.style.color='#111827'" onmouseout="this.style.color='#9ca3af'"
                                title="${isEn ? 'Dismiss' : 'Omitir'}">✕</button>
                        </div>

                        <div style="padding-left:2px;">
                            <span style="color:#111827 !important; font-weight:700; display:flex; align-items:center; gap:6px; font-size:13.5px; line-height:1.4;">
                                <span class="material-symbols-outlined" style="font-size:18px; color:var(--primary, #10B981); font-variation-settings: 'FILL' 1; flex-shrink:0;">description</span>
                                <span>${isEn ? 'Shared a note with you:' : 'Te ha compartido una nota:'} <strong style="font-weight:800;">${noteTitle}</strong></span>
                            </span>
                            <span style="color:#6b7280; font-size:11px; display:block; margin-top:4px;">${new Date(n.timestamp).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                            
                            <!-- Action buttons -->
                            <div style="display:flex; flex-direction:column; gap:9px; margin-top:14px;">
                                <button onclick="event.stopPropagation(); window.notificationManager.handleAcceptNote('${n.id}', '${safeNoteId}')"
                                    style="width:100%; padding:10px 14px; background:#10B981; color:white; border:none; border-radius:12px; font-size:12.5px; font-weight:700; cursor:pointer; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25); transition: transform 0.15s, filter 0.15s;"
                                    onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='none'">
                                    <span class="material-symbols-outlined" style="font-size:18px;">note_add</span>
                                    <span>${isEn ? 'Save note' : 'Guardar nota'}</span>
                                </button>
                                <div style="display:flex; gap:9px;">
                                    <button onclick="event.stopPropagation(); window.notificationManager.handleDismissNote('${n.id}')"
                                        style="width:100%; min-height:38px; padding:8px 10px; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                        onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'"
                                        title="${isEn ? 'Dismiss' : 'Omitir'}">
                                        ✕ ${isEn ? 'Dismiss' : 'Omitir'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }

            const safeRecipeId = n.recipeId || '';
            const isRecipeIdValid = safeRecipeId.length > 10 && safeRecipeId !== 'undefined';
            const senderDisplayName = [n.prefix, n.sender].filter(Boolean).join(' ') || (isEn ? 'Someone' : 'Alguien');
            
            return `
                <div class="notification-item ${n.leido ? '' : 'unread'}" style="background:transparent !important; padding:16px 18px; border-bottom:1px solid #f1f5f9; position:relative;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                            <div class="notification-avatar" style="flex-shrink:0; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:700; background:#d7f5e8; color:#0d5f3a; display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                ${n.avatarUrl ? `<img src="${n.avatarUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:50%; display:block;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" alt="">` : ''}
                                <span class="material-symbols-outlined" style="${n.avatarUrl ? 'display:none;' : ''}font-size:18px; color:#0d5f3a; font-variation-settings: 'FILL' 1;">person</span>
                            </div>
                            <span style="color:var(--primary, #10B981) !important; font-size:14.5px; font-weight:700; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${senderDisplayName}</span>
                        </div>
                        <button onclick="event.stopPropagation(); window.notificationManager.handleDismissRecipe('${n.id}', '${safeRecipeId}')"
                            style="background:transparent; border:none; color:#9ca3af; font-size:16px; cursor:pointer; padding:2px 6px; line-height:1; transition:color 0.2s;"
                            onmouseover="this.style.color='#111827'" onmouseout="this.style.color='#9ca3af'"
                            title="${isEn ? 'Dismiss' : 'Omitir'}">✕</button>
                    </div>

                    <div style="padding-left:2px;">
                        <span style="color:#111827 !important; font-weight:700; display:flex; align-items:center; gap:6px; font-size:13.5px; line-height:1.4;">
                            <span class="material-symbols-outlined" style="font-size:18px; color:var(--primary, #10B981); font-variation-settings: 'FILL' 1; flex-shrink:0;">menu_book</span>
                            <span>${isEn ? 'Shared 1 recipe with you:' : 'Te ha compartido 1 receta:'} <strong style="font-weight:800;">${n.recipeName}</strong></span>
                        </span>
                        <span style="color:#6b7280; font-size:11px; display:block; margin-top:4px;">${new Date(n.timestamp).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                        
                        <!-- Action buttons -->
                        <div style="display:flex; flex-direction:column; gap:9px; margin-top:14px; ${isRecipeIdValid ? '' : 'opacity:0.5; pointer-events:none;'}">
                            <button onclick="event.stopPropagation(); window.notificationManager.handleAcceptRecipe('${n.id}', '${safeRecipeId}', '${(n.recipeName || '').replace(/'/g, "\'")}')"
                                style="width:100%; padding:10px 14px; background:#10B981; color:white; border:none; border-radius:12px; font-size:12.5px; font-weight:700; cursor:pointer; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25); transition: transform 0.15s, filter 0.15s;"
                                onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='none'">
                                <span class="material-symbols-outlined" style="font-size:18px; font-variation-settings: 'FILL' 1;">folder</span>
                                <span>${isEn ? 'Save recipe in...' : 'Guardar receta en...'}</span>
                            </button>
                            <div style="display:flex; gap:9px;">
                                <button onclick="event.stopPropagation(); window.notificationManager.handleDismissRecipe('${n.id}', '${safeRecipeId}')"
                                    style="width:100%; min-height:38px; padding:8px 10px; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-align:center; transition: background 0.2s;"
                                    onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'"
                                    title="${isEn ? 'Dismiss' : 'Omitir'}">
                                    ✕ ${isEn ? 'Dismiss' : 'Omitir'}
                                </button>
                            </div>
                        </div>
                        <!-- Error fallback message if ID is invalid -->
                        ${!isRecipeIdValid ? '<span style="color:#ef4444; font-size:10.5px; display:block; margin-top:4px;">⚠️ Error: ID de receta no válido</span>' : ''}
                    </div>
                </div>
            `;
            }).join('');
        } catch (renderErr) {
            console.error('❌ [Notifications] Error en renderMenu:', renderErr);
        }
    }

    handleWelcomeClick(notificationId) {
        console.log('🎉 [Notifications] Abriendo mensaje de bienvenida:', notificationId);
        
        // Marcar como leída en el servidor
        window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId).then();

        // Quitar de la lista local para que desaparezca de la campana
        this._dismissLocally(notificationId);
        if (this.menu) this.menu.classList.add('hidden');

        // Mostrar el modal que está en index.html
        const modal = document.getElementById('welcome-modal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.setProperty('display', 'flex', 'important');
        }
    }

    handleUpdateApp(notificationId = 'update-1') {
        console.log('🔄 [Notifications] Intentando actualizar app...', this.updateWorker);
        window._manualAppUpdateTriggered = true;
        window._progressHandlingReload = true;
        const isEn = window.i18n && window.i18n.getLang() === 'en';

        // 1. Cerrar inmediatamente el menú de notificaciones y limpiar animación de campana
        if (this.menu) {
            this.menu.classList.add('hidden');
        }
        const btn = document.getElementById('btn-notifications');
        if (btn) btn.classList.remove('bell-update-pulse');

        // 2. Marcar como actualizado en la sesión para evitar bucles
        sessionStorage.setItem('rp_dismissed_update_notification', 'true');
        sessionStorage.setItem('recipe_pantry_just_updated', 'true');

        // 3. Quitar la tarjeta de actualización de la lista
        this._dismissLocally(notificationId);
        this.notifications = this.notifications.filter(n => n.id !== notificationId && n.type !== 'app_update');
        this.updateBadge();
        this.renderMenu();

        // 4. Solicitar SKIP_WAITING a todos los Service Workers posibles
        if (this.updateWorker && this.updateWorker.state !== 'redundant') {
            try { this.updateWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (err) {}
        }
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
            navigator.serviceWorker.getRegistrations().then(registrations => {
                for (let reg of registrations) {
                    if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                    if (reg.active) reg.active.postMessage({ type: 'SKIP_WAITING' });
                }
            }).catch(() => {});
        }

        // 5. Mostrar barra de progreso interactiva y recargar
        this.showUpdateProgressUI(isEn);
    }

    showUpdateProgressUI(isEn, isPreview = false) {
        // Remover si ya existe
        const oldEl = document.getElementById('app-update-progress-modal');
        if (oldEl) oldEl.remove();

        const modal = document.createElement('div');
        modal.id = 'app-update-progress-modal';
        modal.style.cssText = `
            position: fixed;
            bottom: 28px;
            left: 50%;
            transform: translateX(-50%);
            background: #FFFFFF;
            color: #0F172A;
            padding: 16px 20px;
            border-radius: 20px;
            box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16), 0 2px 10px rgba(15, 23, 42, 0.06);
            display: flex;
            flex-direction: column;
            gap: 12px;
            z-index: 100000;
            width: calc(100% - 32px);
            max-width: 420px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            font-family: 'Poppins', sans-serif;
            animation: m3UpdateSlideUp 0.35s cubic-bezier(0.2, 0, 0, 1) forwards;
            box-sizing: border-box;
        `;

        if (!document.getElementById('m3-update-progress-style')) {
            const style = document.createElement('style');
            style.id = 'm3-update-progress-style';
            style.textContent = `
                @keyframes m3UpdateSlideUp {
                    from { opacity: 0; transform: translate(-50%, 40px) scale(0.96); }
                    to { opacity: 1; transform: translate(-50%, 0) scale(1); }
                }
                .m3-update-track {
                    width: 100%;
                    height: 8px;
                    background: #F1F5F9;
                    border: 1px solid rgba(0, 0, 0, 0.04);
                    border-radius: 999px;
                    overflow: hidden;
                    position: relative;
                }
                .m3-update-fill {
                    height: 100%;
                    background: linear-gradient(90deg, #10B981 0%, #059669 100%);
                    width: 0%;
                    border-radius: 999px;
                    transition: width 0.22s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 0 10px rgba(16, 185, 129, 0.35);
                }
                .m3-update-close-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    border: none;
                    background: transparent;
                    color: #94A3B8;
                    cursor: pointer;
                    transition: background 0.15s ease, color 0.15s ease;
                    margin-left: 4px;
                }
                .m3-update-close-btn:hover {
                    background: #F1F5F9;
                    color: #0F172A;
                }
            `;
            document.head.appendChild(style);
        }

        modal.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                    <div id="m3-update-icon-wrap" style="width: 36px; height: 36px; min-width: 36px; border-radius: 12px; background: rgba(16, 185, 129, 0.12); display: flex; align-items: center; justify-content: center; color: #059669;">
                        <span class="material-symbols-outlined" style="font-size: 22px; animation: spin 2s linear infinite;">sync</span>
                    </div>
                    <div style="min-width: 0; flex: 1;">
                        <div id="m3-update-title" style="font-size: 14px; font-weight: 700; color: #0F172A; font-family: 'Poppins', sans-serif; letter-spacing: -0.1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                            ${isEn ? 'Downloading update...' : 'Descargando actualización...'}
                        </div>
                        <div id="m3-update-sub" style="font-size: 12px; color: #64748B; margin-top: 1px; font-family: 'Poppins', sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                            ${isEn ? 'Preparing newest features' : 'Descargando recursos y mejoras'}
                        </div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
                    <span id="m3-update-percent" style="font-size: 14px; font-weight: 800; color: #059669; font-family: 'Poppins', sans-serif;">0%</span>
                    <button class="m3-update-close-btn" id="m3-update-dismiss-btn" aria-label="Cerrar" title="Cerrar">
                        <span class="material-symbols-outlined" style="font-size: 18px;">close</span>
                    </button>
                </div>
            </div>
            <div class="m3-update-track">
                <div id="m3-update-fill" class="m3-update-fill"></div>
            </div>
        `;
        document.body.appendChild(modal);

        const dismissBtn = document.getElementById('m3-update-dismiss-btn');
        if (dismissBtn) {
            dismissBtn.onclick = () => {
                modal.style.animation = 'm3UpdateSlideUp 0.25s cubic-bezier(0.2, 0, 0, 1) reverse forwards';
                setTimeout(() => modal.remove(), 250);
            };
        }

        const fillEl = document.getElementById('m3-update-fill');
        const percentEl = document.getElementById('m3-update-percent');
        const titleEl = document.getElementById('m3-update-title');
        const subEl = document.getElementById('m3-update-sub');
        const iconWrap = document.getElementById('m3-update-icon-wrap');

        let currentPercent = 12;
        if (fillEl) fillEl.style.width = '12%';
        if (percentEl) percentEl.textContent = '12%';

        const interval = setInterval(() => {
            if (currentPercent < 90) {
                currentPercent += Math.floor(Math.random() * 16) + 10;
                if (currentPercent > 90) currentPercent = 90;
                if (fillEl) fillEl.style.width = currentPercent + '%';
                if (percentEl) percentEl.textContent = currentPercent + '%';
                if (currentPercent > 50 && subEl) {
                    subEl.textContent = isEn ? 'Installing components...' : 'Instalando componentes y vistas...';
                }
            }
        }, 120);

        let completed = false;
        const finishUpdate = () => {
            if (completed) return;
            completed = true;
            clearInterval(interval);

            if (fillEl) fillEl.style.width = '100%';
            if (percentEl) percentEl.textContent = '100%';
            if (titleEl) titleEl.textContent = isEn ? 'App Updated!' : '¡Actualizado con éxito!';
            if (subEl) subEl.textContent = isPreview 
                ? (isEn ? 'Preview mode completed' : 'Vista previa completada')
                : (isEn ? 'Reloading application...' : 'Reiniciando aplicación...');
            if (iconWrap) {
                iconWrap.style.background = 'rgba(16, 185, 129, 0.18)';
                iconWrap.innerHTML = '<span class="material-symbols-outlined" style="font-size: 22px; color: #059669;">check_circle</span>';
            }

            if (isPreview) {
                setTimeout(() => {
                    if (document.getElementById('app-update-progress-modal')) {
                        modal.style.animation = 'm3UpdateSlideUp 0.3s cubic-bezier(0.2, 0, 0, 1) reverse forwards';
                        setTimeout(() => modal.remove(), 300);
                    }
                }, 10000);
                return;
            }

            sessionStorage.setItem('recipe_pantry_just_updated', 'true');

            setTimeout(async () => {
                try {
                    if ('caches' in window) {
                        const keys = await caches.keys();
                        await Promise.all(keys.map(k => caches.delete(k)));
                    }
                } catch (e) {
                    console.warn('[Update] Error limpiando cache:', e);
                }
                modal.style.animation = 'm3UpdateSlideUp 0.3s cubic-bezier(0.2, 0, 0, 1) reverse forwards';
                setTimeout(() => {
                    modal.remove();
                    window.location.reload();
                }, 300);
            }, 750);
        };

        if (isPreview) {
            setTimeout(() => {
                finishUpdate();
            }, 1800);
            return;
        }

        // Solicitar al worker activar la nueva versión
        if (this.updateWorker && this.updateWorker.state !== 'redundant') {
            try {
                this.updateWorker.postMessage({ type: 'SKIP_WAITING' });
            } catch (err) {
                console.warn('postMessage failed:', err);
            }
        }

        // Si el Service Worker cambia de controlador, finalizar con éxito
        if (navigator.serviceWorker) {
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                finishUpdate();
            }, { once: true });
        }

        // Fallback de seguridad: recargar de inmediato tras un segundo
        setTimeout(() => {
            finishUpdate();
        }, 900);
    }


    handleSyncDownload(notificationId) {
        if (window.syncManager) {
            window.syncManager.preloadOfflineRecipes({ silent: false });
            
            // Marcar como leída y quitar de la lista
            this._dismissLocally(notificationId);
            this.menu.classList.add('hidden');
        }
    }

    handleOpenTrail(notificationId = 'trail-reminder-1') {
        window.open('https://web.trailapp.com/u/sign_in#/', '_blank', 'noopener,noreferrer');
        this.dismissNotification(notificationId);
        this.closeMenu();
    }

    dismissNotification(notificationId) {
        if (notificationId && (notificationId === 'update-1' || notificationId.startsWith('update-'))) {
            const btn = document.getElementById('btn-notifications');
            if (btn) btn.classList.remove('bell-update-pulse');
            sessionStorage.setItem('rp_dismissed_update_notification', 'true');
            if (this.menu) this.menu.classList.add('hidden');
        }
        if (notificationId && notificationId.startsWith('sync-')) {
            localStorage.setItem('recipepantry_offline_prompt_dismissed', 'true');
        }
        if (notificationId && (notificationId === 'trail-reminder-1' || notificationId.startsWith('trail-'))) {
            sessionStorage.setItem('rp_dismissed_trail_notification', 'true');
        }
        this._dismissLocally(notificationId);
    }

    /**
    /**
     * Accept: Abre el selector de destino para decidir si guardarla en la raíz, en una carpeta existente o crear una nueva
     */
    handleAcceptRecipe(notificationId, recipeId, recipeName) {
        this.closeMenu();
        const d = window.dashboard || window.dashboardManager;
        if (d && typeof d.openSaveSharedRecipeModal === 'function') {
            d.openSaveSharedRecipeModal(notificationId, recipeId, recipeName);
            return;
        }
        // Si no estamos en el index principal (ej. estamos en ocr.html, notas.html, profile.html), redirigir pasando parámetros
        const params = new URLSearchParams();
        params.set('saveSharedRecipe', recipeId);
        params.set('notifId', notificationId);
        if (recipeName) params.set('recipeName', recipeName);
        window.location.href = `/?${params.toString()}`;
    }

    /**
     * Guarda la receta compartida en la carpeta o raíz seleccionada por el usuario
     */
    async executeSaveRecipeToFolder(notificationId, recipeId, targetFolder, recipeName) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        try {
            const user = window.authManager.currentUser;
            if (!user) return;

            const cleanFolder = (targetFolder && typeof targetFolder === 'string') ? targetFolder.trim() : '';
            const d = window.dashboard || window.dashboardManager;

            // 1. Descartar notificación inmediatamente (0 ms)
            this._dismissLocally(notificationId);

            // 2. Si la carpeta es nueva y tiene nombre, registrarla inmediatamente
            if (cleanFolder && window.db && window.db.createFolder) {
                window.db.createFolder(cleanFolder);
            }

            // 3. ACTUALIZACIÓN INSTANTÁNEA OPTIMISTA A 0 MILISEGUNDOS
            const existing = (d?.currentRecipes || []).find(r => r.id === recipeId) || (d?.allRecipes || []).find(r => r.id === recipeId);
            const savedRecipeObj = {
                ...(existing || {}),
                id: recipeId,
                name_es: existing?.name_es || recipeName || 'Receta',
                name_en: existing?.name_en || null,
                pantry_es: cleanFolder,
                pantry_en: cleanFolder,
                is_favorite: false,
                is_active: true,
                sharingContext: null,
                updated_at: new Date().toISOString()
            };

            if (d) {
                if (Array.isArray(d.currentRecipes)) {
                    d.currentRecipes = d.currentRecipes.filter(r => r.id !== recipeId);
                    d.currentRecipes.unshift(savedRecipeObj);
                }
                if (Array.isArray(d.allRecipes)) {
                    d.allRecipes = d.allRecipes.filter(r => r.id !== recipeId);
                    d.allRecipes.unshift(savedRecipeObj);
                }

                d.currentView = 'recipes';
                try { localStorage.setItem('recipe_pantry_current_view', 'recipes'); } catch (e) {}

                // Navegar y abrir la carpeta inmediatamente (0 ms)
                if (typeof d.openFolder === 'function') {
                    d.openFolder(cleanFolder, true);
                } else if (typeof d.selectFolder === 'function') {
                    d.selectFolder(cleanFolder, true);
                } else {
                    d.currentFolder = cleanFolder || null;
                    if (typeof d.renderFolders === 'function') d.renderFolders();
                    if (typeof d.renderRecipesGrid === 'function') d.renderRecipesGrid(d.currentRecipes);
                    if (typeof d.updateTitleHeader === 'function') d.updateTitleHeader();
                }
            }

            const folderDesc = cleanFolder ? `"${cleanFolder}"` : (isEn ? 'Main Pantry' : 'Despensa Principal');
            window.utils.showToast(isEn ? `Saving recipe in ${folderDesc}...` : `Guardando receta en ${folderDesc}...`, 'info');

            // 4. GUARDADO DE UN SOLO GOLPE EN SUPABASE
            (async () => {
                try {
                    let newId = null;
                    const { data: rpcData, error: rpcError } = await window.supabaseClient.rpc('batch_accept_shared_recipes', {
                        p_recipe_ids: [recipeId],
                        p_target_user_id: user.id,
                        p_target_folder: cleanFolder || null,
                        p_notification_id: notificationId
                    });

                    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
                        newId = rpcData[0].new_recipe_id;
                    } else {
                        const duplicateResult = await window.db.duplicateRecipe(recipeId, user.id, cleanFolder, false);
                        if (duplicateResult && duplicateResult.success) {
                            newId = duplicateResult.newRecipeId;
                            await window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId);
                        }
                    }

                    if (newId && d && Array.isArray(d.currentRecipes)) {
                        const idx = d.currentRecipes.findIndex(r => r.id === recipeId);
                        if (idx !== -1) {
                            d.currentRecipes[idx].id = newId;
                        }
                        if (typeof d.renderRecipesGrid === 'function') d.renderRecipesGrid(d.currentRecipes);

                        if (window.localDB) {
                            try {
                                window.localDB.put('recipes_index', {
                                    id: newId,
                                    name_es: savedRecipeObj.name_es,
                                    name_en: savedRecipeObj.name_en || null,
                                    pantry_es: cleanFolder,
                                    pantry_en: cleanFolder,
                                    updated_at: new Date().toISOString(),
                                    is_favorite: false,
                                    sharingContext: null,
                                    user_id: user.id
                                });
                            } catch (e) {}
                        }
                    }

                    window.utils.showToast(isEn ? `✅ Recipe saved in ${folderDesc}!` : `✅ ¡Receta guardada en ${folderDesc}!`, 'success');
                } catch (bgErr) {
                    console.error('❌ Error en guardado en background:', bgErr);
                }
            })();
        } catch (err) {
            console.error('❌ Error guardando receta en carpeta:', err);
            window.utils.showToast(isEn ? 'Error saving recipe' : 'Error al guardar la receta', 'error');
        }
    }

    /**
     * Decline Recipe: Guarda la receta en la sección Compartidas
     */
    async handleDeclineRecipe(notificationId, recipeId) {
        try {
            const user = window.authManager.currentUser;
            if (!user) return;

            window.utils.showToast('Guardando en compartidas...', 'info');

            // 1. Update shared_recipes status
            const { error: shareError } = await window.supabaseClient
                .from('shared_recipes')
                .update({ status: 'accepted', accepted_at: new Date().toISOString() })
                .eq('recipe_id', recipeId)
                .eq('recipient_user_id', user.id);

            if (shareError) throw shareError;

            // 2. Mark notification as read (and any duplicates)
            const { error: notifError } = await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('user_id', user.id)
                .eq('recipe_id', recipeId);
            
            if (notifError) {
                console.error('⚠️ [Notifications] Error marcando declive como leído:', notifError);
                await window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId);
            }

            // 3. Update UI
            this._dismissLocally(notificationId);

            window.utils.showToast('Receta guardada en compartidas', 'success');

            // 4. NAVEGACIÓN AUTOMÁTICA a "Compartidas"
            if (window.dashboardManager) {
                window.dashboardManager.switchView('shared');
            } else if (window.dashboard) {
                window.dashboard.switchView('shared');
            }

        } catch (err) {
            console.error('Error procesando receta:', err);
            window.utils.showToast('Error al procesar', 'error');
        }
    }

    /**
     * Accept Batch Recipes: Abre el modal para guardar todas las recetas compartidas en la carpeta elegida
     */
    handleAcceptBatchRecipes(notificationId, encodedRecipeIdsJson) {
        this.closeMenu();
        let recipeIds = [];
        try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }
        if (!recipeIds || recipeIds.length === 0) {
            const notif = this.notifications.find(item => item.id === notificationId);
            if (notif && notif.recipeIds) recipeIds = notif.recipeIds;
        }
        if (!recipeIds || recipeIds.length === 0) {
            console.warn('⚠️ [Notifications] No se encontraron IDs de recetas para el lote');
            return;
        }

        const d = window.dashboard || window.dashboardManager;
        if (d && typeof d.openSaveSharedRecipeModal === 'function') {
            d.openSaveSharedRecipeModal(notificationId, null, `${recipeIds.length} recetas`, recipeIds);
            return;
        }
        // Fallback directo a Despensa Principal si el modal no estuviese disponible
        this.executeSaveBatchRecipesToFolder(notificationId, recipeIds, '');
    }

    /**
     * Guarda todas las recetas del lote en la carpeta especificada
     */
    async executeSaveBatchRecipesToFolder(notificationId, recipeIds, targetFolder) {
        const isEn = window.i18n && window.i18n.getLang() === 'en';
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            const cleanFolder = (targetFolder && typeof targetFolder === 'string') ? targetFolder.trim() : '';
            const d = window.dashboard || window.dashboardManager;

            // 1. Quitar notificación de inmediato de la campana localmente (0 ms)
            this._dismissLocally(notificationId);

            // 2. Si la carpeta es nueva y tiene nombre, registrarla inmediatamente
            if (cleanFolder && window.db && typeof window.db.createFolder === 'function') {
                try { window.db.createFolder(cleanFolder); } catch (e) {}
            }

            // 3. ACTUALIZACIÓN INSTANTÁNEA OPTIMISTA A 0 MILISEGUNDOS
            const existingMap = new Map();
            if (d && Array.isArray(d.currentRecipes)) {
                d.currentRecipes.forEach(r => existingMap.set(r.id, r));
            }
            if (d && Array.isArray(d.allRecipes)) {
                d.allRecipes.forEach(r => {
                    if (!existingMap.has(r.id)) existingMap.set(r.id, r);
                });
            }

            // Construir recetas optimistas para la carpeta destino
            const optimisticRecipes = recipeIds.map((rId, idx) => {
                const ex = existingMap.get(rId);
                return {
                    ...(ex || {}),
                    id: rId,
                    name_es: ex?.name_es || (isEn ? `Recipe ${idx + 1}` : `Receta ${idx + 1}`),
                    name_en: ex?.name_en || null,
                    pantry_es: cleanFolder,
                    pantry_en: cleanFolder,
                    is_favorite: false,
                    is_active: true,
                    sharingContext: null,
                    updated_at: ex?.updated_at || new Date().toISOString()
                };
            });

            if (d) {
                const idSet = new Set(recipeIds);
                if (Array.isArray(d.currentRecipes)) {
                    d.currentRecipes = d.currentRecipes.filter(r => !idSet.has(r.id));
                    d.currentRecipes.unshift(...optimisticRecipes);
                }
                if (Array.isArray(d.allRecipes)) {
                    d.allRecipes = d.allRecipes.filter(r => !idSet.has(r.id));
                    d.allRecipes.unshift(...optimisticRecipes);
                }

                d.currentView = 'recipes';
                try { localStorage.setItem('recipe_pantry_current_view', 'recipes'); } catch (e) {}

                // Navegar directamente a la carpeta destino a 0 ms
                if (typeof d.openFolder === 'function') {
                    d.openFolder(cleanFolder, true);
                } else if (typeof d.selectFolder === 'function') {
                    d.selectFolder(cleanFolder, true);
                } else {
                    d.currentFolder = cleanFolder || null;
                    if (typeof d.renderFolders === 'function') d.renderFolders();
                    if (typeof d.renderRecipesGrid === 'function') d.renderRecipesGrid(d.currentRecipes);
                    if (typeof d.updateTitleHeader === 'function') d.updateTitleHeader();
                }
            }

            const folderDesc = cleanFolder ? `"${cleanFolder}"` : (isEn ? 'Main Pantry' : 'Despensa Principal');
            const infoToast = isEn ? `Saving ${recipeIds.length} recipes in ${folderDesc}...` : `Guardando ${recipeIds.length} recetas en ${folderDesc}...`;
            window.utils.showToast(infoToast, 'info');

            // 4. GUARDADO DE UN SOLO GOLPE DIRECTO EN SUPABASE (RPC batch_accept_shared_recipes)
            (async () => {
                try {
                    let successCount = 0;
                    let savedRows = [];

                    const { data: rpcData, error: rpcError } = await window.supabaseClient.rpc('batch_accept_shared_recipes', {
                        p_recipe_ids: recipeIds,
                        p_target_user_id: user.id,
                        p_target_folder: cleanFolder || null,
                        p_notification_id: notificationId
                    });

                    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
                        savedRows = rpcData;
                        successCount = rpcData.length;
                    } else {
                        console.warn('⚠️ RPC fallback a duplicación estándar:', rpcError?.message);
                        const results = await Promise.all(recipeIds.map(async (rId) => {
                            try {
                                await window.supabaseClient
                                    .from('shared_recipes')
                                    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
                                    .eq('recipe_id', rId)
                                    .eq('recipient_user_id', user.id);

                                const dupRes = await window.db.duplicateRecipe(rId, user.id, cleanFolder, true);
                                await window.db.deleteSharedRecipe(user.id, rId);
                                return { rId, success: dupRes?.success, newRecipe: dupRes?.newRecipe, newRecipeId: dupRes?.newRecipeId };
                            } catch (rErr) {
                                return { rId, success: false };
                            }
                        }));
                        successCount = results.filter(r => r.success).length;
                        savedRows = results.filter(r => r.success).map(r => ({ old_recipe_id: r.rId, new_recipe_id: r.newRecipeId, name_es: r.newRecipe?.name_es }));
                        await window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId);
                    }

                    // Actualizar IDs definitivos en memoria
                    if (d && Array.isArray(d.currentRecipes)) {
                        savedRows.forEach(row => {
                            const targetIdx = d.currentRecipes.findIndex(r => r.id === row.old_recipe_id);
                            if (targetIdx !== -1) {
                                d.currentRecipes[targetIdx].id = row.new_recipe_id;
                                if (row.name_es) d.currentRecipes[targetIdx].name_es = row.name_es;
                            }
                        });
                        if (typeof d.renderRecipesGrid === 'function') d.renderRecipesGrid(d.currentRecipes);
                    }

                    // Guardar en IndexedDB local
                    if (window.localDB) {
                        for (const row of savedRows) {
                            try {
                                window.localDB.put('recipes_index', {
                                    id: row.new_recipe_id,
                                    name_es: row.name_es,
                                    name_en: row.name_en || null,
                                    pantry_es: cleanFolder,
                                    pantry_en: cleanFolder,
                                    updated_at: new Date().toISOString(),
                                    is_favorite: false,
                                    sharingContext: null,
                                    user_id: user.id
                                });
                            } catch (e) {}
                        }
                    }

                    const toastSuccess = isEn 
                        ? `✅ ${successCount} recipes saved in ${folderDesc}!`
                        : `✅ ¡${successCount} recetas guardadas en ${folderDesc}!`;
                    window.utils.showToast(toastSuccess, 'success');
                } catch (bgErr) {
                    console.error('❌ Error guardando lote en Supabase:', bgErr);
                }
            })();
        } catch (err) {
            console.error('❌ Error guardando lote de recetas en carpeta:', err);
            window.utils.showToast(isEn ? 'Error saving recipes' : 'Error al guardar las recetas', 'error');
        }
    }

    /**
     * Decline Batch Recipes: Guarda las recetas en la sección Compartidas
     */
    async handleDeclineBatchRecipes(notificationId, encodedRecipeIdsJson) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            let recipeIds = [];
            try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }

            if (!recipeIds || recipeIds.length === 0) {
                const notif = this.notifications.find(item => item.id === notificationId);
                if (notif && notif.recipeIds) recipeIds = notif.recipeIds;
            }

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            window.utils.showToast(isEn ? 'Saving recipes in shared...' : 'Guardando recetas en compartidas...', 'info');

            if (recipeIds.length > 0) {
                await window.supabaseClient
                    .from('shared_recipes')
                    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
                    .in('recipe_id', recipeIds)
                    .eq('recipient_user_id', user.id);
            }

            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            this._dismissLocally(notificationId);

            window.utils.showToast(isEn ? `${recipeIds.length} recipes kept in Shared section` : `${recipeIds.length} recetas guardadas en compartidas`, 'success');

            if (window.dashboardManager) {
                window.dashboardManager.switchView('shared');
            } else if (window.dashboard) {
                window.dashboard.switchView('shared');
            }
        } catch (err) {
            console.error('❌ Error guardando recetas en compartidas:', err);
            window.utils.showToast('Error al procesar', 'error');
        }
    }

    /**
     * Dismiss Batch Recipes: Omite / descarta el lote de recetas compartidas
     */
    async handleDismissBatchRecipes(notificationId, encodedRecipeIdsJson) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            let recipeIds = [];
            try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }

            if (!recipeIds || recipeIds.length === 0) {
                const notif = this.notifications.find(item => item.id === notificationId);
                if (notif && notif.recipeIds) recipeIds = notif.recipeIds;
            }

            if (recipeIds.length > 0) {
                await window.supabaseClient
                    .from('shared_recipes')
                    .delete()
                    .in('recipe_id', recipeIds)
                    .eq('recipient_user_id', user.id);
            }

            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            this._dismissLocally(notificationId);

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            window.utils.showToast(isEn ? 'Recipes dismissed' : 'Recetas omitidas', 'info');
        } catch (err) {
            console.error('❌ Error omitiendo lote de recetas:', err);
            window.utils.showToast('Error al omitir', 'error');
        }
    }

    /**
     * Accept Folder: Guarda la carpeta completa y todas sus recetas en la colección personal
     */
    async handleAcceptFolder(notificationId, encodedFolderName, encodedRecipeIdsJson) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            let folderName = '';
            try { folderName = decodeURIComponent(encodedFolderName); } catch (e) { folderName = encodedFolderName; }
            
            let recipeIds = [];
            try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }

            if (!recipeIds || recipeIds.length === 0) {
                const notif = this.notifications.find(item => item.id === notificationId);
                if (notif && notif.recipeIds && notif.recipeIds.length > 0) {
                    recipeIds = notif.recipeIds;
                }
            }

            const isEn = window.i18n && window.i18n.getLang() === 'en';

            // 1. Crear la carpeta en las carpetas personales del usuario para que aparezca en el menú y pestañas
            if (folderName && window.db && typeof window.db.createFolder === 'function') {
                try {
                    await window.db.createFolder(folderName);
                } catch (cfErr) {
                    console.warn('⚠️ Error registrando carpeta en db:', cfErr);
                }
            }

            // 1b. Si es una carpeta colaborativa en vivo (shared_folder_members), aceptar membresía sin duplicar recetas
            let isCollaborative = false;
            if (folderName && window.supabaseClient) {
                const { data: membership } = await window.supabaseClient
                    .from('shared_folder_members')
                    .select('id, status')
                    .eq('user_id', user.id)
                    .ilike('folder_name', folderName.trim())
                    .maybeSingle();

                if (membership?.id) {
                    isCollaborative = true;
                    await window.supabaseClient
                        .from('shared_folder_members')
                        .update({ status: 'accepted' })
                        .eq('id', membership.id);

                    await window.supabaseClient
                        .from('notifications')
                        .update({ leido: true })
                        .eq('id', notificationId);

                    this.notifications = this.notifications.filter(n => n.id !== notificationId);
                    this.updateBadge();
                    if (this.menu && !this.menu.classList.contains('hidden')) {
                        this.renderMenu();
                    }

                    if (window.dashboard && typeof window.dashboard.loadRecipes === 'function') {
                        await window.dashboard.loadRecipes({ forceRefresh: true });
                    }

                    window.utils.showToast(
                        isEn
                            ? `Joined shared folder <span style="color:var(--primary-dark,#047857);font-weight:700;">${folderName}</span>`
                            : `Te uniste a la carpeta compartida <span style="color:var(--primary-dark,#047857);font-weight:700;">${folderName}</span>`,
                        'success'
                    );
                    return;
                }
            }

            window.utils.showToast(isEn ? 'Saving folder and all recipes...' : 'Guardando carpeta y todas las recetas...', 'info');

            let successCount = 0;
            for (const rId of recipeIds) {
                try {
                    // 2. Actualizar estado en shared_recipes
                    await window.supabaseClient
                        .from('shared_recipes')
                        .update({ status: 'accepted', accepted_at: new Date().toISOString() })
                        .eq('recipe_id', rId)
                        .eq('recipient_user_id', user.id);

                    // 3. Duplicar receta a la colección personal asignándole la carpeta y auto-renombrando si se repite el nombre
                    const dupRes = await window.db.duplicateRecipe(rId, user.id, folderName, true);
                    if (dupRes.success) {
                        successCount++;
                    }

                    // 4. Eliminar de compartidas para que no quede duplicada en la pestaña Compartidas
                    await window.db.deleteSharedRecipe(user.id, rId);
                } catch (rErr) {
                    console.warn(`⚠️ Error procesando receta ${rId} de la carpeta:`, rErr);
                }
            }

            // 5. Marcar notificación como leída solo si se guardó al menos una receta
            if (successCount > 0) {
                await window.supabaseClient
                    .from('notifications')
                    .update({ leido: true })
                    .eq('id', notificationId);

                // 6. Actualizar UI de notificaciones
                this._dismissLocally(notificationId);
            } else {
                throw new Error('No se pudo guardar ninguna receta');
            }

            const toastSuccess = isEn 
                ? `✅ Folder "${folderName}" (${successCount} recipes) saved in your recipes!`
                : `✅ ¡Carpeta "${folderName}" (${successCount} recetas) guardada en tus recetas!`;
            window.utils.showToast(toastSuccess, 'success');

            // 7. Recargar recetas, actualizar carpetas y abrir la carpeta en el dashboard
            const d = window.dashboardManager || window.dashboard;
            if (d) {
                d.currentFolder = folderName || null;
                if (typeof d.renderFolders === 'function') {
                    d.renderFolders();
                }
                if (typeof d.loadRecipes === 'function') {
                    await d.loadRecipes();
                }
                if (typeof d.switchView === 'function') {
                    d.switchView('recipes');
                }
                if (typeof d.renderFolders === 'function') {
                    d.renderFolders();
                }
            }
        } catch (err) {
            console.error('❌ Error guardando carpeta completa:', err);
            window.utils.showToast('Error al guardar la carpeta', 'error');
        }
    }

    /**
     * Decline Folder: Mantener todas las recetas de la carpeta en la sección Compartidas
     */
    async handleDeclineFolder(notificationId, encodedRecipeIdsJson) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            let recipeIds = [];
            try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }

            if (!recipeIds || recipeIds.length === 0) {
                const notif = this.notifications.find(item => item.id === notificationId);
                if (notif && notif.recipeIds) recipeIds = notif.recipeIds;
            }

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            window.utils.showToast(isEn ? 'Saving in shared...' : 'Guardando en compartidas...', 'info');

            // 1. Actualizar status a 'accepted' en shared_recipes para que aparezcan en la pestaña Compartidas
            if (recipeIds.length > 0) {
                await window.supabaseClient
                    .from('shared_recipes')
                    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
                    .in('recipe_id', recipeIds)
                    .eq('recipient_user_id', user.id);
            }

            // 2. Marcar notificación como leída
            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            // 3. Actualizar UI
            this._dismissLocally(notificationId);

            window.utils.showToast(isEn ? 'Folder kept in Shared section' : 'Carpeta guardada en compartidas', 'success');

            // 4. Navegar a la sección Compartidas
            if (window.dashboardManager) {
                window.dashboardManager.switchView('shared');
            } else if (window.dashboard) {
                window.dashboard.switchView('shared');
            }
        } catch (err) {
            console.error('❌ Error guardando carpeta en compartidas:', err);
            window.utils.showToast('Error al procesar la carpeta', 'error');
        }
    }

    /**
     * Dismiss Folder: Omite / descarta la carpeta compartida sin guardarla
     */
    async handleDismissFolder(notificationId, encodedRecipeIdsJson) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            let recipeIds = [];
            try { recipeIds = JSON.parse(decodeURIComponent(encodedRecipeIdsJson)); } catch (e) { recipeIds = []; }

            if (!recipeIds || recipeIds.length === 0) {
                const notif = this.notifications.find(item => item.id === notificationId);
                if (notif && notif.recipeIds) recipeIds = notif.recipeIds;
            }

            // 1. Eliminar de shared_recipes para que no aparezca en compartidas
            if (recipeIds.length > 0) {
                await window.supabaseClient
                    .from('shared_recipes')
                    .delete()
                    .in('recipe_id', recipeIds)
                    .eq('recipient_user_id', user.id);
            }

            // 2. Marcar notificación como leída
            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            // 3. Actualizar UI
            this._dismissLocally(notificationId);

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            window.utils.showToast(isEn ? 'Folder dismissed' : 'Carpeta omitida', 'info');
        } catch (err) {
            console.error('❌ Error omitiendo carpeta:', err);
            window.utils.showToast('Error al omitir', 'error');
        }
    }

    /**
     * Dismiss Recipe: Omite / descarta la receta compartida sin guardarla
     */
    async handleDismissRecipe(notificationId, recipeId) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;

            // 1. Eliminar de shared_recipes
            if (recipeId) {
                await window.supabaseClient
                    .from('shared_recipes')
                    .delete()
                    .eq('recipe_id', recipeId)
                    .eq('recipient_user_id', user.id);
            }

            // 2. Marcar notificación como leída
            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            // 3. Actualizar UI
            this._dismissLocally(notificationId);

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            window.utils.showToast(isEn ? 'Recipe dismissed' : 'Receta omitida', 'info');
        } catch (err) {
            console.error('❌ Error omitiendo receta:', err);
            window.utils.showToast('Error al omitir', 'error');
        }
    }

    async handleAcceptMenu(notificationId, menuId) {
        try {
            const isEn = window.i18n && window.i18n.getLang() === 'en';

            // 0. Identificar notificación y resolver menuId
            const notif = this.notifications.find(n => n.id === notificationId);
            const resolvedMenuId = (menuId && menuId !== 'undefined' && menuId !== 'null' && menuId !== '') 
                ? menuId 
                : (notif?.menuId || null);

            if (resolvedMenuId) {
                try { localStorage.setItem('recipepantry_preferred_menu_id', resolvedMenuId); } catch (e) {}
            }

            // 1. RESPUESTA SÍNCRONA INMEDIATA A 0ms
            if (this.menu) this.menu.classList.add('hidden');
            this._dismissLocally(notificationId);

            const d = window.dashboard || window.dashboardManager;
            if (d && typeof d.switchView === 'function') {
                d.switchView('menu');
            }

            if (window.restaurantMenu) {
                window.restaurantMenu.isAddingDish = false;
                window.restaurantMenu.isViewingDocument = false;
                // Si aún no tiene el menú cargado en memoria, mostrar skeleton de carga en vez del estado vacío
                if (!window.restaurantMenu.hasMenu) {
                    window.restaurantMenu.isLoading = true;
                    window.restaurantMenu.render();
                }
            }

            if (window.utils && window.utils.showToast) {
                window.utils.showToast(
                    isEn ? '✅ Restaurant menu linked successfully!' : '✅ ¡Restaurante vinculado con éxito (Menú y Alérgenos)!',
                    'success'
                );
            }

            // 2. OBTENER USUARIO ACTUAL (Resiliente y seguro)
            let user = window.authManager?.currentUser;
            if (!user || !user.id) {
                user = window.restaurantMenu?.currentUser;
            }
            if (!user || !user.id) {
                try {
                    const stored = localStorage.getItem('recipe_pantry_user_profile');
                    if (stored) user = JSON.parse(stored);
                } catch (e) {}
            }
            if (!user || !user.id) {
                try {
                    const session = (await window.supabaseClient.auth.getSession())?.data?.session;
                    const authUid = session?.user?.id;
                    if (authUid) {
                        const { data: uRow } = await window.supabaseClient
                            .from('users')
                            .select('id, email, first_name, last_name')
                            .eq('auth_user_id', authUid)
                            .maybeSingle();
                        if (uRow && uRow.id) user = uRow;
                    }
                } catch (e) {}
            }

            // 3. ACTUALIZAR EN SUPABASE Y OBTENER LOS DATOS DE LA CARTA AL MISMO TIEMPO
            let updatedRecord = null;
            if (window.supabaseClient && user && user.id) {
                let updateQuery = window.supabaseClient
                    .from('shared_restaurant_menus')
                    .update({ status: 'accepted' })
                    .eq('recipient_user_id', user.id);

                if (resolvedMenuId) {
                    updateQuery = updateQuery.eq('menu_id', resolvedMenuId);
                }

                const { data: updatedRows, error: shareError } = await updateQuery.select(`
                    id,
                    permission,
                    status,
                    share_scope,
                    menu:menu_id (*),
                    owner:owner_user_id (id, first_name, last_name, email)
                `);

                if (shareError) {
                    console.error('Error updating shared_restaurant_menus:', shareError);
                } else if (updatedRows && updatedRows.length > 0) {
                    updatedRecord = updatedRows[0];
                }
            }

            // Marcar notificación leída en segundo plano
            if (window.supabaseClient && notificationId) {
                window.supabaseClient
                    .from('notifications')
                    .update({ leido: true })
                    .eq('id', notificationId)
                    .then(() => {})
                    .catch(e => console.warn('Could not mark notif read:', e));
            }

            // 4. HIDRATAR window.restaurantMenu DIRECTAMENTE EN MEMORIA Y RENDERIZAR
            if (updatedRecord && updatedRecord.menu && window.restaurantMenu) {
                const rawMenu = Array.isArray(updatedRecord.menu) ? updatedRecord.menu[0] : updatedRecord.menu;
                const rawOwner = Array.isArray(updatedRecord.owner) ? updatedRecord.owner[0] : updatedRecord.owner;
                if (rawMenu) {
                    window.restaurantMenu.hasMenu = true;
                    window.restaurantMenu.isOwner = false;
                    window.restaurantMenu.isShared = true;
                    window.restaurantMenu.sharedRecordId = updatedRecord.id;
                    window.restaurantMenu.shareScope = updatedRecord.share_scope || 'all';
                    window.restaurantMenu.permission = updatedRecord.permission || 'view';
                    window.restaurantMenu.sharedBy = rawOwner;
                    window.restaurantMenu.activeMenu = rawMenu;
                    window.restaurantMenu.loadMenuDataFromActive();
                    window.restaurantMenu.saveToCache();
                    window.restaurantMenu.isLoading = false;
                    window.restaurantMenu.render();
                    if (d && typeof d.renderAllergensView === 'function') {
                        d.renderAllergensView();
                    }
                }
            } else if (resolvedMenuId && window.restaurantMenu && !window.restaurantMenu.hasMenu) {
                // Fallback directo consultando restaurant_menus por ID
                const { data: menuData } = await window.supabaseClient
                    .from('restaurant_menus')
                    .select('*')
                    .eq('id', resolvedMenuId)
                    .maybeSingle();
                if (menuData) {
                    window.restaurantMenu.hasMenu = true;
                    window.restaurantMenu.isOwner = false;
                    window.restaurantMenu.isShared = true;
                    window.restaurantMenu.activeMenu = menuData;
                    window.restaurantMenu.loadMenuDataFromActive();
                    window.restaurantMenu.saveToCache();
                    window.restaurantMenu.isLoading = false;
                    window.restaurantMenu.render();
                    if (d && typeof d.renderAllergensView === 'function') {
                        d.renderAllergensView();
                    }
                }
            }

            // 5. Sincronización de respaldo completa en segundo plano
            if (window.restaurantMenu) {
                await window.restaurantMenu.syncFromSupabase();
            }
        } catch (err) {
            console.error('❌ [Notifications] Error en handleAcceptMenu:', err);
        }
    }

    async handleDeclineMenu(notificationId, menuId) {
        try {
            const user = window.authManager?.currentUser;
            const isEn = window.i18n && window.i18n.getLang() === 'en';

            // 1. Quitar de la lista local y actualizar badge de inmediato (0ms)
            this._dismissLocally(notificationId);

            if (window.utils && window.utils.showToast) {
                window.utils.showToast(isEn ? 'Menu invitation declined' : 'Invitación a la carta rechazada', 'info');
            }

            // 2. Operaciones de red en segundo plano
            if (user && user.id && window.supabaseClient) {
                await window.supabaseClient
                    .from('shared_restaurant_menus')
                    .delete()
                    .eq('menu_id', menuId)
                    .eq('recipient_user_id', user.id);

                await window.supabaseClient
                    .from('notifications')
                    .update({ leido: true })
                    .eq('id', notificationId);
            }
        } catch (err) {
            console.error('❌ [Notifications] Error en handleDeclineMenu:', err);
        }
    }

    async handleDismissMenu(notificationId, menuId) {
        try {
            // 1. UI update al instante (0ms)
            this._dismissLocally(notificationId);

            // 2. Marcar en BD en segundo plano
            if (window.supabaseClient) {
                await window.supabaseClient
                    .from('notifications')
                    .update({ leido: true })
                    .eq('id', notificationId);
            }
        } catch (err) {
            console.error('❌ [Notifications] Error en handleDismissMenu:', err);
        }
    }

    async handleAcceptNote(notificationId, noteId) {
        try {
            const user = window.authManager?.currentUser;
            if (!user) return;
            const targetUserId = user.auth_user_id || user.id;

            const isEn = window.i18n && window.i18n.getLang() === 'en';
            if (window.utils?.showToast) {
                window.utils.showToast(isEn ? 'Saving note...' : 'Guardando nota en tus notas...', 'info');
            }

            // 1. Obtener la nota original
            let noteData = null;
            const notif = this.notifications.find(n => n.id === notificationId);
            const meta = notif?.metadata || {};

            if (meta.note_data) {
                noteData = meta.note_data;
            } else if (window.supabaseClient && noteId) {
                const { data: dbNote } = await window.supabaseClient.from('notes').select('*').eq('id', noteId).maybeSingle();
                noteData = dbNote;
            }

            if (!noteData && notif) {
                noteData = {
                    title: notif.noteTitle || 'Nota compartida',
                    content: meta.content || meta.message || '',
                    type: meta.note_type || 'text',
                    color: meta.color || '#fff475'
                };
            }

            if (noteData) {
                const newNoteId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('note-' + Date.now());
                const newNote = {
                    id: newNoteId,
                    user_id: targetUserId,
                    title: noteData.title || (isEn ? 'Shared Note' : 'Nota compartida'),
                    content: noteData.content || '',
                    type: noteData.type || 'text',
                    color: noteData.color || 'transparent',
                    is_pinned: false,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                };

                if (window.supabaseClient) {
                    await window.supabaseClient.from('notes').insert([newNote]);
                }

                if (noteData.type === 'checklist' && window.supabaseClient) {
                    let items = noteData.note_items || [];
                    if ((!items || items.length === 0) && noteId) {
                        const { data: dbItems } = await window.supabaseClient.from('note_items').select('*').eq('note_id', noteId);
                        items = dbItems || [];
                    }
                    if (items.length > 0) {
                        const newItems = items.map((item, idx) => ({
                            note_id: newNoteId,
                            content: item.content,
                            is_completed: !!item.is_completed,
                            order_index: idx
                        }));
                        await window.supabaseClient.from('note_items').insert(newItems);
                    }
                }

                if (window.notasManager) {
                    window.notasManager.notes.unshift(newNote);
                    if (user.auth_user_id) window.notasManager.saveNoteToCache(user.auth_user_id, newNote);
                    if (user.id) window.notasManager.saveNoteToCache(user.id, newNote);
                    window.notasManager.renderNotesList();
                } else {
                    // Si estamos en otra página (ej. dashboard), agregar a localStorage directamente
                    try {
                        const keys = [user.auth_user_id, user.id].filter(Boolean);
                        keys.forEach(k => {
                            const cacheKey = `pantry_notes_cache_${k}`;
                            let existing = [];
                            try { existing = JSON.parse(localStorage.getItem(cacheKey)) || []; } catch (_) {}
                            existing.unshift(newNote);
                            localStorage.setItem(cacheKey, JSON.stringify(existing));
                        });
                    } catch (_) {}
                }
            }

            // 2. Marcar notificación como leída
            if (window.supabaseClient) {
                await window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId);
            }
            this._dismissLocally(notificationId);

            if (window.utils?.showToast) {
                window.utils.showToast(isEn ? 'Note saved!' : '¡Nota guardada en tus notas!', 'success');
            }

            // 3. Abrir /notas
            setTimeout(() => {
                window.location.href = '/notas';
            }, 400);

        } catch (err) {
            console.error('❌ Error al guardar nota compartida:', err);
            if (window.utils?.showToast) {
                window.utils.showToast('Error al guardar la nota', 'error');
            }
        }
    }

    async handleDismissNote(notificationId) {
        try {
            this._dismissLocally(notificationId);
            if (window.supabaseClient) {
                await window.supabaseClient.from('notifications').update({ leido: true }).eq('id', notificationId);
            }
            if (window.utils?.showToast) {
                window.utils.showToast('Notificación descartada', 'info');
            }
        } catch (err) {
            console.error('❌ Error al descartar nota:', err);
        }
    }

    // Legacy: direct click opens recipe
    async handleNotificationClick(notificationId) {
        const n = this.notifications.find(n => n.id === notificationId);
        if (!n) return;

        try {
            await window.supabaseClient
                .from('notifications')
                .update({ leido: true })
                .eq('id', notificationId);

            this._dismissLocally(notificationId);

            window.location.href = `/recipe-detail?id=${n.recipeId}`;
            this.menu.classList.add('hidden');
        } catch (err) {
            console.error('Error:', err);
            window.location.href = `/recipe-detail?id=${n.recipeId}`;
        }
    }
}

// Inicializar y exponer globalmente
window.notificationManager = new NotificationManager();


// Helper global para previsualizar el snackbar de actualización sin recargar
window.previewUpdateProgress = function() {
    const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';
    if (window.notificationManager && typeof window.notificationManager.showUpdateProgressUI === 'function') {
        window.notificationManager.showUpdateProgressUI(isEn, true);
    } else {
        const dummy = { showUpdateProgressUI: NotificationManager.prototype.showUpdateProgressUI };
        dummy.showUpdateProgressUI(isEn, true);
    }
};

// Auto-trigger preview si viene parámetro ?preview=update o automáticamente para visualización
if (window.location.search.includes('preview=update') || window.location.search.includes('preview_update')) {
    setTimeout(() => {
        if (typeof window.previewUpdateProgress === 'function') {
            window.previewUpdateProgress();
        }
    }, 900);
}
