// js/utils.js
// Funciones helper y de UI

// ─── Estilos globales del Toast (inyectados una vez) ──────────────────
(function injectToastCSS() {
    if (document.getElementById('__toast-global-styles')) return;
    const style = document.createElement('style');
    style.id = '__toast-global-styles';
    style.textContent = `
        .toast-container {
            position: fixed;
            bottom: 24px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 99999;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            pointer-events: none;
        }
        .toast {
            display: flex;
            align-items: center;
            gap: 10px;
            background: #ffffff;
            color: #111827;
            border-radius: 14px;
            padding: 12px 20px;
            font-size: 14px;
            font-weight: 600;
            font-family: inherit;
            box-shadow: 0 4px 20px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.08);
            min-width: 220px;
            max-width: 360px;
            border: 1.5px solid rgba(16, 185, 129, 0.18);
            pointer-events: auto;
            animation: toastIn 0.3s cubic-bezier(0.34,1.56,0.64,1) forwards;
        }
        .toast .material-symbols-outlined {
            font-size: 20px;
            flex-shrink: 0;
            color: #10B981;
        }
        .toast-error .material-symbols-outlined {
            color: #EF4444;
        }
        .toast-error {
            color: #111827;
            border-color: rgba(239, 68, 68, 0.2);
        }
        .toast-info .material-symbols-outlined {
            color: #10B981;
        }
        .toast-info {
            color: #111827;
        }
        .toast-message {
            flex: 1;
            line-height: 1.4;
        }
        .slide-out {
            animation: toastOut 0.3s ease forwards !important;
        }
        @keyframes toastIn {
            from { opacity: 0; transform: translateY(16px) scale(0.95); }
            to   { opacity: 1; transform: translateY(0)   scale(1);    }
        }
        @keyframes toastOut {
            from { opacity: 1; transform: translateY(0)   scale(1);    }
            to   { opacity: 0; transform: translateY(8px)  scale(0.95); }
        }
    `;
    document.head.appendChild(style);
})();

/**
 * Muestra una notificación toast
 */
window.showToast = (message, type = 'info') => {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'toast-container';
        document.body.appendChild(toastContainer);
    } else {
        // Limpiar toasts previos para evitar mensajes dobles o apilados
        toastContainer.innerHTML = '';
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="material-symbols-outlined">
            ${type === 'error' ? 'error' : type === 'success' ? 'check_circle' : 'info'}
        </span>
        <span class="toast-message">${message}</span>
    `;

    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('slide-out');
        setTimeout(() => toast.remove(), 400);
    }, 3000);
};

/**
 * Muestra un Snackbar / Toast interactivo con botones de acción (Confirmar / Cancelar)
 */
window.showActionToast = ({
    message,
    actionText = 'Confirmar',
    cancelText = 'Cancelar',
    type = 'info',
    actionColor = '#EF4444',
    onConfirm = () => {},
    onCancel = () => {}
}) => {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'toast-container';
        document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type} toast-actionable`;
    toast.style.cssText = `
        max-width: 460px;
        width: min(460px, calc(100vw - 32px));
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        background: #FFFFFF;
        border-radius: 18px;
        padding: 16px 18px 14px 18px;
        box-shadow: 0 14px 38px rgba(0,0,0,0.18), 0 3px 10px rgba(0,0,0,0.06);
        border: 1px solid rgba(0,0,0,0.08);
        box-sizing: border-box;
    `;
    
    toast.innerHTML = `
        <div style="display: flex; align-items: flex-start; gap: 12px; width: 100%;">
            <span class="material-symbols-outlined" style="color: ${actionColor}; font-size: 24px; flex-shrink: 0; margin-top: 1px;">
                ${type === 'error' ? 'delete_sweep' : type === 'success' ? 'check_circle' : 'info'}
            </span>
            <div class="toast-message" style="font-size: 14px; font-weight: 600; color: #1F2937; line-height: 1.45; flex: 1;">
                ${message}
            </div>
        </div>
        <div style="display: flex; gap: 10px; align-items: center; justify-content: flex-end; width: 100%; border-top: 1px solid #F1F5F9; padding-top: 10px; margin-top: 2px;">
            <button type="button" class="toast-btn-cancel" style="background: transparent; border: 1px solid #E2E8F0; font-size: 13px; font-weight: 600; color: #64748B; cursor: pointer; padding: 7px 16px; border-radius: 10px; transition: all 0.2s;"
                onmouseover="this.style.background='#F8FAFC'"
                onmouseout="this.style.background='transparent'">
                ${cancelText}
            </button>
            <button type="button" class="toast-btn-action" style="background: ${actionColor}; color: white; border: none; font-size: 13px; font-weight: 700; cursor: pointer; padding: 7px 18px; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.15); transition: opacity 0.2s;"
                onmouseover="this.style.opacity='0.9'"
                onmouseout="this.style.opacity='1'">
                ${actionText}
            </button>
        </div>
    `;

    const closeToast = () => {
        toast.classList.add('slide-out');
        setTimeout(() => toast.remove(), 300);
    };

    toast.querySelector('.toast-btn-action').addEventListener('click', async (e) => {
        e.stopPropagation();
        closeToast();
        await onConfirm();
    });

    toast.querySelector('.toast-btn-cancel').addEventListener('click', (e) => {
        e.stopPropagation();
        closeToast();
        onCancel();
    });

    toastContainer.appendChild(toast);
};


