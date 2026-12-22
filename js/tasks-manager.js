/**
 * Recipe Pantry - TasksManager (Material 3 Expressive)
 * Módulo de Tareas Diarias y Prep List con soporte de sincronización en tiempo real,
 * vinculación directa a recetas con escalado de porciones y control granular de acceso
 * (exclusivo para Super Admin o habilitado para usuarios en modo Compartido / Privado).
 */

(function () {
    class TasksManager {
        constructor() {
            this.SUPER_ADMIN_EMAIL = 'alansosa225@gmail.com';
            this.TRAIL_NOTIFICATION_EXCLUDED_EMAILS = ['cloudtkevin90@gmail.com'];
            this.tasks = [];
            this.currentFilter = 'todas';
            this.activeTaskForRecipe = null;
            this.isLoading = false;
            this.initialized = false;
            this.realtimeSubscription = null;
            this.searchQuery = '';
            this.pantryRecipes = [];
            this.scannedDraftTasks = [];
            this.isFabMenuOpen = false;

            // Catálogo predeterminado de recetas con ingredientes y pasos
            this.recipesCatalog = {
                beer_batter: {
                    id: 'beer_batter',
                    greenTitle: 'Beer',
                    blackTitle: 'batter fish',
                    description: 'Crispy beer batter recipe',
                    ingredients: [
                        { id: 'ing1', baseAmount: 380, unit: 'g', name: 'plain flour', checked: false },
                        { id: 'ing2', baseAmount: 130, unit: 'g', name: 'rice flour', checked: false },
                        { id: 'ing3', baseAmount: null, unit: '', name: 'pinch of salt', checked: false },
                        { id: 'ing4', baseAmount: 4, unit: 'tsp', name: 'baking powder', checked: false },
                        { id: 'ing5', baseAmount: 550, unit: 'ml', name: 'cold lager beer', checked: false }
                    ],
                    steps: [
                        { id: 's1', step_number: 1, instruction: 'Mezclar las harinas, la sal y el polvo para hornear en un tazón amplio.', checked: false },
                        { id: 's2', step_number: 2, instruction: 'Verter la cerveza bien fría gradualmente batiendo con suavidad hasta integrar sin sobrebatir.', checked: false },
                        { id: 's3', step_number: 3, instruction: 'Mantener en frío hasta el momento de rebozar y freír.', checked: false }
                    ]
                },
                tartar_sauce: {
                    id: 'tartar_sauce',
                    greenTitle: 'Tartar',
                    blackTitle: 'sauce house',
                    description: 'Classic creamy herb tartar sauce for fried fish',
                    ingredients: [
                        { id: 't1', baseAmount: 400, unit: 'g', name: 'mayonnaise', checked: false },
                        { id: 't2', baseAmount: 60, unit: 'g', name: 'chopped capers & gherkins', checked: false },
                        { id: 't3', baseAmount: 15, unit: 'g', name: 'fresh dill & parsley', checked: false },
                        { id: 't4', baseAmount: 1, unit: 'ud', name: 'lemon juice & zest', checked: false }
                    ],
                    steps: [
                        { id: 't_s1', step_number: 1, instruction: 'Picar finamente las alcaparras, pepinillos y hierbas aromáticas.', checked: false },
                        { id: 't_s2', step_number: 2, instruction: 'Incorporar a la mayonesa con el zumo de limón y la ralladura.', checked: false },
                        { id: 't_s3', step_number: 3, instruction: 'Refrigerar tapado antes del servicio.', checked: false }
                    ]
                }
            };

            this.selectedDate = this.getTodayDateString();
            const now = new Date();
            this.currentViewYear = now.getFullYear();
            this.currentViewMonth = now.getMonth();
            this.isCompletedFolderOpen = false;
            this._trailReminderInterval = null;
            this.selectedDaysOfWeek = [1, 2, 3, 4, 5, 6, 0];
            this.loadCache();
            this.initEvents();
            this.initTrailReminder();
        }

        /** Retorna la fecha de hoy en formato YYYY-MM-DD local */
        getTodayDateString() {
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }

        /** Retorna el nombre del mes y año formateado para el selector */
        getSelectedMonthName() {
            const fullMonths = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
            const y = this.currentViewYear !== undefined ? this.currentViewYear : new Date().getFullYear();
            const m = this.currentViewMonth !== undefined ? this.currentViewMonth : new Date().getMonth();
            return `${fullMonths[m]} ${y}`;
        }

        /** Formatea una fecha en formato legible en español */
        formatDateReadable(dateStr) {
            if (!dateStr) return '';
            const [y, m, d] = dateStr.split('-');
            const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
            const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
            const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
            return `${dayNames[date.getDay()]}, ${date.getDate()} de ${monthNames[date.getMonth()]}`;
        }

        /** Normaliza valores de completed_dates desde Supabase/caché en un Array seguro de cadenas */
        normalizeDates(val) {
            if (!val) return [];
            if (Array.isArray(val)) return val.map(String);
            if (typeof val === 'string') {
                const trimmed = val.trim();
                if (!trimmed || trimmed === '{}' || trimmed === '[]') return [];
                if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                    try {
                        const parsed = JSON.parse(trimmed);
                        if (Array.isArray(parsed)) return parsed.map(String);
                    } catch (e) {}
                }
                const cleaned = trimmed.replace(/^\{|\}$/g, '').trim();
                if (!cleaned) return [];
                return cleaned.split(',').map(s => s.replace(/^"|"$/g, '').trim()).filter(Boolean);
            }
            return [];
        }

        /** Normaliza valores de days_of_week desde Supabase/caché en un Array seguro de enteros (0..6) */
        normalizeDaysOfWeek(val) {
            if (!val && val !== 0) return null;
            if (Array.isArray(val)) {
                const nums = val.map(Number).filter(n => !isNaN(n) && n >= 0 && n <= 6);
                return nums.length > 0 ? nums : null;
            }
            if (typeof val === 'string') {
                const trimmed = val.trim();
                if (!trimmed || trimmed === '{}' || trimmed === '[]') return null;
                if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                    try {
                        const parsed = JSON.parse(trimmed);
                        if (Array.isArray(parsed)) {
                            const nums = parsed.map(Number).filter(n => !isNaN(n) && n >= 0 && n <= 6);
                            return nums.length > 0 ? nums : null;
                        }
                    } catch (e) {}
                }
                const cleaned = trimmed.replace(/^\{|\}$/g, '').trim();
                if (!cleaned) return null;
                const nums = cleaned.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 0 && n <= 6);
                return nums.length > 0 ? nums : null;
            }
            return null;
        }

        /** Comprueba si una tarea es de rutina/recurrente (is_daily true o days_of_week configurado) */
        isRecurringTask(task) {
            if (!task) return false;
            const days = this.normalizeDaysOfWeek(task.days_of_week || task.recipe_data?.days_of_week);
            return Boolean(task.is_daily) || (Array.isArray(days) && days.length > 0);
        }

        /** Comprueba si una tarea aplica/se realiza en la fecha dateStr (YYYY-MM-DD) */
        isTaskActiveOnDate(task, dateStr) {
            if (!task) return false;
            const todayStr = this.getTodayDateString();
            const targetDateStr = String(dateStr || this.selectedDate || todayStr).trim().slice(0, 10);

            // Obtener el día de la semana (0: Domingo, 1: Lunes, ..., 6: Sábado)
            const parts = targetDateStr.split('-');
            if (parts.length < 3) return false;
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const d = parseInt(parts[2], 10);
            const dayOfWeek = new Date(y, m, d).getDay();

            if (this.isRecurringTask(task)) {
                const days = this.normalizeDaysOfWeek(task.days_of_week || task.recipe_data?.days_of_week);
                if (days && days.length > 0) {
                    return days.includes(dayOfWeek);
                }
                return true;
            }

            const rawDate = task.due_date || (task.created_at ? task.created_at : '');
            const taskDate = String(rawDate).trim().slice(0, 10);
            if (taskDate === targetDateStr) return true;
            if (!task.completed && taskDate < todayStr && targetDateStr === todayStr) return true;

            return false;
        }

        /** Retorna etiqueta descriptiva de la recurrencia */
        getTaskRecurrenceLabel(task) {
            if (!this.isRecurringTask(task)) return 'Tarea puntual';
            const days = this.normalizeDaysOfWeek(task.days_of_week || task.recipe_data?.days_of_week);
            if (!days || days.length === 7) return 'Rutina diaria (Todos los días)';
            if (days.length === 6 && !days.includes(0)) return 'Rutina: Lunes a Sábado (Sin Domingo)';
            if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Rutina: Lunes a Viernes';
            const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
            return `Rutina: ${days.map(d => dayNames[d]).join(', ')}`;
        }

        /** Retorna chip pill visible si la tarea no se hace todos los días */
        getTaskRecurrenceBadge(task) {
            if (!this.isRecurringTask(task)) return '';
            const days = this.normalizeDaysOfWeek(task.days_of_week || task.recipe_data?.days_of_week);
            if (!days || days.length === 7) return '';
            if (days.length === 6 && !days.includes(0)) {
                return `<span class="task-recurrence-pill" title="No se realiza los domingos">Lun-Sáb</span>`;
            }
            if (days.length === 5 && !days.includes(0) && !days.includes(6)) {
                return `<span class="task-recurrence-pill" title="Solo días laborables">Lun-Vie</span>`;
            }
            const dayLetters = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
            return `<span class="task-recurrence-pill" title="${this.getTaskRecurrenceLabel(task)}">${days.map(d => dayLetters[d]).join('')}</span>`;
        }

        /** Formato corto de fecha (ej. "15 oct") para etiquetas de tareas pendientes */
        formatDateShort(dateStr) {
            if (!dateStr) return '';
            const parts = dateStr.split('-');
            if (parts.length < 3) return dateStr;
            const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
            const m = parseInt(parts[1], 10) - 1;
            const d = parseInt(parts[2], 10);
            return `${d} ${months[m] || ''}`;
        }

        /** Comprueba si una tarea está completada para una fecha específica (YYYY-MM-DD) */
        isTaskCompletedForDate(task, dateStr) {
            if (!task) return false;
            const targetDate = dateStr || this.selectedDate || this.getTodayDateString();

            if (!this.isRecurringTask(task)) {
                return Boolean(task.completed);
            }

            // Para tareas de rutina diaria, verificar si esta fecha está en completed_dates
            let dates = this.normalizeDates(task.completed_dates);
            if (dates.length === 0 && task.recipe_data?.completed_dates) {
                dates = this.normalizeDates(task.recipe_data.completed_dates);
            }
            task.completed_dates = dates;

            if (dates.length === 0) {
                // Compatibilidad con tareas legadas: si completed era true, asignarlo solo a la fecha de hoy
                if (task.completed) {
                    task.completed_dates = [this.getTodayDateString()];
                    return targetDate === this.getTodayDateString();
                }
                return false;
            }

            return dates.includes(targetDate);
        }

        /** Genera la lista de todos los días del mes activo para el carrusel horizontal */
        getDaysRange() {
            const days = [];
            const y = this.currentViewYear !== undefined ? this.currentViewYear : new Date().getFullYear();
            const m = this.currentViewMonth !== undefined ? this.currentViewMonth : new Date().getMonth();
            const daysInMonth = new Date(y, m + 1, 0).getDate();
            const todayStr = this.getTodayDateString();

            const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
            const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

            for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
                const d = new Date(y, m, dayNum);
                const mStr = String(m + 1).padStart(2, '0');
                const dStr = String(dayNum).padStart(2, '0');
                const dateStr = `${y}-${mStr}-${dStr}`;

                days.push({
                    dateStr,
                    dayName: dayNames[d.getDay()],
                    dayNumber: dayNum,
                    monthName: monthNames[m],
                    isToday: dateStr === todayStr
                });
            }
            return days;
        }

        /** Renderiza las píldoras de días para el carrusel horizontal con contador de actividades */
        renderDateCarouselPills() {
            const days = this.getDaysRange();
            const selected = this.selectedDate || this.getTodayDateString();

            return days.map(d => {
                const isSelected = d.dateStr === selected;
                const todayStr = this.getTodayDateString();
                // Contar actividades para este día (respetando recurrencia y días activos)
                const dayTasks = this.tasks.filter(t => this.isTaskActiveOnDate(t, d.dateStr));
                const count = dayTasks.length;

                let badgeHtml = '';
                if (count > 0) {
                    badgeHtml = `<span class="task-day-count-badge" title="${count} actividad${count !== 1 ? 'es' : ''}">${count}</span>`;
                } else if (d.isToday) {
                    badgeHtml = `<span class="task-day-count-badge empty" title="Hoy (sin actividades)"></span>`;
                } else {
                    badgeHtml = `<span class="task-day-count-badge empty"></span>`;
                }

                return `
                    <button 
                        type="button" 
                        class="task-day-card ${isSelected ? 'active' : ''} ${d.isToday ? 'is-today' : ''}" 
                        data-date="${d.dateStr}"
                        onclick="window.tasksManager.selectDate('${d.dateStr}')"
                        title="${d.isToday ? 'Hoy · ' : ''}${d.dayName} ${d.dayNumber} de ${d.monthName} (${count} actividad${count !== 1 ? 'es' : ''})"
                    >
                        <span class="task-day-name">${d.dayName}</span>
                        <span class="task-day-number">${d.dayNumber}</span>
                        ${badgeHtml}
                    </button>
                `;
            }).join('');
        }

        /** Actualiza al instante los contadores numéricos de todos los días en el carrusel horizontal */
        updateCarouselBadges() {
            const carousel = document.getElementById('tasksDateCarousel');
            if (!carousel) return;

            const dayCards = carousel.querySelectorAll('.task-day-card');
            dayCards.forEach(card => {
                const dateStr = card.getAttribute('data-date');
                if (!dateStr) return;
                const isToday = card.classList.contains('is-today');

                const todayStr = this.getTodayDateString();
                const dayTasks = this.tasks.filter(t => this.isTaskActiveOnDate(t, dateStr));
                const count = dayTasks.length;

                let badge = card.querySelector('.task-day-count-badge');
                if (!badge) {
                    badge = document.createElement('span');
                    card.appendChild(badge);
                }

                if (count > 0) {
                    badge.className = 'task-day-count-badge';
                    badge.textContent = count.toString();
                    badge.title = `${count} actividad${count !== 1 ? 'es' : ''}`;
                } else {
                    badge.className = 'task-day-count-badge empty';
                    badge.textContent = '';
                    badge.title = isToday ? 'Hoy (sin actividades)' : '';
                }
            });
        }

        /** Selecciona una fecha del carrusel */
        selectDate(dateStr) {
            this.selectedDate = dateStr;
            this.isCompletedFolderOpen = false;
            if (dateStr) {
                const [y, m] = dateStr.split('-');
                this.currentViewYear = parseInt(y, 10);
                this.currentViewMonth = parseInt(m, 10) - 1;
            }
            const carousel = document.getElementById('tasksDateCarousel');
            if (carousel) {
                carousel.innerHTML = this.renderDateCarouselPills();
                const activeEl = carousel.querySelector(`[data-date="${dateStr}"]`);
                if (activeEl) {
                    activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                }
            }
            const monthLabel = document.getElementById('tasksCarouselMonthLabel');
            if (monthLabel) {
                monthLabel.textContent = this.getSelectedMonthName();
            }
            this.updateDayPill();
            this.renderList();
            this.updateMetrics();
        }

        scrollDateCarousel(direction) {
            const el = document.getElementById('tasksDateCarousel');
            if (!el) return;
            const scrollAmount = direction * 320;
            el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
        }

        /** Selecciona el día de hoy y lo centra en el carrusel */
        selectToday() {
            const today = new Date();
            this.currentViewYear = today.getFullYear();
            this.currentViewMonth = today.getMonth();
            this.selectDate(this.getTodayDateString());
        }

        /** Cambia el mes visible en el carrusel (adelante o atrás) */
        changeMonth(delta) {
            const currentM = this.currentViewMonth !== undefined ? this.currentViewMonth : new Date().getMonth();
            const currentY = this.currentViewYear !== undefined ? this.currentViewYear : new Date().getFullYear();
            let nextM = currentM + delta;
            let nextY = currentY;

            if (nextM < 0) {
                nextM = 11;
                nextY -= 1;
            } else if (nextM > 11) {
                nextM = 0;
                nextY += 1;
            }

            this.currentViewMonth = nextM;
            this.currentViewYear = nextY;

            const daysInMonth = new Date(nextY, nextM + 1, 0).getDate();
            const today = new Date();
            const todayStr = this.getTodayDateString();

            if (today.getFullYear() === nextY && today.getMonth() === nextM) {
                this.selectedDate = todayStr;
            } else {
                let targetDay = 1;
                if (this.selectedDate) {
                    const parts = this.selectedDate.split('-');
                    targetDay = Math.min(daysInMonth, parseInt(parts[2], 10) || 1);
                }
                const mStr = String(nextM + 1).padStart(2, '0');
                const dStr = String(targetDay).padStart(2, '0');
                this.selectedDate = `${nextY}-${mStr}-${dStr}`;
            }

            const monthLabel = document.getElementById('tasksCarouselMonthLabel');
            if (monthLabel) {
                monthLabel.textContent = this.getSelectedMonthName();
            }

            const carousel = document.getElementById('tasksDateCarousel');
            if (carousel) {
                carousel.innerHTML = this.renderDateCarouselPills();
                const activeEl = carousel.querySelector(`[data-date="${this.selectedDate}"]`);
                if (activeEl) {
                    activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                } else {
                    carousel.scrollTo({ left: 0, behavior: 'smooth' });
                }
            }

            this.updateDayPill();
            this.renderList();
            this.updateMetrics();
        }

        /** Retorna el texto para la píldora de fecha (ej. "Hoy" o "Vie 16") */
        getDayPillLabel() {
            const todayStr = this.getTodayDateString();
            const selDate = this.selectedDate || todayStr;
            const [y, m, d] = selDate.split('-');
            const dateObj = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
            const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
            const dayName = dayNames[dateObj.getDay()];
            const dayNum = dateObj.getDate();

            if (selDate === todayStr) {
                return 'Hoy';
            }
            return `${dayName} ${dayNum}`;
        }

        /** Actualiza dinámicamente la píldora de fecha según el día seleccionado */
        updateDayPill() {
            const pillBtn = document.getElementById('tasksCurrentDayPillBtn');
            const pillText = document.getElementById('tasksCurrentDayPillText');
            const pillIcon = document.getElementById('tasksCurrentDayPillIcon');
            if (!pillText) return;

            const todayStr = this.getTodayDateString();
            const isToday = (this.selectedDate || todayStr) === todayStr;

            pillText.textContent = this.getDayPillLabel();

            if (pillIcon) {
                pillIcon.textContent = isToday ? 'today' : 'calendar_today';
            }
            if (pillBtn) {
                pillBtn.title = isToday ? 'Estás viendo hoy' : 'Toca para volver a Hoy';
            }
        }

        /** Click en la píldora: si está en otro día, vuelve a Hoy; si está en Hoy, centra el carrusel */
        handleCurrentDayPillClick() {
            const todayStr = this.getTodayDateString();
            if (this.selectedDate !== todayStr) {
                this.selectToday();
            } else {
                const carousel = document.getElementById('tasksDateCarousel');
                const activeEl = carousel?.querySelector('.task-day-card.active');
                if (activeEl) {
                    activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                }
            }
        }

        /** Obtiene el email normalizado del usuario actual */
        getCurrentUserEmail() {
            try {
                return (
                    window.authManager?.currentUser?.email ||
                    window.authManager?.session?.user?.email ||
                    (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').email) ||
                    ''
                ).toLowerCase().trim();
            } catch (e) {
                return '';
            }
        }

        /** Verifica si el usuario actual está excluido de recordatorios de Trail */
        isExcludedFromTrailNotifications() {
            const email = this.getCurrentUserEmail();
            if (!email) return false;
            return Array.isArray(this.TRAIL_NOTIFICATION_EXCLUDED_EMAILS) &&
                this.TRAIL_NOTIFICATION_EXCLUDED_EMAILS.includes(email);
        }

        /** Elimina cualquier notificación local de Trail visible en la campana */
        clearTrailBellNotification() {
            if (!window.notificationManager?.notifications) return;
            const hadTrail = window.notificationManager.notifications.some(
                n => n.id === 'trail-reminder-1' || n.type === 'trail_reminder'
            );
            if (hadTrail) {
                window.notificationManager.notifications = window.notificationManager.notifications.filter(
                    n => n.id !== 'trail-reminder-1' && n.type !== 'trail_reminder'
                );
                window.notificationManager.updateBadge();
                if (window.notificationManager.menu && !window.notificationManager.menu.classList.contains('hidden')) {
                    window.notificationManager.renderMenu();
                }
            }
        }

        /** Verifica si el usuario actual es el Super Administrador */
        isSuperAdmin() {
            return this.getCurrentUserEmail() === this.SUPER_ADMIN_EMAIL;
        }

        /** Verifica si el usuario actual tiene acceso al módulo */
        canAccessTasks() {
            if (this.isSuperAdmin()) return true;
            try {
                const profile = window.authManager?.currentUser || 
                                JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                return Boolean(profile && profile.can_access_tasks === true);
            } catch (e) {
                return false;
            }
        }

        /** Clave de caché para tareas según usuario y modo */
        _getCacheKey(baseKey = 'recipe_pantry_tasks_cache_v6') {
            if (!this.isSuperAdmin() && this.getTasksMode() === 'isolated') {
                const uid = window.authManager?.currentUser?.id || 
                            window.authManager?.session?.user?.id ||
                            (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id) || 
                            'anon';
                return `${baseKey}_isolated_${uid}`;
            }
            return baseKey;
        }

        /** Obtiene el modo de tareas del usuario ('shared' o 'isolated') */
        getTasksMode() {
            if (this.isSuperAdmin()) return 'shared';
            try {
                const profile = window.authManager?.currentUser || 
                                JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                return profile.tasks_mode === 'isolated' ? 'isolated' : 'shared';
            } catch (e) {
                return 'shared';
            }
        }

        /** Consulta de forma transparente y fresca el tasks_mode del usuario desde Supabase */
        async checkFreshUserTasksMode() {
            if (this.isSuperAdmin()) return 'shared';
            const sb = window.supabaseClient;
            if (!sb) return this.getTasksMode();

            try {
                const profile = window.authManager?.currentUser || 
                                JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                const authId = window.authManager?.session?.user?.id || profile.auth_user_id;
                const email = (window.authManager?.session?.user?.email || profile.email || '').toLowerCase().trim();

                let query = sb.from('users').select('id, auth_user_id, email, can_access_tasks, tasks_mode');
                if (profile.id && authId && profile.id !== authId) {
                    query = query.or(`id.eq.${profile.id},auth_user_id.eq.${authId}`);
                } else if (profile.id) {
                    query = query.or(`id.eq.${profile.id},auth_user_id.eq.${profile.id}`);
                } else if (authId) {
                    query = query.or(`id.eq.${authId},auth_user_id.eq.${authId}`);
                } else if (email) {
                    query = query.eq('email', email);
                } else {
                    return this.getTasksMode();
                }

                const { data: latestUser } = await query.maybeSingle();

                if (latestUser) {
                    const oldMode = this.getTasksMode();
                    const newMode = latestUser.tasks_mode === 'isolated' ? 'isolated' : 'shared';

                    if (window.authManager?.currentUser) {
                        window.authManager.currentUser.tasks_mode = latestUser.tasks_mode;
                        window.authManager.currentUser.can_access_tasks = latestUser.can_access_tasks;
                        if (!window.authManager.currentUser.id && latestUser.id) {
                            window.authManager.currentUser.id = latestUser.id;
                        }
                    }

                    try {
                        const cached = JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                        cached.tasks_mode = latestUser.tasks_mode;
                        cached.can_access_tasks = latestUser.can_access_tasks;
                        if (latestUser.id) cached.id = latestUser.id;
                        localStorage.setItem('recipe_pantry_user_profile', JSON.stringify(cached));
                    } catch (e) {}

                    if (oldMode !== newMode) {
                        console.log(`🔄 [TasksManager] tasks_mode actualizado de ${oldMode} a ${newMode}`);
                        if (newMode === 'isolated') {
                            this.tasks = [];
                        } else {
                            this.loadCache();
                        }
                        this.saveCache();
                        this.renderList();
                        this.updateCarouselBadges();
                    }
                    return newMode;
                }
            } catch (e) {
                console.warn('⚠️ Error al consultar fresh tasks_mode:', e);
            }
            return this.getTasksMode();
        }

        /** Carga instantánea de caché local */
        loadCache() {
            try {
                // Purgar versiones anteriores de caché para evitar datos de recetas vacíos
                localStorage.removeItem('recipe_pantry_tasks_cache');
                localStorage.removeItem('recipe_pantry_tasks_cache_v2');
                localStorage.removeItem('recipe_pantry_tasks_cache_v3');
                localStorage.removeItem('recipe_pantry_tasks_cache_v4');
                localStorage.removeItem('recipe_pantry_tasks_cache_v5');

                const mode = this.getTasksMode();
                const isSuper = this.isSuperAdmin();

                // Si es un usuario normal en Modo Vacío / Independiente:
                if (!isSuper && mode === 'isolated') {
                    const cacheKey = this._getCacheKey();
                    const cached = localStorage.getItem(cacheKey);
                    if (cached) {
                        const parsed = JSON.parse(cached);
                        if (Array.isArray(parsed)) {
                            this.tasks = parsed
                                .filter(t => !t.title?.toLowerCase().includes('tartar') && !t.title?.toLowerCase().includes('pescado'))
                                .map(t => {
                                    t.completed_dates = this.normalizeDates(t.completed_dates || t.recipe_data?.completed_dates);
                                    return t;
                                });
                            return;
                        }
                    }
                    // Si no tiene tareas privadas guardadas, la lista debe empezar estrictamente vacía
                    this.tasks = [];
                    return;
                }

                const cached = localStorage.getItem('recipe_pantry_tasks_cache_v6');
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        this.tasks = parsed
                            .filter(t => !t.title?.toLowerCase().includes('tartar') && !t.title?.toLowerCase().includes('pescado'))
                            .map(t => {
                                t.completed_dates = this.normalizeDates(t.completed_dates || t.recipe_data?.completed_dates);
                                return t;
                            });
                    }
                }
            } catch (e) {
                console.warn('⚠️ Error al leer caché de tareas:', e);
            }
        }

        /** Guarda datos en caché local */
        saveCache() {
            try {
                const cleanTasks = (this.tasks || []).filter(t => !t.title?.toLowerCase().includes('tartar') && !t.title?.toLowerCase().includes('pescado'));
                this.tasks = cleanTasks;
                const cacheKey = this._getCacheKey();
                localStorage.setItem(cacheKey, JSON.stringify(cleanTasks));
                if (this.isSuperAdmin() || this.getTasksMode() === 'shared') {
                    localStorage.setItem('recipe_pantry_tasks_cache_v6', JSON.stringify(cleanTasks));
                }
            } catch (e) {}
        }

        /** Muestra notificación snackbar/toast */
        notify(msg, type = 'info', timeout = 2800) {
            if (window.utils?.showToast) {
                window.utils.showToast(msg, type, timeout);
            } else if (window.showToast) {
                window.showToast(msg, type);
            } else {
                console.log(`[Toast ${type}]`, msg);
            }
        }

        /** Inicializa el sistema de recordatorios horarios para hacer el Trail */
        initTrailReminder() {
            if (this.isExcludedFromTrailNotifications()) {
                if (this._trailReminderInterval) {
                    clearInterval(this._trailReminderInterval);
                    this._trailReminderInterval = null;
                }
                this.clearTrailBellNotification();
                return;
            }

            // Solicitar permiso de notificaciones suavemente si aún está en default
            if ('Notification' in window && Notification.permission === 'default') {
                setTimeout(() => {
                    if (this.canAccessTasks() && !this.isExcludedFromTrailNotifications()) {
                        Notification.requestPermission().catch(() => {});
                    }
                }, 3000);
            }

            // Chequeo inicial al cargar
            setTimeout(() => this.checkTrailReminder(), 4000);

            // Intervalo cada 3 minutos para evaluar si ya transcurrió 1 hora
            if (!this._trailReminderInterval) {
                this._trailReminderInterval = setInterval(() => {
                    this.checkTrailReminder();
                }, 3 * 60 * 1000);
            }

            // Al volver al navegador o app (registrar una sola vez)
            if (!this._trailVisibilityBound) {
                this._trailVisibilityBound = true;
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') {
                        this.checkTrailReminder();
                    }
                });
            }

            // Disparar recordatorio inicial por sesión solo si el Trail sigue pendiente hoy (o si se fuerza por URL)
            const params = new URLSearchParams(window.location.search);
            const forceTest = params.has('testTrail') || params.has('test');
            if (forceTest || !sessionStorage.getItem('rp_trail_sample_sent_v1116')) {
                sessionStorage.setItem('rp_trail_sample_sent_v1116', 'true');
                setTimeout(() => {
                    if (!forceTest && (!this.canAccessTasks() || this.isExcludedFromTrailNotifications())) {
                        return;
                    }
                    if (!forceTest) {
                        const todayStr = this.getTodayDateString();
                        const trailTask = (this.tasks || []).find(t =>
                            (t.title && t.title.toLowerCase().includes('trail')) ||
                            (t.qty && t.qty.includes('trailapp.com'))
                        );
                        if (trailTask && this.isTaskCompletedForDate(trailTask, todayStr)) {
                            return;
                        }
                    }
                    this.sendTrailNotification(false);
                }, 1000);
            }
        }

        /** Obtiene el nombre amigable del usuario actual para personalizar notificaciones */
        getUserFriendlyName() {
            try {
                const profile = window.authManager?.currentUser || 
                    JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                
                // 1. first_name (ej. "Alan", "Kp Alan")
                const fName = (profile?.first_name || '').trim();
                if (fName) {
                    return fName;
                }
                
                // 2. full_name o display_name
                const fullName = (profile?.full_name || profile?.display_name || '').trim();
                if (fullName) {
                    return fullName.split(' ')[0];
                }
                
                // 3. Email (ej. alan@... -> "Alan")
                const email = (profile?.email || window.authManager?.session?.user?.email || '').trim();
                if (email && email.includes('@')) {
                    const emailPart = email.split('@')[0];
                    return emailPart.charAt(0).toUpperCase() + emailPart.slice(1);
                }
                
                return profile?.prefix || 'Chef';
            } catch (e) {
                return 'Chef';
            }
        }

        /** Verifica si la tarea de Trail está pendiente y si pasó al menos 1 hora desde el último recordatorio */
        checkTrailReminder() {
            if (!this.canAccessTasks() || this.isExcludedFromTrailNotifications()) {
                if (this.isExcludedFromTrailNotifications()) {
                    this.clearTrailBellNotification();
                }
                return;
            }

            // Buscar la tarea del Trail
            const trailTask = this.tasks.find(t => 
                (t.title && t.title.toLowerCase().includes('trail')) ||
                (t.qty && t.qty.includes('trailapp.com'))
            );

            // Si no existe o ya está completada para el día de hoy, detener recordatorios
            const todayStr = this.getTodayDateString();
            if (!trailTask || this.isTaskCompletedForDate(trailTask, todayStr)) {
                if (trailTask && this.isTaskCompletedForDate(trailTask, todayStr) && window.notificationManager?.notifications) {
                    const hadTrail = window.notificationManager.notifications.some(n => n.id === 'trail-reminder-1');
                    if (hadTrail) {
                        window.notificationManager.notifications = window.notificationManager.notifications.filter(n => n.id !== 'trail-reminder-1');
                        window.notificationManager.updateBadge();
                        if (window.notificationManager.menu && !window.notificationManager.menu.classList.contains('hidden')) {
                            window.notificationManager.renderMenu();
                        }
                    }
                }
                return;
            }

            // Mantener la notificación en la campana mientras el Trail siga pendiente hoy y no haya sido descartada manualmente
            if (window.notificationManager && typeof window.notificationManager.addTrailNotification === 'function') {
                window.notificationManager.addTrailNotification(this.getUserFriendlyName(), false);
            }

            const now = Date.now();
            const ONE_HOUR_MS = 60 * 60 * 1000;
            const currentUserId = window.authManager?.currentUser?.id || 
                                  window.authManager?.session?.user?.id || 
                                  (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id) || 
                                  'default';
            const userCacheKey = `rp_trail_last_notified_${currentUserId}`;
            const lastNotifiedStr = localStorage.getItem(userCacheKey) || localStorage.getItem('rp_trail_last_notified_timestamp');
            const lastNotified = lastNotifiedStr ? parseInt(lastNotifiedStr, 10) : 0;

            // Si nunca se notificó o ya pasó al menos 1 hora
            if (!lastNotified || (now - lastNotified) >= ONE_HOUR_MS) {
                this.sendTrailNotification();
                localStorage.setItem(userCacheKey, now.toString());
                localStorage.setItem('rp_trail_last_notified_timestamp', now.toString());
            }
        }

        /** Dispara la notificación push / navegador e in-app para hacer el Trail personalizada por usuario */
        async sendTrailNotification(force = false) {
            if (!force && this.isExcludedFromTrailNotifications()) {
                this.clearTrailBellNotification();
                return;
            }
            const userName = this.getUserFriendlyName();
            const isEn = window.i18n && window.i18n.getLang() === 'en';

            const notifTitle = isEn 
                ? `📋 Trail Reminder - ${userName}` 
                : `📋 Recordatorio: Hacer el Trail`;
            const notifBody = isEn 
                ? `${userName}, you have today's Trail pending. Tap here to open web.trailapp.com.` 
                : `${userName}, tienes pendiente hacer el Trail de hoy. Toca aquí para abrir web.trailapp.com.`;
            const trailUrl = 'https://web.trailapp.com/u/sign_in#/';

            let pushSent = false;

            // 1. Notificación Push / Sistema (Navegador o ServiceWorker)
            if ('Notification' in window) {
                if (Notification.permission === 'default') {
                    try {
                        const perm = await Notification.requestPermission();
                        if (perm !== 'granted' && force) {
                            this.notify(isEn ? 'Enable notification permissions to receive reminders.' : 'Activa los permisos de notificación para recibir avisos.', 'warning');
                        }
                    } catch (e) {}
                }

                if (Notification.permission === 'granted') {
                    try {
                        let swReg = null;
                        if (navigator.serviceWorker) {
                            swReg = await navigator.serviceWorker.ready.catch(() => null);
                        }
                        if (swReg && typeof swReg.showNotification === 'function') {
                            await swReg.showNotification(notifTitle, {
                                body: notifBody,
                                icon: '/assets/icons/icon.svg',
                                badge: '/assets/icons/icon.svg',
                                tag: 'trail-hourly-reminder',
                                renotify: true,
                                vibrate: [200, 100, 200],
                                data: { url: trailUrl }
                            });
                            pushSent = true;
                        } else {
                            this._fallbackNotification(notifTitle, notifBody, trailUrl);
                            pushSent = true;
                        }
                    } catch (e) {
                        this._fallbackNotification(notifTitle, notifBody, trailUrl);
                        pushSent = true;
                    }
                }
            }

            // 2. Notificación en Centro de Notificaciones (campana) si está disponible
            if (window.notificationManager && typeof window.notificationManager.addTrailNotification === 'function') {
                window.notificationManager.addTrailNotification(userName, true);
            }

            // 3. Notificación In-App (Toast visible personalizado)
            if (force) {
                const forceMsg = pushSent 
                    ? (isEn ? '🔔 Push notification reminder sent.' : '🔔 Notificación push de prueba enviada.')
                    : (isEn ? `⏰ Trail Reminder: ${userName}, pending to complete.` : `⏰ Recordatorio Trail: ${userName}, pendiente por completar.`);
                this.notify(forceMsg, 'info', 4000);
            } else {
                const pendingMsg = isEn 
                    ? `⏰ ${userName}, you have the daily Trail pending.` 
                    : `⏰ ${userName}, tienes pendiente hacer el Trail diario.`;
                this.notify(pendingMsg, 'warning', 7000);
            }
        }

        _fallbackNotification(title, body, url) {
            try {
                const notif = new Notification(title, {
                    body,
                    icon: '/assets/icons/icon.svg',
                    tag: 'trail-hourly-reminder'
                });
                notif.onclick = () => {
                    window.focus();
                    window.open(url, '_blank');
                };
            } catch (e) {}
        }

        /** Inicialización de eventos reactivos de autenticación y visibilidad */
        initEvents() {
            const updateAndSync = () => {
                this.updateVisibility();
                if (this.canAccessTasks()) {
                    this.syncData();
                    this.initRealtimeSubscription();
                    this.initTrailReminder();
                }
            };

            window.addEventListener('auth-changed', updateAndSync);
            window.addEventListener('auth-ready', updateAndSync);

            // Re-sincronizar y asegurar Realtime en eventos de foco y visibilidad
            window.addEventListener('focus', () => updateAndSync());
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    updateAndSync();
                }
            });

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => {
                    updateAndSync();
                });
            } else {
                updateAndSync();
            }

            // Fallback timeout para cuando authManager termine de hidratar la sesión
            setTimeout(() => updateAndSync(), 400);
            setTimeout(() => updateAndSync(), 1200);

            // Cerrar menú de sugerencias de receta al hacer clic fuera
            document.addEventListener('click', (e) => {
                const wrap = document.getElementById('newTaskRecipeSearchWrapper');
                const drop = document.getElementById('newTaskRecipeDropdownList');
                if (drop && wrap && !wrap.contains(e.target)) {
                    drop.style.display = 'none';
                }
            });
        }

        /** Muestra u oculta la opción en el sidebar según permisos */
        updateVisibility() {
            const navEl = document.getElementById('navItemTasks');
            const hasAccess = this.canAccessTasks();
            if (navEl) {
                if (hasAccess) {
                    navEl.classList.remove('hidden');
                } else {
                    const hasAuthUser = Boolean(
                        window.authManager?.currentUser?.email ||
                        window.authManager?.session?.user?.email ||
                        localStorage.getItem('recipe_pantry_user_profile')
                    );
                    if (hasAuthUser) {
                        navEl.classList.add('hidden');
                    }
                }
            }
        }

        /** Configuración de suscripción Supabase Realtime para sincronización bidireccional */
        initRealtimeSubscription() {
            if (!window.supabaseClient) return;
            if (this.realtimeSubscription) return;

            try {
                this.realtimeSubscription = window.supabaseClient
                    .channel('prep_tasks_realtime_shared')
                    .on(
                        'postgres_changes',
                        { event: '*', schema: 'public', table: 'prep_tasks' },
                        (payload) => {
                            this.handleRealtimeEvent(payload);
                        }
                    )
                    .on(
                        'postgres_changes',
                        { event: 'UPDATE', schema: 'public', table: 'users' },
                        (payload) => {
                            this.handleUserRealtimeEvent(payload);
                        }
                    )
                    .subscribe((status) => {
                        if (status === 'SUBSCRIBED') {
                            console.log('📡 [Tasks Realtime] Sincronización en vivo activa');
                        }
                    });
            } catch (e) {
                console.warn('⚠️ No se pudo inicializar Realtime en prep_tasks:', e);
            }
        }

        /** Maneja cambios en tiempo real del perfil de usuario (ej. cambio a Modo Vacío por el Admin) */
        handleUserRealtimeEvent(payload) {
            const updatedUser = payload.new;
            if (!updatedUser) return;
            const profile = window.authManager?.currentUser || 
                            JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
            const authId = window.authManager?.session?.user?.id || profile.auth_user_id;
            const matchesUser = (profile.id && updatedUser.id === profile.id) ||
                                (authId && (updatedUser.auth_user_id === authId || updatedUser.id === authId)) ||
                                (profile.email && updatedUser.email && profile.email.toLowerCase() === updatedUser.email.toLowerCase());

            if (matchesUser) {
                console.log('📡 [Tasks Realtime] Perfil de usuario actualizado en tiempo real:', updatedUser.email, 'tasks_mode:', updatedUser.tasks_mode);
                const oldMode = this.getTasksMode();
                const newMode = updatedUser.tasks_mode === 'isolated' ? 'isolated' : 'shared';

                if (window.authManager?.currentUser) {
                    window.authManager.currentUser.tasks_mode = updatedUser.tasks_mode;
                    window.authManager.currentUser.can_access_tasks = updatedUser.can_access_tasks;
                    if (updatedUser.id) window.authManager.currentUser.id = updatedUser.id;
                }
                try {
                    const cached = JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}');
                    cached.tasks_mode = updatedUser.tasks_mode;
                    cached.can_access_tasks = updatedUser.can_access_tasks;
                    if (updatedUser.id) cached.id = updatedUser.id;
                    localStorage.setItem('recipe_pantry_user_profile', JSON.stringify(cached));
                } catch (e) {}

                this.updateVisibility();

                if (oldMode !== newMode) {
                    if (newMode === 'isolated') {
                        this.tasks = [];
                        this.saveCache();
                        this.renderList();
                        this.updateCarouselBadges();
                    } else {
                        this.loadCache();
                    }
                    this.syncData();
                }
            }
        }

        /** Manejo de eventos en tiempo real recibidos desde Supabase */
        handleRealtimeEvent(payload) {
            const { eventType, new: newRec, old: oldRec } = payload;
            const mode = this.getTasksMode();
            const myUserId = window.authManager?.currentUser?.id || 
                             (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id);
            const isSuper = this.isSuperAdmin();

            const isAllowedForMode = (rec) => {
                if (!rec) return false;
                if (isSuper) return true;
                if (mode === 'shared') return rec.is_shared === true;
                if (mode === 'isolated') return rec.is_shared === false && rec.user_id === myUserId;
                return false;
            };

            if (eventType === 'INSERT') {
                if (isAllowedForMode(newRec)) {
                    newRec.completed_dates = this.normalizeDates(newRec.completed_dates || newRec.recipe_data?.completed_dates);
                    const exists = this.tasks.some(t => t.id === newRec.id);
                    if (!exists) {
                        this.tasks.unshift(newRec);
                        this.saveCache();
                        this.renderList();
                        this.updateCarouselBadges();
                    }
                }
            } else if (eventType === 'UPDATE') {
                newRec.completed_dates = this.normalizeDates(newRec.completed_dates || newRec.recipe_data?.completed_dates);
                const idx = this.tasks.findIndex(t => t.id === newRec.id);
                if (idx !== -1) {
                    if (!isAllowedForMode(newRec)) {
                        this.tasks.splice(idx, 1);
                    } else {
                        this.tasks[idx] = { ...this.tasks[idx], ...newRec };
                        if (this.activeTaskForRecipe && this.activeTaskForRecipe.id === newRec.id) {
                            this.activeTaskForRecipe = this.tasks[idx];
                            this.renderRecipeIngredients();
                        }
                    }
                    this.saveCache();
                    this.renderList();
                    this.updateCarouselBadges();
                } else if (isAllowedForMode(newRec)) {
                    this.tasks.unshift(newRec);
                    this.saveCache();
                    this.renderList();
                    this.updateCarouselBadges();
                }
            } else if (eventType === 'DELETE') {
                this.tasks = this.tasks.filter(t => t.id !== oldRec.id);
                this.saveCache();
                this.renderList();
                this.updateCarouselBadges();
            }
        }

        /** Sincroniza tareas desde Supabase */
        async syncData() {
            if (!this.canAccessTasks() || !window.supabaseClient) return;
            this.isLoading = true;

            try {
                // Verificar siempre el modo fresco desde Supabase
                const mode = await this.checkFreshUserTasksMode();
                const isSuper = this.isSuperAdmin();

                let query = window.supabaseClient
                    .from('prep_tasks')
                    .select('*')
                    .order('order_index', { ascending: true })
                    .order('created_at', { ascending: false });

                if (!isSuper) {
                    if (mode === 'shared') {
                        query = query.eq('is_shared', true);
                    } else {
                        // Modo Vacío / Independiente (Privado)
                        const myUserId = window.authManager?.currentUser?.id || 
                                         (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id);
                        if (myUserId) {
                            query = query.eq('user_id', myUserId).eq('is_shared', false);
                        } else {
                            query = query.eq('user_id', '00000000-0000-0000-0000-000000000000');
                        }
                    }
                }

                const { data, error } = await query;
                if (error) throw error;

                if (Array.isArray(data)) {
                    this.tasks = data
                        .filter(t => !t.title?.toLowerCase().includes('tartar') && !t.title?.toLowerCase().includes('pescado'))
                        .map(t => {
                            t.completed_dates = this.normalizeDates(t.completed_dates || t.recipe_data?.completed_dates);
                            return t;
                        });
                    this.saveCache();
                    this.renderList();
                    const carousel = document.getElementById('tasksDateCarousel');
                    if (carousel) carousel.innerHTML = this.renderDateCarouselPills();
                    this.updateCarouselBadges();
                    this.hydrateMissingRecipes();
                    await this.rolloverPendingTasks();
                    this.checkTrailReminder();
                }

                // Cargar recetas de la despensa para el selector de recetas
                this.loadPantryRecipes();
            } catch (err) {
                console.warn('⚠️ Error al sincronizar tareas:', err.message);
            } finally {
                this.isLoading = false;
            }
        }

        /** Sincroniza tareas pendientes no completadas de días pasados para que se visualicen en la fecha de hoy */
        async rolloverPendingTasks() {
            // El traspaso de tareas pendientes no realizadas de días previos hacia la fecha de hoy
            // se gestiona de forma dinámica en renderList() y los contadores del carrusel,
            // manteniendo intacta la fecha original de programación de la tarea.
            this.renderList();
            this.updateCarouselBadges();
        }

        /** Carga todas las recetas existentes del usuario (Dashboard, DB, Supabase, localDB) para poder vincularlas a tareas */
        async loadPantryRecipes() {
            try {
                const map = new Map();

                // 1. Tomar recetas ya cargadas en el Dashboard si existen
                if (window.dashboard && Array.isArray(window.dashboard.currentRecipes) && window.dashboard.currentRecipes.length > 0) {
                    window.dashboard.currentRecipes.forEach(r => {
                        if (r && r.id) map.set(r.id, r);
                    });
                }

                // 2. Tomar recetas desde DatabaseManager (offline-first de la app)
                if (window.db && typeof window.db.getMyRecipes === 'function') {
                    try {
                        const res = await window.db.getMyRecipes();
                        if (res && res.success && Array.isArray(res.recipes)) {
                            res.recipes.forEach(r => {
                                if (r && r.id && !map.has(r.id)) map.set(r.id, r);
                            });
                        }
                    } catch (e) {}
                }

                // 3. Tomar recetas desde Supabase directamente sin filtros restrictivos
                if (window.supabaseClient) {
                    try {
                        const { data, error } = await window.supabaseClient
                            .from('recipes')
                            .select('id, name_es, name_en, description_es, description_en, ocr_raw_text, ingredients:ingredients(*)')
                            .order('name_es', { ascending: true })
                            .limit(500);

                        if (!error && Array.isArray(data) && data.length > 0) {
                            data.forEach(r => {
                                if (r && r.id) {
                                    if (!map.has(r.id) || (Array.isArray(r.ingredients) && r.ingredients.length > 0)) {
                                        map.set(r.id, { ...(map.get(r.id) || {}), ...r });
                                    }
                                }
                            });
                        }
                    } catch (e) {}
                }

                // 4. Fallback a localDB
                if (map.size === 0 && window.localDB) {
                    try {
                        const local = await window.localDB.getAll('recipes_index');
                        if (Array.isArray(local)) {
                            local.forEach(r => { if (r && r.id) map.set(r.id, r); });
                        }
                    } catch (e) {}
                }

                this.pantryRecipes = Array.from(map.values());
            } catch (e) {
                console.warn('⚠️ Error al cargar recetas de despensa:', e);
            }
        }

        /** Renderiza la vista principal del módulo en el contenedor asignado */
        render(container) {
            if (!container) return;
            if (!this.tasks || this.tasks.length === 0) {
                this.loadCache();
            }

            const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
            const carouselWrapperStyle = isMobile
                ? 'position: relative; display: flex; align-items: center; width: 100%; gap: 0; padding: 0;'
                : 'position: relative; display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box; padding: 0 12px;';
            const carouselContainerStyle = isMobile
                ? 'width: 100% !important; max-width: 100% !important; flex: 1 1 100% !important; margin: 0 !important; padding: 6px 4px 14px 4px !important; overflow-x: auto;'
                : 'flex: 0 1 802px !important; min-width: 0 !important; width: 802px !important; max-width: min(802px, calc(100% - 104px)) !important; margin: 0 16px !important; padding: 6px 8px 14px 8px !important; overflow-x: auto;';
            const carouselArrowStyle = isMobile
                ? 'display: none !important;'
                : 'position: relative !important; left: auto !important; right: auto !important; top: auto !important; transform: none !important; flex-shrink: 0 !important; width: 40px !important; height: 40px !important; min-width: 40px !important; margin: 0 !important; display: flex !important; z-index: 5 !important;';
            const mode = this.getTasksMode();
            const isSuper = this.isSuperAdmin();
            const myUserId = window.authManager?.currentUser?.id || 
                             (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id);
            this.tasks = (this.tasks || []).filter(t => !t.title?.toLowerCase().includes('tartar') && !t.title?.toLowerCase().includes('pescado'));
            if (!isSuper && mode === 'isolated') {
                this.tasks = this.tasks.filter(t => !t.is_shared && t.user_id === myUserId);
            }
            container.innerHTML = `
                <div class="tasks-module-root">
                    
                    <!-- HERO HEADER -->
                    <div style="text-align: center; margin-bottom: 16px;">
                        <h2 style="font-size: clamp(26px, 4.5vw, 36px); font-weight: 800; letter-spacing: -0.5px; margin: 0; line-height: 1.15;">
                            <span style="color: #12B078;">To</span> <span style="color: #18181B;">Do</span>
                        </h2>
                    </div>

                    <!-- MATERIAL 3 EXPRESSIVE DATE CAROUSEL -->
                    <div class="tasks-date-section" style="margin-bottom: 18px;">
                        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; padding: 0 4px;">
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <span class="material-symbols-outlined" style="color: #12B078; font-size: 20px; margin-right: 2px;">calendar_month</span>
                                <button type="button" onclick="window.tasksManager.changeMonth(-1)" style="
                                    background: none;
                                    border: none;
                                    width: 28px;
                                    height: 28px;
                                    border-radius: 50%;
                                    display: inline-flex;
                                    align-items: center;
                                    justify-content: center;
                                    cursor: pointer;
                                    color: #4B5563;
                                    transition: all 0.15s;
                                "
                                onmouseover="this.style.background='#F3F4F6'; this.style.color='#12B078';"
                                onmouseout="this.style.background='none'; this.style.color='#4B5563';"
                                title="Mes anterior"
                                aria-label="Mes anterior"
                                >
                                    <span class="material-symbols-outlined" style="font-size: 18px;">chevron_left</span>
                                </button>
                                <span id="tasksCarouselMonthLabel" style="font-size: 15px; font-weight: 800; color: #18181B; text-transform: capitalize; min-width: 120px; text-align: center;">
                                    ${this.getSelectedMonthName()}
                                </span>
                                <button type="button" onclick="window.tasksManager.changeMonth(1)" style="
                                    background: none;
                                    border: none;
                                    width: 28px;
                                    height: 28px;
                                    border-radius: 50%;
                                    display: inline-flex;
                                    align-items: center;
                                    justify-content: center;
                                    cursor: pointer;
                                    color: #4B5563;
                                    transition: all 0.15s;
                                "
                                onmouseover="this.style.background='#F3F4F6'; this.style.color='#12B078';"
                                onmouseout="this.style.background='none'; this.style.color='#4B5563';"
                                title="Mes siguiente"
                                aria-label="Mes siguiente"
                                >
                                    <span class="material-symbols-outlined" style="font-size: 18px;">chevron_right</span>
                                </button>
                            </div>

                            <div style="display: flex; align-items: center; gap: 8px;">
                                <button type="button" id="tasksCurrentDayPillBtn" onclick="window.tasksManager.handleCurrentDayPillClick()" style="
                                    background: #EAF8F2;
                                    color: #12B078;
                                    border: none;
                                    padding: 4px 12px;
                                    border-radius: 9999px;
                                    font-size: 12px;
                                    font-weight: 800;
                                    cursor: pointer;
                                    display: inline-flex;
                                    align-items: center;
                                    gap: 4px;
                                    transition: all 0.15s;
                                "
                                title="Estás viendo hoy"
                                onmouseover="this.style.background='#D5F2E5'"
                                onmouseout="this.style.background='#EAF8F2'"
                                >
                                    <span class="material-symbols-outlined" id="tasksCurrentDayPillIcon" style="font-size: 14px;">today</span>
                                    <span id="tasksCurrentDayPillText">${this.getDayPillLabel()}</span>
                                </button>
                            </div>
                        </div>

                        <div class="tasks-date-carousel-wrapper" style="${carouselWrapperStyle}">
                            <button type="button" class="tasks-carousel-arrow tasks-carousel-arrow-prev" onclick="window.tasksManager.scrollDateCarousel(-1)" aria-label="Días anteriores" title="Días anteriores" style="${carouselArrowStyle}">
                                <span class="material-symbols-outlined">chevron_left</span>
                            </button>
                            <div id="tasksDateCarousel" class="tasks-date-carousel" style="${carouselContainerStyle}">
                                ${this.renderDateCarouselPills()}
                            </div>
                            <button type="button" class="tasks-carousel-arrow tasks-carousel-arrow-next" onclick="window.tasksManager.scrollDateCarousel(1)" aria-label="Días siguientes" title="Días siguientes" style="${carouselArrowStyle}">
                                <span class="material-symbols-outlined">chevron_right</span>
                            </button>
                        </div>
                    </div>

                    <!-- TASKS CONTAINER -->
                    <div id="prepTasksContainer" style="display: flex; flex-direction: column; gap: 12px;">
                        <!-- Cards renderizadas dinámicamente -->
                    </div>

                    <!-- BACKDROP PARA SPEED DIAL -->
                    <div id="tasksFabSpeedDialBackdrop" class="tasks-fab-speed-dial-backdrop" onclick="window.tasksManager.closeFabMenu()" style="display: none;"></div>

                    <!-- FLOATING ACTION BUTTON (M3 Expressive Speed Dial) -->
                    <div class="tasks-fab-container" id="tasksFabContainer">
                        <!-- Speed Dial Menu (Desplegable) -->
                        <div id="tasksFabMenu" class="tasks-fab-menu" style="display: none;">
                            <!-- Opción 1: Escanear con Cámara -->
                            <div class="tasks-fab-item" onclick="window.tasksManager.triggerCameraScan()">
                                <span class="tasks-fab-label">Escanear lista con Cámara</span>
                                <button type="button" class="tasks-fab-mini-circle tasks-fab-cam" aria-label="Escanear con Cámara" title="Escanear con Cámara">
                                    <span class="material-symbols-outlined">photo_camera</span>
                                </button>
                            </div>
                            <!-- Opción 2: Subir foto / Galería -->
                            <div class="tasks-fab-item" onclick="window.tasksManager.triggerGalleryScan()">
                                <span class="tasks-fab-label">Subir foto de lista</span>
                                <button type="button" class="tasks-fab-mini-circle tasks-fab-gallery" aria-label="Subir foto de lista" title="Subir foto de lista">
                                    <span class="material-symbols-outlined">image</span>
                                </button>
                            </div>
                            <!-- Opción 3: Tarea manual -->
                            <div class="tasks-fab-item" onclick="window.tasksManager.openCreateModalFromFab()">
                                <span class="tasks-fab-label">Nueva tarea manual</span>
                                <button type="button" class="tasks-fab-mini-circle tasks-fab-manual" aria-label="Nueva tarea manual" title="Nueva tarea manual">
                                    <span class="material-symbols-outlined">edit</span>
                                </button>
                            </div>
                        </div>

                        <!-- Botón Principal FAB -->
                        <button type="button" onclick="window.tasksManager.toggleFabMenu()" id="tasksMainFabCircle" class="tasks-fab-circle" aria-label="Nueva Tarea o Escanear Lista" title="Nueva Tarea o Escanear">
                            <span class="material-symbols-outlined" id="tasksMainFabIcon">add</span>
                        </button>

                        <!-- Inputs de archivo ocultos para Cámara y Galería -->
                        <input type="file" id="prepListCameraInput" accept="image/*" capture="environment" style="display:none;" onchange="window.tasksManager.handleScanImageSelected(event)">
                        <input type="file" id="prepListGalleryInput" accept="image/*" style="display:none;" onchange="window.tasksManager.handleScanImageSelected(event)">
                    </div>

                    <!-- MODAL / BOTTOM SHEET CREAR NUEVA TAREA -->
                    <div id="prepTaskModalBackdrop" onclick="window.tasksManager.closeCreateModal()" class="tasks-backdrop" style="display: none;"></div>
                    
                    <div id="prepTaskBottomSheet" class="tasks-bottom-sheet" style="display: none;">
                        <!-- Drag Handle (Material 3 Expressive) -->
                        <div id="prepBottomSheetDragArea" title="Arrastra hacia arriba para expandir" style="padding: 10px 0 16px 0; margin-top: -8px; cursor: grab; touch-action: none; display: flex; flex-direction: column; align-items: center; justify-content: center; user-select: none;">
                            <div id="prepBottomSheetHandle" style="width: 44px; height: 5px; background: #D1D5DB; border-radius: 9999px; transition: background 0.2s, width 0.2s;"></div>
                        </div>
                        
                        <div class="tasks-bottom-sheet-header" style="display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 16px; user-select: none;">
                            <div>
                                <h3 id="prepTaskModalTitle" style="font-size: 18px; font-weight: 800; color: #18181B; margin: 0;">Agregar a Prep List</h3>
                                <p id="prepTaskModalSubtitle" style="font-size: 12px; color: #71717A; margin: 2px 0 0 0;">Puedes vincular una receta para que se abra al tocar la tarea</p>
                            </div>
                            <button type="button" onclick="window.tasksManager.closeCreateModal()" style="background: rgba(0,0,0,0.04); border: none; width: 36px; height: 36px; border-radius: 50%; color: #71717A; cursor: pointer; display: flex; align-items: center; justify-content: center; margin-top: -6px; margin-right: -4px; transition: background 0.2s;" onmouseover="this.style.background='rgba(0,0,0,0.08)'" onmouseout="this.style.background='rgba(0,0,0,0.04)'">
                                <span class="material-symbols-outlined" style="font-size: 20px;">close</span>
                            </button>
                        </div>

                        <!-- Banner acceso rápido escáner cámara en modal -->
                        <div class="tasks-scan-promo-banner" onclick="window.tasksManager.triggerCameraScan()">
                            <div class="tasks-scan-promo-left">
                                <div class="tasks-scan-promo-icon-box">
                                    <span class="material-symbols-outlined">photo_camera</span>
                                </div>
                                <div>
                                    <div class="tasks-scan-promo-title">¿Tienes una lista en papel o pizarra?</div>
                                    <div class="tasks-scan-promo-desc">Toma una foto y la IA creará todas las tareas automáticamente</div>
                                </div>
                            </div>
                            <span class="material-symbols-outlined tasks-scan-promo-arrow">arrow_forward</span>
                        </div>

                        <form id="prepTaskForm" onsubmit="window.tasksManager.handleCreateTaskSubmit(event)" style="display: flex; flex-direction: column; gap: 16px; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 16px; -webkit-overflow-scrolling: touch;">
                            <!-- Input oculto para identificar modo edición -->
                            <input type="hidden" id="editingTaskId" value="">
                            <!-- Field 1: Nombre de la tarea (M3 Expressive) -->
                            <div class="m3-expressive-field-group">
                                <div class="m3-expressive-field">
                                    <span class="material-symbols-outlined m3-field-leading-icon">edit_note</span>
                                    <input 
                                        id="newTaskTitleInput" 
                                        class="m3-expressive-input" 
                                        type="text" 
                                        required 
                                        placeholder=" " 
                                        autocomplete="off"
                                    >
                                    <label for="newTaskTitleInput" class="m3-expressive-label">
                                        Nombre de la tarea *
                                    </label>
                                </div>
                            </div>

                            <!-- Field 2: Recipe Search & Link Picker (M3 Expressive) -->
                            <div id="newTaskRecipeSearchWrapper" class="m3-expressive-field-group" style="position: relative;">
                                <div class="m3-expressive-field">
                                    <span class="material-symbols-outlined m3-field-leading-icon">menu_book</span>
                                    <input 
                                        id="newTaskRecipeSearchInput" 
                                        class="m3-expressive-input" 
                                        type="text" 
                                        autocomplete="off"
                                        placeholder=" "
                                        onfocus="window.tasksManager.handleRecipeSearchFocus()"
                                        oninput="window.tasksManager.handleRecipeSearchInput(this.value)"
                                    >
                                    <label for="newTaskRecipeSearchInput" class="m3-expressive-label">
                                        ¿Vincular receta al tocar tarea? (opcional)
                                    </label>
                                    <button 
                                        type="button" 
                                        id="newTaskRecipeClearBtn"
                                        onclick="window.tasksManager.clearSelectedRecipe()"
                                        class="m3-field-trailing-btn"
                                        style="display: none;"
                                        title="Quitar receta vinculada"
                                    >
                                        <span class="material-symbols-outlined" style="font-size: 16px;">close</span>
                                    </button>
                                </div>
                                <div class="m3-expressive-supporting">Busca en las recetas para abrirla automáticamente</div>

                                <!-- Hidden input with the selected recipe id -->
                                <input type="hidden" id="newTaskRecipeSelect" value="none">

                                <!-- Selected Recipe Pill Preview -->
                                <div id="newTaskRecipeSelectedBadge" style="display: none; margin-top: 6px;">
                                    <div style="display: inline-flex; align-items: center; gap: 6px; background: #EAF8F2; color: #064E3B; border: 1.5px solid #A7F3D0; padding: 5px 12px; border-radius: 9999px; font-size: 12px; font-weight: 700;">
                                        <span class="material-symbols-outlined" style="font-size: 16px; color: #12B078;">menu_book</span>
                                        <span id="newTaskRecipeSelectedTitle">Receta vinculada</span>
                                        <button type="button" onclick="window.tasksManager.clearSelectedRecipe()" style="background: none; border: none; color: #064E3B; cursor: pointer; padding: 0; display: flex; align-items: center; margin-left: 4px;">
                                            <span class="material-symbols-outlined" style="font-size: 14px;">close</span>
                                        </button>
                                    </div>
                                </div>

                                <!-- Dropdown Results Container -->
                                <div id="newTaskRecipeDropdownList" class="m3-expressive-dropdown" style="display: none;">
                                    <!-- Dinámico -->
                                </div>
                            </div>

                            <!-- Field 3: Nota / Información adicional (M3 Expressive) -->
                            <div class="m3-expressive-field-group">
                                <div class="m3-expressive-field">
                                    <span class="material-symbols-outlined m3-field-leading-icon">description</span>
                                    <input 
                                        id="newTaskQtyInput" 
                                        class="m3-expressive-input" 
                                        type="text" 
                                        placeholder=" "
                                        autocomplete="off"
                                    >
                                    <label for="newTaskQtyInput" class="m3-expressive-label">
                                        Nota / Información adicional (opcional)
                                    </label>
                                </div>
                            </div>

                            <!-- Daily Routine Toggle -->
                            <div style="display: flex; align-items: center; justify-content: space-between; background: #F8FAFA; padding: 14px 18px; border-radius: 20px; border: 1.5px solid #E2E8F0; transition: all 0.2s;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <div style="width: 38px; height: 38px; border-radius: 12px; background: #EAF8F2; color: #12B078; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                        <span class="material-symbols-outlined" style="font-size: 22px;">autorenew</span>
                                    </div>
                                    <div>
                                        <div style="font-size: 13px; font-weight: 700; color: #18181B;">Se hace todos los días (Rutina Diaria)</div>
                                        <div style="font-size: 11px; color: #71717A; margin-top: 1px;">Aparece recurrente en tu lista de actividades</div>
                                    </div>
                                </div>
                                <input id="newTaskDailyToggle" type="checkbox" class="circle-mint-checkbox" onchange="window.tasksManager.handleDailyToggleChange(this.checked)" style="width: 32px; height: 32px; cursor: pointer;">
                            </div>

                            <!-- Selector M3 Expressive de Días de la Semana -->
                            <div id="prepTaskDaysWrapper" class="m3-days-selector-wrapper">
                                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                                    <span style="font-size: 12px; font-weight: 700; color: #374151;">Días activos:</span>
                                    <div style="display: flex; gap: 6px;">
                                        <button type="button" onclick="window.tasksManager.setDaysPreset('all')" class="m3-day-preset-btn">Todos</button>
                                        <button type="button" onclick="window.tasksManager.setDaysPreset('no_sunday')" class="m3-day-preset-btn" title="No se hace el domingo">Lun-Sáb</button>
                                        <button type="button" onclick="window.tasksManager.setDaysPreset('weekdays')" class="m3-day-preset-btn">Lun-Vie</button>
                                    </div>
                                </div>
                                <div id="prepTaskDaysList" style="display: flex; gap: 6px; justify-content: space-between;">
                                </div>
                            </div>
                        </form>

                        <div class="tasks-bottom-sheet-footer">
                            <button type="button" onclick="window.tasksManager.closeCreateModal()" style="
                                flex: 1;
                                height: 50px;
                                border-radius: 9999px;
                                font-family: var(--font-display, 'Poppins', sans-serif);
                                font-size: 13.5px;
                                font-weight: 700;
                                color: #4B5563;
                                background: #F1F5F9;
                                border: none;
                                cursor: pointer;
                                transition: all 0.15s ease;
                            "
                            onmouseover="this.style.background='#E2E8F0';"
                            onmouseout="this.style.background='#F1F5F9';"
                            >
                                Cancelar
                            </button>
                            <button type="submit" form="prepTaskForm" style="
                                flex: 2;
                                height: 50px;
                                border-radius: 9999px;
                                font-family: var(--font-display, 'Poppins', sans-serif);
                                font-size: 13.5px;
                                font-weight: 800;
                                color: #FFFFFF;
                                background: #12B078;
                                border: none;
                                box-shadow: 0 4px 14px rgba(18, 176, 120, 0.35);
                                cursor: pointer;
                                transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
                            "
                            onmouseover="this.style.background='#0D9665'; this.style.transform='translateY(-1px)';"
                            onmouseout="this.style.background='#12B078'; this.style.transform='translateY(0)';"
                            onmousedown="this.style.transform='scale(0.98)';"
                            >
                                <span id="prepTaskSubmitBtnText">Guardar Tarea</span>
                            </button>
                        </div>
                    </div>

                    <!-- MODAL DE CARGA / ESCANEO CON IA -->
                    <div id="prepScanLoadingModal" class="tasks-scan-loading-modal" style="display: none;">
                        <div class="tasks-scan-loading-content">
                            <!-- Drag handle para vista Bottom Sheet en móvil -->
                            <div class="tasks-scan-loading-drag-handle"></div>
                            <div class="tasks-scan-pulse-ring">
                                <span class="material-symbols-outlined tasks-scan-pulse-icon">auto_awesome</span>
                            </div>
                            <h3 class="tasks-scan-loading-title">Analizando tu lista con IA</h3>
                            <p class="tasks-scan-loading-desc">Nuestra visión artificial está leyendo las notas manuscritas o impresas para detectar cada tarea...</p>
                            <div class="tasks-scan-steps-track">
                                <div class="tasks-scan-step active" id="prepScanStep1">
                                    <span class="material-symbols-outlined">check_circle</span>
                                    <span>Optimizando foto</span>
                                </div>
                                <div class="tasks-scan-step active" id="prepScanStep2">
                                    <span class="material-symbols-outlined">sync</span>
                                    <span>Gemini Vision IA</span>
                                </div>
                                <div class="tasks-scan-step" id="prepScanStep3">
                                    <span class="material-symbols-outlined">radio_button_unchecked</span>
                                    <span>Estructurando tareas</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- MODAL / BOTTOM SHEET DE REVISIÓN DE TAREAS DETECTADAS -->
                    <div id="prepScanPreviewBackdrop" onclick="window.tasksManager.closeScanPreviewModal()" class="tasks-backdrop" style="display: none;"></div>
                    <div id="prepScanPreviewSheet" class="tasks-bottom-sheet tasks-scan-preview-sheet" style="display: none !important;">
                        <!-- Drag Handle (Material 3 Expressive) -->
                        <div class="prep-scan-drag-area" id="prepScanDragArea" title="Arrastra hacia arriba para expandir a toda la pantalla" style="cursor: grab; touch-action: none; padding: 10px 0 14px 0; display: flex; justify-content: center; user-select: none;">
                            <div class="prep-scan-drag-handle" id="prepScanDragHandle" style="width: 44px; height: 5px; background: #D1D5DB; border-radius: 9999px; transition: width 0.2s, background 0.2s;"></div>
                        </div>
                        <!-- Botón cerrar en esquina superior derecha -->
                        <button type="button" onclick="event.stopPropagation(); window.tasksManager.closeScanPreviewModal();" class="prep-scan-close-btn" aria-label="Cerrar" title="Cerrar">
                            <span class="material-symbols-outlined" style="font-size: 20px;">close</span>
                        </button>
                        <div class="tasks-bottom-sheet-header" style="padding-right: 44px;">
                            <div>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <span class="material-symbols-outlined" style="color: #12B078; font-size: 24px;">fact_check</span>
                                    <h3 style="font-size: 18px; font-weight: 800; color: #18181B; margin: 0;">Tareas Detectadas</h3>
                                    <span id="prepScanTotalBadge" class="prep-scan-counter-badge">0</span>
                                </div>
                                <p style="font-size: 12px; color: #71717A; margin: 3px 0 0 0;">Desliza a la derecha para eliminar un ítem</p>
                            </div>
                        </div>

                        <!-- Barra de herramientas: Seleccionar todas + Añadir manual extra -->
                        <div class="prep-scan-toolbar">
                            <label class="prep-scan-select-all-label">
                                <input type="checkbox" id="prepScanSelectAllToggle" checked onchange="window.tasksManager.toggleSelectAllScannedTasks(this.checked)">
                                <span>Seleccionar todas</span>
                            </label>
                            <button type="button" onclick="window.tasksManager.addNewScannedRow()" class="prep-scan-add-row-btn">
                                <span class="material-symbols-outlined" style="font-size: 16px;">add</span>
                                <span>Agregar ítem</span>
                            </button>
                        </div>

                        <!-- Lista scrolleable de tareas detectadas -->
                        <div id="prepScanItemsContainer" class="prep-scan-items-container">
                            <!-- Filas generadas dinámicamente -->
                        </div>

                        <!-- Footer con acciones principales -->
                        <div class="prep-scan-footer">
                            <button type="button" onclick="event.stopPropagation(); window.tasksManager.closeScanPreviewModal();" class="prep-scan-btn-cancel">
                                Cancelar
                            </button>
                            <button type="button" onclick="window.tasksManager.commitScannedTasks()" id="prepScanSubmitBtn" class="prep-scan-btn-submit">
                                <span class="material-symbols-outlined">library_add_check</span>
                                <span id="prepScanSubmitText">Agregar a Prep List</span>
                            </button>
                        </div>
                    </div>

                    <!-- RECIPE DETAIL SCREEN (SLIDE-IN MODAL) -->
                    <div id="prepRecipeDetailModal" class="recipe-screen-slide" style="display: none;">
                        <!-- Top Header Strip -->
                        <div style="position: sticky; top: 0; z-index: 20; background: #FFFFFF; border-bottom: 1px solid #F3F4F6; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between;">
                            <button type="button" onclick="window.tasksManager.closeRecipeView()" style="
                                background: none;
                                border: none;
                                color: #12B078;
                                display: flex;
                                align-items: center;
                                gap: 6px;
                                font-weight: 700;
                                font-size: 13px;
                                cursor: pointer;
                                padding: 6px 10px;
                                border-radius: 9999px;
                            "
                            onmouseover="this.style.background='#EAF8F2'"
                            onmouseout="this.style.background='none'"
                            >
                                <span class="material-symbols-outlined" style="font-size: 24px;">arrow_back</span>
                                <span>Volver al To-Do</span>
                            </button>

                            <div style="display: flex; align-items: center; gap: 10px;">
                                <button type="button" onclick="window.tasksManager.toggleFavoriteRecipe()" id="prepFavBtn" style="background: none; border: none; color: #12B078; cursor: pointer; padding: 6px;">
                                    <span class="material-symbols-outlined" style="font-size: 22px;">favorite</span>
                                </button>
                            </div>
                        </div>

                        <!-- Recipe Body Content -->
                        <div style="max-width: 600px; margin: 0 auto; padding: 22px 18px 120px 18px;">
                            
                            <!-- Context Pill -->
                            <div style="text-align: center; margin-bottom: 8px;">
                                <span style="display: inline-flex; align-items: center; gap: 6px; background: #EAF8F2; color: #12B078; font-size: 11.5px; font-weight: 800; padding: 4px 12px; border-radius: 9999px;">
                                    <span class="material-symbols-outlined" style="font-size: 15px;">link</span>
                                    Vinculada a tu tarea: <span id="prepLinkedTaskTitle">Fish batter</span>
                                </span>
                            </div>

                            <!-- Dual-colored Title -->
                            <h1 style="font-size: clamp(28px, 6vw, 38px); font-weight: 800; text-align: center; margin: 4px 0 24px 0; line-height: 1.15;">
                                <span id="prepRecipeTitleGreen" style="color: #12B078;">Beer</span>
                                <span id="prepRecipeTitleBlack" style="color: #18181B;">batter fish</span>
                            </h1>

                            <!-- Stepper Porciones -->
                            <div style="display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 24px; background: #FAFAFA; border: 1px solid #F0F0F0; border-radius: 20px; padding: 12px 18px;">
                                <div>
                                    <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #18181B; letter-spacing: 0.05em;">
                                        SELECCIONAR PORCIONES
                                    </div>
                                    <div id="prepPortionScaleHint" style="font-size: 14px; font-weight: 700; color: #12B078; margin-top: 4px;">
                                        Receta original
                                    </div>
                                </div>

                                <div style="background: #F0FAF6; border: 1px solid #DDF5EC; border-radius: 9999px; padding: 4px 8px; display: flex; align-items: center; gap: 14px;">
                                    <button type="button" onclick="window.tasksManager.changeRecipePortions(-1)" style="
                                        width: 38px;
                                        height: 38px;
                                    <button type="button" id="btnDecreaseTaskRecipe" class="stepper-btn stepper-btn-decrease" onclick="window.tasksManager.changeRecipePortions(-1)" style="
                                        width: 38px;
                                        height: 38px;
                                        border-radius: 50%;
                                        background: #e55b43;
                                        color: #FFFFFF;
                                        border: none;
                                        display: flex;
                                        align-items: center;
                                        justify-content: center;
                                        cursor: pointer;
                                        box-shadow: 0 4px 10px rgba(229, 91, 67, 0.28);
                                        transition: all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
                                    ">
                                        <span class="material-symbols-outlined" style="font-size: 20px;">remove</span>
                                    </button>

                                    <span id="prepRecipePortionValue" style="font-size: 20px; font-weight: 800; color: #18181B; min-width: 24px; text-align: center; transition: color 0.25s ease;">
                                        1
                                    </span>

                                    <button type="button" id="btnIncreaseTaskRecipe" class="stepper-btn stepper-btn-increase" onclick="window.tasksManager.changeRecipePortions(1)" style="
                                        width: 38px;
                                        height: 38px;
                                        border-radius: 50%;
                                        background: #12B078;
                                        color: #FFFFFF;
                                        border: none;
                                        display: flex;
                                        align-items: center;
                                        justify-content: center;
                                        cursor: pointer;
                                        box-shadow: 0 4px 10px rgba(18, 176, 120, 0.28);
                                        transition: all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
                                    ">
                                        <span class="material-symbols-outlined" style="font-size: 20px;">add</span>
                                    </button>
                                </div>
                            </div>

                            <!-- Description -->
                            <div style="margin-bottom: 24px;">
                                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                                    <span class="material-symbols-outlined" style="color: #4B5563; font-size: 22px;">description</span>
                                    <h3 style="font-size: 17px; font-weight: 800; color: #18181B; margin: 0;">Descripción</h3>
                                </div>
                                <p id="prepRecipeDescription" style="font-size: 14.5px; color: #6B7280; margin: 0; line-height: 1.5;">
                                    Crispy beer batter recipe
                                </p>
                            </div>

                            <!-- Ingredients Checklist -->
                            <div>
                                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="material-symbols-outlined" style="color: #374151; font-size: 24px;">grocery</span>
                                        <div>
                                            <h3 style="font-size: 17px; font-weight: 800; color: #18181B; margin: 0;">Ingredientes</h3>
                                            <span id="prepRecipeItemsCount" style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #6B7280;">5 ITEMS</span>
                                        </div>
                                    </div>

                                    <button type="button" onclick="window.tasksManager.checkAllRecipeIngredients()" style="
                                        font-size: 12px;
                                        font-weight: 700;
                                        color: #12B078;
                                        background: #EAF8F2;
                                        border: none;
                                        border-radius: 9999px;
                                        padding: 6px 14px;
                                        cursor: pointer;
                                    ">
                                        Marcar todos
                                    </button>
                                </div>

                                <div id="prepRecipeIngredientsList" style="display: flex; flex-direction: column; gap: 14px; padding-left: 4px;">
                                    <!-- Renderizado dinámico -->
                                </div>
                            </div>

                            <!-- Preparation Steps Section -->
                            <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #E5E7EB;">
                                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span class="material-symbols-outlined" style="color: #374151; font-size: 24px;">format_list_numbered</span>
                                        <div>
                                            <h3 style="font-size: 17px; font-weight: 800; color: #18181B; margin: 0;">Preparación</h3>
                                            <span id="prepRecipeStepsCount" style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #6B7280;">0 PASOS</span>
                                        </div>
                                    </div>

                                    <button type="button" onclick="window.tasksManager.checkAllRecipeSteps()" style="
                                        font-size: 12px;
                                        font-weight: 700;
                                        color: #12B078;
                                        background: #EAF8F2;
                                        border: none;
                                        border-radius: 9999px;
                                        padding: 6px 14px;
                                        cursor: pointer;
                                    ">
                                        Marcar todos
                                    </button>
                                </div>

                                <div id="prepRecipeStepsList" style="display: flex; flex-direction: column; gap: 14px; padding-left: 4px;">
                                    <!-- Renderizado dinámico de pasos -->
                                </div>
                            </div>
                        </div>

                        <!-- Sticky Bottom Bar -->
                        <div style="
                            position: fixed;
                            bottom: 0;
                            left: 0;
                            right: 0;
                            background: rgba(255, 255, 255, 0.96);
                            backdrop-filter: blur(8px);
                            border-top: 1px solid #E5E7EB;
                            padding: 14px 20px;
                            z-index: 30;
                        ">
                            <div style="max-width: 600px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                                <div>
                                    <div id="prepRecipeChecklistProgress" style="font-size: 13px; font-weight: 800; color: #18181B;">0 de 5 ingredientes listos</div>
                                    <div style="font-size: 11px; color: #6B7280;">Al terminar, se marcará en tu To-Do diario</div>
                                </div>

                                <button type="button" onclick="window.tasksManager.completeTaskFromRecipe()" style="
                                    background: #12B078;
                                    color: #FFFFFF;
                                    border: none;
                                    border-radius: 9999px;
                                    padding: 12px 22px;
                                    font-size: 13px;
                                    font-weight: 800;
                                    display: flex;
                                    align-items: center;
                                    gap: 6px;
                                    box-shadow: 0 4px 14px rgba(18, 176, 120, 0.35);
                                    cursor: pointer;
                                ">
                                    <span class="material-symbols-outlined" style="font-size: 18px;">task_alt</span>
                                    <span>Listo</span>
                                </button>
                            </div>
                        </div>
                    </div>

                </div>
            `;

            // Sincronizar barra de búsqueda global superior
            const searchInput = document.getElementById('searchInput');
            if (searchInput) {
                const isEn = window.i18n && window.i18n.getLang() === 'en';
                searchInput.placeholder = isEn ? 'Search to-do...' : 'Buscar por hacer...';
                searchInput.value = this.searchQuery || '';
                const clearBtn = document.getElementById('clearSearch');
                if (clearBtn) {
                    clearBtn.classList.toggle('hidden', !this.searchQuery);
                }
            }

            this.renderList();
            this.syncData();

            setTimeout(() => {
                const carousel = document.getElementById('tasksDateCarousel');
                const activeEl = carousel?.querySelector('.task-day-card.active');
                if (activeEl) {
                    activeEl.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
                }
            }, 80);
        }

        /** Alterna la visibilidad de la carpeta de tareas realizadas */
        toggleCompletedFolder() {
            this.isCompletedFolderOpen = !this.isCompletedFolderOpen;
            const accordion = document.getElementById('prepCompletedAccordion');
            const content = document.getElementById('prepCompletedContent');
            const chevron = accordion?.querySelector('.prep-completed-chevron');
            if (accordion && content && chevron) {
                accordion.classList.toggle('open', this.isCompletedFolderOpen);
                content.style.display = this.isCompletedFolderOpen ? 'flex' : 'none';
                chevron.textContent = this.isCompletedFolderOpen ? 'expand_less' : 'expand_more';
            } else {
                this.renderList();
            }
        }

        /** Banner motivacional cuando todas las tareas de la fecha están realizadas */
        renderAllDoneBanner() {
            return `
                <div class="tasks-all-done-banner" style="
                    text-align: center;
                    padding: 24px 16px;
                    background: #EAF8F2;
                    border-radius: 22px;
                    border: 1.5px dashed #A8DFCA;
                    margin-bottom: 14px;
                ">
                    <span class="material-symbols-outlined" style="font-size: 32px; color: #12B078; display: block; margin-bottom: 4px;">task_alt</span>
                    <h4 style="font-size: 15px; font-weight: 700; color: #065F46; margin: 0 0 4px 0;">¡Todo listo para este día!</h4>
                    <p style="font-size: 12px; color: #047857; margin: 0;">Has completado todas las actividades del servicio.</p>
                </div>
            `;
        }

        /** Renderiza la tarjeta individual de una tarea (activa o archivada) */
        renderTaskCard(task, selDate, isArchived = false) {
            const todayStr = this.getTodayDateString();
            const rawDate = task.due_date || (task.created_at ? task.created_at : todayStr);
            const taskDate = String(rawDate).trim().slice(0, 10);
            const cleanSelDate = String(selDate || todayStr).trim().slice(0, 10);
            const isCompleted = this.isTaskCompletedForDate(task, cleanSelDate);
            // Solo se muestra como pendiente si su fecha ya finalizó a medianoche (estrictamente anterior a hoy),
            // no fue completada y estamos visualizando el día de hoy
            const isRolledOver = !task.is_daily && !isCompleted && taskDate < todayStr && cleanSelDate === todayStr;
            const isTrail = (task.title && task.title.toLowerCase().includes('trail')) || (task.qty && task.qty.includes('trailapp.com'));
            const isUrl = task.qty && (task.qty.startsWith('http://') || task.qty.startsWith('https://'));
            const actionUrl = isTrail ? 'https://web.trailapp.com/u/sign_in#/' : (isUrl ? task.qty : null);

            return `
                <div class="task-card-swipe-container" style="position: relative; overflow: visible; border-radius: 20px; width: 100%; box-sizing: border-box;">
                    <!-- Fondo azul de edición visible al deslizar a la derecha -->
                    <div class="task-swipe-edit-bg" style="position: absolute; inset: 0; background: #0284C7; border-radius: inherit; display: flex; align-items: center; justify-content: flex-start; padding-left: 22px; color: #FFFFFF; font-weight: 700; gap: 6px; user-select: none; opacity: 0; pointer-events: none; transition: opacity 0.15s ease;">
                        <span class="material-symbols-outlined" style="font-size: 24px;">edit</span>
                        <span style="font-size: 13px; font-family: var(--font-display, 'Poppins', sans-serif);">Editar</span>
                    </div>

                    <!-- Fondo rojo de eliminación visible al deslizar a la izquierda -->
                    <div class="task-swipe-delete-bg" style="position: absolute; inset: 0; background: #EF4444; border-radius: inherit; display: flex; align-items: center; justify-content: flex-end; padding-right: 22px; color: #FFFFFF; font-weight: 700; gap: 6px; user-select: none; opacity: 0; pointer-events: none; transition: opacity 0.15s ease;">
                        <span class="material-symbols-outlined" style="font-size: 24px;">delete</span>
                        <span style="font-size: 13px; font-family: var(--font-display, 'Poppins', sans-serif);">Eliminar</span>
                    </div>

                    <!-- Tarjeta deslizable -->
                    <article id="task-card-${task.id}" class="task-card ${isCompleted ? 'task-completed' : ''} ${isArchived ? 'task-archived-item' : ''}" 
                        onpointerdown="window.tasksManager.handleCardPointerDown(event, '${task.id}')"
                        onpointermove="window.tasksManager.handleCardPointerMove(event, '${task.id}')"
                        onpointerup="window.tasksManager.handleCardPointerUp(event, '${task.id}')"
                        onpointercancel="window.tasksManager.handleCardPointerUp(event, '${task.id}')"
                        style="
                            position: relative;
                            z-index: 1;
                            touch-action: pan-y;
                            user-select: none;
                            background: ${isCompleted ? '#F9FAF9' : '#FFFFFF'};
                            border-radius: inherit;
                            padding: 14px 16px;
                            border: 1px solid ${task.recipe_id && !isCompleted ? 'rgba(18, 176, 120, 0.4)' : isTrail && !isCompleted ? 'rgba(2, 132, 199, 0.4)' : '#E4E4E7'};
                            display: flex;
                            align-items: center;
                            gap: 14px;
                            box-shadow: 0 2px 6px rgba(0,0,0,0.02);
                            transition: transform 0.2s cubic-bezier(0.2, 0, 0, 1), background 0.2s ease;
                        ">
                        <!-- Checkbox Mint Circular -->
                        <input 
                            type="checkbox" 
                            class="circle-mint-checkbox" 
                            ${isCompleted ? 'checked' : ''} 
                            onchange="window.tasksManager.toggleTaskStatus('${task.id}')"
                            title="${isCompleted ? 'Marcar como pendiente' : 'Marcar como lista'}"
                        >

                        <!-- Main Info -->
                        <div onclick="if(window.tasksManager._swipePreventClick) return; ${actionUrl ? `window.open('${actionUrl}', '_blank')` : task.recipe_id ? `window.tasksManager.openRecipeView('${task.id}')` : `window.tasksManager.toggleTaskStatus('${task.id}')`}" style="flex: 1; min-width: 0; cursor: pointer;">
                            ${isRolledOver ? `
                                <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 4px;">
                                    <span style="display: inline-flex; align-items: center; gap: 3px; background: #FEF3C7; color: #B45309; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 9999px;" title="No se realizó el ${this.formatDateShort(taskDate)} y pasó a hoy">
                                        <span class="material-symbols-outlined" style="font-size: 12px;">history</span>
                                        Pendiente (${this.formatDateShort(taskDate)})
                                    </span>
                                </div>
                            ` : ''}

                            <div style="font-size: 15.5px; font-weight: 800; color: ${isCompleted ? '#A1A1AA' : '#18181B'}; ${isCompleted ? 'text-decoration: line-through;' : ''} display: flex; align-items: center; flex-wrap: wrap; gap: 6px;">
                                ${task.is_daily ? `
                                    <span title="${this.getTaskRecurrenceLabel(task)}" onclick="event.stopPropagation(); window.tasksManager.toggleTaskDaily('${task.id}')" style="display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 7px; background: #EAF8F2; color: #12B078; cursor: pointer; flex-shrink: 0;" onmouseover="this.style.background='#D1FAE5'" onmouseout="this.style.background='#EAF8F2'">
                                        <span class="material-symbols-outlined" style="font-size: 17px; font-weight: 800;">all_inclusive</span>
                                    </span>
                                ` : ''}
                                <span>${task.title}</span>
                                ${this.getTaskRecurrenceBadge(task)}
                            </div>

                            ${task.qty ? `
                                <div style="font-size: 12px; font-weight: 500; color: #71717A; margin-top: 2px;">
                                    ${isTrail ? `
                                        <span style="color: #0284C7; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;">
                                            <span class="material-symbols-outlined" style="font-size: 14px;">checklist</span>
                                            web.trailapp.com
                                        </span>
                                    ` : task.qty}
                                </div>
                            ` : ''}
                        </div>

                        ${(actionUrl || task.recipe_id) ? `
                            <!-- Right Action (Esquina Derecha) -->
                            <div style="display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                ${actionUrl ? `
                                    <a href="${actionUrl}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" style="
                                        background: #E0F2FE;
                                        color: #0369A1;
                                        border: none;
                                        font-weight: 800;
                                        font-size: 11px;
                                        padding: 6px 12px;
                                        border-radius: 9999px;
                                        display: inline-flex;
                                        align-items: center;
                                        gap: 4px;
                                        text-decoration: none;
                                        cursor: pointer;
                                        transition: all 0.15s;
                                        white-space: nowrap;
                                    "
                                    onmouseover="this.style.background='#0284C7'; this.style.color='#FFFFFF';"
                                    onmouseout="this.style.background='#E0F2FE'; this.style.color='#0369A1';"
                                    title="Abrir en nueva pestaña"
                                    >
                                        <span class="material-symbols-outlined" style="font-size: 15px;">open_in_new</span>
                                        <span>Abrir Trail</span>
                                    </a>
                                ` : `
                                    <button type="button" onclick="event.stopPropagation(); window.tasksManager.openRecipeView('${task.id}')" style="
                                        background: #EAF8F2;
                                        color: #12B078;
                                        border: none;
                                        font-weight: 800;
                                        font-size: 11px;
                                        padding: 6px 12px;
                                        border-radius: 9999px;
                                        display: inline-flex;
                                        align-items: center;
                                        gap: 4px;
                                        cursor: pointer;
                                        transition: all 0.15s;
                                        white-space: nowrap;
                                    "
                                    onmouseover="this.style.background='#12B078'; this.style.color='#FFFFFF';"
                                    onmouseout="this.style.background='#EAF8F2'; this.style.color='#12B078';"
                                    title="Abrir receta"
                                    >
                                        <span class="material-symbols-outlined" style="font-size: 15px;">open_in_new</span>
                                        <span>Abrir receta</span>
                                    </button>
                                `}
                            </div>
                        ` : ''}
                    </article>
                </div>
            `;
        }

        /** Renderiza el contenedor acordeón colapsable para las tareas Realizadas */
        renderCompletedAccordion(completedTasks, selDate, isOpen) {
            return `
                <div id="prepCompletedAccordion" class="prep-completed-accordion ${isOpen ? 'open' : ''}">
                    <button 
                        type="button" 
                        class="prep-completed-header" 
                        onclick="window.tasksManager.toggleCompletedFolder()"
                        aria-expanded="${isOpen}"
                        title="Toca para colapsar o expandir las tareas realizadas"
                    >
                        <div class="prep-completed-header-left">
                            <span class="material-symbols-outlined prep-completed-icon">inventory_2</span>
                            <span class="prep-completed-title">Realizadas</span>
                            <span class="prep-completed-badge">${completedTasks.length}</span>
                        </div>
                        <span class="material-symbols-outlined prep-completed-chevron">
                            ${isOpen ? 'expand_less' : 'expand_more'}
                        </span>
                    </button>
                    <div id="prepCompletedContent" class="prep-completed-content" style="display: ${isOpen ? 'flex' : 'none'};">
                        ${completedTasks.map(task => this.renderTaskCard(task, selDate, true)).join('')}
                    </div>
                </div>
            `;
        }

        /** Renderiza la lista filtrada de tareas con archivado directo en Realizadas */
        renderList() {
            const container = document.getElementById('prepTasksContainer');
            if (!container) return;

            const todayStr = this.getTodayDateString();
            const selDate = this.selectedDate || todayStr;
            const cleanSelDate = String(selDate).trim().slice(0, 10);
            const q = this.searchQuery ? this.searchQuery.toLowerCase().trim() : '';

            let filtered = this.tasks.filter(t => {
                const rawDate = t.due_date || (t.created_at ? t.created_at : todayStr);
                const taskDate = String(rawDate).trim().slice(0, 10);

                // Si el usuario está buscando texto, buscar en todas las tareas sin importar fecha
                let matchesDate = false;
                if (q) {
                    matchesDate = true;
                } else if (this.isTaskActiveOnDate(t, cleanSelDate)) {
                    matchesDate = true;
                }
                if (!matchesDate) return false;

                if (this.currentFilter === 'todas') return true;
                if (this.currentFilter === 'diario') return t.is_daily;
                if (this.currentFilter === 'con_receta') return Boolean(t.recipe_id);
                if (this.currentFilter === 'Proveedores') return t.category === 'Proveedores' || (t.qty && t.qty.toLowerCase().includes('proveedor'));
                return t.category === this.currentFilter;
            });

            if (q) {
                filtered = filtered.filter(t => {
                    const titleMatch = t.title && t.title.toLowerCase().includes(q);
                    const qtyMatch = t.qty && t.qty.toLowerCase().includes(q);
                    const recipeData = t.recipe_data || (t.recipe_id ? this.recipesCatalog[t.recipe_id] : null);
                    const recipeMatch = recipeData && (
                        (recipeData.greenTitle && recipeData.greenTitle.toLowerCase().includes(q)) ||
                        (recipeData.blackTitle && recipeData.blackTitle.toLowerCase().includes(q))
                    );
                    return titleMatch || qtyMatch || recipeMatch;
                });
            }

            if (filtered.length === 0) {
                if (q) {
                    container.innerHTML = `
                        <div style="text-align: center; padding: 44px 20px; background: #FFFFFF; border-radius: 24px; border: 1.5px dashed #E4E4E7;">
                            <span class="material-symbols-outlined" style="font-size: 38px; color: #71717A; opacity: 0.7;">search_off</span>
                            <h4 style="font-size: 16px; font-weight: 700; color: #18181B; margin: 10px 0 4px 0;">No se encontraron actividades</h4>
                            <p style="font-size: 12.5px; color: #71717A; margin: 0 0 16px 0;">No hay resultados para "<strong>${this.searchQuery}</strong>"</p>
                            <button type="button" onclick="window.tasksManager.handleSearch(''); const inp = document.getElementById('searchInput'); if (inp) { inp.value = ''; inp.focus(); }" style="
                                background: #F4F4F5;
                                color: #18181B;
                                border: none;
                                border-radius: 9999px;
                                padding: 8px 16px;
                                font-size: 12.5px;
                                font-weight: 700;
                                cursor: pointer;
                            ">
                                Limpiar búsqueda
                            </button>
                        </div>
                    `;
                } else if (this.isLoading && (!this.tasks || this.tasks.length === 0)) {
                    container.innerHTML = `
                        <div style="text-align: center; padding: 48px 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: #FFFFFF; border-radius: 24px; border: 1.5px dashed #E4E4E7;">
                            <div class="m3-loading-spinner" style="width: 32px; height: 32px; border: 3px solid #E5E7EB; border-top-color: #12B078; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
                            <span style="font-size: 13px; font-weight: 600; color: #71717A;">Cargando actividades...</span>
                        </div>
                    `;
                } else {
                    const isIsolated = !this.isSuperAdmin() && this.getTasksMode() === 'isolated';
                    container.innerHTML = `
                        <div style="text-align: center; padding: 48px 20px; background: #FFFFFF; border-radius: 24px; border: 1.5px dashed #E4E4E7;">
                            <span class="material-symbols-outlined" style="font-size: 40px; color: ${isIsolated ? '#2563EB' : '#12B078'}; opacity: 0.7;">${isIsolated ? 'lock' : 'checklist'}</span>
                            <h4 style="font-size: 16px; font-weight: 700; color: #18181B; margin: 10px 0 4px 0;">No hay tareas para este día</h4>
                            <p style="font-size: 12.5px; color: #71717A; margin: 0;">${isIsolated ? 'Estás en modo independiente (privado). Toca "+" para agregar tus propias tareas.' : 'Agrega una tarea a tu lista para comenzar el servicio de hoy'}</p>
                        </div>
                    `;
                }
                this.updateMetrics();
                return;
            }

            // Separar tareas activas (pendientes) y tareas realizadas
            const activeTasks = filtered.filter(t => !this.isTaskCompletedForDate(t, cleanSelDate));
            const completedTasks = filtered.filter(t => this.isTaskCompletedForDate(t, cleanSelDate));

            // Si hay búsqueda y hay tareas realizadas coincidentes, abrir automáticamente la carpeta
            const hasSearchMatchInCompleted = Boolean(q && completedTasks.length > 0);
            const isFolderOpen = hasSearchMatchInCompleted || Boolean(this.isCompletedFolderOpen);

            let html = '';

            // 1. Carpeta colapsable "Realizadas" (ubicada justo debajo del carrusel de los días)
            if (completedTasks.length > 0) {
                html += this.renderCompletedAccordion(completedTasks, cleanSelDate, isFolderOpen);
            }

            // 2. Tareas activas (pendientes)
            if (activeTasks.length > 0) {
                html += activeTasks.map(task => this.renderTaskCard(task, cleanSelDate, false)).join('');
            } else if (completedTasks.length > 0 && !q) {
                // Si no hay tareas activas y todas están realizadas, mostrar banner felicitando
                html += this.renderAllDoneBanner();
            }

            container.innerHTML = html;
            this.updateMetrics();
        }

        /** Actualiza los contadores de progreso */
        updateMetrics() {
            const todayStr = this.getTodayDateString();
            const selDate = this.selectedDate || todayStr;
            const cleanSelDate = String(selDate).trim().slice(0, 10);
            const currentDayTasks = this.tasks.filter(t => this.isTaskActiveOnDate(t, cleanSelDate));

            const total = currentDayTasks.length;
            const completed = currentDayTasks.filter(t => this.isTaskCompletedForDate(t, cleanSelDate)).length;
            const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
            const dailyCount = currentDayTasks.filter(t => t.is_daily).length;

            const pBadge = document.getElementById('prepProgressPercent');
            const cText = document.getElementById('prepProgressCount');
            const fill = document.getElementById('prepProgressBarFill');
            const dailyText = document.getElementById('prepDailyCountText');

            if (pBadge) pBadge.textContent = `${percent}%`;
            if (cText) cText.textContent = `${completed} de ${total}`;
            if (fill) fill.style.width = `${percent}%`;
            if (dailyText) dailyText.textContent = `${dailyCount} tareas son de todos los días`;

            // Actualizar contadores del carrusel de inmediato
            this.updateCarouselBadges();
        }

        /** Filtro de tareas */
        setFilter(filter) {
            this.currentFilter = filter;
            document.querySelectorAll('.task-filter-chip').forEach(btn => {
                if (btn.dataset.filter === filter) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });
            this.renderList();
        }

        /** Buscador integrado */
        handleSearch(query) {
            this.searchQuery = query || '';
            this.renderList();
        }

        /** Expande el bottom sheet a pantalla completa */
        expandBottomSheet() {
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (sheet) sheet.classList.add('is-expanded');
        }

        /** Contrae el bottom sheet al tamaño compacto */
        collapseBottomSheet() {
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (sheet) sheet.classList.remove('is-expanded');
        }

        /** Alterna la expansión del bottom sheet */
        toggleBottomSheetExpanded() {
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (sheet) sheet.classList.toggle('is-expanded');
        }

        /** Configura los gestos de deslizamiento táctil y apertura completa del Bottom Sheet (Material 3 Expressive) */
        initBottomSheetGestures() {
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (!sheet || sheet._gesturesInit) return;
            sheet._gesturesInit = true;

            let startY = 0;
            let currentY = 0;
            let isTracking = false;
            let isHandleDrag = false;

            const onTouchStart = (e) => {
                const touch = e.touches ? e.touches[0] : e;
                startY = touch.clientY;
                currentY = startY;
                isTracking = true;

                // Detectar si el toque fue en el asa superior o el encabezado
                const dragArea = e.target.closest('#prepBottomSheetDragArea') || e.target.closest('.tasks-bottom-sheet-header');
                isHandleDrag = Boolean(dragArea);
            };

            const onTouchMove = (e) => {
                if (!isTracking) return;
                const touch = e.touches ? e.touches[0] : e;
                currentY = touch.clientY;
                const deltaY = currentY - startY;
                const formEl = document.getElementById('prepTaskForm');
                const atTop = !formEl || formEl.scrollTop <= 0;

                // Si se arrastra hacia arriba desde el asa o cuando el scroll interno está al tope
                if (deltaY < -20 && (isHandleDrag || atTop)) {
                    sheet.classList.add('is-expanded');
                } else if (deltaY > 50 && isHandleDrag) {
                    if (sheet.classList.contains('is-expanded')) {
                        sheet.classList.remove('is-expanded');
                    }
                }
            };

            const onTouchEnd = (e) => {
                if (!isTracking) return;
                const deltaY = currentY - startY;
                isTracking = false;
                const formEl = document.getElementById('prepTaskForm');
                const atTop = !formEl || formEl.scrollTop <= 0;

                // Deslizar hacia arriba: abrir todo el bottom sheet
                if (deltaY < -30 && (isHandleDrag || atTop)) {
                    sheet.classList.add('is-expanded');
                } else if (deltaY > 60 && isHandleDrag) {
                    if (sheet.classList.contains('is-expanded')) {
                        sheet.classList.remove('is-expanded');
                    } else {
                        this.closeCreateModal();
                    }
                } else if (Math.abs(deltaY) < 8 && e.target.closest('#prepBottomSheetDragArea')) {
                    sheet.classList.toggle('is-expanded');
                }
            };

            sheet.addEventListener('touchstart', onTouchStart, { passive: true });
            sheet.addEventListener('touchmove', onTouchMove, { passive: true });
            sheet.addEventListener('touchend', onTouchEnd, { passive: true });

            // También soporte con puntero (ratón o trackpad) en el asa
            const dragArea = document.getElementById('prepBottomSheetDragArea');
            if (dragArea) {
                dragArea.addEventListener('pointerdown', (e) => {
                    startY = e.clientY;
                    currentY = startY;
                    isTracking = true;
                    isHandleDrag = true;

                    const onPointerMove = (moveEvt) => {
                        if (!isTracking) return;
                        currentY = moveEvt.clientY;
                        const delta = currentY - startY;
                        if (delta < -20) {
                            sheet.classList.add('is-expanded');
                        } else if (delta > 40 && sheet.classList.contains('is-expanded')) {
                            sheet.classList.remove('is-expanded');
                        }
                    };

                    const onPointerUp = (upEvt) => {
                        isTracking = false;
                        const delta = currentY - startY;
                        if (delta < -25) {
                            sheet.classList.add('is-expanded');
                        } else if (delta > 60) {
                            if (sheet.classList.contains('is-expanded')) {
                                sheet.classList.remove('is-expanded');
                            } else {
                                this.closeCreateModal();
                            }
                        }
                        window.removeEventListener('pointermove', onPointerMove);
                        window.removeEventListener('pointerup', onPointerUp);
                    };

                    window.addEventListener('pointermove', onPointerMove);
                    window.addEventListener('pointerup', onPointerUp);
                });

                // Clic directo en el asa alterna entre expandido y normal
                dragArea.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggleBottomSheetExpanded();
                });
            }
        }

        /** Abre el modal para crear nueva tarea */
        openCreateModal() {
            const backdrop = document.getElementById('prepTaskModalBackdrop');
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (backdrop && sheet) {
                backdrop.style.display = 'block';
                sheet.style.display = 'flex';
                sheet.classList.remove('is-expanded');
                this.initBottomSheetGestures();

                const editIdInput = document.getElementById('editingTaskId');
                if (editIdInput) editIdInput.value = '';

                const modalTitle = document.getElementById('prepTaskModalTitle');
                if (modalTitle) modalTitle.textContent = 'Agregar a Prep List';
                const modalSubtitle = document.getElementById('prepTaskModalSubtitle');
                if (modalSubtitle) modalSubtitle.textContent = 'Puedes vincular una receta para que se abra al tocar la tarea';
                const submitBtnText = document.getElementById('prepTaskSubmitBtnText');
                if (submitBtnText) submitBtnText.textContent = 'Guardar Tarea';

                const titleInput = document.getElementById('newTaskTitleInput');
                if (titleInput) titleInput.value = '';
                const qtyInput = document.getElementById('newTaskQtyInput');
                if (qtyInput) qtyInput.value = '';
                const portionsInput = document.getElementById('newTaskPortionsInput');
                if (portionsInput) portionsInput.value = '1';
                const dailyToggle = document.getElementById('newTaskDailyToggle');
                if (dailyToggle) dailyToggle.checked = false;
                this.selectedDaysOfWeek = [1, 2, 3, 4, 5, 6, 0];
                this.handleDailyToggleChange(false);
                this.clearSelectedRecipe();
                this.loadPantryRecipes();
                setTimeout(() => {
                    if (titleInput) titleInput.focus();
                }, 100);
            }
        }

        /** Abre el modal para editar una tarea existente */
        openEditTaskModal(taskId) {
            const task = this.tasks.find(t => String(t.id) === String(taskId));
            if (!task) return;

            const backdrop = document.getElementById('prepTaskModalBackdrop');
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (!backdrop || !sheet) return;

            backdrop.style.display = 'block';
            sheet.style.display = 'flex';
            sheet.classList.remove('is-expanded');
            this.initBottomSheetGestures();

            const editIdInput = document.getElementById('editingTaskId');
            if (editIdInput) editIdInput.value = task.id;

            const modalTitle = document.getElementById('prepTaskModalTitle');
            if (modalTitle) modalTitle.textContent = 'Editar Tarea';
            const modalSubtitle = document.getElementById('prepTaskModalSubtitle');
            if (modalSubtitle) modalSubtitle.textContent = 'Modifica el nombre, notas o vinculación de receta';
            const submitBtnText = document.getElementById('prepTaskSubmitBtnText');
            if (submitBtnText) submitBtnText.textContent = 'Guardar Cambios';

            const titleInput = document.getElementById('newTaskTitleInput');
            if (titleInput) titleInput.value = task.title || '';
            const qtyInput = document.getElementById('newTaskQtyInput');
            if (qtyInput) qtyInput.value = task.qty || '';
            const dailyToggle = document.getElementById('newTaskDailyToggle');
            const isDaily = this.isRecurringTask(task);
            if (dailyToggle) dailyToggle.checked = isDaily;
            const days = this.normalizeDaysOfWeek(task.days_of_week || task.recipe_data?.days_of_week);
            this.selectedDaysOfWeek = (days && days.length > 0) ? [...days] : [1, 2, 3, 4, 5, 6, 0];
            this.handleDailyToggleChange(isDaily);

            this.clearSelectedRecipe();
            if (task.recipe_id && task.recipe_id !== 'none') {
                const recipeTitle = task.recipe_data 
                    ? `${task.recipe_data.greenTitle || ''} ${task.recipe_data.blackTitle || ''}`.trim()
                    : 'Receta vinculada';
                this.selectRecipe(task.recipe_id, recipeTitle || 'Receta vinculada');
            }

            this.loadPantryRecipes();
            setTimeout(() => {
                if (titleInput) titleInput.focus();
            }, 100);
        }

        /** Maneja el cambio del toggle de rutina diaria */
        handleDailyToggleChange(isDaily) {
            const wrapper = document.getElementById('prepTaskDaysWrapper');
            if (!wrapper) return;
            if (isDaily) {
                wrapper.classList.add('visible');
                this.renderDaysOfWeekSelector();
            } else {
                wrapper.classList.remove('visible');
            }
        }

        /** Renderiza los chips de selección de días de la semana */
        renderDaysOfWeekSelector() {
            const listEl = document.getElementById('prepTaskDaysList');
            if (!listEl) return;

            const daysConfig = [
                { num: 1, label: 'L', name: 'Lunes' },
                { num: 2, label: 'M', name: 'Martes' },
                { num: 3, label: 'X', name: 'Miércoles' },
                { num: 4, label: 'J', name: 'Jueves' },
                { num: 5, label: 'V', name: 'Viernes' },
                { num: 6, label: 'S', name: 'Sábado' },
                { num: 0, label: 'D', name: 'Domingo', isSunday: true }
            ];

            const currentDays = (Array.isArray(this.selectedDaysOfWeek) && this.selectedDaysOfWeek.length > 0)
                ? this.selectedDaysOfWeek
                : [1, 2, 3, 4, 5, 6, 0];

            listEl.innerHTML = daysConfig.map(d => {
                const isActive = currentDays.includes(d.num);
                return `
                    <button 
                        type="button" 
                        class="m3-day-chip-btn ${isActive ? 'active' : ''} ${d.isSunday ? 'is-sunday' : ''}" 
                        onclick="window.tasksManager.toggleDayOfWeek(${d.num})"
                        title="${d.name} (${isActive ? 'Activo' : 'Inactivo'})"
                    >
                        <span>${d.label}</span>
                    </button>
                `;
            }).join('');
        }

        /** Alterna un día de la semana */
        toggleDayOfWeek(dayNum) {
            if (!Array.isArray(this.selectedDaysOfWeek)) {
                this.selectedDaysOfWeek = [1, 2, 3, 4, 5, 6, 0];
            }
            if (this.selectedDaysOfWeek.includes(dayNum)) {
                if (this.selectedDaysOfWeek.length <= 1) {
                    this.notify('Debes seleccionar al menos 1 día', 'warning');
                    return;
                }
                this.selectedDaysOfWeek = this.selectedDaysOfWeek.filter(d => d !== dayNum);
            } else {
                this.selectedDaysOfWeek.push(dayNum);
            }
            this.renderDaysOfWeekSelector();
        }

        /** Aplica un preset rápido de días */
        setDaysPreset(preset) {
            if (preset === 'no_sunday') {
                this.selectedDaysOfWeek = [1, 2, 3, 4, 5, 6];
                this.notify('Configurado: Lunes a Sábado (Sin Domingo)');
            } else if (preset === 'weekdays') {
                this.selectedDaysOfWeek = [1, 2, 3, 4, 5];
                this.notify('Configurado: Lunes a Viernes');
            } else {
                this.selectedDaysOfWeek = [1, 2, 3, 4, 5, 6, 0];
                this.notify('Configurado: Todos los días');
            }
            this.renderDaysOfWeekSelector();
        }

        /** Manejadores de Gesto Swipe a la izquierda para Eliminar Tarea */
        handleCardPointerDown(e, taskId) {
            if (e.target.closest('button, input, a, select')) return;
            const card = document.getElementById(`task-card-${taskId}`);
            if (!card) return;

            this._swipeState = {
                taskId: taskId,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                currentX: e.clientX,
                isSwiping: false,
                isVerticalScroll: false,
                card: card
            };
        }

        handleCardPointerMove(e, taskId) {
            if (!this._swipeState || this._swipeState.taskId !== taskId) return;
            if (this._swipeState.isVerticalScroll) return;

            const deltaX = e.clientX - this._swipeState.startX;
            const deltaY = e.clientY - this._swipeState.startY;

            if (!this._swipeState.isSwiping) {
                if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > 7) {
                    this._swipeState.isVerticalScroll = true;
                    return;
                }
                if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
                    this._swipeState.isSwiping = true;
                    this._swipePreventClick = true;
                    const container = this._swipeState.card.closest('.task-card-swipe-container');
                    if (container) {
                        container.style.overflow = 'hidden';
                    }
                    if (this._swipeState.card.setPointerCapture) {
                        try { this._swipeState.card.setPointerCapture(e.pointerId); } catch (_) {}
                    }
                }
            }

            if (this._swipeState.isSwiping) {
                this._swipeState.currentX = e.clientX;
                const card = this._swipeState.card;
                const container = card.closest('.task-card-swipe-container');
                const delBg = container ? container.querySelector('.task-swipe-delete-bg') : null;
                const editBg = container ? container.querySelector('.task-swipe-edit-bg') : null;

                if (deltaX < 0) {
                    // Deslizando a la izquierda -> Mostrar acción Eliminar (rojo)
                    if (delBg) delBg.style.opacity = '1';
                    if (editBg) editBg.style.opacity = '0';
                    const translateX = deltaX < -120 ? -120 + (deltaX + 120) * 0.3 : deltaX;
                    card.style.transition = 'none';
                    card.style.transform = `translateX(${translateX}px)`;
                } else {
                    // Deslizando a la derecha -> Mostrar acción Editar (azul)
                    if (editBg) editBg.style.opacity = '1';
                    if (delBg) delBg.style.opacity = '0';
                    const translateX = deltaX > 120 ? 120 + (deltaX - 120) * 0.3 : deltaX;
                    card.style.transition = 'none';
                    card.style.transform = `translateX(${translateX}px)`;
                }
            }
        }

        handleCardPointerUp(e, taskId) {
            if (!this._swipeState || this._swipeState.taskId !== taskId) return;
            const state = this._swipeState;
            this._swipeState = null;

            const deltaX = e.clientX - state.startX;
            const card = state.card;

            if (card && card.releasePointerCapture) {
                try { card.releasePointerCapture(e.pointerId); } catch (_) {}
            }

            if (state.isSwiping) {
                setTimeout(() => {
                    this._swipePreventClick = false;
                }, 350);

                const container = card.closest('.task-card-swipe-container');

                if (deltaX < -80) {
                    // Acción: Eliminar tarea (deslizada hacia la izquierda)
                    if (container) container.style.overflow = 'hidden';
                    card.style.transition = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1), opacity 0.2s ease-out';
                    card.style.transform = 'translateX(-110%)';
                    card.style.opacity = '0';
                    setTimeout(() => {
                        this.deleteTask(taskId);
                    }, 220);
                    return;
                }

                if (deltaX > 80) {
                    // Acción: Abrir modal de Editar tarea (deslizada hacia la derecha)
                    card.style.transition = 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)';
                    card.style.transform = 'translateX(0)';
                    setTimeout(() => {
                        if (container) {
                            container.style.overflow = 'visible';
                            const editBg = container.querySelector('.task-swipe-edit-bg');
                            if (editBg) editBg.style.opacity = '0';
                        }
                        this.openEditTaskModal(taskId);
                    }, 180);
                    return;
                }

                // Gesto cancelado / no superó umbral -> Regresar con resorte a posición original
                card.style.transition = 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)';
                card.style.transform = 'translateX(0)';
                setTimeout(() => {
                    if (container) {
                        container.style.overflow = 'visible';
                        const delBg = container.querySelector('.task-swipe-delete-bg');
                        const editBg = container.querySelector('.task-swipe-edit-bg');
                        if (delBg) delBg.style.opacity = '0';
                        if (editBg) editBg.style.opacity = '0';
                    }
                }, 260);
            }
        }

        /** Retorna todas las recetas disponibles para vincular a tareas */
        getAllAvailableRecipes() {
            const list = [];
            const seen = new Set();

            // 1. Receta base (Beer batter fish)
            if (this.recipesCatalog && this.recipesCatalog.beer_batter) {
                const cat = this.recipesCatalog.beer_batter;
                const title = `${cat.greenTitle || ''} ${cat.blackTitle || ''}`.trim();
                list.push({
                    id: cat.id,
                    title: title || 'Beer batter fish',
                    description: cat.description || 'Receta base de la casa',
                    ingredientsCount: cat.ingredients?.length || 5,
                    source: 'preset'
                });
                seen.add(cat.id);
            }

            // 2. Recetas de todas las fuentes disponibles (Pantry, Dashboard, localDB)
            const allSources = [
                ...(Array.isArray(this.pantryRecipes) ? this.pantryRecipes : []),
                ...(Array.isArray(window.dashboard?.currentRecipes) ? window.dashboard.currentRecipes : [])
            ];

            allSources.forEach(r => {
                if (!r || !r.id) return;
                const id = `db_${r.id}`;
                if (!seen.has(id)) {
                    const rawTitle = (r.name_es || r.name_en || r.name || r.title || '').trim();
                    if (rawTitle && !rawTitle.toLowerCase().includes('tartar') && !rawTitle.toLowerCase().includes('pescado')) {
                        const ingCount = Array.isArray(r.ingredients) ? r.ingredients.length : 0;
                        list.push({
                            id,
                            title: rawTitle,
                            description: r.description_es || r.description_en || r.description || 'Recetario personal',
                            ingredientsCount: ingCount,
                            source: 'db'
                        });
                        seen.add(id);
                    }
                }
            });

            return list;
        }

        /** Abre el menú de sugerencias al enfocar solo si ya hay texto escrito */
        handleRecipeSearchFocus() {
            const input = document.getElementById('newTaskRecipeSearchInput');
            const val = input ? input.value.trim() : '';
            if (val.length > 0) {
                this.handleRecipeSearchInput(val);
            }
        }

        /** Filtra las recetas en el buscador del modal de tareas */
        handleRecipeSearchInput(query) {
            const dropdown = document.getElementById('newTaskRecipeDropdownList');
            const clearBtn = document.getElementById('newTaskRecipeClearBtn');
            if (!dropdown) return;

            const q = (query || '').toLowerCase().trim();
            if (clearBtn) {
                clearBtn.style.display = q ? 'block' : 'none';
            }

            // Si no ha escrito nada, mantener la lista completamente oculta
            if (!q) {
                dropdown.style.display = 'none';
                dropdown.innerHTML = '';
                return;
            }

            const all = this.getAllAvailableRecipes();
            const matches = all.filter(r => 
                r.title.toLowerCase().includes(q) || 
                (r.description && r.description.toLowerCase().includes(q))
            );

            let html = `
                <div 
                    onclick="window.tasksManager.clearSelectedRecipe()"
                    style="padding: 10px 12px; border-radius: 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #4B5563; transition: background 0.15s;"
                    onmouseover="this.style.background='#F3F4F6'"
                    onmouseout="this.style.background='none'"
                >
                    <span class="material-symbols-outlined" style="font-size: 18px; color: #9CA3AF;">block</span>
                    <span>No vincular receta (Solo check rápido)</span>
                </div>
            `;

            if (matches.length === 0) {
                html += `
                    <div style="padding: 14px 12px; text-align: center; font-size: 12.5px; color: #9CA3AF;">
                        No se encontraron recetas con "${query}"
                    </div>
                `;
            } else {
                html += matches.map(r => `
                    <div 
                        onclick="window.tasksManager.selectRecipe('${r.id}', '${r.title.replace(/'/g, "\\'")}')"
                        style="padding: 9px 12px; border-radius: 12px; cursor: pointer; display: flex; align-items: center; gap: 10px; transition: background 0.15s;"
                        onmouseover="this.style.background='#EAF8F2'"
                        onmouseout="this.style.background='none'"
                    >
                        <div style="width: 32px; height: 32px; border-radius: 10px; background: #EAF8F2; color: #12B078; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                            <span class="material-symbols-outlined" style="font-size: 18px;">menu_book</span>
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="font-size: 13.5px; font-weight: 700; color: #18181B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${r.title}
                            </div>
                            <div style="font-size: 11px; color: #71717A;">
                                ${r.ingredientsCount > 0 ? `${r.ingredientsCount} ingredientes · ` : ''}${r.description || 'Recetario'}
                            </div>
                        </div>
                        <span class="material-symbols-outlined" style="font-size: 18px; color: #12B078; opacity: 0.6;">add_circle</span>
                    </div>
                `).join('');
            }

            dropdown.innerHTML = html;
            dropdown.style.display = 'block';
        }

        /** Selecciona una receta del buscador desplegable */
        selectRecipe(recipeId, recipeTitle) {
            const selectEl = document.getElementById('newTaskRecipeSelect');
            const searchInput = document.getElementById('newTaskRecipeSearchInput');
            const clearBtn = document.getElementById('newTaskRecipeClearBtn');
            const badge = document.getElementById('newTaskRecipeSelectedBadge');
            const badgeTitle = document.getElementById('newTaskRecipeSelectedTitle');
            const dropdown = document.getElementById('newTaskRecipeDropdownList');
            const titleInput = document.getElementById('newTaskTitleInput');

            if (selectEl) selectEl.value = recipeId || 'none';
            if (searchInput) searchInput.value = recipeTitle || '';
            if (badge && badgeTitle) {
                badgeTitle.textContent = recipeTitle;
                badge.style.display = 'block';
            }
            if (clearBtn) clearBtn.style.display = 'block';
            if (dropdown) dropdown.style.display = 'none';

            // Pre-cargar ingredientes para que estén listos inmediatamente al guardar
            if (recipeId && recipeId.startsWith('db_')) {
                const dbId = recipeId.replace('db_', '');
                if (window.supabaseClient) {
                    Promise.all([
                        window.supabaseClient
                            .from('recipes')
                            .select('id, name_es, name_en, description_es, description_en, ocr_raw_text')
                            .eq('id', dbId)
                            .single(),
                        window.supabaseClient
                            .from('ingredients')
                            .select('*')
                            .eq('recipe_id', dbId)
                            .order('order_index', { ascending: true })
                    ]).then(([recRes, ingRes]) => {
                        if (recRes && recRes.data) {
                            const full = { ...recRes.data, ingredients: ingRes?.data || [] };
                            this.selectedRecipeForNewTask = full;
                            const idx = (this.pantryRecipes || []).findIndex(r => r.id === dbId);
                            if (idx !== -1) {
                                this.pantryRecipes[idx] = full;
                            } else {
                                (this.pantryRecipes = this.pantryRecipes || []).push(full);
                            }
                        }
                    }).catch(() => {});
                }
            }
        }

        /** Quita la receta seleccionada */
        clearSelectedRecipe() {
            const selectEl = document.getElementById('newTaskRecipeSelect');
            const searchInput = document.getElementById('newTaskRecipeSearchInput');
            const clearBtn = document.getElementById('newTaskRecipeClearBtn');
            const badge = document.getElementById('newTaskRecipeSelectedBadge');
            const dropdown = document.getElementById('newTaskRecipeDropdownList');

            if (selectEl) selectEl.value = 'none';
            if (searchInput) searchInput.value = '';
            if (badge) badge.style.display = 'none';
            if (clearBtn) clearBtn.style.display = 'none';
            if (dropdown) dropdown.style.display = 'none';
        }

        /** Escapa caracteres HTML para inputs y vistas */
        escapeHtml(str) {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        /** Alterna la apertura del menú flotante Speed Dial (M3 Expressive) */
        toggleFabMenu() {
            this.isFabMenuOpen = !this.isFabMenuOpen;
            const menu = document.getElementById('tasksFabMenu');
            const backdrop = document.getElementById('tasksFabSpeedDialBackdrop');
            const icon = document.getElementById('tasksMainFabIcon');
            const fab = document.getElementById('tasksMainFabCircle');
            
            if (this.isFabMenuOpen) {
                if (menu) menu.style.display = 'flex';
                if (backdrop) backdrop.style.display = 'block';
                if (icon) icon.style.transform = 'rotate(45deg)';
                if (fab) fab.setAttribute('aria-expanded', 'true');
            } else {
                this.closeFabMenu();
            }
        }

        /** Cierra el menú Speed Dial */
        closeFabMenu() {
            this.isFabMenuOpen = false;
            const menu = document.getElementById('tasksFabMenu');
            const backdrop = document.getElementById('tasksFabSpeedDialBackdrop');
            const icon = document.getElementById('tasksMainFabIcon');
            const fab = document.getElementById('tasksMainFabCircle');
            
            if (menu) menu.style.display = 'none';
            if (backdrop) backdrop.style.display = 'none';
            if (icon) icon.style.transform = 'rotate(0deg)';
            if (fab) fab.setAttribute('aria-expanded', 'false');
        }

        /** Abre el modal de creación manual desde el FAB */
        openCreateModalFromFab() {
            this.closeFabMenu();
            this.openCreateModal();
        }

        /** Dispara el selector de cámara para escanear lista */
        triggerCameraScan() {
            this.closeFabMenu();
            this.closeCreateModal();
            const camInput = document.getElementById('prepListCameraInput');
            if (camInput) {
                camInput.value = '';
                camInput.click();
            }
        }

        /** Dispara el selector de galería/archivo */
        triggerGalleryScan() {
            this.closeFabMenu();
            this.closeCreateModal();
            const galInput = document.getElementById('prepListGalleryInput');
            if (galInput) {
                galInput.value = '';
                galInput.click();
            }
        }

        /** Redimensiona y optimiza una imagen a canvas JPEG */
        async resizeImageForScan(file, maxDimension = 1600, quality = 0.88) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        let width = img.width;
                        let height = img.height;
                        if (width > maxDimension || height > maxDimension) {
                            if (width > height) {
                                height = Math.round((height * maxDimension) / width);
                                width = maxDimension;
                            } else {
                                width = Math.round((width * maxDimension) / height);
                                height = maxDimension;
                            }
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, width, height);
                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        const base64Data = dataUrl.split(',')[1];
                        resolve({ base64Data, dataUrl, width, height });
                    };
                    img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
                    img.src = e.target.result;
                };
                reader.onerror = () => reject(new Error('Error al leer el archivo de imagen.'));
                reader.readAsDataURL(file);
            });
        }

        /** Procesa la imagen seleccionada y llama a Gemini Vision */
        async handleScanImageSelected(event) {
            const file = event.target.files?.[0];
            if (!file) return;

            // Mostrar modal de escaneo con IA
            this.showScanLoadingModal('Optimizando foto de la lista...');
            this.updateScanStep(1);

            try {
                // Paso 1: Redimensionar imagen
                const { base64Data } = await this.resizeImageForScan(file);

                // Paso 2: Consultar a Gemini Vision
                this.updateScanStep(2, 'Gemini Vision está leyendo las tareas...');

                const prompt = `Eres un asistente culinario profesional experto en transcripción y estructuración de listas de preparación (Prep List) y listas de tareas (To-Do) en cocina.
