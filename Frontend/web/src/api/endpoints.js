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
    VALIDATE_RESET_TOKEN: (uid, token) =>
        `/auth/reset-password/validate/${uid}/${token}/`,
    RESET_PASSWORD: "/auth/reset-password/",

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
};