/**
 * Maneja el estado de carga de un botón
 */
window.setButtonLoading = (btn, isLoading, text) => {
    if (!btn) return;
    if (isLoading) {
        btn.disabled = true;
        btn.dataset.originalText = btn.innerHTML;
        btn.innerHTML = `<div class="spinner-sm"></div> ${text || 'Cargando...'}`;
    } else {
        btn.disabled = false;
        btn.innerHTML = btn.dataset.originalText || text;
    }
};

/**
 * Formatea una fecha
 */
window.formatDate = (dateString) => {
    const lang = (window.i18n && window.i18n.getLang()) || 'es';
    const locale = lang === 'en' ? 'en-US' : 'es-ES';
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(locale, options);
};

// Exportar como objeto utils para retrocompatibilidad
window.utils = {
    showToast: window.showToast,
    setButtonLoading: window.setButtonLoading,
    formatDate: window.formatDate
};

/**
 * Muestra el Snackbar M3 Premium
 */
window.showSnackbar = (message, duration = 4000) => {
    let snackbar = document.getElementById('global-snackbar');
    if (!snackbar) {
        snackbar = document.createElement('div');
        snackbar.id = 'global-snackbar';
        snackbar.className = 'snackbar-m3';
        snackbar.innerHTML = `
            <div class="snackbar-header-row">
                <div class="snackbar-content">
                    <span class="material-symbols-outlined icon">info</span>
                    <span class="message"></span>
                </div>
                <button class="btn-icon-m3 snackbar-close-btn" aria-label="Cerrar">
                    <span class="material-symbols-outlined" style="font-size:20px;">close</span>
                </button>
            </div>
            <div class="snackbar-actions" style="display: none;"></div>
        `;
        document.body.appendChild(snackbar);
    }

    const messageEl = snackbar.querySelector('.message');
    if (messageEl) messageEl.textContent = message;

    // Limpiar acciones previas
    const actionsEl = snackbar.querySelector('.snackbar-actions');
    if (actionsEl) {
        actionsEl.innerHTML = '';
        actionsEl.style.display = 'none';
    }

    const closeBtn = snackbar.querySelector('.snackbar-close-btn');
    if (closeBtn) closeBtn.onclick = () => snackbar.classList.remove('active');

    // Forzar reinicio de clase active para animar de nuevo si ya estaba visible
    snackbar.classList.remove('active');
    void snackbar.offsetWidth; // Trigger reflow
    snackbar.classList.add('active');

    if (duration > 0) {
        if (snackbar._timeout) clearTimeout(snackbar._timeout);
        snackbar._timeout = setTimeout(() => {
            snackbar.classList.remove('active');
        }, duration);
    }
};