Analiza con máxima atención la imagen adjunta. Puede contener notas manuscritas en papel, pizarras de cocina, comandas, o listas impresas con tareas culinarias.
Tu objetivo es transcribir cada pendiente como una tarea individual para la lista de "To-Do / Prep List" del chef.

REGLAS OBLIGATORIAS:
1. Extrae cada tarea o preparación individualmente en el array "tasks".
2. Si la línea incluye una cantidad, volumen, porciones o peso (ej: "Picar cebollas 5kg", "Salsa bechamel 2L", "10 kg harina", "Descongelar 3 cajas de salmón", "Hacer 40 porciones de puré"), separa la cantidad en el campo "qty" y el nombre en "title".
3. Si la tarea no tiene cantidad explícita (ej: "Lavar trapos", "Revisar temperaturas", "Inventario carnes", "Limpiar campana"), deja "qty" como cadena vacía ("").
4. Elimina viñetas, guiones ("-"), números ("1.", "2)") y marcas de checkbox ("[ ]") del título.
5. Corrige faltas ortográficas o abreviaturas culinarias evidentes manteniendo el sentido original.
6. Si una nota o garabato no es una tarea de cocina, ignóralo.
7. Devuelve EXCLUSIVAMENTE un JSON válido con esta estructura:
{
  "tasks": [
    { "title": "Picar cebollas en brunoise", "qty": "5 kg" },
    { "title": "Preparar salsa bechamel", "qty": "2 L" }
  ]
}`;

                let tasks = [];
                if (typeof window.callGemini === 'function') {
                    const responseText = await window.callGemini({
                        text: prompt,
                        image: base64Data,
                        mimeType: 'image/jpeg',
                        model: 'gemini-3.6-flash',
                        temperature: 0.1,
                        maxOutputTokens: 2048
                    });

                    tasks = this.extractTasksFromJson(responseText);
                } else {
                    throw new Error('El módulo de Gemini Vision no está disponible.');
                }

                if (!tasks || tasks.length === 0) {
                    this.hideScanLoadingModal();
                    this.notify('No se detectaron tareas claras en la foto. Intenta con mejor iluminación o más cerca.', 'warning');
                    return;
                }

                // Paso 3: Estructurando y abriendo preview
                this.updateScanStep(3, 'Estructurando tareas...');
                await new Promise(r => setTimeout(r, 350));

                this.hideScanLoadingModal();
                this.openScanPreviewModal(tasks);

            } catch (err) {
                console.error('Error al escanear lista con IA:', err);
                this.hideScanLoadingModal();
                this.notify('Error al analizar la imagen: ' + (err.message || 'Error de conexión'), 'error');
            } finally {
                event.target.value = '';
            }
        }

        /** Extrae array de tareas desde respuesta de texto de IA */
        extractTasksFromJson(text) {
            if (!text) return [];
            let rawList = null;
            try {
                const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
                const parsed = JSON.parse(cleaned);
                if (Array.isArray(parsed.tasks)) rawList = parsed.tasks;
                else if (Array.isArray(parsed.tareas)) rawList = parsed.tareas;
                else if (Array.isArray(parsed.items)) rawList = parsed.items;
                else if (Array.isArray(parsed)) rawList = parsed;
            } catch (e) {
                const match = text.match(/\{[\s\S]*\}/);
                if (match) {
                    try {
                        const parsed = JSON.parse(match[0]);
                        if (Array.isArray(parsed.tasks)) rawList = parsed.tasks;
                        else if (Array.isArray(parsed.tareas)) rawList = parsed.tareas;
                        else if (Array.isArray(parsed.items)) rawList = parsed.items;
                        else if (Array.isArray(parsed)) rawList = parsed;
                    } catch (err) {}
                }
            }

            if (Array.isArray(rawList) && rawList.length > 0) {
                return rawList.map(item => {
                    if (typeof item === 'string') return { title: item.trim(), qty: '' };
                    const title = item.title || item.nombre || item.tarea || item.name || item.text || item.item || '';
                    const qty = item.qty || item.cantidad || item.amount || '';
                    return { title: String(title).trim(), qty: String(qty).trim() };
                }).filter(t => t.title.length > 0);
            }

            // Fallback: procesar líneas de texto
            const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('{') && !l.startsWith('}') && !l.startsWith('"tasks"') && !l.startsWith('"tareas"'));
            return lines.map(line => {
                const clean = line.replace(/^[-*•\d.)\]\s]+/, '').replace(/^["']|["'],?$/g, '').trim();
                return { title: clean, qty: '' };
            }).filter(t => t.title.length > 1);
        }

        /** Muestra modal de carga de escaneo */
        showScanLoadingModal(desc) {
            const modal = document.getElementById('prepScanLoadingModal');
            if (modal) {
                modal.style.display = 'flex';
                const descEl = modal.querySelector('.tasks-scan-loading-desc');
                if (descEl && desc) descEl.textContent = desc;
            }
        }

        /** Actualiza paso visual en modal de carga */
        updateScanStep(stepNumber, desc) {
            for (let i = 1; i <= 3; i++) {
                const stepEl = document.getElementById('prepScanStep' + i);
                if (stepEl) {
                    if (i < stepNumber) {
                        stepEl.className = 'tasks-scan-step completed';
                        const icon = stepEl.querySelector('.material-symbols-outlined');
                        if (icon) icon.textContent = 'check_circle';
                    } else if (i === stepNumber) {
                        stepEl.className = 'tasks-scan-step active';
                        const icon = stepEl.querySelector('.material-symbols-outlined');
                        if (icon) icon.textContent = 'sync';
                    } else {
                        stepEl.className = 'tasks-scan-step';
                        const icon = stepEl.querySelector('.material-symbols-outlined');
                        if (icon) icon.textContent = 'radio_button_unchecked';
                    }
                }
            }
            if (desc) {
                const modal = document.getElementById('prepScanLoadingModal');
                const descEl = modal?.querySelector('.tasks-scan-loading-desc');
                if (descEl) descEl.textContent = desc;
            }
        }

        /** Oculta modal de carga */
        hideScanLoadingModal() {
            const modal = document.getElementById('prepScanLoadingModal');
            if (modal) modal.style.display = 'none';
        }

        /** Abre el modal de previsualización y edición de tareas detectadas */
        openScanPreviewModal(tasks) {
            this.scannedDraftTasks = (tasks || []).map(t => {
                let title = typeof t === 'string' ? t.trim() : String(t.title || t.nombre || t.tarea || '').trim();
                const qty = typeof t === 'object' && t ? String(t.qty || t.cantidad || '').trim() : '';
                if (qty && !title.toLowerCase().includes(qty.toLowerCase())) {
                    title = `${title} ${qty}`.trim();
                }
                return {
                    title: title,
                    selected: true
                };
            }).filter(t => t.title.length > 0);

            const sheet = document.getElementById('prepScanPreviewSheet');
            const backdrop = document.getElementById('prepScanPreviewBackdrop');
            if (sheet && backdrop) {
                backdrop.style.display = 'block';
                sheet.style.removeProperty('display');
                sheet.style.setProperty('display', 'flex', 'important');
                sheet.classList.remove('is-expanded');
                sheet.scrollTop = 0;
                this.initScanPreviewGestures();
                this.renderScannedDraftItems();
            }
        }

        /** Cierra el modal de previsualización */
        closeScanPreviewModal() {
            const sheet = document.getElementById('prepScanPreviewSheet');
            const backdrop = document.getElementById('prepScanPreviewBackdrop');
            if (sheet) {
                sheet.style.removeProperty('display');
                sheet.style.setProperty('display', 'none', 'important');
                sheet.classList.remove('is-expanded');
            }
            if (backdrop) backdrop.style.display = 'none';
            this.scannedDraftTasks = [];
        }

        /** Inicializa gestos táctiles para expandir el Bottom Sheet de tareas a pantalla completa */
        initScanPreviewGestures() {
            const sheet = document.getElementById('prepScanPreviewSheet');
            if (!sheet || sheet._scanGesturesInit) return;
            sheet._scanGesturesInit = true;

            let startY = 0;
            let currentY = 0;
            let isTracking = false;
            let isHandleDrag = false;

            const onTouchStart = (e) => {
                const touch = e.touches ? e.touches[0] : e;
                startY = touch.clientY;
                currentY = startY;
                isTracking = true;

                const dragArea = e.target.closest('#prepScanDragArea') || e.target.closest('.tasks-bottom-sheet-header');
                isHandleDrag = Boolean(dragArea);
            };

            const onTouchMove = (e) => {
                if (!isTracking) return;
                const touch = e.touches ? e.touches[0] : e;
                currentY = touch.clientY;
                const deltaY = currentY - startY;

                // Deslizar hacia arriba: expandir a pantalla completa
                if (deltaY < -20 && (isHandleDrag || sheet.scrollTop <= 0)) {
                    sheet.classList.add('is-expanded');
                } else if (deltaY > 50 && isHandleDrag) {
                    if (sheet.classList.contains('is-expanded')) {
                        sheet.classList.remove('is-expanded');
                    }
                }
            };

            const onTouchEnd = (e) => {
                if (!isTracking) return;
                const deltaY = currentY - startY;
                isTracking = false;

                if (deltaY < -30 && (isHandleDrag || sheet.scrollTop <= 0)) {
                    sheet.classList.add('is-expanded');
                } else if (deltaY > 60 && isHandleDrag) {
                    if (sheet.classList.contains('is-expanded')) {
                        sheet.classList.remove('is-expanded');
                    } else {
                        this.closeScanPreviewModal();
                    }
                }
            };

            sheet.addEventListener('touchstart', onTouchStart, { passive: true });
            sheet.addEventListener('touchmove', onTouchMove, { passive: true });
            sheet.addEventListener('touchend', onTouchEnd, { passive: true });

            const dragArea = document.getElementById('prepScanDragArea');
            if (dragArea) {
                dragArea.addEventListener('pointerdown', (e) => {
                    startY = e.clientY;
                    currentY = startY;
                    isTracking = true;
                    isHandleDrag = true;

                    const onPointerMove = (moveEvt) => {
                        if (!isTracking) return;
                        currentY = moveEvt.clientY;
                        const delta = currentY - startY;
                        if (delta < -20) {
                            sheet.classList.add('is-expanded');
                        } else if (delta > 40 && sheet.classList.contains('is-expanded')) {
                            sheet.classList.remove('is-expanded');
                        }
                    };

                    const onPointerUp = (upEvt) => {
                        isTracking = false;
                        const delta = currentY - startY;
                        if (delta < -25) {
                            sheet.classList.add('is-expanded');
                        } else if (delta > 60) {
                            if (sheet.classList.contains('is-expanded')) {
                                sheet.classList.remove('is-expanded');
                            } else {
                                this.closeScanPreviewModal();
                            }
                        }
                        window.removeEventListener('pointermove', onPointerMove);
                        window.removeEventListener('pointerup', onPointerUp);
                    };

                    window.addEventListener('pointermove', onPointerMove);
                    window.addEventListener('pointerup', onPointerUp);
                });

                dragArea.addEventListener('click', (e) => {
                    e.stopPropagation();
                    sheet.classList.toggle('is-expanded');
                });
            }
        }

        /** Renderiza la lista de tareas en el modal de confirmación (Línea única + Swipe a la derecha para eliminar) */
        renderScannedDraftItems() {
            const container = document.getElementById('prepScanItemsContainer');
            const badge = document.getElementById('prepScanTotalBadge');
            const submitText = document.getElementById('prepScanSubmitText');
            const selectAllToggle = document.getElementById('prepScanSelectAllToggle');

            if (!container) return;

            const total = this.scannedDraftTasks.length;
            const selectedCount = this.scannedDraftTasks.filter(t => t.selected).length;

            if (badge) badge.textContent = `${selectedCount} de ${total}`;
            if (submitText) {
                submitText.textContent = selectedCount > 0 
                    ? `Agregar ${selectedCount} ${selectedCount === 1 ? 'tarea' : 'tareas'} al To-Do` 
                    : 'Selecciona al menos 1 tarea';
            }
            if (selectAllToggle) {
                selectAllToggle.checked = (total > 0 && selectedCount === total);
                selectAllToggle.indeterminate = (selectedCount > 0 && selectedCount < total);
            }

            if (total === 0) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 32px 16px; color: #71717A;">
                        <span class="material-symbols-outlined" style="font-size: 40px; color: #9CA3AF; margin-bottom: 8px;">checklist</span>
                        <p style="margin: 0; font-size: 13.5px; font-weight: 600;">No hay tareas en la lista</p>
                        <button type="button" onclick="window.tasksManager.addNewScannedRow()" style="margin-top: 12px; background: #EAF8F2; color: #12B078; border: none; border-radius: 9999px; padding: 8px 16px; font-weight: 700; font-size: 13px; cursor: pointer;">
                            + Agregar una tarea
                        </button>
                    </div>
                `;
                return;
            }

            container.innerHTML = this.scannedDraftTasks.map((t, idx) => `
                <div class="prep-scan-swipe-container" data-idx="${idx}">
                    <!-- Fondo rojo revelado al deslizar a la derecha para eliminar -->
                    <div class="prep-scan-swipe-delete-bg">
                        <span class="material-symbols-outlined">delete</span>
                        <span>Eliminar</span>
                    </div>
                    <!-- Tarjeta deslizable de una sola línea -->
                    <div class="prep-scan-item-card ${t.selected ? 'is-selected' : ''}"
                         onpointerdown="window.tasksManager.handleScanItemPointerDown(event, ${idx})"
                         onpointermove="window.tasksManager.handleScanItemPointerMove(event, ${idx})"
                         onpointerup="window.tasksManager.handleScanItemPointerUp(event, ${idx})"
                         onpointercancel="window.tasksManager.handleScanItemPointerUp(event, ${idx})">
                        <label class="prep-scan-item-checkbox-wrap" onpointerdown="event.stopPropagation();">
                            <input type="checkbox" ${t.selected ? 'checked' : ''} onchange="window.tasksManager.toggleScannedTaskSelected(${idx}, this.checked)">
                        </label>
                        <div class="prep-scan-item-fields">
                            <input 
                                type="text" 
                                class="prep-scan-input-title" 
                                value="${this.escapeHtml(t.title)}" 
                                placeholder="Escribe o edita la tarea..."
                                oninput="window.tasksManager.updateScannedTaskTitle(${idx}, this.value)"
                                onpointerdown="event.stopPropagation();"
                            >
                        </div>
                        <button type="button" class="prep-scan-pc-delete-btn" onclick="window.tasksManager.removeScannedTask(${idx})" title="Eliminar ítem" onpointerdown="event.stopPropagation();">
                            <span class="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>
            `).join('');
        }

        /** Manejadores de gesto Swipe a la derecha para eliminar ítem escaneado */
        handleScanItemPointerDown(e, idx) {
            if (e.target.closest('input') || e.target.closest('button')) return;
            const card = e.currentTarget;
            this._scanSwipeState = {
                idx,
                card,
                startX: e.clientX,
                startY: e.clientY,
                currentX: e.clientX,
                isSwiping: false,
                isVerticalScroll: false
            };
        }

        handleScanItemPointerMove(e, idx) {
            if (!this._scanSwipeState || this._scanSwipeState.idx !== idx) return;
            if (this._scanSwipeState.isVerticalScroll) return;

            const deltaX = e.clientX - this._scanSwipeState.startX;
            const deltaY = e.clientY - this._scanSwipeState.startY;

            if (!this._scanSwipeState.isSwiping) {
                if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > 6) {
                    this._scanSwipeState.isVerticalScroll = true;
                    return;
                }
                if (deltaX > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
                    this._scanSwipeState.isSwiping = true;
                    const container = this._scanSwipeState.card.closest('.prep-scan-swipe-container');
                    if (container) container.style.overflow = 'hidden';
                    if (this._scanSwipeState.card.setPointerCapture) {
                        try { this._scanSwipeState.card.setPointerCapture(e.pointerId); } catch (_) {}
                    }
                }
            }

            if (this._scanSwipeState.isSwiping) {
                this._scanSwipeState.currentX = e.clientX;
                const card = this._scanSwipeState.card;
                const container = card.closest('.prep-scan-swipe-container');
                const delBg = container ? container.querySelector('.prep-scan-swipe-delete-bg') : null;

                if (deltaX > 0) {
                    if (delBg) delBg.style.opacity = Math.min(deltaX / 70, 1);
                    const translateX = deltaX > 140 ? 140 + (deltaX - 140) * 0.25 : deltaX;
                    card.style.transition = 'none';
                    card.style.transform = `translateX(${translateX}px)`;
                } else {
                    card.style.transform = 'translateX(0)';
                    if (delBg) delBg.style.opacity = '0';
                }
            }
        }

        handleScanItemPointerUp(e, idx) {
            if (!this._scanSwipeState || this._scanSwipeState.idx !== idx) return;
            const state = this._scanSwipeState;
            this._scanSwipeState = null;

            const deltaX = e.clientX - state.startX;
            const card = state.card;

            if (card && card.releasePointerCapture) {
                try { card.releasePointerCapture(e.pointerId); } catch (_) {}
            }

            if (state.isSwiping) {
                const container = card.closest('.prep-scan-swipe-container');
                const delBg = container ? container.querySelector('.prep-scan-swipe-delete-bg') : null;

                // Deslizado a la derecha más de 70px -> Eliminar ítem
                if (deltaX > 70) {
                    if (container) container.style.overflow = 'hidden';
                    card.style.transition = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1), opacity 0.2s ease-out';
                    card.style.transform = 'translateX(110%)';
                    card.style.opacity = '0';
                    setTimeout(() => {
                        this.removeScannedTask(idx);
                    }, 200);
                    return;
                }

                card.style.transition = 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)';
                card.style.transform = 'translateX(0)';
                setTimeout(() => {
                    if (delBg) delBg.style.opacity = '0';
                    if (container) container.style.overflow = 'hidden';
                }, 250);
            }
        }

        toggleScannedTaskSelected(idx, checked) {
            if (this.scannedDraftTasks[idx]) {
                this.scannedDraftTasks[idx].selected = checked;
                this.renderScannedDraftItems();
            }
        }

        toggleSelectAllScannedTasks(checked) {
            this.scannedDraftTasks.forEach(t => t.selected = checked);
            this.renderScannedDraftItems();
        }

        updateScannedTaskTitle(idx, val) {
            if (this.scannedDraftTasks[idx]) {
                this.scannedDraftTasks[idx].title = val;
            }
        }

        removeScannedTask(idx) {
            this.scannedDraftTasks.splice(idx, 1);
            this.renderScannedDraftItems();
        }

        addNewScannedRow() {
            this.scannedDraftTasks.push({
                title: '',
                selected: true
            });
            this.renderScannedDraftItems();
            setTimeout(() => {
                const inputs = document.querySelectorAll('.prep-scan-input-title');
                if (inputs.length) inputs[inputs.length - 1].focus();
            }, 50);
        }

        /** Guarda definitivamente las tareas seleccionadas en To-Do / Supabase */
        async commitScannedTasks() {
            const selectedItems = this.scannedDraftTasks.filter(t => t.selected && t.title.trim().length > 0);
            if (selectedItems.length === 0) {
                this.notify('Por favor selecciona o escribe al menos una tarea válida', 'warning');
                return;
            }

            const currentUserId = window.authManager?.currentUser?.id || 
                                  (this.isSuperAdmin() ? 'cf5ee75b-7182-4623-a8a0-fbeae25f4c61' : null);
            const isShared = this.getTasksMode() === 'shared';
            const today = this.selectedDate || this.getTodayDateString();

            const newTasksPayload = selectedItems.map((item, idx) => {
                const payload = {
                    title: item.title.trim(),
                    qty: '',
                    category: 'diario',
                    is_daily: false,
                    days_of_week: null,
                    due_date: today,
                    completed: false,
                    completed_dates: [],
                    recipe_id: null,
                    recipe_data: null,
                    portions: 1,
                    order_index: this.tasks.length + 1 + idx,
                    is_shared: isShared
                };
                if (currentUserId) {
                    payload.user_id = currentUserId;
                }
                return payload;
            });

            // Inserción optimista en memoria
            const tempTasks = newTasksPayload.map((p, idx) => ({
                ...p,
                id: 'temp_scan_' + Date.now() + '_' + idx
            }));

            this.tasks.unshift(...tempTasks);
            this.saveCache();
            this.renderList();
            this.closeScanPreviewModal();
            this.notify(`🎉 ¡${tempTasks.length} ${tempTasks.length === 1 ? 'tarea agregada' : 'tareas agregadas'} a tu To-Do!`, 'success');

            // Persistir lote en Supabase
            if (window.supabaseClient && newTasksPayload.length > 0) {
                try {
                    const { data, error } = await window.supabaseClient
                        .from('prep_tasks')
                        .insert(newTasksPayload)
                        .select();

                    if (!error && data && Array.isArray(data)) {
                        tempTasks.forEach((temp, i) => {
                            if (data[i]) {
                                const index = this.tasks.findIndex(t => t.id === temp.id);
                                if (index !== -1) {
                                    this.tasks[index] = data[i];
                                }
                            }
                        });
                        this.saveCache();
                        this.renderList();
                    }
                } catch (dbErr) {
                    console.warn('⚠️ Error al persistir tareas escaneadas en Supabase:', dbErr);
                }
            }
        }

        /** Cierra el modal de crear nueva tarea */
        closeCreateModal() {
            const backdrop = document.getElementById('prepTaskModalBackdrop');
            const sheet = document.getElementById('prepTaskBottomSheet');
            if (backdrop && sheet) {
                backdrop.style.display = 'none';
                sheet.style.display = 'none';
                sheet.classList.remove('is-expanded');
            }
            const editIdInput = document.getElementById('editingTaskId');
            if (editIdInput) editIdInput.value = '';
            const modalTitle = document.getElementById('prepTaskModalTitle');
            if (modalTitle) modalTitle.textContent = 'Agregar a Prep List';
            const modalSubtitle = document.getElementById('prepTaskModalSubtitle');
            if (modalSubtitle) modalSubtitle.textContent = 'Puedes vincular una receta para que se abra al tocar la tarea';
            const submitBtnText = document.getElementById('prepTaskSubmitBtnText');
            if (submitBtnText) submitBtnText.textContent = 'Guardar Tarea';

            const titleInput = document.getElementById('newTaskTitleInput');
            if (titleInput) titleInput.value = '';
            const qtyInput = document.getElementById('newTaskQtyInput');
            if (qtyInput) qtyInput.value = '';
            const dailyToggle = document.getElementById('newTaskDailyToggle');
            if (dailyToggle) dailyToggle.checked = false;
            this.clearSelectedRecipe();
        }

        /** Procesa la creación de una nueva tarea */
        async handleCreateTaskSubmit(e) {
            e.preventDefault();
            const titleInput = document.getElementById('newTaskTitleInput');
            const recipeSelect = document.getElementById('newTaskRecipeSelect');
            const portionsInput = document.getElementById('newTaskPortionsInput');
            const qtyInput = document.getElementById('newTaskQtyInput');
            const dailyToggle = document.getElementById('newTaskDailyToggle');

            const title = titleInput.value.trim();
            if (!title) return;

            const recipeVal = recipeSelect ? recipeSelect.value : 'none';
            const portions = portionsInput ? (parseInt(portionsInput.value, 10) || 1) : 1;
            const qty = qtyInput ? qtyInput.value.trim() : '';
            const isDaily = Boolean(dailyToggle.checked);
            const isShared = this.getTasksMode() === 'shared';

            let recipeId = null;
            let recipeData = null;

            if (recipeVal === 'beer_batter' || recipeVal === 'tartar_sauce') {
                recipeId = recipeVal;
                recipeData = JSON.parse(JSON.stringify(this.recipesCatalog[recipeVal]));
            } else if (recipeVal.startsWith('db_')) {
                const dbId = recipeVal.replace('db_', '');
                let found = (this.selectedRecipeForNewTask?.id === dbId ? this.selectedRecipeForNewTask : null) ||
                            (this.pantryRecipes || []).find(r => r.id === dbId) ||
                            (window.dashboard?.currentRecipes || []).find(r => r.id === dbId);
                let fullRecipe = found;

                // Si no tiene los ingredientes cargados en memoria, consultarlos directamente
                if (!fullRecipe || !Array.isArray(fullRecipe.ingredients) || fullRecipe.ingredients.length === 0) {
                    if (window.supabaseClient) {
                        try {
                            const [recRes, ingRes] = await Promise.all([
                                window.supabaseClient
                                    .from('recipes')
                                    .select('id, name_es, name_en, description_es, description_en, ocr_raw_text')
                                    .eq('id', dbId)
                                    .single(),
                                window.supabaseClient
                                    .from('ingredients')
                                    .select('*')
                                    .eq('recipe_id', dbId)
                                    .order('order_index', { ascending: true })
                            ]);
                            if (recRes && recRes.data) {
                                fullRecipe = { ...recRes.data, ingredients: ingRes?.data || [] };
                            }
                        } catch (e) {}
                    }
                    if ((!fullRecipe || !Array.isArray(fullRecipe.ingredients) || fullRecipe.ingredients.length === 0) && window.db?.getRecipeById) {
                        try {
                            const res = await window.db.getRecipeById(dbId);
                            if (res?.success && res.recipe) fullRecipe = res.recipe;
                        } catch (e) {}
                    }
                }

                if (fullRecipe) {
                    recipeId = dbId;
                    const rawName = (fullRecipe.name_es || fullRecipe.name_en || 'Receta').trim();
                    const nameParts = rawName.split(' ');
                    const greenTitle = nameParts[0] || 'Receta';
                    const blackTitle = nameParts.slice(1).join(' ') || '';

                    let ings = [];
                    if (Array.isArray(fullRecipe.ingredients) && fullRecipe.ingredients.length > 0) {
                        ings = fullRecipe.ingredients.map((ing, i) => {
                            const rawQty = (typeof ing.quantity === 'number') ? ing.quantity : (parseFloat(ing.quantity) || (typeof ing.amount === 'number' ? ing.amount : parseFloat(ing.amount)));
                            const baseAmount = isNaN(rawQty) ? null : rawQty;
                            const unit = (ing.unit_es || ing.unit_en || ing.unit || '').trim();
                            const name = (ing.name_es || ing.name_en || ing.name || (typeof ing === 'string' ? ing : 'Ingrediente')).trim();
                            return {
                                id: ing.id || `db_ing_${i}`,
                                baseAmount: baseAmount,
                                unit: unit,
                                name: name,
                                checked: Boolean(ing.is_checked)
                            };
                        });
                    } else if (fullRecipe.ocr_raw_text) {
                        ings = this.parseIngredientsFromOcr(fullRecipe.ocr_raw_text);
                    }

                    recipeData = {
                        id: dbId,
                        greenTitle,
                        blackTitle,
                        description: fullRecipe.description_es || fullRecipe.description_en || fullRecipe.description || 'Recetario personal',
                        ingredients: ings
                    };
                }
            }

            const editIdInput = document.getElementById('editingTaskId');
            const editingId = editIdInput ? editIdInput.value.trim() : '';
            const daysOfWeek = isDaily ? ((this.selectedDaysOfWeek && this.selectedDaysOfWeek.length < 7) ? this.selectedDaysOfWeek : null) : null;

            // Si estamos editando una tarea existente
            if (editingId) {
                const task = this.tasks.find(t => String(t.id) === String(editingId));
                if (task) {
                    task.title = title;
                    task.qty = qty;
                    task.is_daily = isDaily;
                    task.days_of_week = daysOfWeek;
                    if (recipeData) {
                        recipeData.days_of_week = daysOfWeek;
                    } else if (task.recipe_data) {
                        task.recipe_data.days_of_week = daysOfWeek;
                    }
                    task.category = recipeId ? 'con_receta' : 'diario';
                    task.recipe_id = recipeId;
                    task.recipe_data = recipeData;
                    task.portions = portions;
                    task.updated_at = new Date().toISOString();

                    this.saveCache();
                    this.renderList();
                    this.closeCreateModal();
                    this.notify('Tarea actualizada con éxito', 'success');

                    if (window.supabaseClient && !String(editingId).startsWith('temp_')) {
                        try {
                            await window.supabaseClient
                                .from('prep_tasks')
                                .update({
                                    title,
                                    qty,
                                    is_daily: isDaily,
                                    days_of_week: daysOfWeek,
                                    category: recipeId ? 'con_receta' : 'diario',
                                    recipe_id: recipeId,
                                    recipe_data: recipeData,
                                    portions,
                                    updated_at: new Date().toISOString()
                                })
                                .eq('id', editingId);
                        } catch (err) {
                            console.warn('⚠️ Error al actualizar tarea:', err);
                        }
                    }
                }
                return;
            }

            const currentUserId = window.authManager?.currentUser?.id || 
                                  (this.isSuperAdmin() ? 'cf5ee75b-7182-4623-a8a0-fbeae25f4c61' : null);

            const newTask = {
                title,
                qty,
                category: recipeId ? 'con_receta' : 'diario',
                is_daily: isDaily,
                days_of_week: daysOfWeek,
                due_date: this.selectedDate || this.getTodayDateString(),
                completed: false,
                completed_dates: [],
                recipe_id: recipeId,
                recipe_data: recipeData,
                portions,
                order_index: this.tasks.length + 1,
                is_shared: isShared
            };

            if (currentUserId) {
                newTask.user_id = currentUserId;
            }

            // Inserción optimista en memoria
            const tempId = 'temp_' + Date.now();
            const optimisticTask = { ...newTask, id: tempId };
            this.tasks.unshift(optimisticTask);
            this.saveCache();
            this.renderList();
            this.closeCreateModal();
            e.target.reset();
            this.notify('¡Tarea agregada al Prep diario!', 'success');

            // Persistencia en Supabase
            if (window.supabaseClient) {
                try {
                    const { data, error } = await window.supabaseClient
                        .from('prep_tasks')
                        .insert([newTask])
                        .select();

                    if (!error && data && data[0]) {
                        const idx = this.tasks.findIndex(t => t.id === tempId);
                        if (idx !== -1) {
                            this.tasks[idx] = data[0];
                            this.saveCache();
                            this.renderList();
                        }
                    }
                } catch (err) {
                    console.warn('⚠️ Error al guardar tarea en Supabase:', err);
                }
            }
        }

        /** Alterna el estado completado de una tarea para la fecha seleccionada */
        async toggleTaskStatus(taskId, dateStr) {
            const task = this.tasks.find(t => String(t.id) === String(taskId));
            if (!task) return;

            const targetDate = dateStr || this.selectedDate || this.getTodayDateString();
            const todayStr = this.getTodayDateString();
            const wasCompleted = this.isTaskCompletedForDate(task, targetDate);

            // Si pasa de activa a completada, animar salida fluida hacia Realizadas
            if (!wasCompleted) {
                const cardEl = document.getElementById(`task-card-${taskId}`);
                if (cardEl) {
                    cardEl.classList.add('task-card-archiving-out');
                    await new Promise(resolve => setTimeout(resolve, 180));
                }
                // La carpeta de Realizadas se mantiene SIEMPRE cerrada al completar tareas para no confundir al usuario
                this.isCompletedFolderOpen = false;
            }

            let isNowCompleted = false;

            if (this.isRecurringTask(task)) {
                let dates = this.normalizeDates(task.completed_dates);
                if (dates.length === 0 && task.recipe_data?.completed_dates) {
                    dates = this.normalizeDates(task.recipe_data.completed_dates);
                }
                const idx = dates.indexOf(targetDate);
                if (idx >= 0) {
                    dates.splice(idx, 1);
                    isNowCompleted = false;
                } else {
                    dates.push(targetDate);
                    isNowCompleted = true;
                }
                task.completed_dates = dates;

                if (!task.recipe_data || typeof task.recipe_data !== 'object') {
                    task.recipe_data = {};
                }
                task.recipe_data.completed_dates = [...dates];

                // Sincronizar compatibilidad con task.completed solo si estamos en el día de hoy
                if (targetDate === todayStr) {
                    task.completed = isNowCompleted;
                }
            } else {
                task.completed = !task.completed;
                isNowCompleted = task.completed;
                // Si la tarea venía de una fecha anterior y ahora se completa, asociar su fecha a hoy
                if (isNowCompleted && task.due_date && task.due_date < targetDate) {
                    task.original_due_date = task.original_due_date || task.due_date;
                    task.due_date = targetDate;
                }
            }

            this.saveCache();
            this.renderList();
            this.updateCarouselBadges();

            const isTrail = (task.title && task.title.toLowerCase().includes('trail')) ||
                            (task.qty && task.qty.includes('trailapp.com'));

            if (isNowCompleted) {
                if (isTrail) {
                    const userName = this.getUserFriendlyName();
                    const isEn = window.i18n && window.i18n.getLang() === 'en';
                    this.notify(isEn 
                        ? `Awesome ${userName}! You completed the daily Trail. Reminders paused.` 
                        : `¡Excelente ${userName}! Has completado el Trail diario. Se pausaron los recordatorios.`, 'success', 3500);
                    const currentUserId = window.authManager?.currentUser?.id || 
                                          window.authManager?.session?.user?.id || 
                                          (JSON.parse(localStorage.getItem('recipe_pantry_user_profile') || '{}').id) || 
                                          'default';
                    localStorage.setItem(`rp_trail_last_notified_${currentUserId}`, Date.now().toString());
                    localStorage.setItem('rp_trail_last_notified_timestamp', Date.now().toString());
                    if (window.notificationManager && window.notificationManager.notifications) {
                        window.notificationManager.notifications = window.notificationManager.notifications.filter(n => n.id !== 'trail-reminder-1');
                        window.notificationManager.updateBadge();
                        if (window.notificationManager.menu && !window.notificationManager.menu.classList.contains('hidden')) {
                            window.notificationManager.renderMenu();
                        }
                    }
                } else {
                    this.notify(`"${task.title}" marcada como lista`, 'success');
                }
            } else if (isTrail) {
                this.notify('Trail diario reactivado. Los recordatorios se reanudarán si queda pendiente.', 'info', 3000);
            }

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                try {
                    const updatePayload = {
                        completed: task.completed,
                        due_date: task.due_date,
                        updated_at: new Date().toISOString()
                    };
                    if (this.isRecurringTask(task)) {
                        updatePayload.completed_dates = task.completed_dates || [];
                        updatePayload.recipe_data = task.recipe_data;
                    }
                    await window.supabaseClient
                        .from('prep_tasks')
                        .update(updatePayload)
                        .eq('id', task.id);
                } catch (e) {
                    console.warn('⚠️ Error al actualizar estado de tarea:', e);
                }
            }
        }

        /** Alterna si una tarea es rutina diaria recurrente o puntual */
        async toggleTaskDaily(taskId) {
            const task = this.tasks.find(t => String(t.id) === String(taskId));
            if (!task) return;

            task.is_daily = !task.is_daily;
            this.saveCache();
            this.renderList();
            this.updateCarouselBadges();
            this.notify(task.is_daily ? `"${task.title}" configurada como rutina diaria` : `"${task.title}" cambiada a tarea puntual`);

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                try {
                    await window.supabaseClient
                        .from('prep_tasks')
                        .update({
                            is_daily: task.is_daily,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', task.id);
                } catch (e) {
                    console.warn('⚠️ Error al actualizar is_daily de tarea:', e);
                }
            }
        }

        /** Reinicia todas las tareas repetitivas diarias para la fecha visualizada */
        async resetDailyTasks() {
            const todayStr = this.getTodayDateString();
            const selDate = this.selectedDate || todayStr;
            const dailyTasksToUpdate = [];

            this.tasks.forEach(t => {
                if (t.is_daily) {
                    if (Array.isArray(t.completed_dates)) {
                        t.completed_dates = t.completed_dates.filter(d => d !== selDate);
                    } else {
                        t.completed_dates = [];
                    }
                    if (t.recipe_data) {
                        t.recipe_data.completed_dates = t.completed_dates;
                        if (Array.isArray(t.recipe_data.ingredients)) {
                            t.recipe_data.ingredients.forEach(i => i.checked = false);
                        }
                    }
                    if (selDate === todayStr) {
                        t.completed = false;
                    }
                    dailyTasksToUpdate.push(t);
                }
            });

            // Establecer timestamp actual para dar 1 hora de margen antes del recordatorio
            localStorage.setItem('rp_trail_last_notified_timestamp', Date.now().toString());

            this.saveCache();
            this.renderList();
            this.notify(`¡Rutina diaria reiniciada para ${this.formatDateReadable(selDate)}!`, 'success');

            if (window.supabaseClient && dailyTasksToUpdate.length > 0) {
                try {
                    for (const t of dailyTasksToUpdate) {
                        if (String(t.id).startsWith('temp_')) continue;
                        await window.supabaseClient
                            .from('prep_tasks')
                            .update({
                                completed: t.completed,
                                completed_dates: t.completed_dates || [],
                                recipe_data: t.recipe_data,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', t.id);
                    }
                } catch (e) {
                    console.warn('⚠️ Error al reiniciar tareas diarias en Supabase:', e);
                }
            }
        }

        /** Elimina una tarea */
        async deleteTask(taskId) {
            const task = this.tasks.find(t => String(t.id) === String(taskId));
            if (!task) return;

            this.tasks = this.tasks.filter(t => String(t.id) !== String(taskId));
            this.saveCache();
            this.renderList();
            this.notify('Tarea eliminada');

            if (window.supabaseClient && !String(taskId).startsWith('temp_')) {
                try {
                    await window.supabaseClient
                        .from('prep_tasks')
                        .delete()
                        .eq('id', taskId);
                } catch (e) {
                    console.warn('⚠️ Error al eliminar tarea:', e);
                }
            }
        }

        /** Analiza texto OCR para extraer ingredientes si no están desglosados */
        parseIngredientsFromOcr(ocrText) {
            if (!ocrText || typeof ocrText !== 'string') return [];
            const lines = ocrText.split('\n').map(l => l.trim()).filter(Boolean);
            const ings = [];
            let inIngredients = false;

            for (const line of lines) {
                const lower = line.toLowerCase();
                if (lower.startsWith('ingredient') || lower.startsWith('ingrediente')) {
                    inIngredients = true;
                    continue;
                }
                if (inIngredients && (lower.startsWith('direction') || lower.startsWith('instrucc') || lower.startsWith('método') || lower.startsWith('step') || lower.startsWith('paso'))) {
                    break;
                }

                if (inIngredients || line.startsWith('•') || line.startsWith('-') || /^\d+[\s\/\.,]/.test(line)) {
                    const clean = line.replace(/^[•\-\*\s]+/, '').trim();
                    if (clean.length > 2 && !clean.toLowerCase().includes('direction') && !clean.toLowerCase().includes('yield') && !clean.toLowerCase().includes('portion')) {
                        const match = clean.match(/^([\d\.,\/]+)\s*([a-zA-Z]+)?\s+(.+)$/);
                        if (match) {
                            const rawNum = parseFloat(match[1].replace(',', '.'));
                            const unitOrFirstWord = match[2] || '';
                            const rest = match[3] || '';
                            const knownUnits = ['g', 'kg', 'ml', 'l', 'lt', 'oz', 'lb', 'tbsp', 'tsp', 'cda', 'cdita', 'taza', 'cup', 'pinch', 'pizca', 'clove', 'cloves', 'diente', 'dientes'];
                            if (knownUnits.includes(unitOrFirstWord.toLowerCase())) {
                                ings.push({
                                    id: `ocr_ing_${ings.length}`,
                                    baseAmount: isNaN(rawNum) ? null : rawNum,
                                    unit: unitOrFirstWord,
                                    name: rest,
                                    checked: false
                                });
                            } else {
                                ings.push({
                                    id: `ocr_ing_${ings.length}`,
                                    baseAmount: isNaN(rawNum) ? null : rawNum,
                                    unit: '',
                                    name: `${unitOrFirstWord} ${rest}`.trim(),
                                    checked: false
                                });
                            }
                        } else {
                            ings.push({
                                id: `ocr_ing_${ings.length}`,
                                baseAmount: null,
                                unit: '',
                                name: clean,
                                checked: false
                            });
                        }
                    }
                }
            }
            return ings;
        }

        /** Parsea pasos de preparación desde el texto OCR cuando no existen en tabla de BD */
        parseStepsFromOcr(text) {
            if (!text || typeof text !== 'string') return [];
            const steps = [];
            let inSection = false;
            const lines = text.split('\n');

            for (const line of lines) {
                const clean = line.trim().toLowerCase();
                if (clean.includes('preparación') || clean.includes('preparacion') || clean.includes('paso') || clean.includes('instrucción') || clean.includes('instruccion') || clean.includes('procedimiento') || clean.includes('elaboración') || clean.includes('direction') || clean.includes('method') || clean.includes('procedure') || clean.includes('instructions')) {
                    inSection = true;
                    continue;
                }
                if (clean.startsWith('nota') || clean.startsWith('note') || clean.startsWith('tip') || clean.startsWith('consejo')) {
                    inSection = false;
                    continue;
                }
                if (inSection && line.trim().length > 3) {
                    const textOnly = line.replace(/^\d+[\.\)\-\s]+/, '').trim();
                    if (textOnly) {
                        steps.push({
                            id: `ocr_step_${steps.length + 1}`,
                            step_number: steps.length + 1,
                            instruction: textOnly,
                            checked: false
                        });
                    }
                }
            }

            // Fallback si no hubo encabezado explícito pero hay líneas numeradas
            if (steps.length === 0) {
                for (const line of lines) {
                    const m = line.trim().match(/^(\d+)[\.\)\-]\s+(.+)/);
                    if (m && m[2] && m[2].trim().length > 10) {
                        steps.push({
                            id: `ocr_step_${steps.length + 1}`,
                            step_number: parseInt(m[1]) || (steps.length + 1),
                            instruction: m[2].trim(),
                            checked: false
                        });
                    }
                }
            }

            return steps;
        }

        /** Hidrata automáticamente cualquier receta vinculada que no tenga sus ingredientes o pasos cargados */
        async hydrateMissingRecipes() {
            if (!this.tasks || !Array.isArray(this.tasks)) return;
            for (const t of this.tasks) {
                if (t.recipe_id && (!t.recipe_data || !Array.isArray(t.recipe_data.ingredients) || t.recipe_data.ingredients.length === 0 || !Array.isArray(t.recipe_data.steps))) {
                    await this.hydrateTaskRecipe(t);
                }
            }
        }

        /** Carga y vincula los ingredientes y pasos completos de una receta a una tarea */
        async hydrateTaskRecipe(task) {
            if (!task || !task.recipe_id) return;
            const lookupId = String(task.recipe_id).replace(/^db_/, '');
            if (lookupId === 'beer_batter' || lookupId === 'tartar_sauce') {
                if (this.recipesCatalog[lookupId]) {
                    task.recipe_data = JSON.parse(JSON.stringify(this.recipesCatalog[lookupId]));
                }
                return;
            }

            let fullRecipe = null;
            // 1. Consulta directa y confiable a Supabase (recipes + ingredients + preparation_steps)
            if (window.supabaseClient) {
                try {
                    const { data: rec } = await window.supabaseClient
                        .from('recipes')
                        .select('id, name_es, name_en, description_es, description_en, ocr_raw_text')
                        .eq('id', lookupId)
                        .single();

                    const { data: ings } = await window.supabaseClient
                        .from('ingredients')
                        .select('*')
                        .eq('recipe_id', lookupId)
                        .order('order_index', { ascending: true });

                    const { data: stepsData } = await window.supabaseClient
                        .from('preparation_steps')
                        .select('*')
                        .eq('recipe_id', lookupId)
                        .order('step_number', { ascending: true });

                    if (rec) {
                        fullRecipe = { 
                            ...rec, 
                            ingredients: ings || [],
                            steps: stepsData || []
                        };
                    }
                } catch (e) {}
            }

            // 2. Fallback con window.db si no se pudo
            if (!fullRecipe && window.db?.getRecipeById) {
                try {
                    const res = await window.db.getRecipeById(lookupId);
                    if (res?.success && res.recipe) fullRecipe = res.recipe;
                } catch (e) {}
            }

            // 3. Fallback con window.localDB
            if (!fullRecipe && window.localDB) {
                try {
                    const localFull = await window.localDB.get('recipes_full', lookupId);
                    if (localFull) fullRecipe = localFull;
                } catch (e) {}
            }

            if (fullRecipe) {
                const rawName = (fullRecipe.name_es || fullRecipe.name_en || task.title || 'Receta').trim();
                const nameParts = rawName.split(' ');
                const greenTitle = nameParts[0] || 'Receta';
                const blackTitle = nameParts.slice(1).join(' ') || '';

                let ings = [];
                if (Array.isArray(fullRecipe.ingredients) && fullRecipe.ingredients.length > 0) {
                    ings = fullRecipe.ingredients.map((ing, i) => {
                        const rawQty = (typeof ing.quantity === 'number') ? ing.quantity : (parseFloat(ing.quantity) || (typeof ing.amount === 'number' ? ing.amount : parseFloat(ing.amount)));
                        const baseAmount = isNaN(rawQty) ? null : rawQty;
                        const unit = (ing.unit_es || ing.unit_en || ing.unit || '').trim();
                        const name = (ing.name_es || ing.name_en || ing.name || (typeof ing === 'string' ? ing : 'Ingrediente')).trim();
                        return {
                            id: ing.id || `db_ing_${i}`,
                            baseAmount: baseAmount,
                            unit: unit,
                            name: name,
                            checked: Boolean(ing.is_checked)
                        };
                    });
                } else if (fullRecipe.ocr_raw_text) {
                    ings = this.parseIngredientsFromOcr(fullRecipe.ocr_raw_text);
                }

                // Normalización de pasos de preparación
                let steps = [];
                const rawSteps = fullRecipe.steps || fullRecipe.preparation_steps || [];
                if (Array.isArray(rawSteps) && rawSteps.length > 0) {
                    steps = rawSteps.map((step, idx) => {
                        let text = '';
                        if (typeof step === 'string') {
                            text = step.trim();
                        } else if (step && typeof step === 'object') {
                            text = (step.instruction_es || step.instruction_en || step.instruction || step.description || '').trim();
                        }
                        return {
                            id: step.id || `db_step_${idx + 1}`,
                            step_number: step.step_number || (idx + 1),
                            instruction: text,
                            checked: Boolean(step.checked || step.is_checked)
                        };
                    }).filter(s => s.instruction.length > 0);
                } else if (fullRecipe.ocr_raw_text) {
                    steps = this.parseStepsFromOcr(fullRecipe.ocr_raw_text);
                }

                // Preservar estado de checks si ya existía recipe_data previo
                if (task.recipe_data) {
                    if (Array.isArray(task.recipe_data.ingredients)) {
                        const prevIngMap = new Map(task.recipe_data.ingredients.map(i => [i.name, i.checked]));
                        ings.forEach(i => {
                            if (prevIngMap.has(i.name)) i.checked = prevIngMap.get(i.name);
                        });
                    }
                    if (Array.isArray(task.recipe_data.steps)) {
                        const prevStepMap = new Map(task.recipe_data.steps.map(s => [s.step_number, s.checked]));
                        steps.forEach(s => {
                            if (prevStepMap.has(s.step_number)) s.checked = prevStepMap.get(s.step_number);
                        });
                    }
                }

                task.recipe_data = {
                    id: fullRecipe.id,
                    greenTitle,
                    blackTitle,
                    description: fullRecipe.description_es || fullRecipe.description_en || fullRecipe.description || 'Recetario personal',
                    ingredients: ings,
                    steps: steps
                };

                this.saveCache();

                // Si la receta abierta coincide, refrescar contenido de inmediato
                if (this.activeTaskForRecipe && this.activeTaskForRecipe.id === task.id) {
                    this.activeTaskForRecipe = task;
                    this.renderRecipeViewContent(task, task.recipe_data);
                }

                if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                    window.supabaseClient
                        .from('prep_tasks')
                        .update({
                            recipe_data: task.recipe_data,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', task.id)
                        .then(() => {});
                }
            }
        }

        /** Abre la vista detallada de la receta vinculada */
        async openRecipeView(taskId) {
            const task = this.tasks.find(t => String(t.id) === String(taskId));
            if (!task) return;

            this.activeTaskForRecipe = task;

            const modal = document.getElementById('prepRecipeDetailModal');
            if (modal) {
                modal.style.display = 'block';
                document.body.style.overflow = 'hidden';
            }

            document.getElementById('prepLinkedTaskTitle').textContent = task.title;

            const recipe = task.recipe_data || (task.recipe_id && this.recipesCatalog[task.recipe_id] ? this.recipesCatalog[task.recipe_id] : null);
            const isCompletedForDate = this.isTaskCompletedForDate(task, this.selectedDate || this.getTodayDateString());
            if (task.is_daily && !isCompletedForDate && recipe) {
                if (Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0 && recipe.ingredients.every(i => i.checked)) {
                    recipe.ingredients.forEach(i => i.checked = false);
                }
                if (Array.isArray(recipe.steps) && recipe.steps.length > 0 && recipe.steps.every(s => s.checked)) {
                    recipe.steps.forEach(s => s.checked = false);
                }
            }
            const hasIngredients = recipe && Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0;
            const hasSteps = recipe && Array.isArray(recipe.steps);

            if (hasIngredients && hasSteps) {
                this.renderRecipeViewContent(task, recipe);
            } else {
                if (hasIngredients) {
                    this.renderRecipeViewContent(task, recipe);
                } else {
                    this.renderRecipeViewLoading(task, recipe);
                }
                await this.hydrateTaskRecipe(task);
                const updatedRecipe = task.recipe_data || (task.recipe_id && this.recipesCatalog[task.recipe_id] ? this.recipesCatalog[task.recipe_id] : this.recipesCatalog.beer_batter);
                this.renderRecipeViewContent(task, updatedRecipe);
            }
        }

        /** Renderiza el estado de carga mientras se obtienen los ingredientes y pasos */
        renderRecipeViewLoading(task, recipe) {
            const initialGreen = recipe?.greenTitle || task.title.split(' ')[0] || 'Receta';
            const initialBlack = recipe?.blackTitle || task.title.split(' ').slice(1).join(' ') || '';

            document.getElementById('prepRecipeTitleGreen').textContent = initialGreen;
            document.getElementById('prepRecipeTitleBlack').textContent = ' ' + initialBlack;
            document.getElementById('prepRecipeDescription').textContent = recipe?.description || 'Buscando ingredientes y pasos en la despensa...';
            document.getElementById('prepRecipeItemsCount').textContent = '...';
            const stepsCountEl = document.getElementById('prepRecipeStepsCount');
            if (stepsCountEl) stepsCountEl.textContent = '...';

            const listEl = document.getElementById('prepRecipeIngredientsList');
            if (listEl) {
                listEl.innerHTML = `
                    <div style="text-align: center; padding: 36px 16px; color: #71717A;">
                        <span class="material-symbols-outlined" style="font-size: 32px; color: #12B078; animation: spin 1s linear infinite; display: inline-block;">sync</span>
                        <div style="font-size: 13.5px; font-weight: 700; color: #18181B; margin-top: 8px;">Cargando ingredientes de la receta...</div>
                    </div>
                `;
            }
            const stepsListEl = document.getElementById('prepRecipeStepsList');
            if (stepsListEl) {
                stepsListEl.innerHTML = `
                    <div style="text-align: center; padding: 24px 16px; color: #71717A;">
                        <span class="material-symbols-outlined" style="font-size: 28px; color: #12B078; animation: spin 1s linear infinite; display: inline-block;">sync</span>
                        <div style="font-size: 13px; font-weight: 700; color: #18181B; margin-top: 8px;">Cargando pasos de preparación...</div>
                    </div>
                `;
            }
            const prog = document.getElementById('prepRecipeChecklistProgress');
            if (prog) prog.textContent = 'Cargando receta...';
        }

        /** Renderiza el contenido final de la receta vinculada (ingredientes y pasos) */
        renderRecipeViewContent(task, recipe) {
            if (!recipe) recipe = task.recipe_data || this.recipesCatalog.beer_batter;
            document.getElementById('prepRecipeTitleGreen').textContent = recipe.greenTitle || 'Receta';
            document.getElementById('prepRecipeTitleBlack').textContent = ' ' + (recipe.blackTitle || '');
            document.getElementById('prepRecipeDescription').textContent = recipe.description || 'Recetario personal';
            document.getElementById('prepRecipeItemsCount').textContent = `${recipe.ingredients?.length || 0} ITEMS`;

            this.renderRecipeIngredients();
            this.renderRecipeSteps();
        }

        /** Cierra la vista de receta */
        closeRecipeView() {
            const modal = document.getElementById('prepRecipeDetailModal');
            if (modal) {
                modal.style.display = 'none';
                document.body.style.overflow = '';
            }
            this.renderList();
        }

        /** Cambia las porciones dentro de la receta y re-calcula cantidades con soporte fraccional */
        changeRecipePortions(delta) {
            if (!this.activeTaskForRecipe) return;
            const fractionalSteps = [0.125, 0.25, 0.5, 0.75, 1];
            const current = this.activeTaskForRecipe.portions || 1;
            let next;

            if (delta > 0) {
                if (current < 1) {
                    next = fractionalSteps.find(s => s > current + 0.001) || 2;
                } else {
                    next = Math.min(50, Math.floor(current) + 1);
                }
            } else {
                if (current <= 1) {
                    next = [...fractionalSteps].reverse().find(s => s < current - 0.001) || 0.125;
                } else {
                    next = Math.ceil(current) - 1;
                }
            }

            this.activeTaskForRecipe.portions = next;
            this.renderRecipeIngredients();

            if (window.supabaseClient && !String(this.activeTaskForRecipe.id).startsWith('temp_')) {
                window.supabaseClient
                    .from('prep_tasks')
                    .update({
                        portions: next,
                        recipe_data: this.activeTaskForRecipe.recipe_data,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', this.activeTaskForRecipe.id)
                    .then(() => {});
            }
        }

        /** Renderiza los ingredientes con cantidades escaladas */
        renderRecipeIngredients() {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            if (!recipe || !Array.isArray(recipe.ingredients)) return;

            const multiplier = task.portions || 1;
            let mainDisplay = '';
            if (multiplier === 0.125) mainDisplay = '1/8';
            else if (multiplier === 0.25) mainDisplay = '1/4';
            else if (multiplier === 0.5) mainDisplay = '1/2';
            else if (multiplier === 0.75) mainDisplay = '3/4';
            else mainDisplay = multiplier % 1 === 0 ? multiplier.toString() : multiplier.toFixed(2).replace(/\.?0+$/, '');

            const portionValEl = document.getElementById('prepRecipePortionValue');
            const portionHintEl = document.getElementById('prepPortionScaleHint');
            const btnDec = document.getElementById('btnDecreaseTaskRecipe');
            const btnInc = document.getElementById('btnIncreaseTaskRecipe');

            if (portionValEl) {
                portionValEl.textContent = mainDisplay;
                if (multiplier < 1) {
                    portionValEl.style.color = '#e55b43';
                } else if (multiplier > 1) {
                    portionValEl.style.color = '#10B981';
                } else {
                    portionValEl.style.color = '#1B1B1F';
                }
            }

            if (btnDec) {
                btnDec.classList.toggle('active-halo', multiplier < 1);
            }
            if (btnInc) {
                btnInc.classList.toggle('active-halo', multiplier > 1);
            }

            if (portionHintEl) {
                if (multiplier === 1) {
                    portionHintEl.textContent = 'Receta original';
                    portionHintEl.style.color = '#6B7280';
                    portionHintEl.style.display = 'block';
                } else {
                    portionHintEl.textContent = '';
                    portionHintEl.style.display = 'none';
                }
            }

            const listEl = document.getElementById('prepRecipeIngredientsList');
            if (!listEl) return;

            if (recipe.ingredients.length === 0) {
                listEl.innerHTML = `
                    <div style="text-align: center; padding: 32px 16px; background: #F9FAFB; border-radius: 16px; border: 1px dashed #D1D5DB;">
                        <span class="material-symbols-outlined" style="font-size: 32px; color: #9CA3AF;">menu_book</span>
                        <div style="font-size: 13.5px; font-weight: 700; color: #374151; margin-top: 6px;">Esta receta no tiene lista de ingredientes</div>
                        <div style="font-size: 11.5px; color: #6B7280; margin-top: 2px;">Puedes presionar el botón "Listo" para marcar la actividad como completada.</div>
                    </div>
                `;
                const progressEl = document.getElementById('prepRecipeChecklistProgress');
                if (progressEl) progressEl.textContent = '0 ingredientes';
                return;
            }

            const isReduced = multiplier < 1;
            const isIncreased = multiplier > 1;
            const pillClass = isReduced ? 'qty-reduced' : (isIncreased ? 'qty-increased' : '');

            listEl.innerHTML = recipe.ingredients.map((ing, idx) => {
                let displayHtml = '';
                if (multiplier === 1) {
                    if (ing.baseAmount !== null && ing.baseAmount !== undefined) {
                        const formattedQty = (ing.baseAmount % 1 === 0) ? ing.baseAmount : parseFloat(ing.baseAmount.toFixed(2));
                        displayHtml = `${formattedQty} ${ing.unit || ''} ${ing.name}`.replace(/\s+/g, ' ').trim();
                    } else {
                        displayHtml = ing.name;
                    }
                } else {
                    if (ing.baseAmount !== null && ing.baseAmount !== undefined) {
                        const scaled = ing.baseAmount * multiplier;
                        const formattedQty = (scaled % 1 === 0) ? scaled : parseFloat(scaled.toFixed(2));
                        const qtyText = `${formattedQty} ${ing.unit || ''}`.trim();
                        displayHtml = `<span class="ingredient-qty-pill ${pillClass}">${qtyText}</span> <span class="ingredient-name-text">${ing.name}</span>`;
                    } else {
                        displayHtml = ing.name;
                    }
                }

                return `
                    <label style="display: flex; align-items: center; gap: 18px; cursor: pointer; user-select: none; padding: 4px 0;">
                        <input 
                            type="checkbox" 
                            class="circle-mint-checkbox" 
                            ${ing.checked ? 'checked' : ''} 
                            onchange="window.tasksManager.toggleIngredientCheck(${idx})"
                        >
                        <span style="font-size: 17px; font-weight: 600; color: ${ing.checked ? '#9CA3AF' : '#1F2937'}; ${ing.checked ? 'text-decoration: line-through;' : ''}">
                            ${displayHtml}
                        </span>
                    </label>
                `;
            }).join('');

            const checkedCount = recipe.ingredients.filter(i => i.checked).length;
            const totalCount = recipe.ingredients.length;
            this.updateRecipeProgressText();
        }

        /** Renderiza la lista de pasos de preparación */
        renderRecipeSteps() {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            const stepsListEl = document.getElementById('prepRecipeStepsList');
            const stepsCountEl = document.getElementById('prepRecipeStepsCount');
            if (!stepsListEl) return;

            const steps = (recipe && Array.isArray(recipe.steps)) ? recipe.steps : [];
            if (stepsCountEl) {
                stepsCountEl.textContent = `${steps.length} ${steps.length === 1 ? 'PASO' : 'PASOS'}`;
            }

            if (steps.length === 0) {
                stepsListEl.innerHTML = `
                    <div style="text-align: center; padding: 24px 16px; background: #F9FAFB; border-radius: 16px; border: 1px dashed #E5E7EB;">
                        <span class="material-symbols-outlined" style="font-size: 28px; color: #9CA3AF;">notes</span>
                        <div style="font-size: 13px; font-weight: 700; color: #4B5563; margin-top: 4px;">Esta receta no tiene pasos de preparación detallados</div>
                    </div>
                `;
                return;
            }

            stepsListEl.innerHTML = steps.map((step, idx) => {
                const isChecked = Boolean(step.checked);
                const instruction = (step.instruction || step.instruction_es || step.instruction_en || (typeof step === 'string' ? step : '')).trim();
                const num = step.step_number || (idx + 1);

                return `
                    <div 
                        class="m3-step-item m3-step-checkable ${isChecked ? 'step-done' : ''}" 
                        onclick="window.tasksManager.toggleStepCheck(${idx})"
                        style="
                            display: flex; 
                            gap: 16px; 
                            align-items: flex-start; 
                            cursor: pointer; 
                            padding: 10px 12px; 
                            border-radius: 16px; 
                            transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); 
                            user-select: none;
                            background: ${isChecked ? '#F9FAFB' : '#FFFFFF'};
                            border: 1px solid ${isChecked ? '#E5E7EB' : 'transparent'};
                        "
                        onmouseover="if (!${isChecked}) this.style.background='#F3F4F6';"
                        onmouseout="this.style.background='${isChecked ? '#F9FAFB' : '#FFFFFF'}';"
                    >
                        <div class="m3-step-badge" style="
                            width: 36px;
                            height: 36px;
                            min-width: 36px;
                            border-radius: 50%;
                            background: ${isChecked ? '#10B981' : '#12B078'};
                            color: #FFFFFF;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            flex-shrink: 0;
                            font-weight: 800;
                            font-size: 16px;
                            box-shadow: ${isChecked ? 'none' : '0 3px 10px rgba(18, 176, 120, 0.25)'};
                            transition: all 0.2s ease;
                        ">
                            ${isChecked ? `
                                <span class="material-symbols-outlined" style="font-size: 20px; color: #FFFFFF;">check</span>
                            ` : `
                                <span>${num}</span>
                            `}
                        </div>
                        <div style="
                            font-size: 15px;
                            line-height: 1.6;
                            font-weight: ${isChecked ? '500' : '600'};
                            color: ${isChecked ? '#9CA3AF' : '#1F2937'};
                            ${isChecked ? 'text-decoration: line-through;' : ''}
                            padding-top: 6px;
                            flex: 1;
                        ">
                            ${instruction}
                        </div>
                    </div>
                `;
            }).join('');
        }

        /** Actualiza el contador de progreso en la barra inferior (ingredientes y pasos) */
        updateRecipeProgressText() {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            const progressEl = document.getElementById('prepRecipeChecklistProgress');
            if (!progressEl || !recipe) return;

            const ings = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
            const steps = Array.isArray(recipe.steps) ? recipe.steps : [];

            const checkedIngs = ings.filter(i => i.checked).length;
            const checkedSteps = steps.filter(s => s.checked).length;

            if (steps.length > 0) {
                progressEl.textContent = `${checkedIngs}/${ings.length} ing. • ${checkedSteps}/${steps.length} pasos listos`;
            } else {
                progressEl.textContent = `${checkedIngs} de ${ings.length} ingredientes listos`;
            }
        }

        /** Alterna el check de un ingrediente en la vista de receta */
        toggleIngredientCheck(index) {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            if (!recipe || !recipe.ingredients || !recipe.ingredients[index]) return;

            recipe.ingredients[index].checked = !recipe.ingredients[index].checked;
            task.recipe_data = recipe;

            // Si todos los ingredientes están listos, marcar la tarea como completada automáticamente
            const allChecked = recipe.ingredients.every(i => i.checked);
            const targetDate = this.selectedDate || this.getTodayDateString();
            const todayStr = this.getTodayDateString();

            if (task.is_daily) {
                if (!Array.isArray(task.completed_dates)) {
                    task.completed_dates = Array.isArray(task.recipe_data?.completed_dates)
                        ? [...task.recipe_data.completed_dates]
                        : (task.completed ? [todayStr] : []);
                }
                if (allChecked) {
                    if (!task.completed_dates.includes(targetDate)) {
                        task.completed_dates.push(targetDate);
                    }
                    if (targetDate === todayStr) task.completed = true;
                    this.notify(`¡Todos los ingredientes de ${recipe.greenTitle} ${recipe.blackTitle} listos!`, 'success');
                } else {
                    task.completed_dates = task.completed_dates.filter(d => d !== targetDate);
                    if (targetDate === todayStr) task.completed = false;
                }
                if (!task.recipe_data || typeof task.recipe_data !== 'object') {
                    task.recipe_data = {};
                }
                task.recipe_data.completed_dates = [...task.completed_dates];
            } else {
                task.completed = allChecked;
                if (allChecked) {
                    this.notify(`¡Todos los ingredientes de ${recipe.greenTitle} ${recipe.blackTitle} listos!`, 'success');
                }
            }

            this.saveCache();
            this.renderRecipeIngredients();
            this.updateRecipeProgressText();

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                const updatePayload = {
                    recipe_data: recipe,
                    completed: task.completed,
                    updated_at: new Date().toISOString()
                };
                if (task.is_daily) {
                    updatePayload.completed_dates = task.completed_dates || [];
                }
                window.supabaseClient
                    .from('prep_tasks')
                    .update(updatePayload)
                    .eq('id', task.id)
                    .then(() => {});
            }
        }

        /** Alterna el check de un paso en la vista de receta */
        toggleStepCheck(index) {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            if (!recipe || !recipe.steps || !recipe.steps[index]) return;

            recipe.steps[index].checked = !recipe.steps[index].checked;
            task.recipe_data = recipe;

            this.saveCache();
            this.renderRecipeSteps();
            this.updateRecipeProgressText();

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                const updatePayload = {
                    recipe_data: recipe,
                    completed: task.completed,
                    updated_at: new Date().toISOString()
                };
                if (task.is_daily) {
                    updatePayload.completed_dates = task.completed_dates || [];
                }
                window.supabaseClient
                    .from('prep_tasks')
                    .update(updatePayload)
                    .eq('id', task.id)
                    .then(() => {});
            }
        }

        /** Marca todos los ingredientes de la receta activa como listos */
        checkAllRecipeIngredients() {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            if (!recipe || !recipe.ingredients || recipe.ingredients.length === 0) return;

            const allChecked = recipe.ingredients.every(i => i.checked);
            recipe.ingredients.forEach(i => i.checked = !allChecked);
            task.recipe_data = recipe;

            const targetDate = this.selectedDate || this.getTodayDateString();
            const todayStr = this.getTodayDateString();

            if (task.is_daily) {
                if (!Array.isArray(task.completed_dates)) {
                    task.completed_dates = Array.isArray(task.recipe_data?.completed_dates)
                        ? [...task.recipe_data.completed_dates]
                        : (task.completed ? [todayStr] : []);
                }
                if (!allChecked) {
                    if (!task.completed_dates.includes(targetDate)) {
                        task.completed_dates.push(targetDate);
                    }
                    if (targetDate === todayStr) task.completed = true;
                }
                task.recipe_data.completed_dates = [...task.completed_dates];
            } else {
                task.completed = !allChecked;
            }

            this.saveCache();
            this.renderRecipeIngredients();
            this.updateRecipeProgressText();
            this.notify(allChecked ? 'Ingredientes desmarcados' : 'Todos los ingredientes listos');

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                const updatePayload = {
                    recipe_data: recipe,
                    completed: task.completed,
                    updated_at: new Date().toISOString()
                };
                if (task.is_daily) {
                    updatePayload.completed_dates = task.completed_dates || [];
                }
                window.supabaseClient
                    .from('prep_tasks')
                    .update(updatePayload)
                    .eq('id', task.id)
                    .then(() => {});
            }
        }

        /** Marca o desmarca todos los pasos de la receta activa */
        checkAllRecipeSteps() {
            if (!this.activeTaskForRecipe) return;
            const task = this.activeTaskForRecipe;
            const recipe = task.recipe_data || (task.recipe_id ? this.recipesCatalog[task.recipe_id] : null);
            if (!recipe || !recipe.steps || recipe.steps.length === 0) return;

            const allChecked = recipe.steps.every(s => s.checked);
            recipe.steps.forEach(s => s.checked = !allChecked);
            task.recipe_data = recipe;

            this.saveCache();
            this.renderRecipeSteps();
            this.updateRecipeProgressText();
            this.notify(allChecked ? 'Pasos desmarcados' : 'Todos los pasos completados');

            if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                const updatePayload = {
                    recipe_data: recipe,
                    completed: task.completed,
                    updated_at: new Date().toISOString()
                };
                if (task.is_daily) {
                    updatePayload.completed_dates = task.completed_dates || [];
                }
                window.supabaseClient
                    .from('prep_tasks')
                    .update(updatePayload)
                    .eq('id', task.id)
                    .then(() => {});
            }
        }

        /** Termina la preparación desde la vista de receta y vuelve al To-Do */
        completeTaskFromRecipe() {
            if (this.activeTaskForRecipe) {
                const task = this.activeTaskForRecipe;
                const targetDate = this.selectedDate || this.getTodayDateString();
                const todayStr = this.getTodayDateString();

                if (task.is_daily) {
                    if (!Array.isArray(task.completed_dates)) {
                        task.completed_dates = Array.isArray(task.recipe_data?.completed_dates)
                            ? [...task.recipe_data.completed_dates]
                            : (task.completed ? [todayStr] : []);
                    }
                    if (!task.completed_dates.includes(targetDate)) {
                        task.completed_dates.push(targetDate);
                    }
                    if (targetDate === todayStr) task.completed = true;
                } else {
                    task.completed = true;
                }

                if (task.recipe_data?.ingredients) {
                    task.recipe_data.ingredients.forEach(i => i.checked = true);
                }
                if (task.recipe_data?.steps) {
                    task.recipe_data.steps.forEach(s => s.checked = true);
                }
                if (task.recipe_data) {
                    task.recipe_data.completed_dates = task.completed_dates || [];
                }
                this.saveCache();

                if (window.supabaseClient && !String(task.id).startsWith('temp_')) {
                    const updatePayload = {
                        completed: task.completed,
                        recipe_data: task.recipe_data,
                        updated_at: new Date().toISOString()
                    };
                    if (task.is_daily) {
                        updatePayload.completed_dates = task.completed_dates || [];
                    }
                    window.supabaseClient
                        .from('prep_tasks')
                        .update(updatePayload)
                        .eq('id', task.id)
                        .then(() => {});
                }
            }
            this.closeRecipeView();
            this.notify('¡Prep completado en tu To-Do diario!', 'success');
        }

        /** Alterna favorito en receta */
        toggleFavoriteRecipe() {
            const btn = document.getElementById('prepFavBtn')?.querySelector('span');
            if (btn) {
                const isFav = btn.style.fontVariationSettings?.includes("'FILL' 1");
                btn.style.fontVariationSettings = isFav ? "'FILL' 0" : "'FILL' 1";
                this.notify(isFav ? 'Quitada de Favoritos' : 'Guardada en Favoritos');
            }
        }
    }

    // Instancia global disponible en window
    window.tasksManager = new TasksManager();
    window.sendTrailTest = () => {
        if (window.tasksManager) {
            window.tasksManager.sendTrailNotification(false);
        }
    };
})();


