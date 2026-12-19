module.exports = {
    // Every school, for the platform
    school_findAllRoles: ["platform.schools.view"],
    school_saveRoles: ["platform.schools.manage"],

    // The caller's own school
    school_ownRoles: ["Preferences"],
    branding_saveRoles: ["Preferences"],

    audit_viewRoles: ["audit.view", "platform.audit.view"],
};