/**
 * Muestra un Snackbar con un botón de acción en la fila inferior
 */
window.showActionSnackbar = (message, actionText, onAction, options = {}) => {
    // Eliminar cualquier snackbar anterior del DOM para evitar residuos
    const old = document.getElementById('global-snackbar');
    if (old) {
        if (old._timeout) clearTimeout(old._timeout);
        old.remove();
    }

    // Detectar si la acción es destructiva / eliminar
    const cleanAction = (actionText || '').trim();
    const isDestructive = (options && (options.isDestructive || options.type === 'error' || options.type === 'danger')) ||
        /^(eliminar|delete|borrar|remove)/i.test(cleanAction) ||
        (document.body && document.body.classList.contains('selection-mode-active'));

    // Crear snackbar fresco en el DOM con layout de mensaje independiente debajo de la cabecera
    const snackbar = document.createElement('div');
    snackbar.id = 'global-snackbar';
    snackbar.className = 'snackbar-m3 snackbar-action-mode' + (isDestructive ? ' snackbar-destructive' : '');
    snackbar.innerHTML = `
        <div class="snackbar-header-row">
            <button class="btn-icon-m3 snackbar-close-btn" aria-label="Cerrar" style="${isDestructive ? 'color: var(--error, #EF4444);' : ''}">
                <span class="material-symbols-outlined" style="font-size:20px;">close</span>
            </button>
        </div>
        <div class="snackbar-content">
            <span class="message" style="${isDestructive ? 'color: #1F2937;' : ''}"></span>
        </div>
        <div class="snackbar-actions"></div>
    `;
    document.body.appendChild(snackbar);

    const messageEl = snackbar.querySelector('.message');
    if (messageEl) messageEl.textContent = message;

    const actionsEl = snackbar.querySelector('.snackbar-actions');
    actionsEl.style.display = 'flex';

    // Función de cierre definitivo: quita clase Y elimina del DOM
    const closeSnackbar = () => {
        if (snackbar._timeout) clearTimeout(snackbar._timeout);
        snackbar.classList.remove('active');
        setTimeout(() => {
            if (snackbar.parentNode) snackbar.remove();
        }, 400);
    };

    // Botón X de cierre
    const closeBtn = snackbar.querySelector('.snackbar-close-btn');
    if (closeBtn) closeBtn.onclick = () => closeSnackbar();

    // Botón de acción principal abajo (ELIMINAR, ACEPTAR, etc.)
    const btn = document.createElement('button');
    btn.className = 'snackbar-btn' + (isDestructive ? ' snackbar-btn-danger' : '');
    btn.textContent = actionText;
    if (isDestructive) {
        btn.setAttribute('data-action', 'delete');
        btn.style.color = 'var(--error, #EF4444)';
    }
    btn.onclick = (e) => {
        if (e) e.preventDefault();
        closeSnackbar();
        if (onAction) onAction();
    };
    actionsEl.appendChild(btn);

    // Forzar reflow y mostrar
    void snackbar.offsetWidth;
    snackbar.classList.add('active');

    // Auto-cierre de seguridad tras 15 segundos
    snackbar._timeout = setTimeout(() => closeSnackbar(), 15000);
};

/**
 * Formatea una cantidad decimal a una fracción legible (ej: 0.5 -> 1/2)
 * Soporta números mixtos (ej: 1.5 -> 1 1/2)
 */
window.utils = window.utils || {};

window.utils.formatQuantity = (value) => {
    if (value === null || value === undefined || value === '') return '';
    const num = parseFloat(value);
    if (isNaN(num)) return value;

    // Si es entero, devolver tal cual
    if (Number.isInteger(num)) return num.toString();

    // Mostrar números decimales limpios sin fracciones (ej: 37.5 en vez de 37 1/2)
    return parseFloat(num.toFixed(3)).toString();
};

