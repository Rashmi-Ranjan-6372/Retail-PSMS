const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = `${(configuredApiUrl || "http://127.0.0.1:8002").replace(/\/+$/, "")}/`;

export const ENDPOINTS = {
    LOGIN: "/auth/login/",
    VERIFY_OTP: "/auth/verify-otp/",
    RESEND_OTP: "/auth/resend-otp/",

    LOGOUT: "/auth/logout/",
    LOGOUT_ALL: "/auth/logout-all/",
    LOGOUT_ALL_EXCEPT_OWN: "/auth/logout-all-except-own/",
    LOGOUT_BRANCH: "/auth/logout-branch/",

    REFRESH_TOKEN: "/auth/token/refresh/",
    PROFILE: "/auth/profile/",

    FORGOT_PASSWORD: "/auth/forgot-password/",
    VERIFY_PASSWORD_OTP: "/auth/verify-password-setup-otp/",

    CREATE_RETAILER: "/auth/create-retailer/",
    ASSIGN_SUBSCRIPTION: "/auth/assign/",
    RETAILERS_LIST: "/auth/retailers/list/",
    RETAILERS_FILTER: "/auth/retailers/filter/",
    UPDATE_RETAILER: (id) => `/auth/retailers/${id}/`,
    DEACTIVATE_RETAILER: (id) => `/auth/retailers/deactivate/${id}/`,
    REACTIVATE_RETAILER: (id) => `/auth/retailers/reactivate/${id}/`,
    HARD_DELETE_RETAILER: (id) => `/auth/retailers/hard-delete/${id}/`,

    VALIDATE_PASSWORD_TOKEN: (token) =>
        `/auth/validate-password-token/${token}/`,
    SET_PASSWORD: "/auth/set-password/",
    ADMIN_RESET_PASSWORD: "/auth/admin-reset-password/",

    CREATE_STAFF: "/auth/create-staff/",
    USERS_FILTER: "/auth/users/filter/",
    USERS_BULK_ACTION: "/auth/users/bulk-action/",
    DEACTIVATE_USER: (id) => `/auth/user/deactivate/${id}/`,
    REACTIVATE_USER: (id) => `/auth/user/reactivate/${id}/`,
    DELETE_USER: (id) => `/auth/user/delete/${id}/`,

    BRANCHES_FILTER: "/branches/filter/",
    STOCK_BATCHES: "/inventory/stock-batches/",

    SUBSCRIPTION_PLANS: "/subscriptions/plans/",
    SUBSCRIPTION_PLAN: (id) => `/subscriptions/plans/${id}/`,
    RETAILER_SUBSCRIPTIONS: "/subscriptions/retailer-subscriptions/",
    RETAILER_SUBSCRIPTION: (id) => `/subscriptions/retailer-subscriptions/${id}/`,
    SUBSCRIPTION_PAYMENTS: "/subscriptions/payments/",

    PLATFORM_SETTINGS: "/settings/platform/",
    PLATFORM_SETTINGS_ACTIVITY: "/settings/platform/activity/",
    FINANCIAL_YEARS: "/settings/financial-years/",
    FINANCIAL_YEAR: (id) => `/settings/financial-years/${id}/`,
    PLATFORM_EMAIL_CONFIGURATION: "/email-config/platform/",
    PLATFORM_SMTP_TEST: "/email-config/platform/test/",
    RETAILER_EMAIL_CONFIGURATION: "/email-config/retailer/",
    RETAILER_SMTP_TEST: "/email-config/retailer/test/",

    SUPPORT_TICKETS: "/supports/tickets/",
    SUPPORT_TICKET: (id) => `/supports/tickets/${id}/`,
    SUPPORT_REPLY: (id) => `/supports/tickets/${id}/reply/`,
    SUPPORT_STATUS: (id) => `/supports/tickets/${id}/status/`,

    NOTIFICATIONS: "/notifications/",
    NOTIFICATION_UNREAD_COUNT: "/notifications/unread-count/",
    MARK_NOTIFICATION_READ: (id) => `/notifications/${id}/read/`,
    MARK_ALL_NOTIFICATIONS_READ: "/notifications/mark-all-read/",

    CREATE_BACKUP: "/backups/create/",
    BACKUP_HISTORY: "/backups/history/",
    DOWNLOAD_BACKUP: (id) => `/backups/download/${id}/`,
    RESTORE_BACKUP: "/backups/restore/",
    BACKUP_SCHEDULE: "/backups/schedule/",
};