// Resize handler responsivo para carrusel de tareas
if (typeof window !== 'undefined' && !window.tasks_date_carousel_resize_handler) {
    window.tasks_date_carousel_resize_handler = true;
    window.addEventListener('resize', () => {
        const isMob = window.innerWidth <= 768;
        const wrapper = document.querySelector('.tasks-date-carousel-wrapper');
        const carousel = document.getElementById('tasksDateCarousel');
        const arrows = document.querySelectorAll('.tasks-carousel-arrow');
        if (wrapper && carousel) {
            if (isMob) {
                wrapper.style.padding = '0';
                wrapper.style.justifyContent = 'flex-start';
                carousel.style.maxWidth = '100%';
                carousel.style.width = '100%';
                carousel.style.flex = '1 1 100%';
                carousel.style.margin = '0';
                carousel.style.padding = '6px 4px 14px 4px';
                arrows.forEach(a => a.style.display = 'none');
            } else {
                wrapper.style.padding = '0 12px';
                wrapper.style.justifyContent = 'space-between';
                carousel.style.maxWidth = 'min(802px, calc(100% - 104px))';
                carousel.style.width = '802px';
                carousel.style.flex = '0 1 802px';
                carousel.style.margin = '0 16px';
                carousel.style.padding = '6px 8px 14px 8px';
                arrows.forEach(a => a.style.display = 'flex');
            }
        }
    });
}