/**
 * Formatea cantidades según la unidad:
 * - Para g, kg, ml, l (y variantes métricas): muestra decimal exacto, SIN redondear y SIN fracciones (ej: 18.75 g, 68.75 g).
 * - Para cup, tbsp, tsp, piezas o sin unidad: usa fracciones (1/2, 1/4, etc.).
 */
window.utils.formatAmount = (value, unit = '') => {
    if (value === null || value === undefined || value === '') return '';
    const num = typeof value === 'number' ? value : parseFloat(value);
    if (isNaN(num)) return value.toString();

    if (Number.isInteger(num)) return num.toString();

    // Siempre retornar decimal limpio sin fracciones (ej: 37.5, 0.125)
    return parseFloat(num.toFixed(3)).toString();
};

/**
 * Convierte cualquier formato de número (fracción, mixto, decimal) a un float puro.
 */
window.utils.parseToDecimal = (str) => {
    if (!str) return null;
    let cleanStr = str.toString().replace(',', '.').trim();

    // Caso fracción mixta: "1 1/2"
    if (cleanStr.includes(' ') && cleanStr.includes('/')) {
        const parts = cleanStr.split(/\s+/);
        const integerPart = parseFloat(parts[0]);
        const fractionParts = parts[1].split('/');
        if (fractionParts.length === 2) {
            return integerPart + (parseFloat(fractionParts[0]) / parseFloat(fractionParts[1]));
        }
    }

    // Caso fracción simple: "1/2"
    if (cleanStr.includes('/')) {
        const parts = cleanStr.split('/');
        if (parts.length === 2) {
            return parseFloat(parts[0]) / parseFloat(parts[1]);
        }
    }

    const val = parseFloat(cleanStr);
    return isNaN(val) ? null : val;
};

/**
 * Escala todos los números encontrados en una cadena de texto.
 * Ideal para cuando la cantidad está mezclada en el nombre del ingrediente.
 */
window.utils.scaleText = (text, scale) => {
    if (!text || scale === 1) return text;

    // Regex mejorado: 
    // 1. Fracciones mixtas: "1 1/2"
    // 2. Fracciones simples: "1/2"
    // 3. Decimales: "1.5" o "1,5"
    // 4. Números enteros (incluso si están pegados a letras como "125g")
    const regex = /(\d+\s+\d+\/\d+|\d+\/\d+|\d+[\.,]\d+|\d+)/g;

    return text.replace(regex, (match, p1, offset, fullString) => {
        // Evitar escalar números que parecen ser parte de una versión o identificador
        // Si el número está precedido por una letra (ej: v46), no lo escalamos.
        const prevChar = offset > 0 ? fullString[offset - 1] : '';
        if (/[a-zA-Z]/.test(prevChar)) {
            return match;
        }

        const val = window.utils.parseToDecimal(match);
        if (val === null) return match;

        const scaled = val * scale;

        // Si el número es grande (> 10), redondear para evitar decimales extraños en gramos/ml
        if (val >= 10) {
            return Math.round(scaled).toString();
        }
        return window.utils.formatQuantity(scaled);
    });
};


/**
 * Genera el markup oficial de Material 3 Expressive: Contained Loading Indicator
 */
window.utils.getContainedLoaderHtml = (text, i18nKey = 'loadingRecipes') => {
    let defaultLabel = 'Cargando recetas...';
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const currentView = (window.dashboard && window.dashboard.currentView) || urlParams.get('view') || localStorage.getItem('recipe_pantry_current_view') || 'recipes';
        const hasSupplier = Boolean(urlParams.get('supplier') || (window.suppliersManager && window.suppliersManager.selectedSupplierDetailId));
        const isEn = window.i18n && window.i18n.getLang && window.i18n.getLang() === 'en';

        if (currentView === 'suppliers') {
            defaultLabel = hasSupplier 
                ? (isEn ? 'Loading supplier...' : 'Cargando proveedor...') 
                : (isEn ? 'Loading suppliers...' : 'Cargando proveedores...');
        } else if (currentView === 'menu') {
            defaultLabel = isEn ? 'Loading menu...' : 'Cargando menú...';
        } else if (currentView === 'tasks') {
            defaultLabel = isEn ? 'Loading to-do...' : 'Cargando por hacer...';
        } else if (currentView === 'favorites') {
            defaultLabel = isEn ? 'Loading favorites...' : 'Cargando favoritos...';
        } else if (currentView === 'shared') {
            defaultLabel = isEn ? 'Loading shared...' : 'Cargando compartidas...';
        } else if (currentView === 'allergens') {
            defaultLabel = isEn ? 'Loading allergens...' : 'Cargando alérgenos...';
        } else if (currentView === 'help' || currentView === 'settings') {
            defaultLabel = isEn ? 'Loading settings...' : 'Cargando ajustes...';
        } else {
            defaultLabel = isEn ? 'Loading recipes...' : 'Cargando recetas...';
        }
    } catch (e) {}

    const label = text || defaultLabel;
    const i18nAttr = i18nKey ? ` data-i18n="${i18nKey}"` : '';
    let currentVariant = 'generic';
    try {
        const viewParam = (new URLSearchParams(window.location.search).get('view') || '').toLowerCase();
        if (viewParam === 'suppliers') currentVariant = 'suppliers';
        else if (viewParam === 'notes' || viewParam === 'notas') currentVariant = 'notes';
        else if (viewParam === 'tasks') currentVariant = 'tasks';
        else if (viewParam === 'recipes' || viewParam === 'favorites' || viewParam === 'shared' || !viewParam) currentVariant = 'recipes';
    } catch (e) {}

    return `
        <div class="m3-skeleton-wrapper" role="status" aria-live="polite" aria-label="${label}">
            ${window.utils.getSkeletonHtml(currentVariant, currentVariant === 'recipes' ? 6 : 5)}
            <span class="sr-only"${i18nAttr}>${label}</span>
        </div>
    `;
};
window.getContainedLoaderHtml = window.utils.getContainedLoaderHtml;

/**
 * Generador global de Skeleton Loaders (Material 3 Expressive - Stable Layouts)
 * Ref: https://m3.material.io/styles/motion/transitions/applying-transitions
 */
window.utils.getSkeletonHtml = function(variant = 'recipes', count = 6) {
    const safeCount = Math.max(1, Math.min(12, parseInt(count, 10) || 6));
    const items = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');

    if (variant === 'metrics') {
        return items(3, () => `
            <div class="m3-skeleton-metric-card">
                <div class="m3-skeleton m3-skeleton-title" style="width: 44%; margin: 0 auto 8px auto;"></div>
                <div class="m3-skeleton m3-skeleton-text" style="width: 72%; margin: 0 auto;"></div>
            </div>
        `);
    }

    if (variant === 'suppliers') {
        return `
            <div class="m3-skeleton-list" aria-hidden="true">
                ${items(safeCount, () => `
                    <div class="m3-skeleton-row">
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 48px; height: 48px;"></div>
                        <div class="m3-skeleton-row-body">
                            <div class="m3-skeleton m3-skeleton-title" style="width: 52%;"></div>
                            <div class="m3-skeleton m3-skeleton-pill" style="width: 118px; height: 22px; margin-top: 8px;"></div>
                        </div>
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 28px; height: 28px;"></div>
                    </div>
                `)}
            </div>
        `;
    }

    if (variant === 'products') {
        return `
            <div class="m3-skeleton-list" aria-hidden="true">
                ${items(safeCount, () => `
                    <div class="m3-skeleton-row">
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 48px; height: 48px;"></div>
                        <div class="m3-skeleton-row-body">
                            <div class="m3-skeleton m3-skeleton-text" style="width: 68%; height: 15px;"></div>
                            <div class="m3-skeleton m3-skeleton-text" style="width: 42%; height: 12px; margin-top: 8px;"></div>
                        </div>
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 24px; height: 24px;"></div>
                    </div>
                `)}
            </div>
        `;
    }

    if (variant === 'users') {
        return `
            <div class="m3-skeleton-list" aria-hidden="true">
                ${items(safeCount, () => `
                    <div class="m3-skeleton-row">
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 44px; height: 44px;"></div>
                        <div class="m3-skeleton-row-body">
                            <div class="m3-skeleton m3-skeleton-text" style="width: 45%; height: 15px;"></div>
                            <div class="m3-skeleton m3-skeleton-text" style="width: 62%; height: 12px; margin-top: 6px;"></div>
                        </div>
                        <div class="m3-skeleton m3-skeleton-pill" style="width: 72px; height: 26px;"></div>
                    </div>
                `)}
            </div>
        `;
    }

    if (variant === 'notes' || variant === 'tasks') {
        return `
            <div class="m3-skeleton-list" aria-hidden="true">
                ${items(safeCount, (i) => `
                    <div class="m3-skeleton-card">
                        <div class="m3-skeleton m3-skeleton-title" style="width: ${55 + (i % 3) * 12}%;"></div>
                        <div class="m3-skeleton m3-skeleton-text" style="width: 90%; margin-top: 10px;"></div>
                        <div class="m3-skeleton m3-skeleton-text" style="width: ${65 + (i % 2) * 18}%; margin-top: 6px;"></div>
                    </div>
                `)}
            </div>
        `;
    }

    if (variant === 'generic') {
        return `
            <div class="m3-skeleton-generic" aria-hidden="true">
                <div class="m3-skeleton m3-skeleton-hero"></div>
                <div class="m3-skeleton m3-skeleton-title" style="width: 60%; margin-top: 16px;"></div>
                <div class="m3-skeleton m3-skeleton-text" style="width: 85%; margin-top: 10px;"></div>
                <div style="display: flex; gap: 10px; margin-top: 14px;">
                    <div class="m3-skeleton m3-skeleton-pill" style="width: 96px; height: 32px;"></div>
                    <div class="m3-skeleton m3-skeleton-pill" style="width: 120px; height: 32px;"></div>
                </div>
            </div>
        `;
    }

    // Default: 'recipes' grid (matches RecipePantry dashboard card layout)
    return `
        <div class="m3-skeleton-recipes-grid" aria-hidden="true">
            ${items(safeCount, (i) => `
                <div class="m3-skeleton-recipe-card">
                    <div class="m3-skeleton-recipe-head">
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 38px; height: 38px;"></div>
                        <div class="m3-skeleton m3-skeleton-title" style="width: ${52 + (i % 3) * 12}%;"></div>
                    </div>
                    <div class="m3-skeleton m3-skeleton-text" style="width: 88%; margin-top: 12px;"></div>
                    <div class="m3-skeleton m3-skeleton-text" style="width: ${56 + (i % 2) * 20}%; margin-top: 8px;"></div>
                    <div class="m3-skeleton-recipe-foot">
                        <div class="m3-skeleton m3-skeleton-pill" style="width: 82px; height: 24px;"></div>
                        <div class="m3-skeleton m3-skeleton-circle" style="width: 28px; height: 28px;"></div>
                    </div>
                </div>
            `)}
        </div>
    `;
};
window.getSkeletonHtml = window.utils.getSkeletonHtml;

/**
 * Detector universal de subtítulos / secciones de recetas (ej. "1. DOUGH (MASA):", "2. TOPPING / CRUST:")
 */
window.utils.isSubrecipeItem = function(ing) {
    if (!ing) return false;
    const isEn = window.i18n && window.i18n.getLang() === 'en';
    const unit = (typeof ing === 'object' ? (isEn ? (ing.unit_en || ing.unit_es) : ing.unit_es) : '') || '';
    const name = (typeof ing === 'string' ? ing : (isEn ? (ing.name_en || ing.name_es) : ing.name_es) || ing.nombre || ing.name) || '';
    const qty = typeof ing === 'object' && ing.quantity !== undefined && ing.quantity !== null && String(ing.quantity).trim() !== 'null' && String(ing.quantity).trim() !== 'undefined'
        ? String(ing.quantity).trim()
        : (typeof ing === 'object' && ing.cantidad !== undefined && ing.cantidad !== null ? String(ing.cantidad).trim() : '');

    // Si tiene cantidad numérica mayor a 0, es un ingrediente regular
    if (qty && parseFloat(qty) > 0) return false;

    const text = `${unit} ${name}`.replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) return false;

    // Si el texto empieza con un número (ej. "10 cloves garlic", "5 Bayleave", "2 eggs", "500g sugar"):
    // En gastronomía un número inicial indica cantidad de ingrediente, NUNCA subtítulo
    // a menos que termine explícitamente en dos puntos (":") o sea una sección enumerada tipo "1. DOUGH (MASA):"
    const startsWithNumber = /^[-*#(\[\s]*\d+/i.test(text);
    if (startsWithNumber) {
        const isExplicitSection = /^[-*#(\[\s]*(?:sub-?receta|sub-?recipe|secci[oó]n|section|parte|part|fase|phase)\b/i.test(text);
        const endsInColon = /:\s*$/.test(text);
        const hasSubrecipeKeywords = /\b(dredge|dip|sauce|glaze|marinade|topping|filling|batter|crust|rub|frosting|dressing|syrup|dough|salsa|relleno|masa|adobo|cobertura|marinado|crema|base)\b/i.test(text);

        if (isExplicitSection) return true;
        if (/^[-*#(\[\s]*\d+[\.\)]\s+/i.test(text) && (endsInColon || hasSubrecipeKeywords)) return true;
        if (endsInColon && !/^\d+\s*(?:g|kg|ml|l|oz|lb|tbsp|tsp|cup|clove|bayleave|bay\s*leaf|diente|pz|ud)\b/i.test(text)) return true;

        return false;
    }

    // Flag explícito si viene marcado por OCR o parser IA (pero nunca si empieza con número como los ingredientes regulares)
    if (typeof ing === 'object' && (ing.es_subtitulo || ing.is_header || ing.is_subtitle || ing.is_section)) {
        return true;
    }

    // 1. Empieza con For, Para, To serve, Para servir, etc.
    if (/^[-*#(\[\s]*(for\b|para\b|to serve\b|para servir\b)/i.test(text)) return true;

    // 2. Encabezado de sección explícito (ej. "Subreceta 1:", "Section A:", "Paso 1:")
    if (/^[-*#(\[\s]*(?:sub-?receta|sub-?recipe|secci[oó]n|section|parte|part|fase|phase)\b/i.test(text)) return true;

    // 3. Termina con dos puntos (ej. "Dough (Masa):", "Topping / Crust:", "Salsa:")
    if (/^[-*#(\[\s]*[^:]{2,80}:\s*(\([^)]+\))?$/.test(text)) return true;

    // 4. Contiene palabras clave de sub-recetas Y termina con dos puntos
    if (/\b(dredge|dip|sauce|glaze|marinade|topping|filling|batter|crust|rub|frosting|dressing|syrup|dough|salsa|relleno|masa|adobo|cobertura|marinado|crema|base)\b/i.test(text) && /:\s*$/.test(text)) return true;

    // 5. Indicador de lote o multiplicador para sub-receta (ej. '(6 x for 10kg chicken)')
    if (/\(\s*\d+\s*x\s+(?:for|para)\b/i.test(text)) return true;

    return false;
};
window.isSubrecipeItem = window.utils.isSubrecipeItem;

console.log('✅ Utilidades inicializadas (v141 - Subrecetas y Secciones)');
